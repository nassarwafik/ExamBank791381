// BGR2 — «بجروتي+»: the layer scope BESIDE teacher tenancy, the homeroom class, the owner's set-up route and the coordinator's
// second factor (docs/enterprise-bagrut-bgr-plan.md §4.1–§4.4; refusal plan R1–R14). Real handlers, an in-memory container, TEST data
// only (synthetic names; no identity number is read by this phase at all).
//
// The people of the tests:
//   ALIA   homeroom teacher of class cA (cohort X)          BASIL  homeroom teacher of class cB (cohort X)
//   CARMEL coordinator of cohort X                           DANA   a teacher with every capability and NO scope
//   EMAD   a subject teacher: owns class cE; one of his students is also in cA (a shared class)
import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { recordedManagedToken } from "./fixtures/managed-session.js";

const cjs = createRequire(import.meta.url);
process.env.BANK_SETUP_KEY = "bgr2-scope-root-secret";
process.env.BUILDER_PASSWORD = "the shared teacher password";
for (const k of ["BUILDER_SESSION_SECRET", "OWNER_SESSION_SECRET", "STUDENT_SESSION_SECRET", "BUILDER_USERS", "BUILDER_USER_CODE", "BUILDER_SESSION_VERSION", "LEGACY_DATA_OWNER"]) delete process.env[k];

const { handler: ownerBagrut } = await import("../src/functions/owner-bagrut.js");
const { handler: bagrutScope } = await import("../src/functions/bagrut-scope.js");
const { handler: bagrutMfa } = await import("../src/functions/bagrut-mfa.js");
const { createOwnerToken } = await import("../src/lib/identity/owner-session.js");
const { BOOTSTRAP_MARKER, ownerAccountName, ownerSessionName } = await import("../src/lib/identity/owner-store.js");
const { teacherAccountName } = await import("../src/lib/identity/teacher-accounts.js");
const { newTeacherSessionId } = await import("../src/lib/identity/teacher-token.js");
const { totpAt, base32Decode } = await import("../src/lib/identity/totp.js");
const { OWNER_AUDIT_PREFIX, AUDIT_PREFIX } = await import("../src/lib/audit-log.js");
const { downloadJsonOrNull } = await import("../src/lib/platform-storage.js");
const { ACCESS_CONTROL_DOC } = await import("../src/lib/access/access-mode.js");
const { buildRevision, resetRevisionCache } = cjs("../src/lib/access/revisions.js");
const { preset } = cjs("../src/lib/access/presets.js");
const { TEACHER_CAPABILITIES } = cjs("../src/lib/access/capabilities.js");
const { resetOperatorGateCache } = cjs("../src/lib/identity/operator-gate.js");
const { cohortDocName, homeroomPointerName, COHORT_PREFIX, BAGRUT_PREFIX } = cjs("../src/lib/bagrut/cohorts.js");
const { mfaDocName, MFA_PREFIX, STEP_UP_WINDOW_MS, hasStepUp } = cjs("../src/lib/identity/teacher-mfa.js");
const { bagrutAccountOf, bagrutStudentView, ownsClassroom } = cjs("../src/lib/bagrut/scope.js");

const OWNER_ID = "own_0011223344556677";
const ALIA = "t_00000000000000a1", BASIL = "t_00000000000000b1", CARMEL = "t_00000000000000c1", DANA = "t_00000000000000d1", EMAD = "t_00000000000000e1";
const NAMES = { [ALIA]: "معلّمة تجريبية أ", [BASIL]: "معلّم تجريبي ب", [CARMEL]: "مركّز تجريبي", [DANA]: "معلّمة بلا نطاق", [EMAD]: "معلّم مادة" };
const T0 = Date.UTC(2026, 11, 2, 9, 0, 0);

function req({ method = "GET", action = "", body = {}, token = "", owner = "", query = null } = {}) {
  const h = { ...(token ? { "x-builder-token": token } : {}), ...(owner ? { "x-owner-token": owner } : {}) };
  const url = new URL("https://x.invalid/api/x" + (query ? "?" + new URLSearchParams(query) : ""));
  return { method, url: url.href, params: { action }, query: url.searchParams, headers: { get: k => h[String(k).toLowerCase()] ?? null }, json: async () => body };
}

