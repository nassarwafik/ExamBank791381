import { describe, it, expect } from "vitest";
import { createRequire } from "module";
import { createMemoryContainer } from "./fixtures/memory-container.js";

// Tadris+ TU1 — the class type «صف عادي» / «تعليم فردي» (docs/enterprise-individual-tutoring-tu-plan.md §3.1, owner decision
// 2026-11-28): chosen when the class is created, changeable later in both directions, never deleting anything. A regular class
// keeps the exact pre-TU1 document shape (no classType field); an unknown value is refused, never guessed.
const cjs = createRequire(import.meta.url);
process.env.BANK_SETUP_KEY = "tu1-class-type-root-secret";
process.env.BUILDER_PASSWORD = "the shared teacher password";
for (const k of ["BUILDER_SESSION_SECRET", "OWNER_SESSION_SECRET", "BUILDER_USERS", "BUILDER_USER_CODE", "BUILDER_SESSION_VERSION", "LEGACY_DATA_OWNER"]) delete process.env[k];

const { handler: classrooms } = await import("../src/functions/manage-classrooms.js");
const { handler: ownerClasses } = await import("../src/functions/owner-classes.js");
const { createOwnerToken } = await import("../src/lib/identity/owner-session.js");
const { BOOTSTRAP_MARKER, ownerAccountName, ownerSessionName } = await import("../src/lib/identity/owner-store.js");
const { teacherAccountName } = await import("../src/lib/identity/teacher-accounts.js");
const { resetOperatorGateCache } = cjs("../src/lib/identity/operator-gate.js");
const { classTypeOf, parseClassType } = cjs("../src/lib/class-type.js");

const CLASS = id => "platform/classes/" + id + ".json";
const cls = (classId, ownerId, over = {}) => ({ schemaVersion: 1, classId, name: "صف " + classId, grade: "12", schoolYear: "2026-2027", active: true, studentIds: [], programCodes: [], ownerId, createdAt: "2026-09-01T00:00:00.000Z", updatedAt: "2026-09-01T00:00:00.000Z", ...over });
const audits = mem => mem.names("platform/audit/").map(n => mem.getJson(n));

function teacherCtx(seed = {}) {
  const mem = createMemoryContainer(seed);
  const deps = (sub = "teacher-a") => ({ requireBuilderAuth: () => ({ ok: true, user: { sub, am: "multi-user" } }), container: mem.container });
  const post = (body, sub) => classrooms({ method: "POST", url: "https://x/api/classrooms", json: async () => body }, deps(sub));
  const list = async sub => (await classrooms({ method: "GET", url: "https://x/api/classrooms" }, deps(sub))).jsonBody.classes;
  return { mem, post, list };
}
const create = (ctx, over = {}, sub) => ctx.post({ action: "create", name: "حصص ليان", grade: "12", schoolYear: "2026-2027", ...over }, sub);

describe("TU1 — the class type in the pure helpers", () => {
  it("only the exact stored value «tutoring» is a tutoring class; anything else reads as regular", () => {
    expect(classTypeOf({ classType: "tutoring" })).toBe("tutoring");
    for (const v of [undefined, null, "", "regular", "Tutoring", "tutoring ", 1, true, { t: 1 }]) expect(classTypeOf({ classType: v }), JSON.stringify(v)).toBe("regular");
    expect(classTypeOf(null)).toBe("regular");
  });

  it("client input: omitted means regular for creation, required for a change; an unknown value is refused", () => {
    for (const v of [undefined, null, ""]) expect(parseClassType(v)).toEqual({ ok: true, value: "regular" });
    for (const v of [undefined, null, ""]) expect(parseClassType(v, { allowMissing: false }).ok).toBe(false);
    expect(parseClassType("tutoring")).toEqual({ ok: true, value: "tutoring" });
    for (const v of ["Tutoring", "private", " regular", 1, true, ["tutoring"], { v: "tutoring" }]) expect(parseClassType(v).ok, JSON.stringify(v)).toBe(false);
  });
});

