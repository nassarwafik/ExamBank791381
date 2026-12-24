import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { createRequire } from "module";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { recordedManagedToken } from "./fixtures/managed-session.js";

// Tadris+ O4 — «وضع مختبر المدرسة», a per-class teacher toggle (owner decision 2026-12-23, option (a) of B3's O4;
// docs/enterprise-school-lab-mode-o4.md). The server stores the setting on the class document only when it is on (a class without it keeps
// the exact pre-O4 shape), only a boolean is accepted, the teacher's own class only (tenancy), archived classes are read-only, the change
// is audited, and the student learns it with the assignment of that class — and nothing else. Synthetic data only.
const cjs = createRequire(import.meta.url);
process.env.BANK_SETUP_KEY = "o4-lab-mode-root-secret";
process.env.BUILDER_PASSWORD = "the shared teacher password";
for (const k of ["BUILDER_SESSION_SECRET", "OWNER_SESSION_SECRET", "BUILDER_USERS", "BUILDER_USER_CODE", "BUILDER_SESSION_VERSION", "LEGACY_DATA_OWNER"]) delete process.env[k];

const { handler: classrooms } = await import("../src/functions/manage-classrooms.js");
const { handler: assignment } = await import("../src/functions/student-assignment.js");
const { labModeOf, parseLabMode, applyLabMode, labModeField } = cjs("../src/lib/class-lab-mode.js");
const { capabilityFor, ROUTE_CAPABILITIES } = cjs("../src/lib/access/route-capabilities.js");
const { newTeacherSessionId } = cjs("../src/lib/identity/teacher-token.js");
const { teacherAccountName } = cjs("../src/lib/identity/teacher-accounts.js");
const { resetOperatorGateCache } = cjs("../src/lib/identity/operator-gate.js");
const { buildRevision, resetRevisionCache } = cjs("../src/lib/access/revisions.js");
const { ACCESS_CONTROL_DOC } = cjs("../src/lib/access/access-mode.js");
const { resetObservationThrottle } = cjs("../src/lib/access/observations.js");

const CLASS = id => "platform/classes/" + id + ".json";
const cls = (classId, ownerId, over = {}) => ({ schemaVersion: 1, classId, name: "صف " + classId, grade: "12", schoolYear: "2026-2027", active: true, studentIds: [], programCodes: [], ownerId, createdAt: "2026-09-01T00:00:00.000Z", updatedAt: "2026-09-01T00:00:00.000Z", ...over });
const audits = mem => mem.names("platform/audit/").map(n => mem.getJson(n)).filter(a => a.action === "class.setLabMode");
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

function teacherCtx(seed = {}, hooks = {}) {
  const mem = createMemoryContainer(seed, hooks);
  const deps = (sub = "teacher-a") => ({ requireBuilderAuth: () => ({ ok: true, user: { sub, am: "multi-user" } }), container: mem.container });
  const post = (body, sub) => classrooms({ method: "POST", url: "https://x/api/classrooms", json: async () => body }, deps(sub));
  const list = async sub => (await classrooms({ method: "GET", url: "https://x/api/classrooms" }, deps(sub))).jsonBody.classes;
  return { mem, post, list };
}
const seed = () => ({ [CLASS("c1")]: cls("c1", "teacher-a"), [CLASS("c2")]: cls("c2", "teacher-a", { labMode: true }), [CLASS("cX")]: cls("cX", "teacher-b"), [CLASS("cOld")]: cls("cOld", "teacher-a", { status: "archived", active: false }) });
const set = (ctx, classId, labMode, sub) => ctx.post({ action: "setLabMode", classId, labMode }, sub);