/** A platform with an owner (fresh and stale step-up), five teachers, three classes and their students. Nothing of the module yet. */
function platform() {
  resetOperatorGateCache(); resetRevisionCache();
  const mem = createMemoryContainer();
  const clock = { t: T0 };
  const deps = { getContainer: () => mem.container, now: () => clock.t };
  mem.setJson(BOOTSTRAP_MARKER, { schemaVersion: 1, accountId: OWNER_ID, completedAtMs: T0 });
  mem.setJson(ownerAccountName(OWNER_ID), { schemaVersion: 1, accountId: OWNER_ID, role: "owner", username: "tadris.owner", displayName: "مالك", status: "active", authVersion: 1, mfa: {}, credential: {} });
  const owner = {};
  for (const [name, ago] of [["fresh", 0], ["stale", 11 * 60 * 1000]]) {
    const sid = (ago ? "d" : "c").repeat(32);
    mem.setJson(ownerSessionName(sid), { schemaVersion: 1, sid, accountId: OWNER_ID, authVersion: 1, createdAtMs: T0, expiresAtMs: T0 + 7200e3, stepUpAtMs: T0 - ago });
    owner[name] = createOwnerToken({ accountId: OWNER_ID, sid, authVersion: 1 }, { nowMs: T0 }).token;
  }
  const session = {}, token = {};
  const signIn = id => { session[id] = newTeacherSessionId(); token[id] = recordedManagedToken(mem, { accountId: id, sid: session[id], authVersion: 1 }, { nowMs: T0 }).token; return token[id]; };
  for (const id of [ALIA, BASIL, CARMEL, DANA, EMAD]) {
    mem.setJson(teacherAccountName(id), { schemaVersion: 1, accountId: id, role: "teacher", username: "u." + id.slice(-2), displayName: NAMES[id], status: "active", credential: { algo: "scrypt" }, authVersion: 1 });
    signIn(id);
  }
  const student = (userId, classId, ownerId, displayName, extra = {}) => mem.setJson("platform/users/" + userId + ".json", { schemaVersion: 3, role: "student", userId, displayName, classId, ownerId, identityNumber: "000000" + userId.slice(-3), code: "000000" + userId.slice(-3), passwordHash: "HASH-CANARY", salt: "SALT-CANARY", ...extra });
  mem.setJson("platform/classes/cA.json", { schemaVersion: 1, classId: "cA", name: "يب 01 تجريبي", ownerId: ALIA, studentIds: ["s101", "s102", "s103", "s301", "s999", "s201"] });
  mem.setJson("platform/classes/cB.json", { schemaVersion: 1, classId: "cB", name: "يب 02 تجريبي", ownerId: BASIL, studentIds: ["s201"] });
  mem.setJson("platform/classes/cE.json", { schemaVersion: 1, classId: "cE", name: "صف مادة", ownerId: EMAD, studentIds: ["s301"] });
  mem.setJson("platform/classes/cOld.json", { schemaVersion: 1, classId: "cOld", name: "صف قديم بلا مالك", studentIds: [] });
  student("s101", "cA", ALIA, "طالب تجريبي 101");
  student("s102", "cA", ALIA, "طالب تجريبي 102");
  student("s103", "cA", ALIA, "طالب تجريبي 103", { archived: true });                                              // archived: not a member
  student("s201", "cB", BASIL, "طالب تجريبي 201");                                                                 // listed in cA's index by mistake
  student("s301", "cE", EMAD, "طالب تجريبي 301", { sharedClasses: [{ classId: "cA", addedAt: "x", addedBy: "owner" }] });   // shared into cA
  return { mem, clock, deps, owner, token, session, signIn };
}
const own = (p, action, body, which = "fresh") => ownerBagrut(req({ method: action ? "POST" : "GET", action, body, owner: p.owner[which] }), p.deps);
const scopeOf = (p, who, query) => bagrutScope(req({ token: typeof who === "string" && who.startsWith("t_") ? p.token[who] : who, query }), p.deps);
const mfa = (p, who, action, body) => bagrutMfa(req({ method: action ? "POST" : "GET", action, body, token: p.token[who] }), p.deps);
const snapshot = (mem, skip = []) => JSON.stringify([...mem.store.entries()].filter(([n]) => !skip.some(s => n.startsWith(s))).map(([n, e]) => [n, e.content.toString("base64")]).sort());

/** Cohort X with cA and cB as homerooms and CARMEL as coordinator, set up through the OWNER'S ROUTE. → { cohortId, enrolmentCode }. */
async function cohortX(p) {
  const created = await own(p, "create", { label: "طبقة خريجي 2027 (تجريبية)", graduationYear: 2027 });
  const cohortId = created.jsonBody.cohort.cohortId;
  for (const classId of ["cA", "cB"]) expect((await own(p, "add-homeroom", { cohortId, classId })).status).toBe(200);
  const added = await own(p, "add-coordinator", { cohortId, accountId: CARMEL });
  return { cohortId, enrolmentCode: added.jsonBody.enrolmentCode };
}
/** CARMEL enrols and this session is stepped up. → the secret (for later codes) and the recovery codes. */
async function enrol(p, enrolmentCode, who = CARMEL) {
  const start = await mfa(p, who, "enrol-start", { enrolmentCode });
  const secret = base32Decode(start.jsonBody.secret);
  const confirm = await mfa(p, who, "enrol-confirm", { code: totpAt(secret, p.clock.t) });
  return { secret, recoveryCodes: confirm.jsonBody.recoveryCodes, start, confirm };
}
const codeAt = (secret, p) => totpAt(secret, p.clock.t);
const names = r => r.jsonBody.homerooms.map(h => [h.classId, h.students.map(s => s.userId)]);

let p;
beforeEach(() => { p = platform(); });

