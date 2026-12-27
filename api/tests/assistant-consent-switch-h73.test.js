import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { recordedManagedToken } from "./fixtures/managed-session.js";
import { instrumentReadCost } from "./helpers/read-cost.js";

// H7-3a (docs/enterprise-assistant-route-h73.md) — the student assistant's class switch, the school's consent and the class access gate.
//   - owner decision H7-ق5: the owner records the school's consent (parents informed), with an owner session, a recent step-up and a
//     strict owner-audit record written BEFORE the change;
//   - owner decision H7-ق1: the class's teacher switches the assistant on for their own class — a paid capability outside every published
//     teaching preset (learning.assistant.use), and refused without the school's consent; every change is audited (strictly, first);
//   - the class access gate the student route runs on every request: the switch and the consent in EVERY access mode (never open in
//     legacy merely because enforcement is off), the capability in enforce; anything unreadable refuses.
// TEST data only (synthetic names and ids), in-memory blob container, no provider, no network.
// FAIL-FIRST (absence): on f4fcd38a none of these modules, actions or the capability exist; see H73-ev/fail-first-h73a-f4fcd38a.txt.

const cjs = createRequire(import.meta.url);
process.env.BANK_SETUP_KEY = "h73a-consent-switch-root-secret";
process.env.BUILDER_PASSWORD = "the shared teacher password";
for (const k of ["BUILDER_SESSION_SECRET", "OWNER_SESSION_SECRET", "BUILDER_USERS", "BUILDER_USER_CODE", "BUILDER_SESSION_VERSION", "LEGACY_DATA_OWNER"]) delete process.env[k];

const { handler: classrooms } = await import("../src/functions/manage-classrooms.js");
const { handler: ownerSchools } = await import("../src/functions/owner-schools.js");
const { createOwnerToken } = cjs("../src/lib/identity/owner-session.js");
const { BOOTSTRAP_MARKER, ownerAccountName, ownerSessionName } = cjs("../src/lib/identity/owner-store.js");
const { teacherAccountName } = cjs("../src/lib/identity/teacher-accounts.js");
const { newTeacherSessionId } = cjs("../src/lib/identity/teacher-token.js");
const { resetOperatorGateCache } = cjs("../src/lib/identity/operator-gate.js");
const { buildRevision, resetRevisionCache } = cjs("../src/lib/access/revisions.js");
const { resetObservationThrottle } = cjs("../src/lib/access/observations.js");
const { ACCESS_CONTROL_DOC } = cjs("../src/lib/access/access-mode.js");
const { capabilityFor, ROUTE_CAPABILITIES } = cjs("../src/lib/access/route-capabilities.js");
const { capability, isPaid, TEACHER_CAPABILITIES } = cjs("../src/lib/access/capabilities.js");
const { PRESETS } = cjs("../src/lib/access/presets.js");
const { OWNER_AUDIT_PREFIX } = cjs("../src/lib/audit-log.js");
const { schoolDocName } = cjs("../src/lib/schools.js");
const consentLib = cjs("../src/lib/assistant/school-consent.js");
const { CONSENT_PREFIX, CONSENT_MISSING_REASONS, consentDocName, readConsentDocument, readSchoolConsent, writeSchoolConsent, classConsentGap } = consentLib;
const { assistantEnabledOf, parseAssistantEnabled, applyAssistantEnabled, assistantEnabledField } = cjs("../src/lib/assistant/class-setting.js");
const { ASSISTANT_CAPABILITY, decideClassAssistantAccess } = cjs("../src/lib/assistant/class-access.js");

const SCHOOL = "sch_00112233445566aa";
const OTHER_SCHOOL = "sch_00112233445566bb";
const OWNER_ID = "own_0011223344556677";
const CLASS = id => "platform/classes/" + id + ".json";
const cls = (classId, ownerId, over = {}) => ({ schemaVersion: 1, classId, name: "صف " + classId, grade: "12", schoolYear: "2026-2027", active: true, studentIds: [], programCodes: [], ownerId, schoolId: SCHOOL, createdAt: "2026-09-01T00:00:00.000Z", updatedAt: "2026-09-01T00:00:00.000Z", ...over });
const schoolDoc = (schoolId = SCHOOL) => ({ schemaVersion: 1, schoolId, name: "مدرسة تجريبية", profilePhoto: null, createdAt: "2026-09-01T00:00:00.000Z", createdBy: "owner:x", updatedAt: "2026-09-01T00:00:00.000Z" });
const consent = (state = "granted", over = {}) => ({ schemaVersion: 1, schoolId: SCHOOL, state, parentsInformed: true, recordedAt: "2026-12-20T09:00:00.000Z", recordedBy: "owner:" + OWNER_ID, ...over });
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const teacherAudits = mem => mem.names("platform/audit/").map(n => mem.getJson(n)).filter(a => a.action === "class.setAssistant");
const ownerAudits = mem => mem.names(OWNER_AUDIT_PREFIX).map(n => mem.getJson(n));
const snapshot = mem => JSON.stringify([...mem.store.entries()].map(([n, e]) => [n, e.content.toString("base64")]).sort());

