import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { handler as studentMaterials } from "../src/functions/student-learning-materials.js";
import { handler as catalog } from "../src/functions/learning-materials-catalog.js";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { listLearningModules } from "../src/lib/learning-materials-registry.js";

// Class Learning Materials — the STUDENT entitlement endpoint. Drives the REAL requireActiveStudentSession (token
// verification stubbed) over the in-memory container, so the persisted student document is proven to be the
// authority (never the token's classId), plus the teacher catalog endpoint.

const M01 = "791381-m01", M02 = "791381-m02", M07 = "791381-m07";
const USR = id => "platform/users/" + id + ".json";
const CLS = id => "platform/classes/" + id + ".json";
const student = (id, classId, extra = {}) => ({ userId: id, role: "student", active: true, archived: false, authVersion: 1, classId, displayName: "علي حسن", code: "S1", identityNumber: "123456789", ...extra });
const room = (id, materials, extra = {}) => ({ classId: id, name: "صف " + id, grade: "11", schoolYear: "2026-2027", active: true, status: "active", studentIds: [], ...(materials === undefined ? {} : { learningMaterials: materials }), ...extra });
const req = () => ({ method: "GET", url: "https://x/api/student-learning-materials", headers: { get: () => null }, query: new Map([["classId", "cB"]]) });
// Real session helper; the token claims (with a STALE classId) are injected — exactly what a real token carries.
function deps(ctx, tokenClassId = "cA", extra = {}) {
  const reads = [];
  const d = {
    requireStudentAuth: () => ({ ok: true, user: { sub: "u1", sv: 1, role: "student", classId: tokenClassId } }),
    container: ctx.container, getContainer: () => ctx.container,
    downloadJsonOrNull: async (_c, name) => { reads.push(name); return ctx.getJson(name); },
    ...extra
  };
  return { d, reads };
}
const call = (ctx, tokenClassId, extra) => { const { d, reads } = deps(ctx, tokenClassId, extra); return studentMaterials(req(), d).then(r => ({ r, reads })); };

