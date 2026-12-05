// TV — «تطوعي+»: the test platform of the module's API tests (TEST data only; synthetic names and numbers).
//   OFFI   the center's volunteer officer (enrolled in the second factor through the REAL route)
//   ALIA   homeroom teacher of class cA (grade 10)          BASIL  homeroom teacher of class cB (grade 11)
//   EMAD   a teacher with no class: supervisor of a group project      DANA   a teacher with every capability and NO scope
//   Students: s101, s102 in cA; s201 in cB; s301 in cX (a class of EMAD's that is in NO center); s401 in cOther (another school's center)
// The center, its classes and its officer are set up through the REAL owner route; places, policy and forms through the REAL teacher routes.
import { createRequire } from "node:module";
import { createMemoryContainer } from "./memory-container.js";
import { recordedManagedToken } from "./managed-session.js";

const cjs = createRequire(import.meta.url);
process.env.BANK_SETUP_KEY = "volunteer-platform-root-secret";
process.env.BUILDER_PASSWORD = "the shared teacher password";
for (const k of ["BUILDER_SESSION_SECRET", "OWNER_SESSION_SECRET", "STUDENT_SESSION_SECRET", "BUILDER_USERS", "BUILDER_USER_CODE", "BUILDER_SESSION_VERSION", "LEGACY_DATA_OWNER"]) delete process.env[k];

const { handler: ownerVolunteer } = await import("../../src/functions/owner-volunteer.js");
const { handler: volunteerMfa } = await import("../../src/functions/volunteer-mfa.js");
const { handler: volunteerPlaces } = await import("../../src/functions/volunteer-places.js");
const { handler: volunteerPolicy } = await import("../../src/functions/volunteer-policy.js");
const { handler: studentVolunteer } = await import("../../src/functions/student-volunteer.js");
const { createOwnerToken } = await import("../../src/lib/identity/owner-session.js");
const { BOOTSTRAP_MARKER, ownerAccountName, ownerSessionName } = await import("../../src/lib/identity/owner-store.js");
const { teacherAccountName } = await import("../../src/lib/identity/teacher-accounts.js");
const { newTeacherSessionId } = await import("../../src/lib/identity/teacher-token.js");
const { totpAt, base32Decode } = await import("../../src/lib/identity/totp.js");
const { resetRevisionCache } = cjs("../../src/lib/access/revisions.js");
const { resetOperatorGateCache } = cjs("../../src/lib/identity/operator-gate.js");
const { createStudentToken } = cjs("../../src/lib/student-auth.js");

export const OWNER_ID = "own_0011223344556677";
export const OFFI = "t_00000000000000f1", ALIA = "t_00000000000000a1", BASIL = "t_00000000000000b1", EMAD = "t_00000000000000e1", DANA = "t_00000000000000d1";
export const NAMES = { [OFFI]: "مسؤول تطوع تجريبي", [ALIA]: "مربّية تجريبية أ", [BASIL]: "مربٍّ تجريبي ب", [EMAD]: "مشرف مشروع تجريبي", [DANA]: "معلّمة بلا نطاق" };
export const SCHOOL = "sch_00112233445566aa", OTHER_SCHOOL = "sch_00112233445566bb";
export const T0 = Date.UTC(2026, 11, 2, 9, 0, 0);       // 2026-12-02 11:00 school time
export const YEAR = { label: "2026-2027", startsOn: "2026-09-01", endsOn: "2027-06-30" };

export function req({ method = "GET", action = "", body = {}, token = "", owner = "", student = "", query = null } = {}) {
  const h = { ...(token ? { "x-builder-token": token } : {}), ...(owner ? { "x-owner-token": owner } : {}), ...(student ? { "x-student-token": student } : {}) };
  const url = new URL("https://x.invalid/api/x" + (query ? "?" + new URLSearchParams(query) : ""));
  return { method, url: url.href, params: { action }, query: url.searchParams, headers: { get: k => h[String(k).toLowerCase()] ?? null }, json: async () => body };
}

