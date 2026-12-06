// BGR3 — «بجروتي+»: the students' records, the change log with revert, and a cohort's rules (docs/enterprise-bagrut-bgr-plan.md §4.5,
// §4.6, §7, §17). Real handlers, an in-memory container, TEST data only. The scope itself (who may open what) is proven in
// bagrut-scope-bgr2.test.js; here every NEW route and action is held to it, role by role, and every write to «recorded before it happens».
import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { ALIA, BASIL, CARMEL, DANA, NAMES, OWNER_ID, platform, req, cohortWithCoordinator, stepUp, snapshot } from "./fixtures/bagrut-platform.js";

const cjs = createRequire(import.meta.url);
const { handler: records } = await import("../src/functions/bagrut-records.js");
const { handler: history } = await import("../src/functions/bagrut-history.js");
const { handler: rules } = await import("../src/functions/bagrut-rules.js");
const { AUDIT_PREFIX } = await import("../src/lib/audit-log.js");
const { ACCESS_CONTROL_DOC } = await import("../src/lib/access/access-mode.js");
const { teacherAccountName } = await import("../src/lib/identity/teacher-accounts.js");
const { buildRevision } = cjs("../src/lib/access/revisions.js");
const { preset, presetProblems } = cjs("../src/lib/access/presets.js");
const { recordName, BAGRUT_CHANGES, voidName } = cjs("../src/lib/bagrut/records.js");
const { ruleSetName, settingsName, dataPrefix } = cjs("../src/lib/bagrut/rulesets.js");
const { SENSITIVE_WINDOW_MS } = cjs("../src/lib/identity/teacher-mfa.js");

const call = (handler, p, who, { action = "", body = null, query = null, deps = {} } = {}) => handler(req({ method: body ? "POST" : "GET", action, body: body || {}, query, token: p.token[who] || who }), { ...p.deps, ...deps });
const LAYER = cohortId => ({ cohortId, scope: "layer" });
const HOME = (cohortId, classId = "cA") => ({ cohortId, scope: "homeroom", classId });
const grade = (questionnaire, exam, extra = {}) => ({ kind: "grade.set", questionnaire, status: "graded", exam, ...extra });
const save = (p, who, cohortId, students, scope = who === CARMEL ? { scope: "layer" } : { scope: "homeroom", classId: who === BASIL ? "cB" : "cA" }, deps = {}) => call(records, p, who, { action: "save", body: { cohortId, ...scope, students }, deps });
const card = async (p, who, cohortId, studentId, scope) => (await call(records, p, who, { query: { ...(scope || (who === CARMEL ? LAYER(cohortId) : HOME(cohortId, who === BASIL ? "cB" : "cA"))), studentId } }));
const changes = (p, cohortId) => p.mem.names(BAGRUT_CHANGES(cohortId)).sort().map(n => p.mem.getJson(n));

/** A published, active rule set for the cohort: the seed with its open facts stated (units) and one track. → its id. */
async function activeRules(p, cohortId) {
  const created = await call(rules, p, CARMEL, { action: "draft-create", body: { cohortId } });
  const { ruleSetId, rev } = created.jsonBody.ruleSet;
  const draft = created.jsonBody.ruleSet.rules;
  const stated = { ...draft, subjects: draft.subjects.map(s => ({ ...s, units: s.units ?? (s.subjectId === "ict" ? 5 : 1) })), tracks: [{ trackId: "ict", labels: { he: "מערכות תקשוב" }, slots: [{ slotId: "major", labels: { he: "מגמה" }, anyOf: ["ict"] }, { slotId: "history", labels: { he: "היסטוריה" }, anyOf: ["history"] }] }], eligibility: { ...draft.eligibility, minUnits: 7, schoolItems: [] } };
  const saved = await call(rules, p, CARMEL, { action: "draft-save", body: { cohortId, ruleSetId, expectedRev: rev, rules: stated } });
  const published = await call(rules, p, CARMEL, { action: "publish", body: { cohortId, ruleSetId, expectedRev: saved.jsonBody.ruleSet.rev } });
  expect(published.status).toBe(200);
  const settings = (await call(rules, p, CARMEL, { query: LAYER(cohortId) })).jsonBody.settings;
  expect((await call(rules, p, CARMEL, { action: "activate", body: { cohortId, ruleSetId, expectedRev: settings.rev } })).status).toBe(200);
  return ruleSetId;
}

let p, cohortId, secret;
beforeEach(async () => { p = platform(); ({ cohortId, secret } = await cohortWithCoordinator(p)); });

