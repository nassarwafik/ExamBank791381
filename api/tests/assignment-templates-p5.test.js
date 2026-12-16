import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { createMemoryContainer } from "./fixtures/memory-container.js";

// Assignment templates P5 (owner decision 2026-12-16) — /api/assignment-templates: the teacher's OWN templates (settings and
// instructions only). Ownership is the session subject; every field is validated with the create request's rules; unknown keys are
// never stored; the list is bounded; another teacher's template is a plain not-found.
const SAVED = { ...process.env };
process.env.BANK_SETUP_KEY = "p5-templates-test-secret";
delete process.env.BUILDER_SESSION_SECRET; delete process.env.STUDENT_SESSION_SECRET; delete process.env.BUILDER_USERS; delete process.env.BUILDER_USER_CODE; delete process.env.BUILDER_SESSION_VERSION;
process.env.BUILDER_PASSWORD = "legacy-shared-pw";

const { createBuilderToken } = await import("../src/lib/builder-auth.js");
const { createStudentToken } = await import("../src/lib/student-auth.js");
const { handler } = await import("../src/functions/assignment-templates.js");
const lib = await import("../src/lib/assignment-templates.js");
afterAll(() => { for (const k of Object.keys(process.env)) if (!(k in SAVED)) delete process.env[k]; Object.assign(process.env, SAVED); });

const tpl = (over = {}) => ({ name: "واجب الوحدة", assignmentType: "homework", dueAfterHours: 72, maxAttempts: 2, durationMinutes: 0, attemptPolicy: "pausable", resultsRelease: "immediate", latePolicy: { windowHours: 24, deductionPercent: 10 }, instructions: "حل جميع الأسئلة.", ...over });
let mem, deps, A, B, ids;
beforeEach(() => {
  delete process.env.BUILDER_USERS; mem = createMemoryContainer(); ids = 0;
  deps = { getContainer: () => mem.container, newId: () => "0000000" + (++ids) + "-aaaa", now: (() => { let t = Date.parse("2026-12-16T08:00:00.000Z"); return () => new Date((t += 1000)).toISOString(); })() };
  A = createBuilderToken("teacher-a"); B = createBuilderToken("teacher-b");
});
const req = (body, token) => ({ method: "POST", url: "http://x/api/assignment-templates", params: {}, headers: new Headers(token ? { authorization: "Bearer " + token } : {}), json: async () => body });
const call = (body, token = A) => handler(req(body, token), deps);
const ok = async (body, token) => { const r = await call(body, token); expect(r.status, JSON.stringify(r.jsonBody)).toBe(200); return r.jsonBody; };
const names = () => mem.names(lib.TEMPLATE_PREFIX);

describe("P5 assignment templates — create / list / delete", () => {
  it("create: the server mints the id, owner and time; body owner / id / unknown keys are never stored; stored under a hashed owner key", async () => {
    const r = await ok({ action: "create", template: { ...tpl(), title: "x", classIds: ["c1"], examSnapshot: { questions: [] } }, ownerId: "teacher-b", templateId: "atp-evil-0000000" });
    expect(r.item).toEqual({ templateId: "atp-00000001-aaaa", createdAt: "2026-12-16T08:00:01.000Z", ...tpl() });
    expect(names()).toEqual([lib.TEMPLATE_PREFIX + lib.ownerKey("teacher-a") + "/atp-00000001-aaaa.json"]);
    expect(names()[0]).not.toContain("teacher-a");
    const stored = mem.getJson(names()[0]);
    expect(stored).toMatchObject({ schemaVersion: 1, ownerId: "teacher-a", templateId: "atp-00000001-aaaa" });
    expect(Object.keys(stored.template).sort()).toEqual(["assignmentType", "attemptPolicy", "dueAfterHours", "durationMinutes", "instructions", "latePolicy", "maxAttempts", "name", "resultsRelease"]);
  });
  it("no type is stored as no type; the name and instructions are trimmed", async () => {
    const r = await ok({ action: "create", template: tpl({ assignmentType: "", name: "  بلا نوع  ", instructions: "  نص  ", latePolicy: null }) });
    expect(r.item).not.toHaveProperty("assignmentType");
    expect(r.item).toMatchObject({ name: "بلا نوع", instructions: "نص", latePolicy: null });
  });
  it("list: only the caller's templates, newest first; another teacher sees none of them", async () => {
    await ok({ action: "create", template: tpl({ name: "أول" }) });
    await ok({ action: "create", template: tpl({ name: "ثانٍ" }) });
    await ok({ action: "create", template: tpl({ name: "للمعلم ب" }) }, B);
    expect((await ok({ action: "list" })).items.map(i => i.name)).toEqual(["ثانٍ", "أول"]);
    expect((await ok({ action: "list" }, B)).items.map(i => i.name)).toEqual(["للمعلم ب"]);
    expect((await ok({ action: "list" })).max).toBe(lib.MAX_TEMPLATES);
  });
  it("delete: the caller's own template only; another teacher's id is a plain not-found and stays stored", async () => {
    const { item } = await ok({ action: "create", template: tpl() });
    const foreign = await call({ action: "delete", templateId: item.templateId }, B);
    expect(foreign.status).toBe(404); expect(foreign.jsonBody.code).toBe("TEMPLATE_NOT_FOUND");
    expect(names()).toHaveLength(1);
    expect(await ok({ action: "delete", templateId: item.templateId })).toMatchObject({ deleted: true, templateId: item.templateId });
    expect(names()).toEqual([]);
    expect((await call({ action: "delete", templateId: item.templateId })).status).toBe(404);
    expect((await call({ action: "delete", templateId: "../../classrooms/x" })).status).toBe(404);
  });
  it("the list is bounded: the 31st template is refused (409 TEMPLATE_LIMIT) and nothing is written", async () => {
    for (let i = 0; i < lib.MAX_TEMPLATES; i++) await ok({ action: "create", template: tpl({ name: "ق" + i }) });
    const r = await call({ action: "create", template: tpl({ name: "زائد" }) });
    expect(r.status).toBe(409); expect(r.jsonBody.code).toBe("TEMPLATE_LIMIT");
    expect(names()).toHaveLength(lib.MAX_TEMPLATES);
  });
});