// ── 1. The registry ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
describe("H7-3a — the paid capability and its declaration", () => {
  it("learning.assistant.use is a known, paid TEACHER capability that needs the course view; the route action declares it by its own key", () => {
    const c = capability(ASSISTANT_CAPABILITY);
    expect(ASSISTANT_CAPABILITY).toBe("learning.assistant.use");
    expect({ ownerOnly: c.ownerOnly, reserved: c.reserved, paid: c.paid, requires: c.requires }).toEqual({ ownerOnly: false, reserved: false, paid: true, requires: ["learning.course.view"] });
    expect(isPaid(ASSISTANT_CAPABILITY)).toBe(true);
    expect(TEACHER_CAPABILITIES).toContain(ASSISTANT_CAPABILITY);
    expect(ROUTE_CAPABILITIES["manage-classrooms.js"].setassistant).toBe(ASSISTANT_CAPABILITY);
    expect(capabilityFor("manage-classrooms.js", "setassistant")).toBe(ASSISTANT_CAPABILITY);
  });
  it("OUTSIDE every published teaching preset (only legacy-full, «every teacher capability» by definition): the owner grants it by name", () => {
    expect(PRESETS.filter(p => p.capabilities.includes(ASSISTANT_CAPABILITY)).map(p => p.id + "@" + p.version)).toEqual(["legacy-full@1"]);
  });
});

// ── 2. The pure helpers ───────────────────────────────────────────────────────────────────────────────────────────────────────────
describe("H7-3a — the class switch and the consent document, read strictly", () => {
  it("only the exact stored boolean true is ON; a client value must be a boolean; OFF removes the field", () => {
    expect(assistantEnabledOf({ assistantEnabled: true })).toBe(true);
    for (const v of [undefined, null, false, "true", 1, {}, [true]]) expect(assistantEnabledOf({ assistantEnabled: v }), JSON.stringify(v)).toBe(false);
    for (const d of [null, undefined, "x", [{ assistantEnabled: true }]]) expect(assistantEnabledOf(d)).toBe(false);
    expect(parseAssistantEnabled(true)).toEqual({ ok: true, value: true });
    expect(parseAssistantEnabled(false)).toEqual({ ok: true, value: false });
    for (const v of [undefined, null, "", "true", 0, 1, [true]]) expect(parseAssistantEnabled(v).ok, JSON.stringify(v)).toBe(false);
    const doc = { classId: "c" };
    applyAssistantEnabled(doc, true);
    expect(doc).toEqual({ classId: "c", assistantEnabled: true });
    applyAssistantEnabled(doc, false);
    expect(has(doc, "assistantEnabled")).toBe(false);
    expect(assistantEnabledField({ assistantEnabled: true })).toEqual({ assistantEnabled: true });
    expect(assistantEnabledField({ assistantEnabled: "true" })).toEqual({});
  });
  it("a consent counts only when exactly granted for that school with the parents informed; anything else is absent or invalid", () => {
    expect(readConsentDocument(consent(), SCHOOL).state).toBe("granted");
    expect(readConsentDocument(consent("withdrawn", { parentsInformed: false }), SCHOOL).state).toBe("withdrawn");
    expect(readConsentDocument(null, SCHOOL).state).toBe("absent");
    for (const bad of [consent("granted", { parentsInformed: false }), consent("granted", { parentsInformed: "yes" }), consent("granted", { schoolId: OTHER_SCHOOL }), consent("granted", { schemaVersion: 2 }), consent("maybe"), [consent()], "granted", 1]) {
      expect(readConsentDocument(bad, SCHOOL).state, JSON.stringify(bad)).toBe("invalid");
    }
    expect(consentDocName(SCHOOL)).toBe(CONSENT_PREFIX + SCHOOL + ".json");
    expect(() => consentDocName("../x")).toThrow();
  });
  it("writing refuses a consent without the parents informed, and a non-boolean decision", async () => {
    const mem = createMemoryContainer();
    await expect(writeSchoolConsent(mem.container, SCHOOL, { granted: true, parentsInformed: false, actor: "owner:x" })).rejects.toThrow();
    await expect(writeSchoolConsent(mem.container, SCHOOL, { granted: "yes", parentsInformed: true, actor: "owner:x" })).rejects.toThrow();
    expect(mem.names(CONSENT_PREFIX)).toEqual([]);
    const doc = await writeSchoolConsent(mem.container, SCHOOL, { granted: true, parentsInformed: true, actor: "owner:x", nowMs: Date.UTC(2026, 11, 26) });
    expect(mem.getJson(consentDocName(SCHOOL))).toEqual(doc);
    expect(Object.keys(doc).sort()).toEqual(["parentsInformed", "recordedAt", "recordedBy", "schemaVersion", "schoolId", "state"]);   // no free text, no name
  });
  it("a class's school is ONLY its stamp, and only while the school exists; a storage error is thrown, never read as a consent", async () => {
    const mem = createMemoryContainer({ [schoolDocName(SCHOOL)]: schoolDoc(), [consentDocName(SCHOOL)]: consent() });
    expect(await classConsentGap(mem.container, cls("c1", "t-a"))).toBeNull();
    expect(await classConsentGap(mem.container, cls("c1", "t-a", { schoolId: undefined }))).toBe("NO_SCHOOL");
    expect(await classConsentGap(mem.container, cls("c1", "t-a", { schoolId: "school-1" }))).toBe("NO_SCHOOL");
    expect(await classConsentGap(mem.container, cls("c1", "t-a", { schoolId: OTHER_SCHOOL }))).toBe("SCHOOL_UNKNOWN");
    const down = async () => { throw new Error("storage down"); };
    await expect(classConsentGap(mem.container, cls("c1", "t-a"), { downloadJsonOrNull: down })).rejects.toThrow();
    await expect(readSchoolConsent(mem.container, SCHOOL, { downloadJsonOrNull: down })).rejects.toThrow();
  });
});