describe("O4 — the setting in the pure helpers", () => {
  it("only the exact stored boolean true is on; anything else (absent, a string, a number) reads as off", () => {
    expect(labModeOf({ labMode: true })).toBe(true);
    for (const v of [undefined, null, false, "true", "on", 1, {}, [true]]) expect(labModeOf({ labMode: v }), JSON.stringify(v)).toBe(false);
    expect(labModeOf(null)).toBe(false);
    expect(labModeOf(undefined)).toBe(false);
    expect(labModeOf("labMode")).toBe(false);
  });
  it("client input: a boolean only; anything else — absent included — is refused, never guessed", () => {
    expect(parseLabMode(true)).toEqual({ ok: true, value: true });
    expect(parseLabMode(false)).toEqual({ ok: true, value: false });
    for (const v of [undefined, null, "", "true", "false", 0, 1, [true], { on: true }]) expect(parseLabMode(v).ok, JSON.stringify(v)).toBe(false);
  });
  it("on stores the field, off removes it (the pre-O4 document shape); the response field exists only when on", () => {
    const doc = { classId: "c" };
    applyLabMode(doc, true);
    expect(doc).toEqual({ classId: "c", labMode: true });
    applyLabMode(doc, false);
    expect(doc).toEqual({ classId: "c" });
    expect(has(doc, "labMode")).toBe(false);
    expect(labModeField({ labMode: true })).toEqual({ labMode: true });
    for (const d of [{}, { labMode: false }, { labMode: "true" }, null]) expect(labModeField(d)).toEqual({});
  });
  it("the route declares the class-management capability for the action (no new capability)", () => {
    expect(capabilityFor("manage-classrooms.js", "setlabmode")).toBe("classes.class.manage");
    // Review Fix 1 (R15): declared by its own key, not only reached through the route's "*" fallback (AGENTS §10: every route declares)
    expect(ROUTE_CAPABILITIES["manage-classrooms.js"].setlabmode).toBe("classes.class.manage");
  });
});

