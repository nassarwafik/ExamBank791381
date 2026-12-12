// BGR37 — «بجروتي+»: TWO-PERSON activation of a layer's rules (docs/enterprise-bagrut-bgr-plan.md §51), with the conservative answers to
// §46.3 until the owner decides: OFF unless the owner turns it on for a layer (only with two coordinators at least); then «activate» only
// stores a request; ANOTHER coordinator approves it with a fresh second factor before it expires (72 h); the one who asked never
// approves; any coordinator of the layer can withdraw or decline it. Real handlers, an in-memory container, synthetic data only.
import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { ALIA, CARMEL, DANA, platform, req, own, mfa, cohortWithCoordinator, activateSeedRules, snapshot } from "./fixtures/bagrut-platform.js";

const cjs = createRequire(import.meta.url);
const { handler: rules } = await import("../src/functions/bagrut-rules.js");
const { OWNER_AUDIT_PREFIX, AUDIT_PREFIX } = await import("../src/lib/audit-log.js");
const { totpAt, base32Decode } = await import("../src/lib/identity/totp.js");
const { cohortDocName } = cjs("../src/lib/bagrut/cohorts.js");
const { settingsName } = cjs("../src/lib/bagrut/rulesets.js");

let p, cohortId, first, second;
const LAYER = { scope: "layer" };
const view = who => rules(req({ token: p.token[who], query: who === ALIA ? { cohortId, scope: "homeroom", classId: "cA" } : { cohortId, ...LAYER } }), p.deps);
const call = (who, action, body) => rules(req({ method: "POST", action, body: { cohortId, ...body }, token: p.token[who] }), p.deps);
const rev = async () => (await view(CARMEL)).jsonBody.settings.rev;
const settings = () => p.mem.getJson(settingsName(cohortId));
const ownerActions = re => p.mem.names(OWNER_AUDIT_PREFIX).map(n => p.mem.getJson(n).action).filter(a => re.test(a)).sort();
// every activation event but the fixture's own activation of the first rule set (the events' names carry no order: compared sorted)
const teacherEvents = () => p.mem.names(AUDIT_PREFIX).map(n => p.mem.getJson(n)).filter(e => /^bagrut\.rules\.(activate|approve|cancel)/.test(e.action) && !(e.action === "bagrut.rules.activate" && e.details.ruleSetId === first));
const IGNORE = ["platform/audit", "platform/identity", "platform/teacher-sessions"];

/** DANA becomes the layer's second coordinator and enrols her second factor (this session is then stepped up). */
async function danaCoordinates() {
  const added = await own(p, "add-coordinator", { cohortId, accountId: DANA });
  expect(added.status).toBe(200);
  const start = await mfa(p, DANA, "enrol-start", { enrolmentCode: added.jsonBody.enrolmentCode });
  expect((await mfa(p, DANA, "enrol-confirm", { code: totpAt(base32Decode(start.jsonBody.secret), p.clock.t) })).status).toBe(200);
}
/** A second published rule set (a copy of the first), not active. */
async function publishedCopy() {
  const created = (await call(CARMEL, "draft-create", { fromRuleSetId: first })).jsonBody.ruleSet;
  expect((await call(CARMEL, "publish", { ruleSetId: created.ruleSetId, expectedRev: created.rev })).status).toBe(200);
  return created.ruleSetId;
}

beforeEach(async () => {
  p = platform();
  ({ cohortId } = await cohortWithCoordinator(p));
  first = await activateSeedRules(p, cohortId);
  second = await publishedCopy();
});

