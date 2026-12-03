// BGR3 — «بجروتي+»: the test platform of the module's API tests (TEST data only; synthetic names).
//   ALIA   homeroom teacher of class cA          BASIL  homeroom teacher of class cB
//   CARMEL coordinator of the cohort              DANA   a teacher with every capability and NO scope
// The cohort, its homerooms, the coordinator and his second factor are set up through the REAL owner and second-factor routes.
import { createRequire } from "node:module";
import { createMemoryContainer } from "./memory-container.js";
import { recordedManagedToken } from "./managed-session.js";

const cjs = createRequire(import.meta.url);
process.env.BANK_SETUP_KEY = "bagrut-platform-root-secret";
process.env.BUILDER_PASSWORD = "the shared teacher password";
for (const k of ["BUILDER_SESSION_SECRET", "OWNER_SESSION_SECRET", "STUDENT_SESSION_SECRET", "BUILDER_USERS", "BUILDER_USER_CODE", "BUILDER_SESSION_VERSION", "LEGACY_DATA_OWNER"]) delete process.env[k];

const { handler: ownerBagrut } = await import("../../src/functions/owner-bagrut.js");
const { handler: bagrutMfa } = await import("../../src/functions/bagrut-mfa.js");
const { createOwnerToken } = await import("../../src/lib/identity/owner-session.js");
const { BOOTSTRAP_MARKER, ownerAccountName, ownerSessionName } = await import("../../src/lib/identity/owner-store.js");
const { teacherAccountName } = await import("../../src/lib/identity/teacher-accounts.js");
const { newTeacherSessionId } = await import("../../src/lib/identity/teacher-token.js");
const { totpAt, base32Decode } = await import("../../src/lib/identity/totp.js");
const { resetRevisionCache } = cjs("../../src/lib/access/revisions.js");
const { resetOperatorGateCache } = cjs("../../src/lib/identity/operator-gate.js");
const { resetRulesCache } = cjs("../../src/lib/bagrut/rulesets.js");

export const OWNER_ID = "own_0011223344556677";
export const ALIA = "t_00000000000000a1", BASIL = "t_00000000000000b1", CARMEL = "t_00000000000000c1", DANA = "t_00000000000000d1";
export const NAMES = { [ALIA]: "معلّمة تجريبية أ", [BASIL]: "معلّم تجريبي ب", [CARMEL]: "مركّز تجريبي", [DANA]: "معلّمة بلا نطاق" };
export const T0 = Date.UTC(2026, 11, 2, 9, 0, 0);

export function req({ method = "GET", action = "", body = {}, token = "", owner = "", query = null } = {}) {
  const h = { ...(token ? { "x-builder-token": token } : {}), ...(owner ? { "x-owner-token": owner } : {}) };
  const url = new URL("https://x.invalid/api/x" + (query ? "?" + new URLSearchParams(query) : ""));
  return { method, url: url.href, params: { action }, query: url.searchParams, headers: { get: k => h[String(k).toLowerCase()] ?? null }, json: async () => body };
}

/** An owner, four teachers, two homeroom-to-be classes with their students. Nothing of the module yet. */
export function platform(hooks = {}) {
  resetOperatorGateCache(); resetRevisionCache(); resetRulesCache();
  const mem = createMemoryContainer({}, hooks);
  const clock = { t: T0 };
  const deps = { getContainer: () => mem.container, now: () => clock.t };
  mem.setJson(BOOTSTRAP_MARKER, { schemaVersion: 1, accountId: OWNER_ID, completedAtMs: T0 });
  mem.setJson(ownerAccountName(OWNER_ID), { schemaVersion: 1, accountId: OWNER_ID, role: "owner", username: "tadris.owner", displayName: "مالك", status: "active", authVersion: 1, mfa: {}, credential: {} });
  const sid = "c".repeat(32);
  mem.setJson(ownerSessionName(sid), { schemaVersion: 1, sid, accountId: OWNER_ID, authVersion: 1, createdAtMs: T0, expiresAtMs: T0 + 7200e3, stepUpAtMs: T0 });
  const owner = createOwnerToken({ accountId: OWNER_ID, sid, authVersion: 1 }, { nowMs: T0 }).token;
  const session = {}, token = {};
  const signIn = id => { session[id] = newTeacherSessionId(); token[id] = recordedManagedToken(mem, { accountId: id, sid: session[id], authVersion: 1 }, { nowMs: T0 }).token; return token[id]; };
  for (const id of [ALIA, BASIL, CARMEL, DANA]) {
    mem.setJson(teacherAccountName(id), { schemaVersion: 1, accountId: id, role: "teacher", username: "u." + id.slice(-2), displayName: NAMES[id], status: "active", credential: { algo: "scrypt" }, authVersion: 1 });
    signIn(id);
  }
  const student = (userId, classId, ownerId, displayName) => mem.setJson("platform/users/" + userId + ".json", { schemaVersion: 3, role: "student", userId, displayName, classId, ownerId, identityNumber: "000000" + userId.slice(-3), code: "000000" + userId.slice(-3), passwordHash: "HASH-CANARY" });
  mem.setJson("platform/classes/cA.json", { schemaVersion: 1, classId: "cA", name: "يب 01 تجريبي", ownerId: ALIA, studentIds: ["s101", "s102"] });
  mem.setJson("platform/classes/cB.json", { schemaVersion: 1, classId: "cB", name: "يب 02 تجريبي", ownerId: BASIL, studentIds: ["s201"] });
  student("s101", "cA", ALIA, "طالب تجريبي 101");
  student("s102", "cA", ALIA, "طالب تجريبي 102");
  student("s201", "cB", BASIL, "طالب تجريبي 201");
  return { mem, clock, deps, owner, token, session, signIn };
}