describe("P5 assignment templates — validation (the create request's rules) and access", () => {
  const bad = [
    [{ name: "" }, "اسم القالب مطلوب."], [{ name: "x".repeat(61) }, "اسم القالب أطول"], [{ assignmentType: "lab" }, "نوع الواجب غير صالح."],
    [{ dueAfterHours: -1 }, "مدة الواجب"], [{ dueAfterHours: 2161 }, "مدة الواجب"], [{ dueAfterHours: 1.5 }, "مدة الواجب"],
    [{ maxAttempts: 0 }, "عدد المحاولات"], [{ maxAttempts: 11 }, "عدد المحاولات"], [{ maxAttempts: "2" }, "عدد المحاولات"],
    [{ durationMinutes: 1441 }, "مدة المحاولة"], [{ durationMinutes: -5 }, "مدة المحاولة"],
    [{ attemptPolicy: "open" }, "طريقة المحاولة"], [{ attemptPolicy: undefined }, "طريقة المحاولة"], [{ resultsRelease: "never" }, "إظهار النتائج"], [{ resultsRelease: undefined }, "إظهار النتائج"],
    [{ latePolicy: { windowHours: 0, deductionPercent: 10 } }, "التسليم المتأخر"], [{ latePolicy: { windowHours: 24, deductionPercent: 95 } }, "خصم التأخير"],
    [{ dueAfterHours: 0 }, "التسليم المتأخر يحتاج آخر موعد."], [{ instructions: "x".repeat(5001) }, "التعليمات أطول"]
  ];
  it.each(bad)("refuses %j with 400 TEMPLATE_INVALID and writes nothing", async (over, message) => {
    const r = await call({ action: "create", template: tpl(over) });
    expect(r.status).toBe(400); expect(r.jsonBody.code).toBe("TEMPLATE_INVALID"); expect(r.jsonBody.error).toContain(message);
    expect(names()).toEqual([]);
  });
  it("a template without a due date and without late submissions is valid (dueAfterHours 0)", async () => {
    expect((await ok({ action: "create", template: tpl({ dueAfterHours: 0, latePolicy: null }) })).item).toMatchObject({ dueAfterHours: 0, latePolicy: null });
  });
  it("a missing or non-object template is refused", async () => {
    for (const t of [undefined, null, "x", [tpl()]]) { const r = await call({ action: "create", template: t }); expect(r.status).toBe(400); }
    expect(names()).toEqual([]);
  });
  it("anonymous and student tokens are 401; unsupported actions are 400; nothing is written", async () => {
    for (const t of [null, createStudentToken({ userId: "s1", authVersion: 1 }), "garbage", A + "x"]) { const r = await call({ action: "create", template: tpl() }, t); expect(r.status, String(t)).toBe(401); }
    for (const action of ["update", "load", "", "purge"]) expect((await call({ action, template: tpl() })).status).toBe(400);
    expect(names()).toEqual([]);
  });
  it("a stored record that is malformed or names another owner is never listed", async () => {
    const prefix = lib.TEMPLATE_PREFIX + lib.ownerKey("teacher-a") + "/";
    mem.setJson(prefix + "atp-00000099-bbbb.json", { schemaVersion: 1, ownerId: "teacher-b", templateId: "atp-00000099-bbbb", template: tpl() });
    mem.setJson(prefix + "atp-00000098-bbbb.json", { schemaVersion: 2, ownerId: "teacher-a", templateId: "atp-00000098-bbbb", template: tpl() });
    expect((await ok({ action: "list" })).items).toEqual([]);
    expect((await call({ action: "delete", templateId: "atp-00000099-bbbb" })).status).toBe(404);
  });
});