describe("BGR37 the owner turns two-person activation on and off", () => {
  it("off by default; on needs two coordinators; repeated changes nothing; off always; each change recorded", async () => {
    expect((await own(p, "", {})).jsonBody.cohorts.find(c => c.cohortId === cohortId).twoPersonActivation).toBe(false);
    expect((await view(CARMEL)).jsonBody.twoPerson).toBe(false);
    const alone = await own(p, "two-person", { cohortId, on: true });
    expect([alone.status, alone.jsonBody.code]).toEqual([409, "BAGRUT_TWO_PERSON_NEEDS_TWO"]);
    for (const on of ["yes", 1, null, undefined]) expect((await own(p, "two-person", { cohortId, on })).jsonBody.code).toBe("BAGRUT_TWO_PERSON_INVALID");
    expect(p.mem.getJson(cohortDocName(cohortId)).twoPersonActivation).toBeUndefined();
    await danaCoordinates();
    const on = await own(p, "two-person", { cohortId, on: true });
    expect([on.status, on.jsonBody.changed, on.jsonBody.twoPersonActivation]).toEqual([200, true, true]);
    expect((await own(p, "two-person", { cohortId, on: true })).jsonBody.changed).toBe(false);
    expect((await own(p, "", {})).jsonBody.cohorts.find(c => c.cohortId === cohortId).twoPersonActivation).toBe(true);
    expect((await view(CARMEL)).jsonBody.twoPerson).toBe(true);
    expect((await view(ALIA)).jsonBody.twoPerson).toBe(true);
    // removing a coordinator stays possible (access is always revocable); turning it off too, even on an archived layer
    expect((await own(p, "remove-coordinator", { cohortId, accountId: DANA })).status).toBe(200);
    await own(p, "archive", { cohortId });
    expect((await own(p, "two-person", { cohortId, on: false })).jsonBody.changed).toBe(true);
    expect(ownerActions(/two-person/)).toEqual(["owner.bagrut.two-person-off", "owner.bagrut.two-person-on"]);
  });

  it("an archived layer is not turned on; a stored flag that is not a boolean makes the cohort unreadable", async () => {
    await danaCoordinates();
    await own(p, "archive", { cohortId });
    expect((await own(p, "two-person", { cohortId, on: true })).jsonBody.code).toBe("BAGRUT_COHORT_ARCHIVED");
    await own(p, "unarchive", { cohortId });
    p.mem.setJson(cohortDocName(cohortId), { ...p.mem.getJson(cohortDocName(cohortId)), twoPersonActivation: "yes" });
    expect((await view(CARMEL)).status).toBe(404);
    expect((await call(CARMEL, "activate", { ruleSetId: second, expectedRev: settings().rev })).status).toBe(404);
    expect(settings().ruleSetId).toBe(first);
  });
});