describe("O4 — the teacher turns lab mode on and off (setLabMode)", () => {
  it("off → on → off, touching only labMode and updatedAt; the field is removed again; each change is audited", async () => {
    const ctx = teacherCtx(seed());
    const before = ctx.mem.getJson(CLASS("c1"));
    const on = await set(ctx, "c1", true);
    expect(on.status).toBe(200);
    expect(on.jsonBody).toEqual({ ok: true, classId: "c1", labMode: true });
    const mid = ctx.mem.getJson(CLASS("c1"));
    expect(mid.labMode).toBe(true);
    const { labMode: _l, updatedAt: _a, ...rest } = mid;
    const { updatedAt: _u, ...restBefore } = before;
    expect(rest).toEqual(restBefore);
    expect(mid.updatedAt).not.toBe(before.updatedAt);
    const off = await set(ctx, "c1", false);
    expect(off.jsonBody).toEqual({ ok: true, classId: "c1", labMode: false });
    expect(has(ctx.mem.getJson(CLASS("c1")), "labMode")).toBe(false);
    const changes = audits(ctx.mem);
    expect(changes.map(a => a.details)).toEqual([{ from: false, to: true }, { from: true, to: false }]);
    expect(changes.map(a => [a.actor, a.targetType, a.targetId, a.targetLabel])).toEqual([["teacher-a", "class", "c1", "صف c1"], ["teacher-a", "class", "c1", "صف c1"]]);
  });

  it("setting the current value writes and audits nothing (idempotent), in both directions", async () => {
    const ctx = teacherCtx(seed());
    const stored1 = JSON.stringify(ctx.mem.getJson(CLASS("c1"))), stored2 = JSON.stringify(ctx.mem.getJson(CLASS("c2")));
    const r1 = await set(ctx, "c1", false), r2 = await set(ctx, "c2", true);
    expect([r1.status, r2.status]).toEqual([200, 200]);
    expect(r1.jsonBody).toEqual({ ok: true, classId: "c1", labMode: false, unchanged: true });
    expect(r2.jsonBody).toEqual({ ok: true, classId: "c2", labMode: true, unchanged: true });
    expect(JSON.stringify(ctx.mem.getJson(CLASS("c1")))).toBe(stored1);
    expect(JSON.stringify(ctx.mem.getJson(CLASS("c2")))).toBe(stored2);
    expect(audits(ctx.mem)).toEqual([]);
  });

  it("a stored non-boolean value reads as off: «on» turns it into the boolean, «off» removes it", async () => {
    const ctx = teacherCtx({ [CLASS("cs")]: cls("cs", "teacher-a", { labMode: "true" }), [CLASS("cn")]: cls("cn", "teacher-a", { labMode: 1 }) });
    expect((await ctx.list()).every(c => !has(c, "labMode"))).toBe(true);
    expect((await set(ctx, "cs", true)).jsonBody.labMode).toBe(true);
    expect(ctx.mem.getJson(CLASS("cs")).labMode).toBe(true);
    // off on a stored 1 (already off) answers unchanged and leaves the stored value as it is (no migration)
    expect((await set(ctx, "cn", false)).jsonBody.unchanged).toBe(true);
    expect(ctx.mem.getJson(CLASS("cn")).labMode).toBe(1);
  });

  it("a missing or non-boolean value is refused (400 LAB_MODE_INVALID), never defaulted; nothing is written or audited", async () => {
    const ctx = teacherCtx(seed());
    const stored = JSON.stringify(ctx.mem.getJson(CLASS("c2")));
    for (const labMode of [undefined, null, "", "false", "true", 0, 1, [false]]) {
      const r = await set(ctx, "c2", labMode);
      expect(r.status, JSON.stringify(labMode)).toBe(400);
      expect(r.jsonBody.code).toBe("LAB_MODE_INVALID");
    }
    expect(JSON.stringify(ctx.mem.getJson(CLASS("c2")))).toBe(stored);
    expect(audits(ctx.mem)).toEqual([]);
  });

  // Review Fix 1 (R03) — a concurrent writer: the change is retried on the fresh document (nothing of the other write is lost); a storage
  // that keeps conflicting is answered 503 (retry later), with nothing written and nothing audited — never a 500, never a half change.
  it("a concurrent write of the class is kept: the change is retried on the fresh document", async () => {
    let fired = false;
    const ctx = teacherCtx(seed(), { beforeConditionalUpload: (name, api) => {
      if (fired || name !== CLASS("c1")) return;
      fired = true;
      const doc = api.getJson(name); doc.studentIds = ["s-concurrent"]; api.setJson(name, doc);
    } });
    const r = await set(ctx, "c1", true);
    expect(r.status).toBe(200);
    expect(fired).toBe(true);
    const doc = ctx.mem.getJson(CLASS("c1"));
    expect([doc.labMode, doc.studentIds]).toEqual([true, ["s-concurrent"]]);
    expect(audits(ctx.mem).map(a => a.details)).toEqual([{ from: false, to: true }]);
  });

  it("a storage that keeps conflicting is answered 503 (retry later); nothing is written, nothing audited", async () => {
    let n = 0;
    const ctx = teacherCtx(seed(), { beforeConditionalUpload: (name, api) => {
      if (name !== CLASS("c1")) return;
      n++;
      const doc = api.getJson(name); doc.studentIds = ["s-" + n]; api.setJson(name, doc);
    } });
    const r = await set(ctx, "c1", true);
    expect(r.status).toBe(503);
    expect(r.jsonBody.ok).toBe(false);
    expect(typeof r.jsonBody.error).toBe("string");
    expect(n).toBeGreaterThan(1);
    expect(has(ctx.mem.getJson(CLASS("c1")), "labMode")).toBe(false);
    expect(audits(ctx.mem)).toEqual([]);
  });

  it("a missing class id is refused (400); an unsafe one too, before any read", async () => {
    const ctx = teacherCtx(seed());
    expect((await ctx.post({ action: "setLabMode", labMode: true })).status).toBe(400);
    expect((await set(ctx, "../auth/x", true)).status).toBe(400);
  });

  it("another teacher's class is answered like a missing one (404) and is not changed (tenancy)", async () => {
    const ctx = teacherCtx(seed());
    const stored = JSON.stringify(ctx.mem.getJson(CLASS("cX")));
    const r = await set(ctx, "cX", true);
    expect(r.status).toBe(404);
    expect(JSON.stringify(ctx.mem.getJson(CLASS("cX")))).toBe(stored);
    expect((await set(ctx, "nope", true)).status).toBe(404);
    expect(audits(ctx.mem)).toEqual([]);
    // its own teacher may
    expect((await set(ctx, "cX", true, "teacher-b")).jsonBody.labMode).toBe(true);
  });

  it("an archived class is read-only (403), in both directions", async () => {
    const ctx = teacherCtx({ ...seed(), [CLASS("cOn")]: cls("cOn", "teacher-a", { status: "archived", active: false, labMode: true }) });
    expect((await set(ctx, "cOld", true)).status).toBe(403);
    expect((await set(ctx, "cOn", false)).status).toBe(403);
    expect(has(ctx.mem.getJson(CLASS("cOld")), "labMode")).toBe(false);
    expect(ctx.mem.getJson(CLASS("cOn")).labMode).toBe(true);
    expect(audits(ctx.mem)).toEqual([]);
  });

  it("the class list carries `labMode: true` only for a class with it on; every other row is exactly as before (no key)", async () => {
    const ctx = teacherCtx(seed());
    const rows = await ctx.list();
    expect(rows.find(c => c.classId === "c2").labMode).toBe(true);
    for (const id of ["c1", "cOld"]) expect(has(rows.find(c => c.classId === id), "labMode"), id).toBe(false);
    expect(rows.some(c => c.classId === "cX")).toBe(false);
  });
});