describe("TU1 — creating a class with a type (teacher)", () => {
  it("without a type the class is regular and its stored document has no classType field (pre-TU1 shape)", async () => {
    const ctx = teacherCtx();
    const r = await create(ctx);
    expect(r.status).toBe(200);
    expect(r.jsonBody.classroom.classType).toBe("regular");
    const doc = ctx.mem.getJson(CLASS(r.jsonBody.classroom.classId));
    expect(Object.prototype.hasOwnProperty.call(doc, "classType")).toBe(false);
    expect((await ctx.list())[0].classType).toBe("regular");
  });

  it("an explicit «regular» is stored exactly like an omitted type", async () => {
    const ctx = teacherCtx();
    const r = await create(ctx, { classType: "regular" });
    expect(Object.prototype.hasOwnProperty.call(ctx.mem.getJson(CLASS(r.jsonBody.classroom.classId)), "classType")).toBe(false);
  });

  it("«tutoring» is stored, listed, and recorded in the audit event", async () => {
    const ctx = teacherCtx();
    const r = await create(ctx, { classType: "tutoring" });
    expect(r.status).toBe(200);
    expect(r.jsonBody.classroom.classType).toBe("tutoring");
    const id = r.jsonBody.classroom.classId;
    expect(ctx.mem.getJson(CLASS(id)).classType).toBe("tutoring");
    expect((await ctx.list()).find(c => c.classId === id).classType).toBe("tutoring");
    expect(audits(ctx.mem).find(a => a.action === "class.create").details.classType).toBe("tutoring");
  });

  it("an unknown type is refused (400) and nothing is stored", async () => {
    const ctx = teacherCtx();
    for (const classType of ["private", "Tutoring", 7, true, ["tutoring"]]) {
      const r = await create(ctx, { classType });
      expect(r.status, JSON.stringify(classType)).toBe(400);
      expect(r.jsonBody.code).toBe("CLASS_TYPE_INVALID");
    }
    expect(ctx.mem.names("platform/classes/")).toEqual([]);
  });
});

describe("TU1 — changing the type later (setClassType)", () => {
  const seed = () => ({ [CLASS("c1")]: cls("c1", "teacher-a"), [CLASS("c2")]: cls("c2", "teacher-a", { classType: "tutoring" }), [CLASS("cX")]: cls("cX", "teacher-b"), [CLASS("cOld")]: cls("cOld", "teacher-a", { status: "archived", active: false }) });
  const set = (ctx, classId, classType, sub) => ctx.post({ action: "setClassType", classId, classType }, sub);

  it("regular → tutoring → regular, touching only the type and updatedAt; the field is removed again", async () => {
    const ctx = teacherCtx(seed());
    const before = ctx.mem.getJson(CLASS("c1"));
    const up = await set(ctx, "c1", "tutoring");
    expect(up.status).toBe(200);
    expect(up.jsonBody.classType).toBe("tutoring");
    const mid = ctx.mem.getJson(CLASS("c1"));
    expect(mid.classType).toBe("tutoring");
    const { classType: _t, updatedAt: _a, ...rest } = mid;
    const { updatedAt: _u, ...restBefore } = before;
    expect(rest).toEqual(restBefore);
    const down = await set(ctx, "c1", "regular");
    expect(down.jsonBody.classType).toBe("regular");
    expect(Object.prototype.hasOwnProperty.call(ctx.mem.getJson(CLASS("c1")), "classType")).toBe(false);
    const changes = audits(ctx.mem).filter(a => a.action === "class.setType").map(a => a.details);
    expect(changes).toEqual([{ from: "regular", to: "tutoring" }, { from: "tutoring", to: "regular" }]);
  });

  it("setting the current type writes and audits nothing (idempotent)", async () => {
    const ctx = teacherCtx(seed());
    const stored = JSON.stringify(ctx.mem.getJson(CLASS("c2")));
    const r = await set(ctx, "c2", "tutoring");
    expect(r.status).toBe(200);
    expect(r.jsonBody.unchanged).toBe(true);
    expect(JSON.stringify(ctx.mem.getJson(CLASS("c2")))).toBe(stored);
    expect(audits(ctx.mem).filter(a => a.action === "class.setType")).toEqual([]);
  });

  it("a missing or unknown type is refused (400), never defaulted to regular", async () => {
    const ctx = teacherCtx(seed());
    for (const classType of [undefined, "", "private", 1]) expect((await set(ctx, "c2", classType)).status, JSON.stringify(classType)).toBe(400);
    expect(ctx.mem.getJson(CLASS("c2")).classType).toBe("tutoring");
  });

  it("another teacher's class is answered like a missing one (404) and is not changed", async () => {
    const ctx = teacherCtx(seed());
    const r = await set(ctx, "cX", "tutoring");
    expect(r.status).toBe(404);
    expect(Object.prototype.hasOwnProperty.call(ctx.mem.getJson(CLASS("cX")), "classType")).toBe(false);
    expect((await set(ctx, "nope", "tutoring")).status).toBe(404);
  });

  it("an archived class is read-only (403)", async () => {
    const ctx = teacherCtx(seed());
    const r = await set(ctx, "cOld", "tutoring");
    expect(r.status).toBe(403);
    expect(Object.prototype.hasOwnProperty.call(ctx.mem.getJson(CLASS("cOld")), "classType")).toBe(false);
  });
});