// ── 3. The owner records the school's consent ─────────────────────────────────────────────────────────────────────────────────────
function ownerCtx(seed = {}) {
  resetOperatorGateCache();
  const mem = createMemoryContainer({ [schoolDocName(SCHOOL)]: schoolDoc(), ...seed });
  const now = Date.now();
  mem.setJson(BOOTSTRAP_MARKER, { schemaVersion: 1, accountId: OWNER_ID, completedAtMs: now });
  mem.setJson(ownerAccountName(OWNER_ID), { schemaVersion: 1, accountId: OWNER_ID, role: "owner", username: "tadris.owner", displayName: "مالك", status: "active", authVersion: 1, mfa: {}, credential: {} });
  const headers = {};
  for (const [name, ago] of [["fresh", 0], ["stale", 11 * 60 * 1000]]) {
    const sid = (ago ? "d" : "c").repeat(32);
    mem.setJson(ownerSessionName(sid), { schemaVersion: 1, sid, accountId: OWNER_ID, authVersion: 1, createdAtMs: now, expiresAtMs: now + 7200e3, stepUpAtMs: now - ago });
    headers[name] = { "x-owner-token": createOwnerToken({ accountId: OWNER_ID, sid, authVersion: 1 }, { nowMs: now }).token };
  }
  const req = ({ method = "POST", action = "", body = {}, as = "fresh" } = {}) => {
    const h = as ? headers[as] : {};
    return { method, params: { action }, headers: { get: k => h[String(k).toLowerCase()] ?? null }, json: async () => body };
  };
  const call = (body, opts = {}) => ownerSchools(req({ action: "assistant-consent", body, ...opts }), { getContainer: () => mem.container, ...(opts.deps || {}) });
  const list = () => ownerSchools(req({ method: "GET" }), { getContainer: () => mem.container });
  return { mem, call, list };
}