describe("BGR3 — a cohort's rules (bagrut-rules)", () => {
  it("both scopes read the rules; only the layer coordinator changes them", async () => {
    await activeRules(p, cohortId);
    for (const [who, scope] of [[CARMEL, LAYER(cohortId)], [ALIA, HOME(cohortId)]]) {
      const r = await call(rules, p, who, { query: scope });
      expect([r.status, r.jsonBody.active.state, r.jsonBody.active.rules.passMark, r.jsonBody.ruleSets.length]).toEqual([200, "published", 55, 1]);
    }
    expect((await call(rules, p, DANA, { query: LAYER(cohortId) })).status).toBe(404);
    expect((await call(rules, p, ALIA, { query: HOME(cohortId, "cB") })).status).toBe(404);
    const before = snapshot(p.mem, [AUDIT_PREFIX, "platform/audit-index/"]);
    for (const who of [ALIA, BASIL, DANA]) {
      for (const action of ["draft-create", "draft-save", "publish", "activate", "sessions-save"]) {
        const r = await call(rules, p, who, { action, body: { cohortId, scope: "homeroom", classId: "cA", ruleSetId: "rs_0000000000000000", expectedRev: 1, rules: {}, sessions: [] } });
        expect([who, action, r.status]).toEqual([who, action, 404]);
      }
    }
    expect(snapshot(p.mem, [AUDIT_PREFIX, "platform/audit-index/"])).toBe(before);
  });
  it("a draft starts from the seed; a set with an error is never stored; an «unconfirmed» set is not published", async () => {
    const created = await call(rules, p, CARMEL, { action: "draft-create", body: { cohortId } });
    const { ruleSetId, rev, rules: draft } = created.jsonBody.ruleSet;
    expect([created.status, draft.passMark, draft.ruleSetId === ruleSetId, created.jsonBody.unconfirmed.every(u => u.code === "UNITS_NOT_SET"), created.jsonBody.unconfirmed.length > 0]).toEqual([201, 55, true, true, true]);
    const stored = JSON.stringify(p.mem.getJson(ruleSetName(cohortId, ruleSetId)));
    const broken = { ...draft, subjects: draft.subjects.map(s => (s.subjectId === "history" ? { ...s, components: [{ questionnaire: "history.ext1", weightPermille: 700 }] } : s)) };
    const refused = await call(rules, p, CARMEL, { action: "draft-save", body: { cohortId, ruleSetId, expectedRev: rev, rules: broken } });
    expect([refused.status, refused.jsonBody.code, refused.jsonBody.problems.map(x => x.code)]).toEqual([400, "BAGRUT_RULES_INVALID", ["WEIGHTS_SUM"]]);
    expect(JSON.stringify(p.mem.getJson(ruleSetName(cohortId, ruleSetId)))).toBe(stored);
    const early = await call(rules, p, CARMEL, { action: "publish", body: { cohortId, ruleSetId, expectedRev: rev } });
    expect([early.status, early.jsonBody.code, early.jsonBody.problems.length > 0]).toEqual([409, "BAGRUT_RULES_UNCONFIRMED", true]);
    expect(p.mem.getJson(ruleSetName(cohortId, ruleSetId)).state).toBe("draft");
    expect((await call(rules, p, CARMEL, { action: "activate", body: { cohortId, ruleSetId, expectedRev: 0 } })).jsonBody.code).toBe("BAGRUT_RULESET_NOT_PUBLISHED");
    expect((await call(rules, p, CARMEL, { action: "draft-save", body: { cohortId, ruleSetId, expectedRev: rev + 5, rules: draft } })).jsonBody.code).toBe("BAGRUT_STALE");
  });
  it("a PUBLISHED rule set is never written again: changing the rules is a new set the cohort activates", async () => {
    const first = await activeRules(p, cohortId);
    const frozen = JSON.stringify(p.mem.getJson(ruleSetName(cohortId, first)));
    const doc = p.mem.getJson(ruleSetName(cohortId, first));
    expect((await call(rules, p, CARMEL, { action: "draft-save", body: { cohortId, ruleSetId: first, expectedRev: doc.rev, rules: { ...doc.rules, passMark: 10 } } })).jsonBody.code).toBe("BAGRUT_RULESET_PUBLISHED");
    expect((await call(rules, p, CARMEL, { action: "publish", body: { cohortId, ruleSetId: first, expectedRev: doc.rev } })).jsonBody.code).toBe("BAGRUT_RULESET_PUBLISHED");
    // A copy with another pass mark, published and activated: the first set's document does not move by one byte.
    const copy = (await call(rules, p, CARMEL, { action: "draft-create", body: { cohortId, fromRuleSetId: first } })).jsonBody.ruleSet;
    const saved = await call(rules, p, CARMEL, { action: "draft-save", body: { cohortId, ruleSetId: copy.ruleSetId, expectedRev: copy.rev, rules: { ...copy.rules, passMark: 60 } } });
    await call(rules, p, CARMEL, { action: "publish", body: { cohortId, ruleSetId: copy.ruleSetId, expectedRev: saved.jsonBody.ruleSet.rev } });
    const settings = p.mem.getJson(settingsName(cohortId));
    expect((await call(rules, p, CARMEL, { action: "activate", body: { cohortId, ruleSetId: copy.ruleSetId, expectedRev: settings.rev - 1 } })).jsonBody.code).toBe("BAGRUT_STALE");
    expect((await call(rules, p, CARMEL, { action: "activate", body: { cohortId, ruleSetId: copy.ruleSetId, expectedRev: settings.rev } })).status).toBe(200);
    expect(JSON.stringify(p.mem.getJson(ruleSetName(cohortId, first)))).toBe(frozen);
    expect((await call(rules, p, CARMEL, { query: LAYER(cohortId) })).jsonBody.active.rules.passMark).toBe(60);
  });
  it("publishing and activating need a second-factor check of the last 10 minutes; a draft does not", async () => {
    const created = (await call(rules, p, CARMEL, { action: "draft-create", body: { cohortId } })).jsonBody.ruleSet;
    p.clock.t += SENSITIVE_WINDOW_MS;
    const late = await call(rules, p, CARMEL, { action: "publish", body: { cohortId, ruleSetId: created.ruleSetId, expectedRev: created.rev } });
    expect([late.status, late.jsonBody.code]).toEqual([403, "BAGRUT_STEP_UP_REQUIRED"]);
    expect((await call(rules, p, CARMEL, { action: "activate", body: { cohortId, ruleSetId: created.ruleSetId, expectedRev: 0 } })).jsonBody.code).toBe("BAGRUT_STEP_UP_REQUIRED");
    expect((await call(rules, p, CARMEL, { action: "draft-save", body: { cohortId, ruleSetId: created.ruleSetId, expectedRev: created.rev, rules: created.rules } })).status).toBe(200);
    await stepUp(p, secret);
    expect((await call(rules, p, CARMEL, { action: "publish", body: { cohortId, ruleSetId: created.ruleSetId, expectedRev: created.rev + 1 } })).jsonBody.code).toBe("BAGRUT_RULES_UNCONFIRMED");   // past the factor now
  });
  it("every rules change is recorded BEFORE it happens: no record, no change", async () => {
    const before = snapshot(p.mem);
    const down = { recordAuditEventStrict: async () => { throw new Error("audit down"); } };
    const r = await call(rules, p, CARMEL, { action: "draft-create", body: { cohortId }, deps: down });
    expect([r.status, r.jsonBody.code, snapshot(p.mem) === before]).toEqual([503, "AUDIT_UNAVAILABLE", true]);
    const ruleSetId = await activeRules(p, cohortId);
    const actions = p.mem.names(AUDIT_PREFIX).map(n => p.mem.getJson(n)).filter(e => e.action.startsWith("bagrut.rules.")).map(e => e.action);
    expect(actions.sort()).toEqual(["bagrut.rules.activate", "bagrut.rules.draft-create", "bagrut.rules.draft-save", "bagrut.rules.publish"]);
    // A recorded change that was then refused is marked, never left looking as if it happened.
    await call(rules, p, CARMEL, { action: "draft-save", body: { cohortId, ruleSetId, expectedRev: 1, rules: {} } });
    expect(p.mem.names(AUDIT_PREFIX).map(n => p.mem.getJson(n).action)).toContain("bagrut.rules.draft-save.not-applied");
  });
  it("exam sessions: calendar days, questionnaires of the active rule set, compare-and-set", async () => {
    await activeRules(p, cohortId);
    const rev = () => p.mem.getJson(settingsName(cohortId)).rev;
    const bad = [[{ sessionId: "2027-summer", label: "صيف 2027", exams: [{ questionnaire: "ict.ext", date: "2027-13-40" }] }], [{ sessionId: "2027-summer", label: "صيف", exams: [{ questionnaire: "ghost", date: "2027-06-01" }] }],
      [{ sessionId: "Bad Id", label: "x", exams: [] }], [{ sessionId: "a", label: "x", exams: [] }, { sessionId: "a", label: "y", exams: [] }], "none"];
    for (const sessions of bad) expect((await call(rules, p, CARMEL, { action: "sessions-save", body: { cohortId, expectedRev: rev(), sessions } })).jsonBody.code).toBe("BAGRUT_SESSIONS_INVALID");
    const ok = await call(rules, p, CARMEL, { action: "sessions-save", body: { cohortId, expectedRev: rev(), sessions: [{ sessionId: "2027-summer", label: "صيف 2027", exams: [{ questionnaire: "ict.ext", date: "2027-06-01" }] }] } });
    expect([ok.status, ok.jsonBody.settings.sessions[0].exams]).toEqual([200, [{ questionnaire: "ict.ext", date: "2027-06-01" }]]);
    expect((await call(rules, p, CARMEL, { action: "sessions-save", body: { cohortId, expectedRev: 0, sessions: [] } })).jsonBody.code).toBe("BAGRUT_STALE");
  });
});