describe("BGR2 — the owner sets up the module (owner-bagrut)", () => {
  it("only an owner session, with a recent step-up for every change; a teacher token is never accepted", async () => {
    expect((await ownerBagrut(req({ token: p.token[CARMEL] }), p.deps)).status).toBe(401);
    expect((await ownerBagrut(req({ method: "POST", action: "create", body: { label: "x", graduationYear: 2027 }, token: p.token[CARMEL] }), p.deps)).status).toBe(401);
    const stale = await own(p, "create", { label: "x", graduationYear: 2027 }, "stale");
    expect([stale.status, stale.jsonBody.code]).toEqual([403, "STEP_UP_REQUIRED"]);
    expect(p.mem.names(BAGRUT_PREFIX)).toEqual([]);
    expect((await own(p, "", {}, "stale")).status).toBe(200);   // reading the set-up needs no step-up
  });
  it("creates a cohort, validates its fields, and records the change BEFORE it happens", async () => {
    expect((await own(p, "create", { label: "  ", graduationYear: 2027 })).jsonBody.code).toBe("BAGRUT_LABEL_INVALID");
    expect((await own(p, "create", { label: "x", graduationYear: "2027" })).jsonBody.code).toBe("BAGRUT_YEAR_INVALID");
    expect((await own(p, "create", { label: "x", graduationYear: 2027, schoolId: "sch_0000000000000000" })).jsonBody.code).toBe("BAGRUT_SCHOOL_INVALID");
    const r = await own(p, "create", { label: "طبقة تجريبية", graduationYear: 2027 });
    expect(r.status).toBe(201);
    const doc = p.mem.getJson(cohortDocName(r.jsonBody.cohort.cohortId));
    expect([doc.label, doc.graduationYear, doc.homerooms, doc.coordinators, doc.status, doc.ruleSetId]).toEqual(["طبقة تجريبية", 2027, [], [], "active", null]);
    expect(p.mem.names(OWNER_AUDIT_PREFIX).map(n => p.mem.getJson(n).action)).toEqual(["owner.bagrut.cohort-created"]);
    // The record cannot be written → 503 and NOTHING changes.
    const before = snapshot(p.mem);
    const failing = await ownerBagrut(req({ method: "POST", action: "create", body: { label: "y", graduationYear: 2028 }, owner: p.owner.fresh }), { ...p.deps, recordOwnerAuditEvent: async () => { throw new Error("audit down"); } });
    expect([failing.status, failing.jsonBody.code, snapshot(p.mem) === before]).toEqual([503, "AUDIT_UNAVAILABLE", true]);
  });
  it("a homeroom is an existing class with a console teacher as its stamped owner; a class is the homeroom of ONE cohort", async () => {
    const { cohortId } = await cohortX(p);
    expect((await own(p, "add-homeroom", { cohortId, classId: "ghost" })).jsonBody.code).toBe("CLASS_NOT_FOUND");
    expect((await own(p, "add-homeroom", { cohortId, classId: "cOld" })).jsonBody.code).toBe("BAGRUT_CLASS_HAS_NO_TEACHER");
    expect((await own(p, "add-homeroom", { cohortId, classId: "../x" })).jsonBody.code).toBe("BAGRUT_CLASS_INVALID");
    const other = (await own(p, "create", { label: "طبقة أخرى", graduationYear: 2028 })).jsonBody.cohort.cohortId;
    const taken = await own(p, "add-homeroom", { cohortId: other, classId: "cA" });
    expect([taken.status, taken.jsonBody.code]).toEqual([409, "BAGRUT_CLASS_IN_ANOTHER_COHORT"]);
    expect(p.mem.getJson(cohortDocName(other)).homerooms).toEqual([]);
    expect(p.mem.getJson(homeroomPointerName("cA"))).toEqual({ schemaVersion: 1, classId: "cA", cohortId });
    // Adding twice changes nothing; removing frees the class for another cohort. No class document ever changes.
    const classBefore = JSON.stringify(p.mem.getJson("platform/classes/cA.json"));
    expect((await own(p, "add-homeroom", { cohortId, classId: "cA" })).status).toBe(200);
    expect(p.mem.getJson(cohortDocName(cohortId)).homerooms.map(h => h.classId)).toEqual(["cA", "cB"]);
    expect((await own(p, "remove-homeroom", { cohortId, classId: "cA" })).status).toBe(200);
    expect([p.mem.getJson(cohortDocName(cohortId)).homerooms.map(h => h.classId), p.mem.has(homeroomPointerName("cA"))]).toEqual([["cB"], false]);
    expect((await own(p, "add-homeroom", { cohortId: other, classId: "cA" })).status).toBe(200);
    expect(JSON.stringify(p.mem.getJson("platform/classes/cA.json"))).toBe(classBefore);
  });
  it("a coordinator is a console teacher account; the enrolment code is shown once and never written to the audit log", async () => {
    const { cohortId, enrolmentCode } = await cohortX(p);
    expect(enrolmentCode).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect((await own(p, "add-coordinator", { cohortId, accountId: "t_legacy" })).jsonBody.code).toBe("BAGRUT_ACCOUNT_INVALID");
    expect((await own(p, "add-coordinator", { cohortId, accountId: "t_00000000000000ff" })).jsonBody.code).toBe("TEACHER_NOT_FOUND");
    const stored = JSON.stringify([...p.mem.store.entries()].map(([n, e]) => [n, e.content.toString("utf8")]));
    expect(stored.includes(enrolmentCode)).toBe(false);
    expect(stored.includes(enrolmentCode.replace(/-/g, ""))).toBe(false);
    const list = (await own(p, "")).jsonBody.cohorts.find(c => c.cohortId === cohortId);
    expect(list.coordinators).toEqual([{ accountId: CARMEL, username: "u.c1", displayName: NAMES[CARMEL], enrolled: false }]);
    expect(list.homerooms.map(h => [h.classId, h.teacherId])).toEqual([["cA", ALIA], ["cB", BASIL]]);
    expect(p.mem.names(OWNER_AUDIT_PREFIX).map(n => p.mem.getJson(n).action).sort()).toEqual(["owner.bagrut.cohort-created", "owner.bagrut.coordinator-added", "owner.bagrut.homeroom-added", "owner.bagrut.homeroom-added"]);
  });
});