describe("H7-3a — the owner records the school's consent (owner session, step-up, strict audit first)", () => {
  it("no owner session → 401; a stale step-up → 403 STEP_UP_REQUIRED; nothing is written or recorded in either case", async () => {
    const ctx = ownerCtx();
    const before = snapshot(ctx.mem);
    expect((await ctx.call({ schoolId: SCHOOL, granted: true, parentsInformed: true }, { as: null })).status).toBe(401);
    const stale = await ctx.call({ schoolId: SCHOOL, granted: true, parentsInformed: true }, { as: "stale" });
    expect([stale.status, stale.jsonBody.code]).toEqual([403, "STEP_UP_REQUIRED"]);
    expect(snapshot(ctx.mem)).toBe(before);
  });

  it("granted with the parents informed: stored, answered, and recorded in the owner audit with from / to (no free text)", async () => {
    const ctx = ownerCtx();
    const r = await ctx.call({ schoolId: SCHOOL, granted: true, parentsInformed: true });
    expect(r.status).toBe(200);
    expect(r.jsonBody).toMatchObject({ ok: true, schoolId: SCHOOL, assistantConsent: { state: "granted" } });
    expect(ctx.mem.getJson(consentDocName(SCHOOL))).toMatchObject({ schemaVersion: 1, schoolId: SCHOOL, state: "granted", parentsInformed: true, recordedBy: "owner:" + OWNER_ID });
    const ev = ownerAudits(ctx.mem).filter(e => e.action === "owner.school.assistant-consent");
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ actor: "owner:" + OWNER_ID, targetType: "school", targetId: SCHOOL, details: { from: "absent", to: "granted", parentsInformed: true } });
    const listed = (await ctx.list()).jsonBody.schools.find(s => s.schoolId === SCHOOL);
    expect(listed.assistantConsent).toMatchObject({ state: "granted" });
  });

  it("a consent without the parents informed is refused (400), and so is a decision that is not a boolean; nothing written or recorded", async () => {
    const ctx = ownerCtx();
    const before = snapshot(ctx.mem);
    for (const body of [{ schoolId: SCHOOL, granted: true }, { schoolId: SCHOOL, granted: true, parentsInformed: false }]) {
      const r = await ctx.call(body);
      expect([r.status, r.jsonBody.code], JSON.stringify(body)).toEqual([400, "ASSISTANT_PARENTS_NOT_INFORMED"]);
    }
    for (const body of [{ schoolId: SCHOOL }, { schoolId: SCHOOL, granted: "true", parentsInformed: true }, { schoolId: SCHOOL, granted: true, parentsInformed: "yes" }]) {
      const r = await ctx.call(body);
      expect([r.status, r.jsonBody.code], JSON.stringify(body)).toEqual([400, "ASSISTANT_CONSENT_INVALID"]);
    }
    expect(snapshot(ctx.mem)).toBe(before);
  });

  it("an unknown or invalid school is refused before anything is written", async () => {
    const ctx = ownerCtx();
    expect((await ctx.call({ schoolId: OTHER_SCHOOL, granted: true, parentsInformed: true })).status).toBe(404);
    expect((await ctx.call({ schoolId: "../x", granted: true, parentsInformed: true })).status).toBe(400);
    expect(ctx.mem.names(CONSENT_PREFIX)).toEqual([]);
  });

  it("the audit is written BEFORE the change: when it cannot be written, 503 and the consent is not stored", async () => {
    const ctx = ownerCtx();
    const r = await ctx.call({ schoolId: SCHOOL, granted: true, parentsInformed: true }, { deps: { recordOwnerAuditEvent: async () => { throw new Error("audit down"); } } });
    expect(r.status).toBe(503);
    expect(ctx.mem.names(CONSENT_PREFIX)).toEqual([]);
  });

  it("RF1 I2 — the list carries exactly { state, recordedAt } for a recorded consent: no parentsInformed, recordedBy or any other field", async () => {
    const ctx = ownerCtx({ [consentDocName(SCHOOL)]: consent("granted", { note: "x" }) });
    const listed = (await ctx.list()).jsonBody.schools;
    expect(listed).toHaveLength(1);
    expect(Object.keys(listed[0]).sort()).toEqual(["assistantConsent", "logo", "name", "schoolId", "teachers"]);
    expect(listed[0].assistantConsent).toEqual({ state: "granted", recordedAt: "2026-12-20T09:00:00.000Z" });
    const w = ownerCtx({ [consentDocName(SCHOOL)]: consent("withdrawn", { parentsInformed: false }) });
    expect((await w.list()).jsonBody.schools[0].assistantConsent).toEqual({ state: "withdrawn", recordedAt: "2026-12-20T09:00:00.000Z" });
  });

  it("RF1 I4 — one consent record that does not parse marks only ITS school unreadable; the rest of the list is served (no 503)", async () => {
    const ctx = ownerCtx({ [schoolDocName(OTHER_SCHOOL)]: schoolDoc(OTHER_SCHOOL), [consentDocName(OTHER_SCHOOL)]: consent("granted", { schoolId: OTHER_SCHOOL }) });
    ctx.mem.store.set(consentDocName(SCHOOL), { content: Buffer.from("{ not json"), etag: "x" });
    const r = await ctx.list();
    expect(r.status).toBe(200);
    const by = Object.fromEntries(r.jsonBody.schools.map(s => [s.schoolId, s]));
    // H7-3b N1: a record that does not parse is "damaged" (the operator repairs it), not "invalid" (which the owner re-records)
    expect(by[SCHOOL].assistantConsent).toEqual({ state: "damaged", recordedAt: "" });
    expect(by[OTHER_SCHOOL].assistantConsent).toEqual({ state: "granted", recordedAt: "2026-12-20T09:00:00.000Z" });
    expect(by[SCHOOL].teachers).toBe(0);
    // the governing read stays fail-closed: that school's classes cannot be switched on (409 CONSENT_INVALID is not reached — 503)
    await expect(readSchoolConsent(ctx.mem.container, SCHOOL)).rejects.toThrow();
  });

  it("H7-3b N1 — the owner's action cannot replace a damaged record (503, nothing written or audited): the card's «needs the operator» is true", async () => {
    const ctx = ownerCtx();
    ctx.mem.store.set(consentDocName(SCHOOL), { content: Buffer.from("{ not json"), etag: "x" });
    for (const body of [{ schoolId: SCHOOL, granted: true, parentsInformed: true }, { schoolId: SCHOOL, granted: false }]) {
      const r = await ctx.call(body);
      expect(r.status).toBe(503);
      expect(ctx.mem.store.get(consentDocName(SCHOOL)).content.toString()).toBe("{ not json");
      expect(ownerAudits(ctx.mem)).toEqual([]);
    }
    // a record that parses but is not a valid consent stays "invalid" — and THAT one the owner re-records
    const v = ownerCtx({ [consentDocName(SCHOOL)]: consent("granted", { parentsInformed: false }) });
    expect((await v.list()).jsonBody.schools[0].assistantConsent).toEqual({ state: "invalid", recordedAt: "" });
    expect((await v.call({ schoolId: SCHOOL, granted: true, parentsInformed: true })).status).toBe(200);
    expect((await v.list()).jsonBody.schools[0].assistantConsent.state).toBe("granted");
  });

  it("H7-3b N3 — a failure of the consent LISTING itself (not a download) fails the whole list closed (503), never «absent» for every school", async () => {
    const ctx = ownerCtx({ [consentDocName(SCHOOL)]: consent() });
    const listBlobsFlat = ctx.mem.container.listBlobsFlat.bind(ctx.mem.container);
    ctx.mem.container.listBlobsFlat = opts => {
      if (String((opts && opts.prefix) || "").startsWith(CONSENT_PREFIX)) {
        return { [Symbol.asyncIterator]() { return { next: async () => { throw Object.assign(new Error("listing down"), { statusCode: 500 }); } }; } };
      }
      return listBlobsFlat(opts);
    };
    const r = await ctx.list();
    expect(r.status).toBe(503);
    expect(JSON.stringify(r.jsonBody)).not.toMatch(/absent/);
    await expect(consentLib.listSchoolConsents(ctx.mem.container)).rejects.toThrow("listing down");
    await expect(consentLib.listSchoolConsents(ctx.mem.container, { listBlobNames: async () => { throw new Error("seam down"); } })).rejects.toThrow("seam down");
  });

  it("RF1 I4 — a storage failure (not a damaged record) still fails the whole list closed (503)", async () => {
    const ctx = ownerCtx({ [consentDocName(SCHOOL)]: consent() });
    const getBlobClient = ctx.mem.container.getBlobClient.bind(ctx.mem.container);
    ctx.mem.container.getBlobClient = name => {
      const client = getBlobClient(name);
      if (String(name).startsWith(CONSENT_PREFIX)) client.download = async () => { throw Object.assign(new Error("storage down"), { statusCode: 500 }); };
      return client;
    };
    expect((await ctx.list()).status).toBe(503);
  });

  it("RF1 I5 — the list keys a consent by its FILE: a record whose content names another school is unreadable for its own school, and never shown on the other school's card", async () => {
    const ctx = ownerCtx({ [schoolDocName(OTHER_SCHOOL)]: schoolDoc(OTHER_SCHOOL), [consentDocName(SCHOOL)]: consent("granted", { schoolId: OTHER_SCHOOL }) });
    const by = Object.fromEntries((await ctx.list()).jsonBody.schools.map(s => [s.schoolId, s.assistantConsent]));
    expect(by).toEqual({ [SCHOOL]: { state: "invalid", recordedAt: "" }, [OTHER_SCHOOL]: { state: "absent", recordedAt: "" } });
    const map = await consentLib.listSchoolConsents(ctx.mem.container);
    expect([...map.keys()]).toEqual([SCHOOL]);
    ctx.mem.setJson(CONSENT_PREFIX + "not-a-school.json", consent());
    expect([...(await consentLib.listSchoolConsents(ctx.mem.container)).keys()]).toEqual([SCHOOL]);
  });

  it("withdrawal needs no parents flag; a repeat of the current state writes and records nothing", async () => {
    const ctx = ownerCtx({ [consentDocName(SCHOOL)]: consent() });
    const again = await ctx.call({ schoolId: SCHOOL, granted: true, parentsInformed: true });
    expect(again.jsonBody).toMatchObject({ ok: true, unchanged: true });
    expect(ownerAudits(ctx.mem)).toEqual([]);
    const w = await ctx.call({ schoolId: SCHOOL, granted: false });
    expect(w.jsonBody).toMatchObject({ ok: true, assistantConsent: { state: "withdrawn" } });
    expect(ctx.mem.getJson(consentDocName(SCHOOL)).state).toBe("withdrawn");
    expect(ownerAudits(ctx.mem).filter(e => e.action === "owner.school.assistant-consent").map(e => e.details)).toEqual([{ from: "granted", to: "withdrawn", parentsInformed: false }]);
  });
});