describe("O4 — the server decides who may change it (enforce mode, managed teachers)", () => {
  const OWNER_ID = "own_0011223344556677";
  const VIEWER = "t_00000000000000a1", MANAGER = "t_00000000000000a2";
  function enforced() {
    resetOperatorGateCache(); resetRevisionCache(); resetObservationThrottle();
    const mem = createMemoryContainer();
    const tokens = {};
    const account = (id, presetId, presetVersion) => {
      const { revision } = buildRevision({ accountId: id, presetId, presetVersion, createdBy: "owner:" + OWNER_ID });
      mem.setJson("platform/access/revisions/" + revision.revisionId + ".json", revision);
      mem.setJson(teacherAccountName(id), { schemaVersion: 1, accountId: id, role: "teacher", username: "u" + id.slice(-2), displayName: "معلم", status: "active", credential: { algo: "scrypt" }, authVersion: 1, revokedSessions: [], accessRevisionId: revision.revisionId });
      tokens[id] = recordedManagedToken(mem, { accountId: id, sid: newTeacherSessionId(), authVersion: 1 }).token;
      mem.setJson(CLASS("k" + id.slice(-2)), cls("k" + id.slice(-2), id));
    };
    account(VIEWER, "learning-only", 1);      // views classes, may not manage them
    account(MANAGER, "full-teaching", 2);     // manages classes
    mem.setJson(ACCESS_CONTROL_DOC, { schemaVersion: 1, mode: "enforce" });
    const call = (id, body) => classrooms({ method: "POST", url: "https://x.invalid/api/classrooms", params: {}, headers: { get: k => ({ "x-builder-token": tokens[id], authorization: "Bearer " + tokens[id] })[String(k).toLowerCase()] ?? null }, json: async () => body }, { getContainer: () => mem.container });
    return { mem, call };
  }

  it("a teacher who may only view classes is refused 403 CAPABILITY_DENIED on their OWN class; nothing changes, nothing is audited", async () => {
    const ctx = enforced();
    const name = CLASS("ka1"), stored = JSON.stringify(ctx.mem.getJson(name));
    const r = await ctx.call(VIEWER, { action: "setLabMode", classId: "ka1", labMode: true });
    expect(r.status).toBe(403);
    expect(r.jsonBody.code).toBe("CAPABILITY_DENIED");
    expect(r.jsonBody.capability).toBe("classes.class.manage");
    expect(JSON.stringify(ctx.mem.getJson(name))).toBe(stored);
    expect(audits(ctx.mem)).toEqual([]);
  });

  it("a teacher who manages classes changes their own class, and is answered 404 for the other teacher's class", async () => {
    const ctx = enforced();
    const r = await ctx.call(MANAGER, { action: "setLabMode", classId: "ka2", labMode: true });
    expect(r.status).toBe(200);
    expect(ctx.mem.getJson(CLASS("ka2")).labMode).toBe(true);
    const other = await ctx.call(MANAGER, { action: "setLabMode", classId: "ka1", labMode: true });
    expect(other.status).toBe(404);
    expect(has(ctx.mem.getJson(CLASS("ka1")), "labMode")).toBe(false);
  });
});