export const own = (p, action, body) => ownerBagrut(req({ method: action ? "POST" : "GET", action, body, owner: p.owner }), p.deps);
export const mfa = (p, who, action, body) => bagrutMfa(req({ method: action ? "POST" : "GET", action, body, token: p.token[who] }), p.deps);

/** The cohort with cA and cB as homerooms; CARMEL its coordinator, enrolled, this session stepped up. → { cohortId, secret }. */
export async function cohortWithCoordinator(p) {
  const cohortId = (await own(p, "create", { label: "طبقة خريجي 2027 (تجريبية)", graduationYear: 2027 })).jsonBody.cohort.cohortId;
  for (const classId of ["cA", "cB"]) await own(p, "add-homeroom", { cohortId, classId });
  const enrolmentCode = (await own(p, "add-coordinator", { cohortId, accountId: CARMEL })).jsonBody.enrolmentCode;
  const start = await mfa(p, CARMEL, "enrol-start", { enrolmentCode });
  const secret = base32Decode(start.jsonBody.secret);
  await mfa(p, CARMEL, "enrol-confirm", { code: totpAt(secret, p.clock.t) });
  return { cohortId, secret };
}
/** A fresh second-factor check of CARMEL's current session at the clock's time (advance the clock by a minute or more between two). */
export const stepUp = (p, secret) => mfa(p, CARMEL, "stepup", { code: totpAt(secret, p.clock.t) });
export const snapshot = (mem, skip = []) => JSON.stringify([...mem.store.entries()].filter(([n]) => !skip.some(s => n.startsWith(s))).map(([n, e]) => [n, e.content.toString("base64")]).sort());

// ── BGR4 — a cohort ready for entries: a published, active rule set (the seed with its open facts stated and one track) ───────────
const { handler: bagrutRules } = await import("../../src/functions/bagrut-rules.js");
export async function activateSeedRules(p, cohortId, patch = rules => rules) {
  const call = (action, body) => bagrutRules(req({ method: "POST", action, body: { cohortId, ...body }, token: p.token[CARMEL] }), p.deps);
  const created = (await call("draft-create", {})).jsonBody.ruleSet;
  const stated = patch({ ...created.rules, subjects: created.rules.subjects.map(s => ({ ...s, units: s.units ?? (s.subjectId === "ict" ? 5 : 1) })), tracks: [{ trackId: "ict", labels: { he: "מערכות תקשוב" }, slots: [{ slotId: "major", labels: { he: "מגמה" }, anyOf: ["ict"] }] }] });
  const saved = await call("draft-save", { ruleSetId: created.ruleSetId, expectedRev: created.rev, rules: stated });
  const published = await call("publish", { ruleSetId: created.ruleSetId, expectedRev: saved.jsonBody.ruleSet.rev });
  if (published.status !== 200) throw new Error("activateSeedRules: publish answered " + published.status + " " + JSON.stringify(published.jsonBody));
  const settings = (await bagrutRules(req({ token: p.token[CARMEL], query: { cohortId, scope: "layer" } }), p.deps)).jsonBody.settings;
  const activated = await call("activate", { ruleSetId: created.ruleSetId, expectedRev: settings.rev });
  if (activated.status !== 200) throw new Error("activateSeedRules: activate answered " + activated.status);
  return created.ruleSetId;
}