// ── 4. The teacher switches the assistant on and off for a class ──────────────────────────────────────────────────────────────────
function teacherCtx(seed = {}) {
  const mem = createMemoryContainer({ [schoolDocName(SCHOOL)]: schoolDoc(), [CLASS("c1")]: cls("c1", "teacher-a"), [CLASS("c2")]: cls("c2", "teacher-a", { assistantEnabled: true }), [CLASS("cX")]: cls("cX", "teacher-b"), [CLASS("cOld")]: cls("cOld", "teacher-a", { status: "archived", active: false }), ...seed });
  const deps = (sub = "teacher-a", extra = {}) => ({ requireBuilderAuth: () => ({ ok: true, user: { sub, am: "multi-user" } }), container: mem.container, ...extra });
  const set = (classId, enabled, sub, extra, more = {}) => classrooms({ method: "POST", url: "https://x/api/classrooms", json: async () => ({ action: "setAssistant", classId, enabled, ...more }) }, deps(sub, extra));
  const list = async sub => (await classrooms({ method: "GET", url: "https://x/api/classrooms" }, deps(sub))).jsonBody.classes;
  return { mem, set, list };
}

describe("H7-3a — the teacher's class switch (setAssistant)", () => {
  it("without the school's consent the switch cannot be turned ON (409 ASSISTANT_CONSENT_MISSING); the class and the audit are untouched", async () => {
    const ctx = teacherCtx();
    const before = snapshot(ctx.mem);
    const r = await ctx.set("c1", true);
    expect([r.status, r.jsonBody.code, r.jsonBody.reason]).toEqual([409, "ASSISTANT_CONSENT_MISSING", "CONSENT_ABSENT"]);
    expect(r.jsonBody.error).toMatch(/موافقة المدرسة/);
    expect(snapshot(ctx.mem)).toBe(before);
  });

  it("RF1 L2 — the school is the class's STAMP, never the request's: a consenting school named in the body changes nothing (409, no write)", async () => {
    const ctx = teacherCtx({ [schoolDocName(OTHER_SCHOOL)]: schoolDoc(OTHER_SCHOOL), [consentDocName(OTHER_SCHOOL)]: consent("granted", { schoolId: OTHER_SCHOOL }) });
    const before = snapshot(ctx.mem);
    for (const more of [{ schoolId: OTHER_SCHOOL }, { schoolId: OTHER_SCHOOL, school: { schoolId: OTHER_SCHOOL } }, { classroom: { schoolId: OTHER_SCHOOL } }]) {
      const r = await ctx.set("c1", true, "teacher-a", {}, more);
      expect([r.status, r.jsonBody.code, r.jsonBody.reason], JSON.stringify(more)).toEqual([409, "ASSISTANT_CONSENT_MISSING", "CONSENT_ABSENT"]);
    }
    expect(snapshot(ctx.mem)).toBe(before);
  });

  it("every consent gap refuses ON with its reason: no stamped school, a school that does not exist, withdrawn, invalid", async () => {
    const cases = [
      [{ [CLASS("c1")]: cls("c1", "teacher-a", { schoolId: undefined }) }, "NO_SCHOOL"],
      [{ [CLASS("c1")]: cls("c1", "teacher-a", { schoolId: OTHER_SCHOOL }), [consentDocName(OTHER_SCHOOL)]: consent("granted", { schoolId: OTHER_SCHOOL }) }, "SCHOOL_UNKNOWN"],
      [{ [consentDocName(SCHOOL)]: consent("withdrawn") }, "CONSENT_WITHDRAWN"],
      [{ [consentDocName(SCHOOL)]: consent("granted", { parentsInformed: false }) }, "CONSENT_INVALID"]
    ];
    for (const [seed, reason] of cases) {
      const ctx = teacherCtx(seed);
      const r = await ctx.set("c1", true);
      expect([r.status, r.jsonBody.code, r.jsonBody.reason], reason).toEqual([409, "ASSISTANT_CONSENT_MISSING", reason]);
      expect(assistantEnabledOf(ctx.mem.getJson(CLASS("c1")))).toBe(false);
      expect(teacherAudits(ctx.mem)).toEqual([]);
    }
  });

  it("with the consent: ON touches only assistantEnabled and updatedAt, is audited from false to true, and shows in the class list", async () => {
    const ctx = teacherCtx({ [consentDocName(SCHOOL)]: consent() });
    const before = ctx.mem.getJson(CLASS("c1"));
    const r = await ctx.set("c1", true);
    expect([r.status, r.jsonBody]).toEqual([200, { ok: true, classId: "c1", assistantEnabled: true }]);
    const after = ctx.mem.getJson(CLASS("c1"));
    const { assistantEnabled, updatedAt, ...rest } = after;
    const { updatedAt: _u, ...restBefore } = before;
    expect(assistantEnabled).toBe(true);
    expect(rest).toEqual(restBefore);
    expect(updatedAt).not.toBe(before.updatedAt);
    expect(teacherAudits(ctx.mem).map(a => ({ actor: a.actor, targetId: a.targetId, details: a.details }))).toEqual([{ actor: "teacher-a", targetId: "c1", details: { from: false, to: true } }]);
    const rows = await ctx.list("teacher-a");
    expect(rows.find(c => c.classId === "c1").assistantEnabled).toBe(true);
    expect(has(rows.find(c => c.classId === "cOld"), "assistantEnabled")).toBe(false);
  });

  it("OFF never needs a consent, removes the field, and is audited", async () => {
    const ctx = teacherCtx();
    const r = await ctx.set("c2", false);
    expect([r.status, r.jsonBody]).toEqual([200, { ok: true, classId: "c2", assistantEnabled: false }]);
    expect(has(ctx.mem.getJson(CLASS("c2")), "assistantEnabled")).toBe(false);
    expect(teacherAudits(ctx.mem).map(a => a.details)).toEqual([{ from: true, to: false }]);
  });

  it("a consent that cannot be read: 503, nothing written, nothing recorded (never «allowed»)", async () => {
    const ctx = teacherCtx({ [consentDocName(SCHOOL)]: consent() });
    const before = snapshot(ctx.mem);
    const { downloadJsonOrNull } = cjs("../src/lib/platform-storage.js");
    const flaky = async (c, name) => { if (name.startsWith(CONSENT_PREFIX)) throw new Error("storage down"); return downloadJsonOrNull(c, name); };
    const r = await ctx.set("c1", true, "teacher-a", { downloadJsonOrNull: flaky });
    expect([r.status, r.jsonBody.code]).toEqual([503, "ASSISTANT_UNAVAILABLE"]);
    expect(snapshot(ctx.mem)).toBe(before);
  });

  it("the audit is strict and FIRST: when it cannot be written, 503 and the class is not changed (ON and OFF)", async () => {
    const ctx = teacherCtx({ [consentDocName(SCHOOL)]: consent() });
    const before = snapshot(ctx.mem);
    const down = { recordAuditEventStrict: async () => { throw new Error("audit down"); } };
    for (const [classId, enabled] of [["c1", true], ["c2", false]]) {
      const r = await ctx.set(classId, enabled, "teacher-a", down);
      expect([r.status, r.jsonBody.code]).toEqual([503, "AUDIT_UNAVAILABLE"]);
    }
    expect(snapshot(ctx.mem)).toBe(before);
  });

  it("the current value writes and records nothing; a non-boolean is refused (400); an archived class is read-only (403); another teacher's class is not found (404)", async () => {
    const ctx = teacherCtx({ [consentDocName(SCHOOL)]: consent() });
    const before = snapshot(ctx.mem);
    expect((await ctx.set("c2", true)).jsonBody).toEqual({ ok: true, classId: "c2", assistantEnabled: true, unchanged: true });
    expect((await ctx.set("c1", false)).jsonBody).toEqual({ ok: true, classId: "c1", assistantEnabled: false, unchanged: true });
    for (const v of ["true", 1, null, undefined]) {
      const r = await ctx.set("c1", v);
      expect([r.status, r.jsonBody.code], String(v)).toEqual([400, "ASSISTANT_SWITCH_INVALID"]);
    }
    expect((await ctx.set("cOld", true)).status).toBe(403);
    expect((await ctx.set("cX", true)).status).toBe(404);
    expect((await ctx.set("nope", true)).status).toBe(404);
    expect(snapshot(ctx.mem)).toBe(before);
  });
});