describe("student-learning-materials — safe catalog from the class's publication", () => {
  it("Case 1: class 791381 → m01,m02 published: exactly those two, canonical order, with titles; nothing else", async () => {
    const ctx = createMemoryContainer({ [USR("u1")]: student("u1", "cA"), [CLS("cA")]: room("cA", [{ courseId: "791381", visibleModuleIds: [M02, M01] }]) });
    const { r } = await call(ctx);
    expect(r.status).toBe(200);
    expect(r.jsonBody).toEqual({ ok: true, materials: [{ courseId: "791381", title: "شبكات الاتصال", modules: [{ moduleId: M01, title: "أساسيات الشبكات", order: 1 }, { moduleId: M02, title: "الأعداد والموازين", order: 2 }] }] });
  });
  it("Case 2: m07 hidden → m07 absent: no id, no title «عناوين IP», no hidden count", async () => {
    const ctx = createMemoryContainer({ [USR("u1")]: student("u1", "cA"), [CLS("cA")]: room("cA", [{ courseId: "791381", visibleModuleIds: [M01, M02] }]) });
    const { r } = await call(ctx);
    const text = JSON.stringify(r.jsonBody);
    expect(text).not.toContain(M07); expect(text).not.toContain("عناوين IP"); expect(text).not.toMatch(/hidden|total|count/i);
    expect(r.jsonBody.materials[0].modules.length).toBe(2);
  });
  it("Case 3: course attached with [] → materials: [] (no student card for a course with nothing released)", async () => {
    const ctx = createMemoryContainer({ [USR("u1")]: student("u1", "cA"), [CLS("cA")]: room("cA", [{ courseId: "791381", visibleModuleIds: [] }]) });
    const { r } = await call(ctx);
    expect(r.jsonBody).toEqual({ ok: true, materials: [] });
  });
  it("Case 4: storage contains m999 (+ the non-manifest id m31): omitted, default-denied; nothing echoed", async () => {
    const ctx = createMemoryContainer({ [USR("u1")]: student("u1", "cA"), [CLS("cA")]: room("cA", [{ courseId: "791381", visibleModuleIds: [M01, "791381-m999", "791381-m31"] }, { courseId: "999999", visibleModuleIds: ["999999-m01"] }]) });
    const { r } = await call(ctx);
    expect(r.jsonBody.materials).toEqual([{ courseId: "791381", title: "شبكات الاتصال", modules: [{ moduleId: M01, title: "أساسيات الشبكات", order: 1 }] }]);
    expect(JSON.stringify(r.jsonBody)).not.toMatch(/m999|m31|m30|m29|m28|m06|m05|m04|m19|m03|999999/);
  });
  it("Case 5: token says class A, persisted student is in class B → class B's publication wins", async () => {
    const ctx = createMemoryContainer({
      [USR("u1")]: student("u1", "cB"),
      [CLS("cA")]: room("cA", [{ courseId: "791381", visibleModuleIds: [M01, M02, M07] }]),
      [CLS("cB")]: room("cB", [{ courseId: "791381", visibleModuleIds: [M01] }])
    });
    const { r, reads } = await call(ctx, "cA");
    expect(r.jsonBody.materials[0].modules.map(m => m.moduleId)).toEqual([M01]);
    // class A is never even read; the browser's ?classId is ignored. P5-A: + the access mode (the class's teacher's entitlement) and
    // the catalog status of the ONE course shown — still no scan, no other class or student.
    expect(reads).toEqual([USR("u1"), CLS("cB"), "platform/system/access-control.json", "platform/catalog/courses/791381.json"]);
  });
  it("Case 6: student moved A→B between two calls → the next read reflects B immediately", async () => {
    const ctx = createMemoryContainer({
      [USR("u1")]: student("u1", "cA"),
      [CLS("cA")]: room("cA", [{ courseId: "791381", visibleModuleIds: [M01, M02, M07] }]),
      [CLS("cB")]: room("cB", [{ courseId: "791381", visibleModuleIds: [] }])
    });
    expect((await call(ctx, "cA")).r.jsonBody.materials[0].modules.length).toBe(3);
    ctx.setJson(USR("u1"), student("u1", "cB"));
    expect((await call(ctx, "cA")).r.jsonBody).toEqual({ ok: true, materials: [] });
  });
  it("Case 7: archived class → 403 with the same lifecycle message as the dashboard (no weaker path)", async () => {
    for (const over of [{ status: "archived", active: false }, { active: false }, { status: "archived", active: true }]) {
      const ctx = createMemoryContainer({ [USR("u1")]: student("u1", "cA"), [CLS("cA")]: room("cA", [{ courseId: "791381", visibleModuleIds: [M01] }], over) });
      const { r } = await call(ctx);
      expect(r.status).toBe(403); expect(r.jsonBody).toEqual({ ok: false, error: "هذا الصف مؤرشف وانتهت السنة الدراسية." });
    }
  });
  it("Case 8: inactive / archived / missing student, or stale session version → 401 from the session authority", async () => {
    const seeds = [student("u1", "cA", { active: false }), student("u1", "cA", { archived: true }), student("u1", "cA", { authVersion: 2 }), null];
    for (const s of seeds) {
      const ctx = createMemoryContainer({ ...(s ? { [USR("u1")]: s } : {}), [CLS("cA")]: room("cA", [{ courseId: "791381", visibleModuleIds: [M01] }]) });
      const { r } = await call(ctx);
      expect(r.status).toBe(401);
    }
    const noToken = createMemoryContainer({ [USR("u1")]: student("u1", "cA") });
    expect((await call(noToken, "cA", { requireStudentAuth: () => ({ ok: false, response: { status: 401, jsonBody: { ok: false, error: "Unauthorized" } } }) })).r.status).toBe(401);
  });
  it("no classId on the student, or a missing class document → ok with materials: []", async () => {
    expect((await call(createMemoryContainer({ [USR("u1")]: student("u1", "") }))).r.jsonBody).toEqual({ ok: true, materials: [] });
    expect((await call(createMemoryContainer({ [USR("u1")]: student("u1", "cGone") }))).r.jsonBody).toEqual({ ok: true, materials: [] });
  });
});