describe("TU1 — the owner creates a class with a type", () => {
  const OWNER_ID = "own_0011223344556677", A = "t_00112233445566aa";
  function ownerCtx() {
    resetOperatorGateCache();
    const mem = createMemoryContainer();
    const now = Date.now();
    mem.setJson(teacherAccountName(A), { schemaVersion: 1, accountId: A, role: "teacher", username: "t.sara", displayName: "t.sara", status: "active", credential: { algo: "scrypt" }, authVersion: 1, revokedSessions: [] });
    mem.setJson(BOOTSTRAP_MARKER, { schemaVersion: 1, accountId: OWNER_ID, completedAtMs: now });
    mem.setJson(ownerAccountName(OWNER_ID), { schemaVersion: 1, accountId: OWNER_ID, role: "owner", username: "tadris.owner", displayName: "مالك", status: "active", authVersion: 1, mfa: {}, credential: {} });
    const sid = "c".repeat(32);
    mem.setJson(ownerSessionName(sid), { schemaVersion: 1, sid, accountId: OWNER_ID, authVersion: 1, createdAtMs: now, expiresAtMs: now + 7200e3, stepUpAtMs: now });
    const token = createOwnerToken({ accountId: OWNER_ID, sid, authVersion: 1 }, { nowMs: now }).token;
    const headers = { get: k => (String(k).toLowerCase() === "x-owner-token" ? token : null) };
    const deps = { getContainer: () => mem.container, container: mem.container, recordAuditEvent: async () => {} };
    const post = body => ownerClasses({ method: "POST", url: "https://x/api/owner-classes/create", params: { action: "create" }, headers, json: async () => body }, deps);
    return { mem, post };
  }
  const body = over => ({ accountId: A, name: "حصص خاصة", grade: "11", schoolYear: "2026-2027", ...over });

  it("a tutoring class for a teacher is stored with its type; without a type it is regular", async () => {
    const ctx = ownerCtx();
    const t = await ctx.post(body({ classType: "tutoring" }));
    expect(t.status).toBe(201);
    expect(t.jsonBody.classroom.classType).toBe("tutoring");
    expect(ctx.mem.getJson(CLASS(t.jsonBody.classroom.classId)).classType).toBe("tutoring");
    const r = await ctx.post(body({}));
    expect(r.jsonBody.classroom.classType).toBe("regular");
    expect(Object.prototype.hasOwnProperty.call(ctx.mem.getJson(CLASS(r.jsonBody.classroom.classId)), "classType")).toBe(false);
  });

  it("an unknown type is refused (400) and no class is stored", async () => {
    const ctx = ownerCtx();
    const r = await ctx.post(body({ classType: "vip" }));
    expect(r.status).toBe(400);
    expect(r.jsonBody.code).toBe("CLASS_TYPE_INVALID");
    expect(ctx.mem.names("platform/classes/")).toEqual([]);
  });
});