describe("H7-3a — who may use the switch: the owner's paid capability (enforce), never a published preset", () => {
  const WITH = "t_00000000000000c1", WITHOUT = "t_00000000000000c2";
  function enforced(mode = "enforce") {
    resetOperatorGateCache(); resetRevisionCache(); resetObservationThrottle();
    const mem = createMemoryContainer({ [schoolDocName(SCHOOL)]: schoolDoc(), [consentDocName(SCHOOL)]: consent() });
    const tokens = {};
    for (const [id, grants] of [[WITH, [ASSISTANT_CAPABILITY]], [WITHOUT, []]]) {
      const { revision } = buildRevision({ accountId: id, presetId: "full-teaching", presetVersion: 2, grants, createdBy: "owner:" + OWNER_ID });
      mem.setJson("platform/access/revisions/" + revision.revisionId + ".json", revision);
      mem.setJson(teacherAccountName(id), { schemaVersion: 1, accountId: id, role: "teacher", username: "u" + id.slice(-2), displayName: "معلم", status: "active", credential: { algo: "scrypt" }, authVersion: 1, revokedSessions: [], accessRevisionId: revision.revisionId });
      tokens[id] = recordedManagedToken(mem, { accountId: id, sid: newTeacherSessionId(), authVersion: 1 }).token;
      mem.setJson(CLASS("k" + id.slice(-2)), cls("k" + id.slice(-2), id));
    }
    mem.setJson(ACCESS_CONTROL_DOC, { schemaVersion: 1, mode });
    const call = (id, body) => classrooms({ method: "POST", url: "https://x.invalid/api/classrooms", params: {}, headers: { get: k => ({ "x-builder-token": tokens[id], authorization: "Bearer " + tokens[id] })[String(k).toLowerCase()] ?? null }, json: async () => body }, { getContainer: () => mem.container });
    return { mem, call };
  }
  it("a full-teaching teacher WITHOUT the owner's grant is refused 403 CAPABILITY_DENIED on their own class; storage untouched", async () => {
    const ctx = enforced();
    const before = snapshot(ctx.mem);
    const r = await ctx.call(WITHOUT, { action: "setAssistant", classId: "kc2", enabled: true });
    expect([r.status, r.jsonBody.code, r.jsonBody.capability]).toEqual([403, "CAPABILITY_DENIED", ASSISTANT_CAPABILITY]);
    expect(snapshot(ctx.mem)).toBe(before);
  });
  it("with the owner's grant: switched on", async () => {
    const ctx = enforced();
    const r = await ctx.call(WITH, { action: "setAssistant", classId: "kc1", enabled: true });
    expect([r.status, r.jsonBody.assistantEnabled]).toEqual([200, true]);
  });
  it("the control — observe never refuses a capability (the 403 is the enforcement); the consent still decides", async () => {
    const ctx = enforced("observe");
    expect((await ctx.call(WITHOUT, { action: "setAssistant", classId: "kc2", enabled: true })).status).toBe(200);
  });
});