describe("student-learning-materials — storage read path + safety", () => {
  it("exactly ONE user read + ONE class read; no classroom/student scan, no module or assignment blobs, no writes", async () => {
    const ctx = createMemoryContainer({
      [USR("u1")]: student("u1", "cA"), [USR("u2")]: student("u2", "cA"),
      [CLS("cA")]: room("cA", [{ courseId: "791381", visibleModuleIds: [M01, M02, M07] }]), [CLS("cB")]: room("cB", []),
      "platform/assignments/a1.json": { assignmentId: "a1" }
    });
    const namesBefore = ctx.names("").sort(); const etags = ctx.names("").map(n => ctx.store.get(n).etag);
    const { r, reads } = await call(ctx);
    expect(r.status).toBe(200);
    // P5-A: + the access mode and the catalog status of the course shown (bounded: one per course of the class) — no scan.
    expect(reads).toEqual([USR("u1"), CLS("cA"), "platform/system/access-control.json", "platform/catalog/courses/791381.json"]);
    expect(ctx.names("").sort()).toEqual(namesBefore); expect(ctx.names("").map(n => ctx.store.get(n).etag)).toEqual(etags);
  });
  it("the response never carries page/lesson bodies, PDF text, answer keys or student PII", async () => {
    const ctx = createMemoryContainer({ [USR("u1")]: student("u1", "cA"), [CLS("cA")]: room("cA", [{ courseId: "791381", visibleModuleIds: [M01, M02, M07] }]) });
    const { r } = await call(ctx);
    const text = JSON.stringify(r.jsonBody);
    expect(text).not.toMatch(/blocks|pages|lessons|pdf|answer|123456789|identityNumber|passwordHash/i);
  });
  it("storage failure → generic 500 (no internals leaked)", async () => {
    const ctx = createMemoryContainer({ [USR("u1")]: student("u1", "cA") });
    const { r } = await call(ctx, "cA", { downloadJsonOrNull: async (_c, n) => { if (n === CLS("cA")) { const e = new Error("secret-marker"); e.statusCode = 503; throw e; } return ctx.getJson(n); } });
    expect(r.status).toBe(500); expect(JSON.stringify(r.jsonBody)).not.toContain("secret-marker");
  });
  it("source guard: the endpoint reads the class through the persisted student's classId, never the request, and is wrapped", () => {
    const src = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "functions", "student-learning-materials.js"), "utf8");
    expect(src).toMatch(/withObservability\("student-learning-materials",\s*handler\)/);
    expect(src).toMatch(/module\.exports\s*=\s*\{\s*handler\s*\}/);
    expect(src).toContain("student?.classId");
    expect(src).not.toMatch(/request\.query|request\.params|body\.classId|user\.classId/);
    expect(src).not.toMatch(/listJson|listBlobsFlat|platform\/users\//);   // no scans, no direct user reads (the session owns that)
  });
});