describe("BGR2 — the coordinator's second factor (bagrut-mfa)", () => {
  it("nobody enrols without the owner's one-time code; wrong codes are counted and five lock the factor", async () => {
    const { enrolmentCode } = await cohortX(p);
    expect((await mfa(p, CARMEL, "")).jsonBody).toMatchObject({ enrolled: false, enrolmentOpen: true, steppedUp: false });
    expect((await mfa(p, DANA, "enrol-start", { enrolmentCode })).jsonBody.code).toBe("MFA_NOT_AVAILABLE");   // the code is bound to CARMEL's account
    for (let i = 0; i < 4; i++) expect((await mfa(p, CARMEL, "enrol-start", { enrolmentCode: "AAAA-BBBB-CCCC" })).jsonBody.code).toBe("MFA_CODE_REJECTED");
    expect((await mfa(p, CARMEL, "enrol-start", { enrolmentCode: "AAAA-BBBB-CCCC" })).status).toBe(401);
    const locked = await mfa(p, CARMEL, "enrol-start", { enrolmentCode });
    expect([locked.status, locked.jsonBody.code]).toEqual([429, "MFA_LOCKED"]);   // even the right code, while locked
    p.clock.t += 15 * 60 * 1000 + 1;
    expect((await mfa(p, CARMEL, "enrol-start", { enrolmentCode })).status).toBe(200);
  });
  it("the owner's enrolment code expires after 72 hours", async () => {
    const { enrolmentCode } = await cohortX(p);
    p.clock.t += 72 * 60 * 60 * 1000;
    p.signIn(CARMEL);   // (a new session: the first one's 8 hours are long over)
    const late = await bagrutMfa(req({ method: "POST", action: "enrol-start", body: { enrolmentCode }, token: recordedManagedToken(p.mem, { accountId: CARMEL, sid: newTeacherSessionId(), authVersion: 1 }, { nowMs: p.clock.t }).token }), p.deps);
    expect([late.status, late.jsonBody.code]).toEqual([409, "MFA_ENROLMENT_NOT_OPEN"]);
  });
  it("enrolment: a secret to scan, a code confirms it, ten recovery codes once, and this session is stepped up", async () => {
    const { enrolmentCode } = await cohortX(p);
    const { start, confirm, recoveryCodes } = await enrol(p, enrolmentCode);
    expect(start.jsonBody.otpauthUri).toMatch(/^otpauth:\/\/totp\//);
    expect([confirm.status, recoveryCodes.length, confirm.jsonBody.steppedUp, confirm.jsonBody.enrolled]).toEqual([200, 10, true, true]);
    const doc = p.mem.getJson(mfaDocName(CARMEL));
    expect([doc.enrolment, doc.pending, doc.recoveryCodes.length, doc.stepUps.length]).toEqual([null, null, 10, 1]);
    const stored = JSON.stringify(doc);
    expect(recoveryCodes.some(c => stored.includes(c))).toBe(false);          // hashes only
    expect(stored.includes(start.jsonBody.secret)).toBe(false);               // the secret is sealed
    expect((await mfa(p, CARMEL, "enrol-start", { enrolmentCode })).jsonBody.code).toBe("MFA_ALREADY_ENROLLED");
    expect(p.mem.names(AUDIT_PREFIX).map(n => p.mem.getJson(n).action)).toContain("bagrut.mfa.enrolled");
  });
  it("a wrong confirmation code does not enrol; a pending secret expires after 15 minutes", async () => {
    const { enrolmentCode } = await cohortX(p);
    const start = await mfa(p, CARMEL, "enrol-start", { enrolmentCode });
    expect((await mfa(p, CARMEL, "enrol-confirm", { code: "000000" })).jsonBody.code).toBe("MFA_CODE_REJECTED");
    expect(p.mem.getJson(mfaDocName(CARMEL)).totp).toBe(null);
    p.clock.t += 15 * 60 * 1000;
    expect((await mfa(p, CARMEL, "enrol-confirm", { code: totpAt(base32Decode(start.jsonBody.secret), p.clock.t) })).jsonBody.code).toBe("MFA_ENROLMENT_NOT_OPEN");
  });
  it("a step-up belongs to ONE session, lasts 4 hours, and a code is never accepted twice", async () => {
    const { enrolmentCode } = await cohortX(p);
    const { secret } = await enrol(p, enrolmentCode);
    const first = p.token[CARMEL], firstSid = p.session[CARMEL];
    p.signIn(CARMEL);                                                          // a second device: a NEW session of the same account
    expect((await mfa(p, CARMEL, "")).jsonBody.steppedUp).toBe(false);
    expect((await bagrutMfa(req({ token: first }), p.deps)).jsonBody.steppedUp).toBe(true);
    p.clock.t += 60_000;
    const code = codeAt(secret, p);
    expect((await mfa(p, CARMEL, "stepup", { code })).status).toBe(200);
    expect((await mfa(p, CARMEL, "stepup", { code })).jsonBody.code).toBe("MFA_CODE_REJECTED");   // replay
    const doc = p.mem.getJson(mfaDocName(CARMEL));
    expect([hasStepUp(doc, firstSid, p.clock.t), hasStepUp(doc, p.session[CARMEL], p.clock.t), hasStepUp(doc, "f".repeat(32), p.clock.t)]).toEqual([true, true, false]);
    expect(hasStepUp(doc, p.session[CARMEL], p.clock.t + STEP_UP_WINDOW_MS - 1)).toBe(true);
    expect(hasStepUp(doc, p.session[CARMEL], p.clock.t + STEP_UP_WINDOW_MS)).toBe(false);
    expect(hasStepUp(doc, p.session[CARMEL], p.clock.t - 1)).toBe(false);     // never before it happened
    expect(hasStepUp({ ...doc, totp: null }, p.session[CARMEL], p.clock.t)).toBe(false);
    expect(hasStepUp(null, p.session[CARMEL], p.clock.t)).toBe(false);
  });
  it("a recovery code passes once; a rotated root secret never passes; the owner's reset is the recovery path", async () => {
    const { enrolmentCode } = await cohortX(p);
    const { secret, recoveryCodes } = await enrol(p, enrolmentCode);
    p.signIn(CARMEL);
    expect((await mfa(p, CARMEL, "stepup", { recoveryCode: recoveryCodes[0] })).status).toBe(200);
    p.signIn(CARMEL);
    expect((await mfa(p, CARMEL, "stepup", { recoveryCode: recoveryCodes[0] })).jsonBody.code).toBe("MFA_CODE_REJECTED");
    expect((await mfa(p, CARMEL, "")).jsonBody.recoveryCodesLeft).toBe(9);
    p.clock.t += 60_000;
    const rotated = await bagrutMfa(req({ method: "POST", action: "stepup", body: { code: codeAt(secret, p) }, token: p.token[CARMEL] }), { ...p.deps, env: { BANK_SETUP_KEY: "another root secret" } });
    expect([rotated.status, rotated.jsonBody.code]).toEqual([409, "MFA_NOT_AVAILABLE"]);
    const reset = await own(p, "reset-mfa", { accountId: CARMEL });
    expect(reset.jsonBody.enrolmentCode).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect((await mfa(p, CARMEL, "")).jsonBody).toMatchObject({ enrolled: false, enrolmentOpen: true, steppedUp: false, recoveryCodesLeft: 0 });
    expect((await mfa(p, CARMEL, "stepup", { code: codeAt(secret, p) })).jsonBody.code).toBe("MFA_NOT_ENROLLED");
  });
  it("only a console-issued managed account has a factor (R7)", async () => {
    p.mem.setJson(teacherAccountName("t_legacy"), { schemaVersion: 1, accountId: "t_legacy", role: "teacher", username: "legacy", displayName: "مساحة قديمة", status: "active", credential: { algo: "scrypt" }, authVersion: 1 });
    p.signIn("t_legacy");
    const r = await mfa(p, "t_legacy", "");
    expect([r.status, r.jsonBody.code]).toEqual([403, "BAGRUT_ACCOUNT_REQUIRED"]);
    expect([bagrutAccountOf({ am: "managed", sub: CARMEL }), bagrutAccountOf({ am: "multi-user", sub: CARMEL }), bagrutAccountOf({ am: "managed", sub: "t_legacy" }), bagrutAccountOf({ am: "legacy", sub: "x" }), bagrutAccountOf(null)]).toEqual([CARMEL, null, null, null, null]);
  });
});

describe("BGR2 — the scope decision (bagrut-scope), in every access mode", () => {
  it("the homeroom teacher reads her own class: members by their own documents, as a fixed projection", async () => {
    const { cohortId } = await cohortX(p);
    const r = await scopeOf(p, ALIA, { cohortId, scope: "homeroom", classId: "cA" });
    expect([r.status, r.jsonBody.via]).toEqual([200, "homeroom"]);
    // s103 is archived, s201 belongs to another class (a stale index entry), s999 does not exist; s301 is a shared student.
    expect(names(r)).toEqual([["cA", ["s101", "s102", "s301"]]]);
    expect(r.jsonBody.homerooms[0].students[0]).toEqual({ userId: "s101", displayName: "طالب تجريبي 101", classId: "cA" });
    const text = JSON.stringify(r.jsonBody);
    for (const canary of ["HASH-CANARY", "SALT-CANARY", "identityNumber", "passwordHash", "sharedClasses", "ownerId"]) expect([canary, text.includes(canary)]).toEqual([canary, false]);
    expect((text.match(/(?<!\d)000000\d{3}(?!\d)/) || [null])[0]).toBe(null);   // a whole identity number (never a bare run of zeros: ids are random hex)
    expect(Object.keys(bagrutStudentView({ userId: "u", displayName: "n", identityNumber: "000000001", passwordHash: "x" }, "c"))).toEqual(["userId", "displayName", "classId"]);
  });
  it("R1 — a teacher with EVERY capability and no scope gets nothing: 404 everywhere, an empty list, storage untouched", async () => {
    const { cohortId } = await cohortX(p);
    expect([...preset("legacy-full", 1).capabilities].sort()).toEqual([...TEACHER_CAPABILITIES].sort());   // «holding the capability» is not the protection
    const before = snapshot(p.mem);
    for (const query of [{ cohortId, scope: "layer" }, { cohortId, scope: "homeroom", classId: "cA" }, { cohortId, scope: "homeroom", classId: "cB" }, { cohortId, scope: "subject" }, { cohortId }, { cohortId, scope: "homeroom" }]) {
      const r = await scopeOf(p, DANA, query);
      expect([JSON.stringify(query), r.status, r.jsonBody.code]).toEqual([JSON.stringify(query), 404, "BAGRUT_NOT_FOUND"]);
    }
    expect((await scopeOf(p, DANA, null)).jsonBody).toEqual({ ok: true, cohorts: [] });
    expect(snapshot(p.mem)).toBe(before);
    // «Not yours» is indistinguishable from «does not exist».
    const real = await scopeOf(p, DANA, { cohortId, scope: "layer" }), ghost = await scopeOf(p, DANA, { cohortId: "bc_00000000000000ff", scope: "layer" });
    expect(JSON.stringify(real)).toBe(JSON.stringify(ghost));
  });
  it("R2, R3 — a homeroom teacher reads neither another homeroom of her cohort nor the layer", async () => {
    const { cohortId } = await cohortX(p);
    expect((await scopeOf(p, ALIA, { cohortId, scope: "homeroom", classId: "cB" })).status).toBe(404);
    expect((await scopeOf(p, ALIA, { cohortId, scope: "layer" })).status).toBe(404);
    expect((await scopeOf(p, EMAD, { cohortId, scope: "homeroom", classId: "cE" })).status).toBe(404);   // his own class, but not a homeroom
    expect((await scopeOf(p, ALIA, null)).jsonBody.cohorts).toEqual([{ cohortId, label: "طبقة خريجي 2027 (تجريبية)", graduationYear: 2027, layer: null, homerooms: [{ classId: "cA", name: "يب 01 تجريبي" }] }]);
  });
  it("R5 — the coordinator reads the layer only in a session that passed the second factor", async () => {
    const { cohortId, enrolmentCode } = await cohortX(p);
    const notYet = await scopeOf(p, CARMEL, { cohortId, scope: "layer" });
    expect([notYet.status, notYet.jsonBody.code]).toEqual([403, "BAGRUT_STEP_UP_REQUIRED"]);
    expect((await scopeOf(p, CARMEL, null)).jsonBody.cohorts[0].layer).toEqual({ steppedUp: false });
    await enrol(p, enrolmentCode);
    const layer = await scopeOf(p, CARMEL, { cohortId, scope: "layer" });
    expect([layer.status, layer.jsonBody.via, names(layer)]).toEqual([200, "layer", [["cA", ["s101", "s102", "s301"]], ["cB", ["s201"]]]]);
    const other = p.token[CARMEL]; p.signIn(CARMEL);                                    // another session of the same account
    expect((await scopeOf(p, CARMEL, { cohortId, scope: "layer" })).jsonBody.code).toBe("BAGRUT_STEP_UP_REQUIRED");
    p.clock.t += STEP_UP_WINDOW_MS;                                                     // the first session's step-up has expired
    expect((await scopeOf(p, other, { cohortId, scope: "layer" })).jsonBody.code).toBe("BAGRUT_STEP_UP_REQUIRED");
    // The coordinator is not a homeroom teacher: the homeroom scope refuses him, and the step-up never opens it.
    expect((await scopeOf(p, CARMEL, { cohortId, scope: "homeroom", classId: "cA" })).status).toBe(404);
  });
  it("R4 — a coordinator of one cohort reads no other cohort", async () => {
    const { cohortId, enrolmentCode } = await cohortX(p);
    await enrol(p, enrolmentCode);
    const other = (await own(p, "create", { label: "طبقة أخرى", graduationYear: 2028 })).jsonBody.cohort.cohortId;
    p.mem.setJson("platform/classes/cY.json", { schemaVersion: 1, classId: "cY", name: "صف طبقة أخرى", ownerId: DANA, studentIds: [] });
    await own(p, "add-homeroom", { cohortId: other, classId: "cY" });
    expect((await scopeOf(p, CARMEL, { cohortId: other, scope: "layer" })).status).toBe(404);
    expect((await scopeOf(p, CARMEL, { cohortId, scope: "layer" })).status).toBe(200);
    expect((await scopeOf(p, DANA, { cohortId: other, scope: "homeroom", classId: "cY" })).status).toBe(200);
    expect((await scopeOf(p, DANA, { cohortId, scope: "homeroom", classId: "cY" })).status).toBe(404);   // her class, named under the wrong cohort
  });
  it("R6 — in the enforce mode the capability is asked first; with it, the scope still decides", async () => {
    const { cohortId } = await cohortX(p);
    p.mem.setJson(ACCESS_CONTROL_DOC, { schemaVersion: 1, mode: "enforce" });
    const denied = await scopeOf(p, ALIA, { cohortId, scope: "homeroom", classId: "cA" });
    expect([denied.status, denied.jsonBody.code]).toEqual([403, "CAPABILITY_DENIED"]);
    expect((await mfa(p, ALIA, "")).jsonBody.code).toBe("CAPABILITY_DENIED");
    for (const id of [ALIA, DANA]) {
      const { revision } = buildRevision({ accountId: id, presetId: "learning-only", presetVersion: 1, grants: ["bagrut.grades.view"], createdBy: "owner:" + OWNER_ID });
      p.mem.setJson("platform/access/revisions/" + revision.revisionId + ".json", revision);
      p.mem.setJson(teacherAccountName(id), { ...p.mem.getJson(teacherAccountName(id)), accessRevisionId: revision.revisionId, accessPreset: { id: "learning-only", version: 1 } });
    }
    expect((await scopeOf(p, ALIA, { cohortId, scope: "homeroom", classId: "cA" })).status).toBe(200);
    expect((await scopeOf(p, DANA, { cohortId, scope: "homeroom", classId: "cA" })).status).toBe(404);
    // The teaching presets do not carry the module: adding the capability changed no published preset.
    for (const [id, version] of [["full-teaching", 1], ["full-teaching", 2], ["learning-ready-assignments", 1], ["learning-only", 1]]) expect([id, version, preset(id, version).capabilities.filter(c => c.startsWith("bagrut."))]).toEqual([id, version, []]);
  });
  it("R10 — the scope is read on every request: a moved class, a removed coordinator, a removed homeroom, an unenrolled student", async () => {
    const { cohortId, enrolmentCode } = await cohortX(p);
    await enrol(p, enrolmentCode);
    // The class moves to another teacher (the owner's transfer changes the stamped owner): the old teacher loses it, the new one has it.
    p.mem.setJson("platform/classes/cA.json", { ...p.mem.getJson("platform/classes/cA.json"), ownerId: DANA });
    expect((await scopeOf(p, ALIA, { cohortId, scope: "homeroom", classId: "cA" })).status).toBe(404);
    expect((await scopeOf(p, DANA, { cohortId, scope: "homeroom", classId: "cA" })).status).toBe(200);
    // A student leaves the class: gone from the roster on the next read.
    p.mem.setJson("platform/users/s301.json", { ...p.mem.getJson("platform/users/s301.json"), sharedClasses: [] });
    expect(names(await scopeOf(p, DANA, { cohortId, scope: "homeroom", classId: "cA" }))).toEqual([["cA", ["s101", "s102"]]]);
    // The owner removes a homeroom, then the coordinator.
    expect((await own(p, "remove-homeroom", { cohortId, classId: "cB" })).status).toBe(200);
    expect((await scopeOf(p, BASIL, { cohortId, scope: "homeroom", classId: "cB" })).status).toBe(404);
    expect(names(await scopeOf(p, CARMEL, { cohortId, scope: "layer" }))).toEqual([["cA", ["s101", "s102"]]]);
    expect((await own(p, "remove-coordinator", { cohortId, accountId: CARMEL })).status).toBe(200);
    expect((await scopeOf(p, CARMEL, { cohortId, scope: "layer" })).status).toBe(404);
    expect((await scopeOf(p, CARMEL, null)).jsonBody.cohorts).toEqual([]);
  });
  it("a class without a stamped owner, or whose pointer names another cohort, is never a homeroom", async () => {
    const { cohortId, enrolmentCode } = await cohortX(p);
    await enrol(p, enrolmentCode);
    expect([ownsClassroom({ classId: "c", ownerId: ALIA }, "c", ALIA), ownsClassroom({ classId: "c" }, "c", ALIA), ownsClassroom({ classId: "c", ownerId: BASIL }, "c", ALIA), ownsClassroom({ classId: "x", ownerId: ALIA }, "c", ALIA), ownsClassroom(null, "c", ALIA)]).toEqual([true, false, false, false, false]);
    const stripped = { ...p.mem.getJson("platform/classes/cA.json") }; delete stripped.ownerId;
    p.mem.setJson("platform/classes/cA.json", stripped);                               // a pre-tenancy (shared) class document
    expect((await scopeOf(p, ALIA, { cohortId, scope: "homeroom", classId: "cA" })).status).toBe(404);
    p.mem.setJson(homeroomPointerName("cB"), { schemaVersion: 1, classId: "cB", cohortId: "bc_00000000000000ff" });
    expect((await scopeOf(p, BASIL, { cohortId, scope: "homeroom", classId: "cB" })).status).toBe(404);
    expect(names(await scopeOf(p, CARMEL, { cohortId, scope: "layer" }))).toEqual([["cA", ["s101", "s102", "s301"]]]);   // the coordinator's layer drops cB too
  });
  it("R11 — fail closed: an invalid cohort document is «not found», a storage error is a 503, never data", async () => {
    const { cohortId, enrolmentCode } = await cohortX(p);
    await enrol(p, enrolmentCode);
    expect((await scopeOf(p, CARMEL, { cohortId, scope: "layer" })).status).toBe(200);
    const good = p.mem.getJson(cohortDocName(cohortId));
    for (const broken of [{ ...good, schemaVersion: 2 }, { ...good, cohortId: "bc_00000000000000ff" }, { ...good, coordinators: [{ accountId: "t_legacy" }] }, { ...good, homerooms: [{ classId: "../x" }] }, { ...good, status: "closed" }, { ...good, homerooms: "cA" }]) {
      p.mem.setJson(cohortDocName(cohortId), broken);
      expect((await scopeOf(p, ALIA, { cohortId, scope: "homeroom", classId: "cA" })).status).toBe(404);
      expect((await scopeOf(p, ALIA, null)).jsonBody.cohorts).toEqual([]);
      // The coordinator too: a document that is not THIS cohort (another id, another version …) opens no layer, not even an empty one.
      expect([JSON.stringify(broken).slice(0, 60), (await scopeOf(p, CARMEL, { cohortId, scope: "layer" })).status]).toEqual([JSON.stringify(broken).slice(0, 60), 404]);
    }
    p.mem.setJson(cohortDocName(cohortId), good);
    // A read of the module that fails — the cohort, the homeroom pointer, the class, a student, the coordinator's factor — is a 503.
    const failing = prefix => ({ ...p.deps, downloadJsonOrNull: async (container, name) => { if (name.startsWith(prefix)) throw new Error("storage down"); return downloadJsonOrNull(container, name); } });
    for (const prefix of [COHORT_PREFIX, "platform/bagrut/homerooms/", "platform/classes/", "platform/users/"]) {
      const r = await bagrutScope(req({ token: p.token[ALIA], query: { cohortId, scope: "homeroom", classId: "cA" } }), failing(prefix));
      expect([prefix, r.status, r.jsonBody.code, r.jsonBody.homerooms]).toEqual([prefix, 503, "BAGRUT_UNAVAILABLE", undefined]);
    }
    const factorDown = await bagrutScope(req({ token: p.token[CARMEL], query: { cohortId, scope: "layer" } }), failing(MFA_PREFIX));
    expect([factorDown.status, factorDown.jsonBody.code]).toEqual([503, "BAGRUT_UNAVAILABLE"]);
    // The access mode cannot be read: the capability layer answers its own 503 (never data either).
    const noMode = await bagrutScope(req({ token: p.token[ALIA], query: { cohortId, scope: "homeroom", classId: "cA" } }), failing("platform/system/"));
    expect([noMode.status, noMode.jsonBody.code]).toEqual([503, "ACCESS_UNAVAILABLE"]);
    expect((await scopeOf(p, ALIA, { cohortId: "../../x", scope: "homeroom", classId: "cA" })).status).toBe(404);
    expect((await bagrutScope(req({ method: "POST", token: p.token[ALIA], query: { cohortId } }), p.deps)).status).toBe(405);
    expect((await bagrutScope(req({ token: "not-a-token" }), p.deps)).status).toBe(401);
  });
});

describe("BGR2 — R13: the module is reachable only from its own routes, and tenancy does not know it", () => {
  const SRC = join(dirname(fileURLToPath(import.meta.url)), "..", "src");
  const files = [];
  const walk = dir => { for (const e of readdirSync(dir, { withFileTypes: true })) { if (e.isDirectory()) walk(join(dir, e.name)); else if (e.name.endsWith(".js")) files.push(join(dir, e.name)); } };
  walk(SRC);
  const rel = f => relative(SRC, f).split("\\").join("/");
  // BGR6 — the module's routes are its teacher routes (bagrut-*), the owner's (owner-bagrut) and the student's own card (student-bagrut, with its «what if», BGR50, and review requests, BGR57,
  // design record §7, §63): what a student session reaches, held to R8 and R9 by student-bagrut-bgr6 and student-bagrut-what-if-bgr50.
  const MODULE = f => /^lib\/bagrut\//.test(f) || /^functions\/(bagrut-[a-z-]+|owner-bagrut|student-bagrut|student-bagrut-what-if|student-bagrut-review)\.js$/.test(f) || f === "lib/identity/teacher-mfa.js" || /^lib\/shared-finalization\/bagrut\//.test(f);
  it("no file outside the module requires lib/bagrut, the coordinator's factor, or names the module's storage prefixes", () => {
    const offenders = [];
    for (const f of files) {
      const name = rel(f);
      if (MODULE(name)) continue;
      const src = readFileSync(f, "utf8");
      // TV1 — «تطوعي+» shares the teacher's second factor (docs/enterprise-volunteer-tv-plan.md §5.3): ITS files may require
      // teacher-mfa; nothing of lib/bagrut, and nothing outside the two modules.
      const volunteer = /^lib\/volunteer\//.test(name) || /^functions\/(volunteer-[a-z-]+|owner-volunteer|student-volunteer)\.js$/.test(name);
      if (/require\("[^"]*\/bagrut\/[^"]*"\)/.test(src) || (!volunteer && /identity\/teacher-mfa|teacher-mfa"\)/.test(src))) offenders.push(name + ": requires the module");
      if (src.includes("platform/bagrut") || src.includes("accounts/teacher-mfa")) offenders.push(name + ": names the module's storage");
    }
    expect(offenders).toEqual([]);
    expect([BAGRUT_PREFIX, COHORT_PREFIX, MFA_PREFIX]).toEqual(["platform/bagrut/", "platform/bagrut/cohorts/", "platform/accounts/teacher-mfa/"]);
  });
  it("the tenancy authorities do not import the module, and the module does not widen them", () => {
    for (const name of ["lib/teacher-tenancy.js", "lib/class-membership.js", "lib/student-class-access.js", "lib/teacher-session.js", "lib/student-auth.js"]) {
      expect([name, /bagrut|teacher-mfa/i.test(readFileSync(join(SRC, name), "utf8"))]).toEqual([name, false]);
    }
    const scope = readFileSync(join(SRC, "lib/bagrut/scope.js"), "utf8").replace(/\/\/[^\n]*/g, "");
    expect(/teacher-tenancy|canAccessDocument|tenantOf|filterAccessible/.test(scope)).toBe(false);   // a scope of its own, not a wider tenancy
    expect(scope).toMatch(/classroom\.ownerId === account/);
  });
  it("the module's routes reach no AI client and make no outbound request", () => {
    for (const f of files.filter(x => MODULE(rel(x)) && !/shared-finalization/.test(rel(x)))) {
      const src = readFileSync(f, "utf8");
      expect([rel(f), /openai|ai-client|ai-rate-limit|withAiRateLimit|fetch\(|https?:\/\//.test(src.replace(/\/\/[^\n]*/g, ""))]).toEqual([rel(f), false]);
    }
  });
});