// ── 5. The class access gate (every request of the student route) ─────────────────────────────────────────────────────────────────
describe("H7-3a — the class access gate", () => {
  const MANAGED = "t_00000000000000d1", UNGRANTED = "t_00000000000000d2";
  let built;
  beforeEach(() => {
    resetRevisionCache();
    built = {
      [MANAGED]: buildRevision({ accountId: MANAGED, presetId: "full-teaching", presetVersion: 2, grants: [ASSISTANT_CAPABILITY], createdBy: "owner:" + OWNER_ID }).revision,
      [UNGRANTED]: buildRevision({ accountId: UNGRANTED, presetId: "full-teaching", presetVersion: 2, createdBy: "owner:" + OWNER_ID }).revision
    };
  });
  /** A platform with c1 (owner `owner`), its school, its consent and the two managed teachers; `mode` null = no access document. */
  function platform({ mode = null, classDoc = cls("c1", MANAGED, { assistantEnabled: true }), consentDoc = consent(), extra = {} } = {}) {
    const seed = { [schoolDocName(SCHOOL)]: schoolDoc(), ...extra };
    if (classDoc !== null) seed[CLASS("c1")] = classDoc;   // null = no class document
    if (consentDoc) seed[consentDocName(SCHOOL)] = consentDoc;
    if (mode) seed[ACCESS_CONTROL_DOC] = { schemaVersion: 1, mode };
    for (const [id, revision] of Object.entries(built)) {
      seed["platform/access/revisions/" + revision.revisionId + ".json"] = revision;
      seed[teacherAccountName(id)] = { schemaVersion: 1, accountId: id, role: "teacher", username: "u" + id.slice(-2), displayName: "معلم", status: "active", authVersion: 1, accessRevisionId: revision.revisionId };
    }
    return createMemoryContainer(seed);
  }
  const decide = async (mem, deps = {}, classId = "c1") => {
    const rc = instrumentReadCost(mem.container);
    const result = await decideClassAssistantAccess({ container: mem.container, classId }, { env: {}, ...deps });
    expect(rc.ops.uploads, "the gate never writes").toEqual([]);
    expect(rc.ops.deletes).toEqual([]);
    return result;
  };
  const OPEN = { open: true, code: null, reason: "OPEN" };
  const refused = (code, reason) => ({ open: false, code, reason });
  const MODES = [null, "legacy", "observe", "enforce"];

  it("open: the switch on, the consent recorded, the teacher's grant (enforce) — in every access mode", async () => {
    for (const mode of MODES) expect(await decide(platform({ mode })), String(mode)).toEqual(OPEN);
  });

  it("the switch is required in EVERY mode — legacy (and no access document at all) included: never open merely because enforcement is off", async () => {
    for (const mode of MODES) {
      for (const classDoc of [cls("c1", MANAGED), cls("c1", MANAGED, { assistantEnabled: "true" }), cls("c1", MANAGED, { assistantEnabled: 1 })]) {
        expect(await decide(platform({ mode, classDoc })), String(mode)).toEqual(refused("ASSISTANT_DISABLED", "CLASS_NOT_ENABLED"));
      }
    }
  });

  it("the school's consent is required in EVERY mode, each gap with its reason", async () => {
    const gaps = [
      [{ classDoc: cls("c1", MANAGED, { assistantEnabled: true, schoolId: undefined }) }, "NO_SCHOOL"],
      [{ classDoc: cls("c1", MANAGED, { assistantEnabled: true, schoolId: OTHER_SCHOOL }) }, "SCHOOL_UNKNOWN"],
      [{ consentDoc: null }, "CONSENT_ABSENT"],
      [{ consentDoc: consent("withdrawn") }, "CONSENT_WITHDRAWN"],
      [{ consentDoc: consent("granted", { parentsInformed: false }) }, "CONSENT_INVALID"],
      [{ consentDoc: { ...consent(), schoolId: OTHER_SCHOOL } }, "CONSENT_INVALID"]
    ];
    for (const mode of MODES) for (const [spec, reason] of gaps) expect(await decide(platform({ mode, ...spec })), mode + " " + reason).toEqual(refused("ASSISTANT_CONSENT_MISSING", reason));
    expect([...CONSENT_MISSING_REASONS].sort()).toEqual(["CONSENT_ABSENT", "CONSENT_INVALID", "CONSENT_WITHDRAWN", "NO_SCHOOL", "SCHOOL_UNKNOWN"]);
  });

  it("the paid capability: enforce refuses a teacher without the owner's grant (a published preset alone is not enough); legacy and observe do not ask it", async () => {
    const classDoc = cls("c1", UNGRANTED, { assistantEnabled: true });
    expect(await decide(platform({ mode: "enforce", classDoc }))).toEqual(refused("ASSISTANT_DISABLED", "CAPABILITY_OFF"));
    for (const mode of [null, "legacy", "observe"]) expect(await decide(platform({ mode, classDoc })), String(mode)).toEqual(OPEN);
  });

  it("enforce: an identity that predates the console (a BUILDER_USERS owner id, or no stored account) holds legacy-full, as its students' other services", async () => {
    expect(await decide(platform({ mode: "enforce", classDoc: cls("c1", "teacher-a", { assistantEnabled: true }) }))).toEqual(OPEN);
    expect(await decide(platform({ mode: "enforce", classDoc: cls("c1", "t_00000000000000ee", { assistantEnabled: true }) }))).toEqual(OPEN);
  });

  it("enforce: a revision that cannot be trusted, or a teacher account that cannot be read, is ASSISTANT_UNAVAILABLE", async () => {
    const mem = platform({ mode: "enforce" });
    mem.store.delete("platform/access/revisions/" + built[MANAGED].revisionId + ".json");
    expect(await decide(mem)).toEqual(refused("ASSISTANT_UNAVAILABLE", "ACCESS_UNAVAILABLE"));
    const { downloadJsonOrNull } = cjs("../src/lib/platform-storage.js");
    const failAccount = async (c, n) => { if (n === teacherAccountName(MANAGED)) throw new Error("down"); return downloadJsonOrNull(c, n); };
    expect(await decide(platform({ mode: "enforce" }), { downloadJsonOrNull: failAccount })).toEqual(refused("ASSISTANT_UNAVAILABLE", "ACCESS_UNAVAILABLE"));
  });

  it("an access mode that cannot be read refuses (we cannot know enforcement is off) — even with the switch and the consent in place", async () => {
    expect(await decide(platform({ extra: { [ACCESS_CONTROL_DOC]: { schemaVersion: 9, mode: "?" } } }))).toEqual(refused("ASSISTANT_UNAVAILABLE", "ACCESS_UNAVAILABLE"));
  });

  it("the class itself: missing, archived, not a document, another class's document, an unsafe id", async () => {
    expect(await decide(platform({ classDoc: null }))).toEqual(refused("ASSISTANT_DISABLED", "CLASS_MISSING"));
    expect(await decide(platform({ classDoc: cls("c1", MANAGED, { assistantEnabled: true, status: "archived", active: false }) }))).toEqual(refused("ASSISTANT_DISABLED", "CLASS_ARCHIVED"));
    expect(await decide(platform({ classDoc: cls("c9", MANAGED, { assistantEnabled: true }) }))).toEqual(refused("ASSISTANT_UNAVAILABLE", "CLASS_UNREADABLE"));
    const arr = platform();
    arr.store.set(CLASS("c1"), { content: Buffer.from("[1]"), etag: "x" });
    expect(await decide(arr)).toEqual(refused("ASSISTANT_UNAVAILABLE", "CLASS_UNREADABLE"));
    for (const id of ["", "../c1", null, 7, "a/b"]) expect(await decide(platform(), {}, id), String(id)).toEqual(refused("ASSISTANT_UNAVAILABLE", "CLASS_ID_INVALID"));
  });

  it("every storage error refuses: the class, the school, the consent (STORAGE_ERROR) and the mode (ACCESS_UNAVAILABLE)", async () => {
    const { downloadJsonOrNull } = cjs("../src/lib/platform-storage.js");
    const failing = prefix => async (c, n) => { if (n.startsWith(prefix)) throw new Error("down"); return downloadJsonOrNull(c, n); };
    expect(await decide(platform(), { downloadJsonOrNull: failing("platform/classes/") })).toEqual(refused("ASSISTANT_UNAVAILABLE", "STORAGE_ERROR"));
    expect(await decide(platform(), { downloadJsonOrNull: failing("platform/schools/") })).toEqual(refused("ASSISTANT_UNAVAILABLE", "STORAGE_ERROR"));
    expect(await decide(platform(), { downloadJsonOrNull: failing(CONSENT_PREFIX) })).toEqual(refused("ASSISTANT_UNAVAILABLE", "STORAGE_ERROR"));
    expect(await decide(platform(), { downloadJsonOrNull: failing(ACCESS_CONTROL_DOC) })).toEqual(refused("ASSISTANT_UNAVAILABLE", "ACCESS_UNAVAILABLE"));
  });

  it("the order: the switch is checked before the capability, and the capability before the consent", async () => {
    const mem = platform({ mode: "enforce", classDoc: cls("c1", UNGRANTED), consentDoc: null });
    expect(await decide(mem)).toEqual(refused("ASSISTANT_DISABLED", "CLASS_NOT_ENABLED"));
    expect(await decide(platform({ mode: "enforce", classDoc: cls("c1", UNGRANTED, { assistantEnabled: true }), consentDoc: null }))).toEqual(refused("ASSISTANT_DISABLED", "CAPABILITY_OFF"));
  });

  it("the result is one frozen object with three keys and no id, name or title", async () => {
    for (const r of [await decide(platform()), await decide(platform({ consentDoc: null })), await decide(platform({ classDoc: cls("c1", MANAGED) }))]) {
      expect(Object.isFrozen(r)).toBe(true);
      expect(Object.keys(r).sort()).toEqual(["code", "open", "reason"]);
      for (const s of ["c1", SCHOOL, MANAGED, "صف", "مدرسة"]) expect(JSON.stringify(r)).not.toContain(s);
    }
  });
});