/** An owner (fresh and stale step-up), five teachers, two schools, four classes and their students. Nothing of the module yet. */
export function platform(hooks = {}) {
  resetOperatorGateCache(); resetRevisionCache();
  const mem = createMemoryContainer({}, hooks);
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
  mem.setJson("platform/schools/" + SCHOOL + ".json", { schemaVersion: 1, schoolId: SCHOOL, name: "مدرسة تجريبية" });
  mem.setJson("platform/schools/" + OTHER_SCHOOL + ".json", { schemaVersion: 1, schoolId: OTHER_SCHOOL, name: "مدرسة تجريبية أخرى" });
  const session = {}, token = {};
  const signIn = id => { session[id] = newTeacherSessionId(); token[id] = recordedManagedToken(mem, { accountId: id, sid: session[id], authVersion: 1 }, { nowMs: clock.t }).token; return token[id]; };
  for (const id of [OFFI, ALIA, BASIL, EMAD, DANA]) {
    mem.setJson(teacherAccountName(id), { schemaVersion: 1, accountId: id, role: "teacher", username: "u." + id.slice(-2), displayName: NAMES[id], status: "active", credential: { algo: "scrypt" }, authVersion: 1, schoolId: SCHOOL });
    signIn(id);
  }
  const student = (userId, classId, ownerId, displayName, extra = {}) => mem.setJson("platform/users/" + userId + ".json", { schemaVersion: 3, role: "student", userId, displayName, classId, ownerId, active: true, identityNumber: "0" + "12345" + userId.slice(-3), code: "000000" + userId.slice(-3), passwordHash: "HASH-CANARY", ...extra });
  mem.setJson("platform/classes/cA.json", { schemaVersion: 1, classId: "cA", name: "عاشر 1 تجريبي", ownerId: ALIA, studentIds: ["s101", "s102", "s201"] });
  mem.setJson("platform/classes/cB.json", { schemaVersion: 1, classId: "cB", name: "حادي عشر 1 تجريبي", ownerId: BASIL, studentIds: ["s201"] });
  mem.setJson("platform/classes/cX.json", { schemaVersion: 1, classId: "cX", name: "صف خارج المركز", ownerId: EMAD, studentIds: ["s301"] });
  mem.setJson("platform/classes/cOld.json", { schemaVersion: 1, classId: "cOld", name: "صف بلا معلّم", studentIds: [] });
  student("s101", "cA", ALIA, "طالبة تجريبية 101");
  student("s102", "cA", ALIA, "طالب تجريبي 102");
  student("s201", "cB", BASIL, "طالب تجريبي 201");                     // listed in cA's index by mistake: not a member of cA
  student("s301", "cX", EMAD, "طالب تجريبي 301", { sharedClasses: [{ classId: "cA", addedAt: "x", addedBy: "owner" }] });   // shared INTO cA, home elsewhere
  return { mem, clock, deps, owner, token, session, signIn };
}

export const own = (p, action, body, which = "fresh") => ownerVolunteer(req({ method: action ? "POST" : "GET", action, body, owner: p.owner[which] }), p.deps);
export const mfa = (p, who, action, body) => volunteerMfa(req({ method: action ? "POST" : "GET", action, body, token: p.token[who] }), p.deps);
/** A teacher's call of a route handler: GET with a query, or POST of an action with a body. */
export const call = (handler, p, who, { action = "", body = null, query = null } = {}) => handler(req({ method: body ? "POST" : "GET", action, body: body || {}, query, token: p.token[who] || who }), p.deps);
export const studentToken = (p, studentId) => { const u = p.mem.getJson("platform/users/" + studentId + ".json"); return createStudentToken({ userId: studentId, authVersion: u.authVersion, code: u.code, displayName: u.displayName, classId: u.classId }); };
/** The student's own call: GET, or POST of an action. */
export const asStudent = (p, studentId, action = "", body = null) => studentVolunteer(req({ method: body ? "POST" : "GET", action, body: body || {}, student: studentToken(p, studentId) }), p.deps);
export const snapshot = (mem, skip = []) => JSON.stringify([...mem.store.entries()].filter(([n]) => !skip.some(s => n.startsWith(s))).map(([n, e]) => [n, e.content.toString("base64")]).sort());