describe("learning-materials-catalog — teacher catalog endpoint", () => {
  const breq = () => ({ method: "GET", url: "https://x/api/learning-materials-catalog", headers: { get: () => null } });
  it("builder-authenticated → the exact publishable catalog (metadata only)", async () => {
    const mem = createMemoryContainer();     // P5-A: the catalog status is read (empty storage = every course published)
    const r = await catalog(breq(), { requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-1" } }), container: mem.container });
    expect(r.status).toBe(200);
    expect(r.jsonBody).toEqual({ ok: true, courses: [{ courseId: "791381", title: "شبكات الاتصال", subject: "أنظمة محوسبة", modules: [
      { moduleId: M01, title: "أساسيات الشبكات", order: 1 }, { moduleId: M02, title: "الأعداد والموازين", order: 2 }, { moduleId: M07, title: "عناوين IP", order: 3 },
      // Units 4–6 phase: publishable metadata only — being listed here NEVER makes a module visible to any class.
      { moduleId: "791381-m08", title: "Class و Subnet و CIDR", order: 4 }, { moduleId: "791381-m09", title: "أجهزة الشبكات", order: 5 }, { moduleId: "791381-m10", title: "أنواع شبكات الاتصال", order: 6 },
      // Units 7–8 phase: same rule — listed = publishable, never auto-visible.
      { moduleId: "791381-m11", title: "الكوابل وعنوان MAC", order: 7 }, { moduleId: "791381-m12", title: "أنواع الرسائل", order: 8 },
      // Batch 3 / Batch 4 phases: same rule — listed = publishable, never auto-visible.
      { moduleId: "791381-m13", title: "نماذج الاتصال: OSI و TCP/IP", order: 9 },
      { moduleId: "791381-m14", title: "البروتوكولات", order: 10 },
      { moduleId: "791381-m15", title: "أوامر فحص الشبكة", order: 11 },
      { moduleId: "791381-m16", title: "المجالات والمفاهيم", order: 12 },
      { moduleId: "791381-m17", title: "أمان الشبكات", order: 13 },
      { moduleId: "791381-m18", title: "تجزئة البيانات", order: 14 },
      // Batch 6: the historical m03 id completed in place — listed = publishable, never auto-visible; LAST by order 15.
      { moduleId: "791381-m03", title: "برمجة السويتش CLI و VLAN", order: 15 },
      // Batch 7: the VTP section (m19) and the historical m04 id completed in place — listed = publishable, never auto-visible.
      { moduleId: "791381-m19", title: "إدارة VLAN: VTP", order: 16 },
      { moduleId: "791381-m04", title: "Trunk و Router on a Stick", order: 17 },
      { moduleId: "791381-m20", title: "Wi-Fi والشبكات اللاسلكية", order: 18 },
      { moduleId: "791381-m21", title: "IPv6 والمنافذ", order: 19 },
      { moduleId: "791381-m22", title: "بروتوكول DHCP", order: 20 },
      { moduleId: "791381-m23", title: "Port Security", order: 21 },
      { moduleId: "791381-m24", title: "حماية أجهزة Cisco", order: 22 },
      { moduleId: "791381-m05", title: "مرجع أوامر Cisco", order: 23 },
      { moduleId: "791381-m25", title: "مراجعة الأوامر", order: 24 },
      { moduleId: "791381-m26", title: "الشبكة الواسعة WAN", order: 25 },
      { moduleId: "791381-m27", title: "بروتوكولات التوجيه", order: 26 },
      { moduleId: "791381-m06", title: "قوائم التحكم ACL", order: 27 },
      { moduleId: "791381-m28", title: "الملخّص الشامل", order: 28 },
      { moduleId: "791381-m29", title: "ابنِ الشبكة", order: 29 },
      { moduleId: "791381-m30", title: "ابنِ الشبكة: التوجيه والأمان", order: 30 }
    ] }, { courseId: "791381s", title: "أوراق تلخيص شبكات الاتصال", subject: "أنظمة محوسبة", modules: [
      // The summary booklet: an independent second course — listed = publishable, never auto-visible.
      { moduleId: "791381s-m00", title: "أوراق تلخيص للمراجعة", order: 0 },
      { moduleId: "791381s-m01", title: "أساسيات الشبكات", order: 1 },
      { moduleId: "791381s-m02", title: "الأعداد والتحويل بينها", order: 2 },
      { moduleId: "791381s-m03", title: "عناوين IP", order: 3 },
      { moduleId: "791381s-m04", title: "الفئات وقناع الشبكة و CIDR", order: 4 },
      { moduleId: "791381s-m05", title: "أجهزة الشبكات", order: 5 },
      { moduleId: "791381s-m06", title: "أنواع شبكات الاتصال (أشكال التوصيل)", order: 6 },
      { moduleId: "791381s-m07", title: "الكوابل وعنوان MAC", order: 7 },
      { moduleId: "791381s-m08", title: "أنواع الرسائل", order: 8 },
      { moduleId: "791381s-m09", title: "نموذج OSI ونموذج TCP/IP", order: 9 },
      { moduleId: "791381s-m10", title: "البروتوكولات", order: 10 },
      { moduleId: "791381s-m11", title: "أوامر فحص الشبكة", order: 11 },
      { moduleId: "791381s-m12", title: "المجالات والمفاهيم", order: 12 },
      { moduleId: "791381s-m13", title: "أمان الشبكات", order: 13 },
      { moduleId: "791381s-m14", title: "تجزئة البيانات والمصافحة الثلاثية", order: 14 },
      { moduleId: "791381s-m15", title: "برمجة السويتش من CLI", order: 15 },
      { moduleId: "791381s-m16", title: "الشبكات الافتراضية VLAN", order: 16 },
      { moduleId: "791381s-m17", title: "Native و Tagged و Untagged", order: 17 },
      { moduleId: "791381s-m18", title: "إدارة VLAN مركزيًا: VTP", order: 18 },
      { moduleId: "791381s-m19", title: "Trunk و Router on a Stick", order: 19 },
      { moduleId: "791381s-m20", title: "المنطقة العازلة DMZ والشبكات اللاسلكية", order: 20 },
      { moduleId: "791381s-m21", title: "IPv6 والمنافذ Ports", order: 21 },
      { moduleId: "791381s-m22", title: "بروتوكول DHCP", order: 22 },
      { moduleId: "791381s-m23", title: "حماية المنافذ Port Security", order: 23 },
      { moduleId: "791381s-m24", title: "حماية أجهزة Cisco بكلمات المرور", order: 24 },
      { moduleId: "791381s-m25", title: "مرجع أوامر Cisco", order: 25 },
      { moduleId: "791381s-m26", title: "الشبكة الواسعة WAN", order: 26 },
      { moduleId: "791381s-m27", title: "مفاهيم التوجيه Routing", order: 27 },
      { moduleId: "791381s-m28", title: "بروتوكول OSPF", order: 28 },
      { moduleId: "791381s-m29", title: "بروتوكول EIGRP وجدول التوجيه", order: 29 },
      { moduleId: "791381s-m30", title: "قوائم التحكم بالوصول ACL", order: 30 },
      { moduleId: "791381s-m31", title: "الأساسيات", order: 31 },
      { moduleId: "791381s-m32", title: "النماذج والبروتوكولات", order: 32 },
      { moduleId: "791381s-m33", title: "العنونة والتجزئة", order: 33 },
      { moduleId: "791381s-m34", title: "التبديل و VLANs", order: 34 },
      { moduleId: "791381s-m35", title: "التوجيه والأمان", order: 35 },
      { moduleId: "791381s-m36", title: "الخدمات والأوامر", order: 36 },
      { moduleId: "791381s-m37", title: "ابنِ الشبكة", order: 37 },   // the practice module «ابنِ الشبكة» (owner decision 2026-11-26)
      { moduleId: "791381s-m38", title: "ابنِ الشبكة: التوجيه والأمان", order: 38 },   // «ابنِ الشبكة: التوجيه والأمان» (lab mode)
      // added revision material (SNET2, docs/enterprise-snet2-quick-revision.md), not a section of the printed booklet; publishable, NEVER auto-published to any class.
      { moduleId: "791381s-m39", title: "المراجعة السريعة", order: 39 },
      // added revision material (SNET3, docs/enterprise-snet3-cisco-reference.md), not a section of the printed booklet; publishable, NEVER auto-published to any class.
      { moduleId: "791381s-m40", title: "مرجع أوامر Cisco", order: 40 },
      // added revision material (SNET4, docs/enterprise-snet4-active-recall.md), not a section of the printed booklet; publishable, NEVER auto-published to any class.
      { moduleId: "791381s-m41", title: "تدرّب واسترجع", order: 41 },
      // added revision material (SNET5, docs/enterprise-snet5-exam-preparation.md), not a section of the printed booklet; publishable, NEVER auto-published to any class.
      { moduleId: "791381s-m42", title: "الاستعداد للامتحان", order: 42 }
    ] }, { courseId: "899371", title: "أسس علم الحاسوب", subject: "علم الحاسوب", modules: [
      // 899371 P2: the C# question bank, an independent third course — listed = publishable, never auto-visible.
      { moduleId: "899371-m00", title: "افتتاحية", order: 0 },
      { moduleId: "899371-m01", title: "الطباعة والمتغيرات", order: 1 },
      { moduleId: "899371-m02", title: "العوامل والتعابير المنطقية", order: 2 },
      { moduleId: "899371-m03", title: "المكتبة الرياضية", order: 3 },
      { moduleId: "899371-m04", title: "جملة الشرط", order: 4 },
      { moduleId: "899371-m05", title: "جملة التكرار for", order: 5 },
      { moduleId: "899371-m06", title: "جملة التكرار while", order: 6 },
      { moduleId: "899371-m07", title: "العمليات", order: 7 },
      { moduleId: "899371-m08", title: "النصوص", order: 8 },
      { moduleId: "899371-m09", title: "المصفوفات", order: 9 },
      { moduleId: "899371-m10", title: "مصفوفة ثنائية الابعاد", order: 10 },
      { moduleId: "899371-m11", title: "الكائنات", order: 11 },
      { moduleId: "899371-m12", title: "الكلمة الختامية", order: 12 }
    ] }, { courseId: "899271", title: "الأتمتة", subject: "علم الحاسوب", modules: [
      // AUTO-A2: «الوحدة الخامسة: الأتمتة», generated with its content (its exact list is pinned by course899271.test.ts)
      ...listLearningModules("899271"),
    ] }, { courseId: "899271d", title: "مبنى المعطيات", subject: "علم الحاسوب", modules: [
      // DS-A2: «الوحدة الرابعة: مبنى المعطيات», generated with its content (its exact list is pinned by course899271d.test.ts)
      ...listLearningModules("899271d"),
    ] }, { courseId: "791283", title: "أنظمة محوسبة", subject: "أنظمة محوسبة", modules: [
      // HW-A2: «أنظمة محوسبة», generated with its content (its exact list is pinned by course791283.test.ts)
      ...listLearningModules("791283"),
    ] }, { courseId: "883589w", title: "883589W — لغات الويب وقواعد البيانات", subject: "مشروع 883589", modules: [
      // WL: «883589W», generated with its content (its exact list is pinned by course883589w.test.ts)
      ...listLearningModules("883589w"),
    ] }, { courseId: "791381b", title: "791381 حلول امتحانات بجروت", subject: "أنظمة محوسبة", modules: [
      // BGB1: «791381 حلول امتحانات بجروت», generated with its content (its exact list is pinned by course791381b.test.ts)
      ...listLearningModules("791381b"),
    ] }, { courseId: "899371b", title: "899371 حلول امتحانات بجروت", subject: "علم الحاسوب", modules: [
      // BGB-C1: «899371 حلول امتحانات بجروت», generated with its content (its exact list is pinned by course899371b.test.ts)
      ...listLearningModules("899371b"),
    ] }, { courseId: "899271b", title: "899271 حلول امتحانات بجروت الموديلات الحسابية", subject: "علم الحاسوب", modules: [
      // BGB-A1: «899271 حلول امتحانات بجروت», generated with its content (its exact list is pinned by course899271b.test.ts)
      ...listLearningModules("899271b"),
    ] }, { courseId: "9899271", title: "899271 حلول امتحانات بجروت مبنى المعطيات", subject: "علم الحاسوب", modules: [
      // BGB-D1: «9899271 امتحانات بجروت مبنى المعطيات», generated with its content (its exact list is pinned by course9899271.test.ts)
      ...listLearningModules("9899271"),
    ] }] });
    expect(JSON.stringify(r.jsonBody)).not.toMatch(/791381-m31|pages|lessons|blocks|answer|pdf/i);
  });
  it("unauthenticated → 401", async () => {
    const r = await catalog(breq(), { requireBuilderAuth: () => ({ ok: false, response: { status: 401, jsonBody: { ok: false, error: "Unauthorized" } } }) });
    expect(r.status).toBe(401);
  });
});