describe("BGR37 a request, then another coordinator's approval", () => {
  beforeEach(async () => {
    await danaCoordinates();
    expect((await own(p, "two-person", { cohortId, on: true })).status).toBe(200);
  });

  it("«activate» only stores a request: the layer keeps its rules; one open request at a time", async () => {
    const asked = await call(CARMEL, "activate", { ruleSetId: second, expectedRev: await rev() });
    expect([asked.status, asked.jsonBody.requested, asked.jsonBody.settings.ruleSetId]).toEqual([202, true, first]);
    expect(asked.jsonBody.pending).toMatchObject({ ruleSetId: second, mine: true, expired: false });
    expect(settings().ruleSetId).toBe(first);
    expect(settings().pending).toEqual({ ruleSetId: second, requestedBy: CARMEL, requestedAt: new Date(p.clock.t).toISOString(), expiresAt: new Date(p.clock.t + 72 * 3600e3).toISOString() });
    const again = await call(CARMEL, "activate", { ruleSetId: second, expectedRev: await rev() });
    expect([again.status, again.jsonBody.code]).toEqual([409, "BAGRUT_ACTIVATION_PENDING"]);
    // who sees what: the asker «mine», the other coordinator «not mine», a homeroom teacher nothing; nobody is told WHO asked
    expect((await view(CARMEL)).jsonBody.pending).toMatchObject({ ruleSetId: second, mine: true });
    expect((await view(DANA)).jsonBody.pending).toMatchObject({ ruleSetId: second, mine: false, expired: false });
    expect((await view(ALIA)).jsonBody.pending).toBeNull();
    for (const who of [CARMEL, DANA, ALIA]) expect(JSON.stringify((await view(who)).jsonBody)).not.toContain(CARMEL);
    // recorded BEFORE (as a request); the refused second one is followed by its «not applied»
    expect(teacherEvents().map(e => [e.action, e.details.request]).sort()).toEqual([["bagrut.rules.activate", true], ["bagrut.rules.activate", true], ["bagrut.rules.activate.not-applied", true]]);
  });

  it("the one who asked never approves; another coordinator does, with a fresh second factor, and only then the layer changes", async () => {
    await call(CARMEL, "activate", { ruleSetId: second, expectedRev: await rev() });
    const self = await call(CARMEL, "approve", { ruleSetId: second, expectedRev: await rev() });
    expect([self.status, self.jsonBody.code, settings().ruleSetId]).toEqual([403, "BAGRUT_SELF_APPROVAL", first]);
    expect(Boolean(settings().pending)).toBe(true);
    // a homeroom teacher is not in the layer scope; a stale second factor is refused before anything is recorded
    expect((await call(ALIA, "approve", { ruleSetId: second, expectedRev: await rev() })).status).toBe(404);
    p.clock.t += 11 * 60e3;
    const before = snapshot(p.mem, IGNORE);
    const stale = await call(DANA, "approve", { ruleSetId: second, expectedRev: await rev() });
    expect([stale.status, stale.jsonBody.code]).toEqual([403, "BAGRUT_STEP_UP_REQUIRED"]);
    expect(snapshot(p.mem, IGNORE)).toBe(before);
    p.clock.t -= 11 * 60e3;
    const wrong = await call(DANA, "approve", { ruleSetId: first, expectedRev: await rev() });
    expect([wrong.status, wrong.jsonBody.code]).toEqual([409, "BAGRUT_NO_PENDING"]);
    const ok = await call(DANA, "approve", { ruleSetId: second, expectedRev: await rev() });
    expect([ok.status, ok.jsonBody.settings.ruleSetId]).toEqual([200, second]);
    expect(settings().pending).toBeUndefined();
    expect((await view(DANA)).jsonBody.active.ruleSetId).toBe(second);
    expect((await call(DANA, "approve", { ruleSetId: second, expectedRev: await rev() })).jsonBody.code).toBe("BAGRUT_NO_PENDING");
    const applied = teacherEvents().filter(e => /approve/.test(e.action)).map(e => e.action + ":" + e.actor);
    // CARMEL's own approval, DANA's wrong set and her repeat are recorded then marked «not applied»; her stale one never got that far
    expect(applied.sort()).toEqual(["approve:" + CARMEL, "approve:" + DANA, "approve:" + DANA, "approve:" + DANA, "approve.not-applied:" + CARMEL, "approve.not-applied:" + DANA, "approve.not-applied:" + DANA].map(x => "bagrut.rules." + x).sort());
  });

  it("an expired request approves nothing (at the 72nd hour exactly too), is shown expired, and a new one may be asked", async () => {
    await call(CARMEL, "activate", { ruleSetId: second, expectedRev: await rev() });
    const s = settings();
    for (const shift of [72 * 3600e3, 72 * 3600e3 + 1]) {
      p.mem.setJson(settingsName(cohortId), { ...s, pending: { ...s.pending, requestedAt: new Date(p.clock.t - shift).toISOString(), expiresAt: new Date(p.clock.t - shift + 72 * 3600e3).toISOString() } });
      const late = await call(DANA, "approve", { ruleSetId: second, expectedRev: s.rev });
      expect([late.status, late.jsonBody.code, settings().ruleSetId]).toEqual([409, "BAGRUT_PENDING_EXPIRED", first]);
      expect((await view(DANA)).jsonBody.pending).toMatchObject({ expired: true });
    }
    const anew = await call(CARMEL, "activate", { ruleSetId: second, expectedRev: s.rev });
    expect(anew.status).toBe(202);
    expect(settings().pending.expiresAt).toBe(new Date(p.clock.t + 72 * 3600e3).toISOString());
  });

  it("any coordinator withdraws or declines it; nothing to cancel is refused; a draft is never requested", async () => {
    await call(CARMEL, "activate", { ruleSetId: second, expectedRev: await rev() });
    expect((await call(DANA, "cancel", { expectedRev: await rev() })).status).toBe(200);
    expect([settings().pending, settings().ruleSetId]).toEqual([undefined, first]);
    expect((await call(DANA, "cancel", { expectedRev: await rev() })).jsonBody.code).toBe("BAGRUT_NO_PENDING");
    expect((await call(ALIA, "cancel", { expectedRev: await rev() })).status).toBe(404);
    const draft = (await call(CARMEL, "draft-create", { fromRuleSetId: first })).jsonBody.ruleSet;
    expect((await call(CARMEL, "activate", { ruleSetId: draft.ruleSetId, expectedRev: await rev() })).jsonBody.code).toBe("BAGRUT_RULESET_NOT_PUBLISHED");
    expect(settings().pending).toBeUndefined();
  });

  it("turned off again: «activate» activates at once and drops a request that was waiting", async () => {
    await call(DANA, "activate", { ruleSetId: second, expectedRev: await rev() });
    await own(p, "two-person", { cohortId, on: false });
    const direct = await call(CARMEL, "activate", { ruleSetId: second, expectedRev: await rev() });
    expect([direct.status, direct.jsonBody.settings.ruleSetId, settings().pending]).toEqual([200, second, undefined]);
  });

  it("a stored request this code cannot read makes the settings unreadable — never «no request», never «approved»", async () => {
    await call(CARMEL, "activate", { ruleSetId: second, expectedRev: await rev() });
    const s = settings();
    for (const pending of [null, "x", { ...s.pending, requestedBy: "" }, { ...s.pending, ruleSetId: "nope" }, { ...s.pending, expiresAt: s.pending.requestedAt }]) {
      p.mem.setJson(settingsName(cohortId), { ...s, pending });
      expect((await view(DANA)).status).toBe(503);
      expect((await call(DANA, "approve", { ruleSetId: second, expectedRev: s.rev })).status).toBe(503);
      expect(p.mem.getJson(settingsName(cohortId)).ruleSetId).toBe(first);
    }
  });
});