describe("BGR3 — entering grades (bagrut-records)", () => {
  it("the homeroom teacher's entry is applied at once, the engine answers, and the coordinator sees who and when", async () => {
    await activeRules(p, cohortId);
    p.clock.t += 60_000;
    const saved = await save(p, ALIA, cohortId, [{ studentId: "s101", expectedRev: 0, ops: [grade("ict.ext", 42), grade("ict.alt", 85), grade("history.ext1", 90), { kind: "plan.set", trackId: "ict", subjects: ["ict", "history"], schoolItemsDone: [] }, { kind: "estimate.set", estimate: "chance" }, { kind: "note.set", staffNote: "  ملاحظة   الطاقم  " }] }]);
    expect(saved.jsonBody.results).toEqual([{ studentId: "s101", ok: true, rev: 1, changed: 6 }]);
    const c = await card(p, CARMEL, cohortId, "s101");
    expect(c.jsonBody.student).toEqual({ userId: "s101", displayName: "طالب تجريبي 101", classId: "cA", identityNumber: "000000101" });
    expect([c.jsonBody.record.rev, c.jsonBody.record.estimate, c.jsonBody.record.staffNote, c.jsonBody.record.grades["ict.ext"].map(a => [a.status, a.exam, a.enteredBy])]).toEqual([1, "chance", "ملاحظة الطاقم", [["graded", 42, ALIA]]]);
    // The brief's worked example through the API: 0.7 × 42 + 0.3 × 85 = 54.9 → 55, passed. History is INCOMPLETE — never a zero.
    expect(c.jsonBody.results.subjects.ict).toMatchObject({ state: "final", final: 55, passed: true, standing: "passed" });
    expect(c.jsonBody.results.subjects.history).toMatchObject({ state: "incomplete", final: null, passed: null, missing: ["q:history.ext2", "q:history.alt"] });
    expect(c.jsonBody.results.subjects.history.required).toMatchObject({ kind: "required", grade: 36 });   // 31.5 + 0.65x ≥ 54.5 → 35.4 → 36
    expect([c.jsonBody.results.certificate.status, c.jsonBody.results.estimateDisagrees]).toEqual(["missing", false]);
    const feed = (await call(history, p, CARMEL, { query: LAYER(cohortId) })).jsonBody.changes;
    expect(feed.length).toBe(6);
    expect(feed.every(x => x.actor === ALIA && x.actorName === NAMES[ALIA] && x.at === new Date(p.clock.t).toISOString() && x.applied === true && x.studentId === "s101")).toBe(true);
    expect(feed.find(x => x.questionnaire === "ict.ext")).toMatchObject({ kind: "grade.set", before: null, after: { status: "graded", exam: 42 }, source: "manual" });
    expect(c.jsonBody.history.length).toBe(6);
  });
  it("EVERY write is recorded before it happens, and the platform audit event carries no value", async () => {
    await activeRules(p, cohortId);
    await save(p, ALIA, cohortId, [{ studentId: "s101", expectedRev: 0, ops: [grade("ict.ext", 97), { kind: "note.set", staffNote: "NOTE-CANARY" }] }]);
    const events = p.mem.names(AUDIT_PREFIX).map(n => p.mem.getJson(n)).filter(e => e.action === "bagrut.record.changed");
    expect(events.length).toBe(1);
    expect([events[0].actor, events[0].targetId, events[0].details.changes.map(x => x.kind)]).toEqual([ALIA, "s101", ["grade.set", "note.set"]]);
    // Exactly these fields: ids and kinds. No grade, no note, no name, no identity number — the values live in the change documents only.
    expect(Object.keys(events[0].details).sort()).toEqual(["baseRev", "changes", "cohortId", "source"]);
    expect(events[0].details.changes.map(x => Object.keys(x).sort())).toEqual([["changeId", "kind", "questionnaire"], ["changeId", "kind", "questionnaire"]]);
    expect((JSON.stringify(events[0]).match(/NOTE-CANARY|(?<!\d)000000101(?!\d)|طالب تجريبي|"exam"|"before"|"after"/) || [null])[0]).toBe(null);
    // 1. the change documents cannot be written → 503, the record does not move, nothing new is stored.
    const before = snapshot(p.mem);
    const noChange = await save(p, ALIA, cohortId, [{ studentId: "s101", expectedRev: 1, ops: [grade("ict.alt", 80)] }], undefined, { writeChange: async () => { throw new Error("storage down"); } });
    expect([noChange.status, noChange.jsonBody.code, snapshot(p.mem) === before]).toEqual([503, "AUDIT_UNAVAILABLE", true]);
    // 2. the audit event cannot be written → 503, the record does not move, and the change documents already written are marked void.
    const record = JSON.stringify(p.mem.getJson(recordName(cohortId, "s101")));
    const noAudit = await save(p, ALIA, cohortId, [{ studentId: "s101", expectedRev: 1, ops: [grade("ict.alt", 80)] }], undefined, { recordAuditEventStrict: async () => { throw new Error("audit down"); } });
    expect([noAudit.status, noAudit.jsonBody.code, JSON.stringify(p.mem.getJson(recordName(cohortId, "s101"))) === record]).toEqual([503, "AUDIT_UNAVAILABLE", true]);
    const orphan = changes(p, cohortId).find(x => x.questionnaire === "ict.alt");
    expect(p.mem.has(voidName(cohortId, orphan.changeId))).toBe(true);
    const feed = (await call(history, p, CARMEL, { query: LAYER(cohortId) })).jsonBody.changes;
    expect(feed.find(x => x.changeId === orphan.changeId).applied).toBe(false);
    expect((await card(p, ALIA, cohortId, "s101")).jsonBody.history.some(x => x.changeId === orphan.changeId)).toBe(false);   // the record's list is the authority
  });
  it("a record that changed since the client read it is refused, never overwritten — also when the change lands mid-write", async () => {
    await activeRules(p, cohortId);
    await save(p, ALIA, cohortId, [{ studentId: "s101", expectedRev: 0, ops: [grade("ict.ext", 60)] }]);
    const before = snapshot(p.mem);
    const stale = await save(p, CARMEL, cohortId, [{ studentId: "s101", expectedRev: 0, ops: [grade("ict.ext", 10)] }, { studentId: "s102", expectedRev: 0, ops: [grade("ict.ext", 70)] }]);
    expect(stale.jsonBody.results).toEqual([{ studentId: "s101", ok: false, code: "BAGRUT_STALE", rev: 1 }, { studentId: "s102", ok: true, rev: 1, changed: 1 }]);   // one student refused, the other saved
    expect(p.mem.getJson(recordName(cohortId, "s101")).grades["ict.ext"].map(a => a.exam)).toEqual([60]);
    expect(before === snapshot(p.mem)).toBe(false);
    // The race: another write lands between this request's read and its conditional write.
    let raced = false;
    const racing = platform({ beforeConditionalUpload: (name, api) => { if (!raced && name.includes("/students/s101.json")) { raced = true; const doc = api.getJson(name); api.setJson(name, { ...doc, rev: doc.rev + 1, staffNote: "written by the other request" }); } } });
    const r = await cohortWithCoordinator(racing);
    await activeRules(racing, r.cohortId);
    await save(racing, ALIA, r.cohortId, [{ studentId: "s101", expectedRev: 0, ops: [grade("ict.ext", 60)] }]);
    raced = false;
    const lost = await save(racing, ALIA, r.cohortId, [{ studentId: "s101", expectedRev: 1, ops: [grade("ict.alt", 99)] }]);
    expect(lost.jsonBody.results).toEqual([{ studentId: "s101", ok: false, code: "BAGRUT_STALE", rev: null }]);
    const kept = racing.mem.getJson(recordName(r.cohortId, "s101"));
    expect([kept.staffNote, kept.grades["ict.alt"], kept.changeKeys.length]).toEqual(["written by the other request", undefined, 1]);
    const voided = changes(racing, r.cohortId).find(x => x.questionnaire === "ict.alt");
    expect(racing.mem.has(voidName(r.cohortId, voided.changeId))).toBe(true);
    expect(racing.mem.names(AUDIT_PREFIX).map(n => racing.mem.getJson(n).action)).toContain("bagrut.record.changed.not-applied");
  });
  it("what the engine cannot read is refused and never stored; a missing value is not a zero", async () => {
    await activeRules(p, cohortId);
    const before = snapshot(p.mem);
    const bad = [grade("ict.ext", 101), grade("ict.ext", -1), grade("ict.ext", 55.5), grade("ict.ext", "70"), grade("ict.ext", null), { kind: "grade.set", questionnaire: "ict.ext", status: "passed", exam: 70 },
      { kind: "grade.set", questionnaire: "ict.ext", status: "blocked", exam: 70 }, grade("ict.alt", 70, { magen: 80 }) /* BGR11: ict.ext has a magen (30 %) now; ict.alt has none */, grade("ict.ext", 70, { sessionId: "Not A Session" })];
    for (const op of bad) expect([JSON.stringify(op), (await save(p, ALIA, cohortId, [{ studentId: "s101", expectedRev: 0, ops: [op] }])).jsonBody.results[0].code]).toEqual([JSON.stringify(op), "BAGRUT_GRADE_INVALID"]);
    const others = [[grade("ghost.q", 70), "BAGRUT_QUESTIONNAIRE_UNKNOWN"], [{ kind: "grade.delete", questionnaire: "ict.ext", attemptId: "x" }, "BAGRUT_OPERATION_UNKNOWN"], [{ kind: "restore", target: "estimate", value: "eligible" }, "BAGRUT_OPERATION_UNKNOWN"],
      [{ kind: "estimate.set", estimate: "certain" }, "BAGRUT_ESTIMATE_INVALID"], [{ kind: "plan.set", trackId: "ghost", subjects: [], schoolItemsDone: [] }, "BAGRUT_PLAN_INVALID"], [{ kind: "plan.set", trackId: null, subjects: ["ghost"], schoolItemsDone: [] }, "BAGRUT_PLAN_INVALID"],
      [grade("ict.ext", 70, { attemptId: "at_unknown" }), "BAGRUT_ATTEMPT_NOT_FOUND"]];
    for (const [op, code] of others) expect([JSON.stringify(op), (await save(p, ALIA, cohortId, [{ studentId: "s101", expectedRev: 0, ops: [op] }])).jsonBody.results[0].code]).toEqual([JSON.stringify(op), code]);
    // One bad operation refuses the student's whole save: the good one beside it is not half-applied.
    expect((await save(p, ALIA, cohortId, [{ studentId: "s101", expectedRev: 0, ops: [grade("ict.alt", 80), grade("ict.ext", 300)] }])).jsonBody.results[0]).toEqual({ studentId: "s101", ok: false, code: "BAGRUT_GRADE_INVALID" });
    expect(snapshot(p.mem)).toBe(before);
    // A status is recorded as a status: «חסם» keeps the subject incomplete and flagged — and a recorded 0 IS a grade.
    await save(p, ALIA, cohortId, [{ studentId: "s101", expectedRev: 0, ops: [{ kind: "grade.set", questionnaire: "ict.ext", status: "blocked" }, grade("ict.alt", 0), { kind: "plan.set", trackId: "ict", subjects: ["ict"], schoolItemsDone: [] }] }]);
    const c = await card(p, ALIA, cohortId, "s101");
    expect(c.jsonBody.results.subjects.ict).toMatchObject({ state: "incomplete", final: null, missing: ["q:ict.ext"] });
    expect(c.jsonBody.results.certificate).toMatchObject({ status: "at_risk", risks: [{ subjectId: "ict", kind: "flagged" }] });
  });
  it("editing an attempt keeps the old value in the change; saving the same value again records nothing", async () => {
    await activeRules(p, cohortId);
    await save(p, ALIA, cohortId, [{ studentId: "s101", expectedRev: 0, ops: [grade("ict.ext", 60)] }]);
    const attemptId = p.mem.getJson(recordName(cohortId, "s101")).grades["ict.ext"][0].attemptId;
    // The same value again — later, and by somebody else: no change, no document, the entry keeps its first author and time.
    p.clock.t += 60_000;
    const same = await save(p, CARMEL, cohortId, [{ studentId: "s101", expectedRev: 1, ops: [grade("ict.ext", 60, { attemptId })] }]);
    expect([same.jsonBody.results, changes(p, cohortId).length, p.mem.getJson(recordName(cohortId, "s101")).grades["ict.ext"][0].enteredBy]).toEqual([[{ studentId: "s101", ok: true, rev: 1, changed: 0 }], 1, ALIA]);
    p.clock.t += 60_000;
    await save(p, ALIA, cohortId, [{ studentId: "s101", expectedRev: 1, ops: [grade("ict.ext", 65, { attemptId })] }]);
    const edit = changes(p, cohortId).find(x => x.baseRev === 1);
    expect([edit.before.exam, edit.after.exam, edit.attemptId === attemptId]).toEqual([60, 65, true]);
    // A second attempt (a retake) is a new attempt beside the first: both are kept, the highest counts.
    await save(p, ALIA, cohortId, [{ studentId: "s101", expectedRev: 2, ops: [grade("ict.ext", 40), grade("ict.alt", 85), { kind: "plan.set", trackId: "ict", subjects: ["ict"], schoolItemsDone: [] }] }]);
    const c = await card(p, ALIA, cohortId, "s101");
    expect([c.jsonBody.record.grades["ict.ext"].map(a => a.exam), c.jsonBody.results.subjects.ict.final]).toEqual([[65, 40], 71]);   // 45.5 + 25.5
  });
  it("no rule set, no entry", async () => {
    const r = await save(p, ALIA, cohortId, [{ studentId: "s101", expectedRev: 0, ops: [grade("ict.ext", 60)] }]);
    expect([r.status, r.jsonBody.code]).toEqual([409, "BAGRUT_NO_RULESET"]);
    const list = await call(records, p, ALIA, { query: HOME(cohortId) });
    expect([list.status, list.jsonBody.ruleSetId, list.jsonBody.homerooms[0].students.map(s => [s.userId, s.record.rev, s.results])]).toEqual([200, null, [["s101", 0, null], ["s102", 0, null]]]);
  });
});