/** The school's center with cA (grade 10) and cB (grade 11), OFFI its officer, enrolled; this session stepped up. → { centerId, secret }. */
export async function centerWithOfficer(p) {
  const created = await own(p, "create", { schoolId: SCHOOL, label: "مركز التطوع التجريبي", year: YEAR });
  if (created.status !== 201) throw new Error("centerWithOfficer: create answered " + created.status + " " + JSON.stringify(created.jsonBody));
  const centerId = created.jsonBody.center.centerId;
  const added = await own(p, "add-classes", { centerId, classes: [{ classId: "cA", gradeLevel: 10 }, { classId: "cB", gradeLevel: 11 }] });
  if (added.status !== 200 || added.jsonBody.added.length !== 2) throw new Error("centerWithOfficer: add-classes " + JSON.stringify(added.jsonBody));
  const enrolmentCode = (await own(p, "add-officer", { centerId, accountId: OFFI })).jsonBody.enrolmentCode;
  const start = await mfa(p, OFFI, "enrol-start", { enrolmentCode });
  const secret = base32Decode(start.jsonBody.secret);
  const confirm = await mfa(p, OFFI, "enrol-confirm", { code: totpAt(secret, p.clock.t) });
  if (confirm.status !== 200) throw new Error("centerWithOfficer: enrol-confirm " + confirm.status + " " + JSON.stringify(confirm.jsonBody));
  return { centerId, secret };
}
/** A fresh second-factor check of OFFI's current session at the clock's time (advance the clock by a minute or more between two). */
export const stepUp = (p, secret) => mfa(p, OFFI, "stepup", { code: totpAt(secret, p.clock.t) });

const places = (p, action, body) => call(volunteerPlaces, p, OFFI, { action, body });
/** An approved place of a new organization, its code issued. → { placeId, code }. */
export async function approvedPlace(p, centerId, extra = {}) {
  const orgId = (await places(p, "save-org", { centerId, name: "جمعية تجريبية", category: "community" })).jsonBody.orgId;
  const placeId = (await places(p, "save-place", { centerId, orgId, name: "مكان تجريبي", capacity: 5, minGrade: 10, supervisorName: "مشرفة المكان", supervisorPhone: "0501234567", ...extra })).jsonBody.placeId;
  for (const to of ["UnderReview", "Approved"]) {
    const r = await places(p, "place-step", { centerId, placeId, to });
    if (r.status !== 200) throw new Error("approvedPlace: " + to + " " + JSON.stringify(r.jsonBody));
  }
  const code = (await places(p, "issue-code", { centerId, placeId })).jsonBody.code;
  return { placeId, code, orgId };
}
/** The template policy and every form, published by the officer (a fresh second factor). */
export async function publishTemplates(p, centerId, targets = ["policy", "supervisor", "project", "reflection", "reflectionEval"]) {
  for (const target of targets) {
    const created = await call(volunteerPolicy, p, OFFI, { action: "draft-create", body: { centerId, target, from: "template" } });
    if (created.status !== 200) throw new Error("publishTemplates: draft-create " + target + " " + JSON.stringify(created.jsonBody));
    const published = await call(volunteerPolicy, p, OFFI, { action: "publish", body: { centerId, target, rev: created.jsonBody.draft.rev } });
    if (published.status !== 200) throw new Error("publishTemplates: publish " + target + " " + JSON.stringify(published.jsonBody));
  }
}