describe("O4 — the student learns it with the assignment of that class (student-assignment), and only then", () => {
  const BASE = 1_700_000_000_000, iso = ms => new Date(ms).toISOString();
  function deps({ home = {}, shared = null, assignmentClass = "c1", attemptModelVersion = 2, activeAttempt = false } = {}) {
    const s = new Map();
    s.set("platform/users/stu-1.json", { userId: "stu-1", active: true, classId: "c1", displayName: "طالب", code: "S1", ...(shared ? { sharedClasses: [{ classId: "c9" }] } : {}) });
    s.set("platform/classes/c1.json", { classId: "c1", status: "active", ...home });
    if (shared) s.set("platform/classes/c9.json", { classId: "c9", status: "active", ...shared });
    const a = { assignmentId: "asg1", classId: assignmentClass, status: "published", maxAttempts: 1, durationMinutes: 0, title: "واجب", dueAt: iso(BASE + 600 * 60000), questionCount: 1, totalMarks: 10,
      examSnapshot: { title: "امتحان", sections: [{ id: "s1", title: "القسم", gradingPolicy: "all", maxMarks: 10, questions: [{ examQuestionId: "q1", text: "سؤال", presentationType: "shortAnswer", marks: 10, answer: "SECRET" }] }] } };
    if (attemptModelVersion) a.attemptModelVersion = attemptModelVersion;
    s.set("platform/assignments/asg1.json", a);
    if (activeAttempt) s.set("platform/submissions/asg1/stu-1.json", { assignmentId: "asg1", studentId: "stu-1", classId: assignmentClass, attempts: [], activeAttempt: { attemptNumber: 1, startedAt: iso(BASE), endsAt: "", status: "started" } });
    return { requireStudentAuth: () => ({ ok: true, user: { sub: "stu-1" } }), getContainer: () => ({}), downloadJsonOrNull: async (_c, key) => (s.has(key) ? structuredClone(s.get(key)) : null) };
  }
  const open = d => assignment({ method: "GET", params: { assignmentId: "asg1" }, json: async () => ({}) }, d);
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(BASE); });
  afterEach(() => { vi.useRealTimers(); });

  it("before the start, with an active attempt and for a legacy untimed assignment: labMode true when its class has it on", async () => {
    for (const variant of [{}, { activeAttempt: true }, { attemptModelVersion: 0 }]) {
      const r = await open(deps({ home: { labMode: true }, ...variant }));
      expect(r.status, JSON.stringify(variant)).toBe(200);
      expect(r.jsonBody.assignment.labMode, JSON.stringify(variant)).toBe(true);
    }
  });

  it("the assignment's OWN class decides: a shared class with it on → on; the home class on but the assignment of the shared class → off", async () => {
    expect((await open(deps({ shared: { labMode: true }, assignmentClass: "c9" }))).jsonBody.assignment.labMode).toBe(true);
    const r = await open(deps({ home: { labMode: true }, shared: {}, assignmentClass: "c9" }));
    expect(r.status).toBe(200);
    expect(has(r.jsonBody.assignment, "labMode")).toBe(false);
  });

  it("PIN: without lab mode (absent, false, a non-boolean) the payload is byte-identical to the pre-O4 one — no labMode key", async () => {
    for (const variant of [{}, { activeAttempt: true }, { attemptModelVersion: 0 }]) {
      const plain = JSON.stringify((await open(deps({ ...variant }))).jsonBody);
      expect(plain).not.toContain("labMode");
      for (const home of [{ labMode: false }, { labMode: "true" }, { labMode: 1 }]) {
        expect(JSON.stringify((await open(deps({ home, ...variant }))).jsonBody), JSON.stringify([variant, home])).toBe(plain);
      }
      // with it on, the same payload plus exactly one field
      const on = (await open(deps({ home: { labMode: true }, ...variant }))).jsonBody;
      const { labMode, ...withoutIt } = on.assignment;
      expect(labMode).toBe(true);
      expect(JSON.stringify({ ...on, assignment: withoutIt })).toBe(plain);
    }
  });
});