describe("BGR3 — a refusal per route and role (§7)", () => {
  it("records: each role reads and writes only its own students", async () => {
    await activeRules(p, cohortId);
    await save(p, BASIL, cohortId, [{ studentId: "s201", expectedRev: 0, ops: [grade("ict.ext", 77)] }]);
    const before = snapshot(p.mem);
    // ALIA (homeroom cA) on BASIL's student and class.
    expect((await card(p, ALIA, cohortId, "s201")).status).toBe(404);
    expect((await call(records, p, ALIA, { query: HOME(cohortId, "cB") })).status).toBe(404);
    expect((await call(records, p, ALIA, { query: LAYER(cohortId) })).status).toBe(404);
    expect((await save(p, ALIA, cohortId, [{ studentId: "s201", expectedRev: 1, ops: [grade("ict.ext", 1)] }])).jsonBody.results).toEqual([{ studentId: "s201", ok: false, code: "BAGRUT_NOT_FOUND" }]);
    expect((await save(p, ALIA, cohortId, [{ studentId: "s201", expectedRev: 1, ops: [grade("ict.ext", 1)] }], { scope: "homeroom", classId: "cB" })).status).toBe(404);
    expect((await save(p, ALIA, cohortId, [{ studentId: "s201", expectedRev: 1, ops: [grade("ict.ext", 1)] }], { scope: "layer" })).status).toBe(404);
    expect((await save(p, ALIA, cohortId, [{ studentId: "ghost", expectedRev: 0, ops: [grade("ict.ext", 1)] }])).jsonBody.results[0].code).toBe("BAGRUT_NOT_FOUND");
    // DANA: every capability, no scope.
    for (const scope of [LAYER(cohortId), HOME(cohortId), HOME(cohortId, "cB")]) {
      expect((await call(records, p, DANA, { query: scope })).status).toBe(404);
      expect((await call(records, p, DANA, { query: { ...scope, studentId: "s201" } })).status).toBe(404);
      expect((await save(p, DANA, cohortId, [{ studentId: "s201", expectedRev: 1, ops: [grade("ict.ext", 1)] }], scope)).status).toBe(404);
      expect((await call(history, p, DANA, { query: scope })).status).toBe(404);
    }
    expect(snapshot(p.mem)).toBe(before);
    // The list never carries the identity number; the card does (owner decision 4).
    const list = await call(records, p, CARMEL, { query: LAYER(cohortId) });
    expect((JSON.stringify(list.jsonBody).match(/identityNumber|(?<!\d)000000\d{3}(?!\d)|HASH-CANARY/) || [null])[0]).toBe(null);   // a whole identity number, not six zeros of a timestamp
    expect(list.jsonBody.homerooms.map(h => [h.classId, h.students.map(s => s.userId)])).toEqual([["cA", ["s101", "s102"]], ["cB", ["s201"]]]);
    expect(/HASH-CANARY|passwordHash|ownerId/.test(JSON.stringify((await card(p, CARMEL, cohortId, "s201")).jsonBody))).toBe(false);
    // The coordinator without a second factor in this session.
    p.signIn(CARMEL);
    const signedIn = snapshot(p.mem);   // (the sign-in itself is recorded in the account)
    expect((await call(records, p, CARMEL, { query: LAYER(cohortId) })).jsonBody.code).toBe("BAGRUT_STEP_UP_REQUIRED");
    expect((await save(p, CARMEL, cohortId, [{ studentId: "s201", expectedRev: 1, ops: [grade("ict.ext", 1)] }])).jsonBody.code).toBe("BAGRUT_STEP_UP_REQUIRED");
    expect(snapshot(p.mem)).toBe(signedIn);
  });
  it("deleting a grade is the coordinator's, with a second factor of the last 10 minutes; the attempt stays in the record", async () => {
    await activeRules(p, cohortId);
    await save(p, ALIA, cohortId, [{ studentId: "s101", expectedRev: 0, ops: [grade("ict.ext", 60), grade("ict.alt", 85), { kind: "plan.set", trackId: "ict", subjects: ["ict"], schoolItemsDone: [] }] }]);
    const attemptId = p.mem.getJson(recordName(cohortId, "s101")).grades["ict.ext"][0].attemptId;
    const del = (who, extra = {}) => call(records, p, who, { action: "delete-grade", body: { cohortId, studentId: "s101", expectedRev: 1, questionnaire: "ict.ext", attemptId, ...extra } });
    const before = snapshot(p.mem);
    for (const who of [ALIA, BASIL, DANA]) expect([who, (await del(who, { scope: "homeroom", classId: "cA" })).status]).toEqual([who, 404]);
    p.clock.t += SENSITIVE_WINDOW_MS;
    expect((await del(CARMEL)).jsonBody.code).toBe("BAGRUT_STEP_UP_REQUIRED");
    expect(snapshot(p.mem)).toBe(before);
    await stepUp(p, secret);
    expect((await del(CARMEL, { expectedRev: 0 })).jsonBody.code).toBe("BAGRUT_STALE");
    expect((await del(CARMEL, { attemptId: "at_ghost" })).jsonBody.code).toBe("BAGRUT_ATTEMPT_NOT_FOUND");
    expect((await del(CARMEL)).status).toBe(200);
    const stored = p.mem.getJson(recordName(cohortId, "s101")).grades["ict.ext"][0];
    expect([stored.deleted, stored.exam, stored.deletedBy]).toEqual([true, 60, CARMEL]);
    const c = await card(p, ALIA, cohortId, "s101");
    expect([c.jsonBody.record.grades["ict.ext"], c.jsonBody.results.subjects.ict.state]).toEqual([[], "incomplete"]);   // gone from view, never a zero
    expect((await del(CARMEL, { expectedRev: 2 })).jsonBody.code).toBe("BAGRUT_ATTEMPT_NOT_FOUND");                    // already deleted
  });
  it("the change log: a homeroom teacher sees her class only; reverting is the coordinator's", async () => {
    await activeRules(p, cohortId);
    await save(p, ALIA, cohortId, [{ studentId: "s101", expectedRev: 0, ops: [grade("ict.ext", 60)] }]);
    p.clock.t += 1000;
    await save(p, BASIL, cohortId, [{ studentId: "s201", expectedRev: 0, ops: [grade("ict.ext", 70)] }]);
    const feed = async (who, scope) => (await call(history, p, who, { query: scope })).jsonBody.changes.map(x => x.studentId);
    expect([await feed(CARMEL, LAYER(cohortId)), await feed(ALIA, HOME(cohortId)), await feed(BASIL, HOME(cohortId, "cB"))]).toEqual([["s201", "s101"], ["s101"], ["s201"]]);   // newest first
    expect((await call(history, p, ALIA, { query: HOME(cohortId, "cB") })).status).toBe(404);
    const key = changes(p, cohortId).find(x => x.studentId === "s101").key;
    const before = snapshot(p.mem);
    for (const who of [ALIA, BASIL, DANA]) expect([who, (await call(history, p, who, { action: "revert", body: { cohortId, changeKey: key, scope: "homeroom", classId: "cA" } })).status]).toEqual([who, 404]);
    p.clock.t += SENSITIVE_WINDOW_MS;
    expect((await call(history, p, CARMEL, { action: "revert", body: { cohortId, changeKey: key } })).jsonBody.code).toBe("BAGRUT_STEP_UP_REQUIRED");
    expect(snapshot(p.mem)).toBe(before);
  });
  it("in the enforce mode each action asks its own capability; the homeroom preset cannot delete, revert or change rules", async () => {
    await activeRules(p, cohortId);
    p.mem.setJson(ACCESS_CONTROL_DOC, { schemaVersion: 1, mode: "enforce" });
    const give = (id, presetId) => {
      const { revision } = buildRevision({ accountId: id, presetId, presetVersion: 1, createdBy: "owner:" + OWNER_ID });
      p.mem.setJson("platform/access/revisions/" + revision.revisionId + ".json", revision);
      p.mem.setJson(teacherAccountName(id), { ...p.mem.getJson(teacherAccountName(id)), accessRevisionId: revision.revisionId, accessPreset: { id: presetId, version: 1 } });
    };
    expect((await call(records, p, ALIA, { query: HOME(cohortId) })).jsonBody.code).toBe("CAPABILITY_DENIED");
    give(ALIA, "bagrut-homeroom-teacher"); give(CARMEL, "bagrut-homeroom-teacher");
    expect((await save(p, ALIA, cohortId, [{ studentId: "s101", expectedRev: 0, ops: [grade("ict.ext", 60)] }])).jsonBody.results[0].ok).toBe(true);
    expect((await call(history, p, ALIA, { query: HOME(cohortId) })).status).toBe(200);
    // CARMEL is the coordinator by scope, but holds only the homeroom preset: the capability refuses first.
    for (const [handler, action, body] of [[records, "delete-grade", { cohortId }], [history, "revert", { cohortId }], [rules, "draft-create", { cohortId }], [rules, "publish", { cohortId }], [rules, "activate", { cohortId }], [rules, "sessions-save", { cohortId }], [rules, "draft-save", { cohortId }]]) {
      const r = await call(handler, p, CARMEL, { action, body });
      expect([action, r.status, r.jsonBody.code]).toEqual([action, 403, "CAPABILITY_DENIED"]);
    }
    give(CARMEL, "bagrut-layer-coordinator");
    expect((await call(rules, p, CARMEL, { action: "draft-create", body: { cohortId } })).status).toBe(201);
    // The presets: named capabilities only, no AI capability, every dependency met; the teaching presets still without the module.
    expect(presetProblems()).toEqual([]);
    expect(preset("bagrut-homeroom-teacher", 1).capabilities.filter(c => c.startsWith("bagrut.")).sort()).toEqual(["bagrut.grades.edit", "bagrut.grades.view", "bagrut.history.view"]);
    expect(preset("bagrut-layer-coordinator", 1).capabilities.filter(c => c.startsWith("bagrut.")).sort()).toEqual(["bagrut.grades.delete", "bagrut.grades.edit", "bagrut.grades.view", "bagrut.history.revert", "bagrut.history.view", "bagrut.rules.manage"]);
    for (const id of ["bagrut-homeroom-teacher", "bagrut-layer-coordinator"]) expect([id, preset(id, 1).capabilities.filter(c => /\.ai\.|examBuilder|assignments|messages|learning/.test(c))]).toEqual([id, []]);
    for (const [id, version] of [["full-teaching", 1], ["full-teaching", 2], ["learning-only", 1]]) expect([id, version, preset(id, version).capabilities.filter(c => c.startsWith("bagrut."))]).toEqual([id, version, []]);
  });
});

describe("BGR3 — reverting a change (bagrut-history)", () => {
  const revert = (changeKey, deps) => call(history, p, CARMEL, { action: "revert", body: { cohortId, changeKey }, deps });
  const keyOf = predicate => changes(p, cohortId).find(predicate).key;
  it("a revert is a NEW change that puts back what was replaced; nothing is ever removed from the log", async () => {
    await activeRules(p, cohortId);
    await save(p, ALIA, cohortId, [{ studentId: "s101", expectedRev: 0, ops: [grade("ict.ext", 60), { kind: "estimate.set", estimate: "eligible" }] }]);
    const attemptId = p.mem.getJson(recordName(cohortId, "s101")).grades["ict.ext"][0].attemptId;
    p.clock.t += 1000;
    await save(p, ALIA, cohortId, [{ studentId: "s101", expectedRev: 1, ops: [grade("ict.ext", 16, { attemptId }), { kind: "estimate.set", estimate: "slim" }] }]);   // a typing mistake
    const r = await revert(keyOf(x => x.kind === "grade.set" && x.baseRev === 1));
    expect([r.status, r.jsonBody.rev]).toEqual([200, 3]);
    const record = p.mem.getJson(recordName(cohortId, "s101"));
    expect([record.grades["ict.ext"].map(a => a.exam), record.estimate]).toEqual([[60], "slim"]);   // only that change was reverted
    const log = changes(p, cohortId);
    expect(log.length).toBe(5);
    const made = log.find(x => String(x.source).startsWith("revert:"));
    expect([made.kind, made.before.exam, made.after.exam, made.actor, made.source]).toEqual(["grade.restore", 16, 60, CARMEL, "revert:" + log.find(x => x.kind === "grade.set" && x.baseRev === 1).changeId]);
    expect((await revert(keyOf(x => x.kind === "estimate.set" && x.baseRev === 1))).status).toBe(200);
    expect(p.mem.getJson(recordName(cohortId, "s101")).estimate).toBe("eligible");
    expect(changes(p, cohortId).length).toBe(6);
  });
  it("a value edited after the change is not reverted over (409); a change that never applied cannot be reverted", async () => {
    await activeRules(p, cohortId);
    await save(p, ALIA, cohortId, [{ studentId: "s101", expectedRev: 0, ops: [grade("ict.ext", 60)] }]);
    const attemptId = p.mem.getJson(recordName(cohortId, "s101")).grades["ict.ext"][0].attemptId;
    p.clock.t += 1000;
    await save(p, ALIA, cohortId, [{ studentId: "s101", expectedRev: 1, ops: [grade("ict.ext", 70, { attemptId })] }]);
    p.clock.t += 1000;
    await save(p, ALIA, cohortId, [{ studentId: "s101", expectedRev: 2, ops: [grade("ict.ext", 80, { attemptId })] }]);
    const before = snapshot(p.mem);
    const stale = await revert(keyOf(x => x.baseRev === 1));
    expect([stale.status, stale.jsonBody.code, snapshot(p.mem) === before]).toEqual([409, "BAGRUT_CHANGED_SINCE", true]);
    await save(p, ALIA, cohortId, [{ studentId: "s101", expectedRev: 3, ops: [grade("ict.alt", 50)] }], undefined, { recordAuditEventStrict: async () => { throw new Error("audit down"); } });
    expect((await revert(keyOf(x => x.questionnaire === "ict.alt"))).jsonBody.code).toBe("BAGRUT_CHANGE_NOT_FOUND");
    for (const bad of ["", "nope", "0000000000000-ch_0000000000000000", "../../x"]) expect((await revert(bad)).jsonBody.code).toBe("BAGRUT_CHANGE_NOT_FOUND");
    // A change of a student who is no longer in any class of the scope is not reachable through a revert either.
    await save(p, BASIL, cohortId, [{ studentId: "s201", expectedRev: 0, ops: [grade("ict.ext", 44)] }]);
    p.mem.setJson("platform/users/s201.json", { ...p.mem.getJson("platform/users/s201.json"), archived: true });
    const gone = await revert(keyOf(x => x.studentId === "s201"));
    expect([gone.status, gone.jsonBody.code, p.mem.getJson(recordName(cohortId, "s201")).grades["ict.ext"][0].exam]).toEqual([404, "BAGRUT_CHANGE_NOT_FOUND", 44]);
    // Reverting is recorded before it happens, like any write.
    const key = keyOf(x => x.baseRev === 2);
    const noAudit = await revert(key, { recordAuditEventStrict: async () => { throw new Error("audit down"); } });
    expect([noAudit.status, noAudit.jsonBody.code, p.mem.getJson(recordName(cohortId, "s101")).grades["ict.ext"][0].exam]).toEqual([503, "AUDIT_UNAVAILABLE", 80]);
  });
  it("reverting a first entry removes the attempt; reverting a deletion restores it", async () => {
    await activeRules(p, cohortId);
    await save(p, ALIA, cohortId, [{ studentId: "s101", expectedRev: 0, ops: [grade("ict.ext", 60)] }]);
    expect((await revert(keyOf(x => x.kind === "grade.set"))).status).toBe(200);
    expect(p.mem.getJson(recordName(cohortId, "s101")).grades["ict.ext"]).toEqual([]);
    await save(p, ALIA, cohortId, [{ studentId: "s101", expectedRev: 2, ops: [grade("ict.alt", 85)] }]);
    const attemptId = p.mem.getJson(recordName(cohortId, "s101")).grades["ict.alt"][0].attemptId;
    await call(records, p, CARMEL, { action: "delete-grade", body: { cohortId, studentId: "s101", expectedRev: 3, questionnaire: "ict.alt", attemptId } });
    expect((await revert(keyOf(x => x.kind === "grade.delete"))).status).toBe(200);
    const restored = p.mem.getJson(recordName(cohortId, "s101")).grades["ict.alt"][0];
    expect([restored.exam, restored.deleted]).toEqual([85, undefined]);
  });
});

describe("BGR3 — the module's guards", () => {
  const SRC = join(dirname(fileURLToPath(import.meta.url)), "..", "src");
  const read = name => readFileSync(join(SRC, name), "utf8");
  const code = name => read(name).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
  it("the change log has no delete: nothing in the records library removes or rewrites a change", () => {
    const text = code("lib/bagrut/records.js");
    expect(/deleteBlob|deleteIfExists|\.delete\s*\(/.test(text)).toBe(false);
    expect(text).toMatch(/\(deps\.writeChange \|\| storage\.uploadJsonConditional\)\(container, changeName\(cohortId, d\.key\), d, null\)/);   // create-only
    for (const name of ["lib/bagrut/rulesets.js", "lib/bagrut/scope.js", "functions/bagrut-records.js", "functions/bagrut-history.js", "functions/bagrut-rules.js"]) expect([name, /deleteBlob|deleteIfExists/.test(code(name))]).toEqual([name, false]);
  });
  it("all grade arithmetic is the engine's: no route or library of the module rounds, weighs or compares to a pass mark (hard rule 2)", () => {
    for (const name of ["lib/bagrut/records.js", "lib/bagrut/rulesets.js", "lib/bagrut/scope.js", "functions/bagrut-records.js", "functions/bagrut-history.js", "functions/bagrut-rules.js"]) {
      expect([name, (code(name).match(/Math\.(round|floor|ceil)|toFixed|weightPermille|passMark|\* 0\.\d|\/ 100\b/) || [null])[0]]).toEqual([name, null]);
    }
    expect(read("lib/bagrut/records.js")).toMatch(/require\("\.\.\/shared-finalization\/bagrut\/engine\/index\.js"\)/);
  });
  it("operational logs carry no value: each route logs only its own error event, the error and the action name", () => {
    for (const name of ["functions/bagrut-records.js", "functions/bagrut-history.js", "functions/bagrut-rules.js", "functions/bagrut-scope.js", "functions/bagrut-mfa.js"]) {
      const text = code(name);
      const logs = [...text.matchAll(/obs\?\.log[A-Za-z]+\?\.\(([^;]*)\);/g)].map(m => m[1]);
      expect([name, logs.length > 0, logs.every(args => /^"bagrut\.[a-z]+\.error", e(, \{ action \})?$/.test(args)), /console\./.test(text)]).toEqual([name, true, true, false]);
    }
  });
  it("the module's data lives under its own prefix", () => {
    expect([dataPrefix(cohortId), recordName(cohortId, "s101"), BAGRUT_CHANGES(cohortId)]).toEqual(["platform/bagrut/data/" + cohortId + "/", "platform/bagrut/data/" + cohortId + "/students/s101.json", "platform/bagrut/data/" + cohortId + "/changes/"]);
    expect(() => recordName(cohortId, "../x")).toThrow();
    expect(() => dataPrefix("../x")).toThrow();
  });
});
