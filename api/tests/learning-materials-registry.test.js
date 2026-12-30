import { describe, it, expect } from "vitest";
import { listLearningCourses, findLearningCourse, listLearningModules, findLearningModule, canonicalizeLearningModuleIds, validateLearningModuleIds } from "../src/lib/learning-materials-registry.js";

// Class Learning Materials — the SERVER publication registry is the only authority for which course/module ids a
// teacher may publish. It lists exactly the production-approved, fully converted modules in the book's content
// order (never a lexical id sort) and never the skeleton-only modules.

const M = ["791381-m01", "791381-m02", "791381-m07", "791381-m08", "791381-m09", "791381-m10", "791381-m11", "791381-m12", "791381-m13", "791381-m14", "791381-m15", "791381-m16", "791381-m17", "791381-m18", "791381-m03", "791381-m19", "791381-m04", "791381-m20", "791381-m21", "791381-m22", "791381-m23", "791381-m24", "791381-m05", "791381-m25", "791381-m26", "791381-m27", "791381-m06", "791381-m28"];

describe("registry — the summary booklet course 791381s", () => {
  it("lists the booklet's sections m00–m36 and the practice modules m37 / m38 in its own order, after the book, with no id shared with 791381", () => {
    const course = findLearningCourse("791381s");
    expect(course).toMatchObject({ courseId: "791381s", title: "أوراق تلخيص شبكات الاتصال", subject: "أنظمة محوسبة" });
    expect(course.modules).toEqual([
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
    ]);
    const book = new Set(listLearningModules("791381").map(m => m.moduleId));
    expect(course.modules.some(m => book.has(m.moduleId))).toBe(false);
  });
  it("validates request ids per course: a booklet id is not a book id and vice versa", () => {
    expect(validateLearningModuleIds("791381s", ["791381s-m36", "791381s-m00"])).toEqual(["791381s-m00", "791381s-m36"]);
    expect(() => validateLearningModuleIds("791381s", ["791381-m01"])).toThrow();
    expect(() => validateLearningModuleIds("791381", ["791381s-m01"])).toThrow();
    expect(canonicalizeLearningModuleIds("791381s", ["791381s-m43", "791381s-m05", "791381-m05"])).toEqual(["791381s-m05"]);
  });
  it("899371: the C# book's ids are its own — m00–m12 (P2 + P3); a 791381 id or an id past the book is refused", () => {
    expect(listLearningCourses().find(c => c.courseId === "899371").modules.map(m => m.moduleId)).toEqual(Array.from({ length: 13 }, (_, n) => "899371-m" + String(n).padStart(2, "0")));
    expect(validateLearningModuleIds("899371", ["899371-m12", "899371-m00"])).toEqual(["899371-m00", "899371-m12"]);
    expect(() => validateLearningModuleIds("899371", ["791381-m01"])).toThrow();
    expect(() => validateLearningModuleIds("899371", ["899371-m13"])).toThrow();
    expect(() => validateLearningModuleIds("791381", ["899371-m01"])).toThrow();
  });
});

describe("registry — exact production catalog", () => {
  it("lists exactly course 791381 with m01, m02, m07, m08, m09, m10, m11, m12, m13, m14, m15, m16, m17, m18, m03 in canonical content order (m07 = Unit 3 after m02; m08–m10 = Units 4–6; m11–m12 = Units 7–8; m13 = Batch 3; m14–m16 = Batch 4; m17–m18 = Batch 5; m03 = Batch 6, the historical id completed in place, order 15; m19 = Batch 7 VTP, order 16; m04 = Batch 7, the historical id completed in place, order 17; m20–m22 = Batch 8 Wi-Fi / IPv6 والمنافذ / DHCP, orders 18–20; m23–m24 = Batch 9 Port Security / حماية أجهزة Cisco, orders 21–22; m05 = Batch 9, the historical id completed in place, order 23)", () => {
    const courses = listLearningCourses();
    expect(courses.map(c => c.courseId)).toEqual(["791381", "791381s", "899371", "899271", "899271d", "791283", "883589w", "791381b", "899371b", "899271b", "9899271"]);   // the book, the summary booklet, then 899371 (P2), then 899271 (AUTO-A2), then 899271d (DS-A2), then 791283 (HW-A2), then 883589w (WL), then 791381b (BGB1), then 899371b (BGB-C1)
    expect(courses[0]).toMatchObject({ courseId: "791381", title: "شبكات الاتصال", subject: "أنظمة محوسبة" });
    expect(courses[0].modules).toEqual([
      { moduleId: "791381-m01", title: "أساسيات الشبكات", order: 1 },
      { moduleId: "791381-m02", title: "الأعداد والموازين", order: 2 },
      { moduleId: "791381-m07", title: "عناوين IP", order: 3 },
      { moduleId: "791381-m08", title: "Class و Subnet و CIDR", order: 4 },
      { moduleId: "791381-m09", title: "أجهزة الشبكات", order: 5 },
      { moduleId: "791381-m10", title: "أنواع شبكات الاتصال", order: 6 },
      { moduleId: "791381-m11", title: "الكوابل وعنوان MAC", order: 7 },
      { moduleId: "791381-m12", title: "أنواع الرسائل", order: 8 },
      { moduleId: "791381-m13", title: "نماذج الاتصال: OSI و TCP/IP", order: 9 },
      { moduleId: "791381-m14", title: "البروتوكولات", order: 10 },
      { moduleId: "791381-m15", title: "أوامر فحص الشبكة", order: 11 },
      { moduleId: "791381-m16", title: "المجالات والمفاهيم", order: 12 },
      { moduleId: "791381-m17", title: "أمان الشبكات", order: 13 },
      { moduleId: "791381-m18", title: "تجزئة البيانات", order: 14 },
      { moduleId: "791381-m03", title: "برمجة السويتش CLI و VLAN", order: 15 },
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
      { moduleId: "791381-m29", title: "ابنِ الشبكة", order: 29 },   // the practice module «ابنِ الشبكة»
      { moduleId: "791381-m30", title: "ابنِ الشبكة: التوجيه والأمان", order: 30 }   // «ابنِ الشبكة: التوجيه والأمان» (lab mode)
    ]);
  });
  it("never exposes any page/lesson body nor an id outside the manifest; m03 / m19 / m04 (Batches 6 / 7), m20 / m21 / m22 (Batch 8), m23 / m24 / m05 (Batch 9), m25 / m26 / m27 / m06 (Batch 10) then m28 (the final summary) ARE listed, in that order at the end", () => {
    const ids = listLearningModules("791381").map(m => m.moduleId);
    for (const unknown of ["791381-m31"]) expect(ids).not.toContain(unknown);   // the unknown-id sentinel is m31 (m28 the final summary, m29 / m30 «ابنِ الشبكة»)
    expect(ids.slice(-2)).toEqual(["791381-m29", "791381-m30"]);
    expect(ids.slice(-16, -2)).toEqual(["791381-m03", "791381-m19", "791381-m04", "791381-m20", "791381-m21", "791381-m22", "791381-m23", "791381-m24", "791381-m05", "791381-m25", "791381-m26", "791381-m27", "791381-m06", "791381-m28"]);
    const text = JSON.stringify(listLearningCourses());
    expect(text).not.toMatch(/pages|lessons|blocks|answer|pdf/i);
  });
  it("is pure and deterministic: repeated calls are equal and returned copies cannot corrupt the registry", () => {
    const a = listLearningCourses(), b = listLearningCourses();
    expect(a).toEqual(b);
    a[0].modules.push({ moduleId: "791381-m99", title: "x", order: 99 }); a[0].title = "hacked";
    expect(listLearningCourses()).toEqual(b);
    expect(findLearningCourse("791381").title).toBe("شبكات الاتصال");
  });
});

describe("registry — lookups", () => {
  it("findLearningCourse: known (trimmed) → copy; unknown / empty → null", () => {
    expect(findLearningCourse(" 791381 ").courseId).toBe("791381");
    expect(findLearningCourse("794589")).toBeNull();
    expect(findLearningCourse("")).toBeNull();
    expect(findLearningCourse(undefined)).toBeNull();
  });
  it("findLearningModule / listLearningModules: unknown course or module → null / []", () => {
    expect(findLearningModule("791381", "791381-m07")).toEqual({ moduleId: "791381-m07", title: "عناوين IP", order: 3 });
    expect(findLearningModule("791381", "791381-m03")).toEqual({ moduleId: "791381-m03", title: "برمجة السويتش CLI و VLAN", order: 15 });
    expect(findLearningModule("791381", "791381-m19")).toEqual({ moduleId: "791381-m19", title: "إدارة VLAN: VTP", order: 16 });
    expect(findLearningModule("791381", "791381-m04")).toEqual({ moduleId: "791381-m04", title: "Trunk و Router on a Stick", order: 17 });
    expect(findLearningModule("791381", "791381-m05")).toEqual({ moduleId: "791381-m05", title: "مرجع أوامر Cisco", order: 23 });   // Batch 9 completed the historical id in place
    expect(findLearningModule("791381", "791381-m06")).toEqual({ moduleId: "791381-m06", title: "قوائم التحكم ACL", order: 27 });   // Batch 10 completed the historical id in place
    expect(findLearningModule("791381", "791381-m28")).toEqual({ moduleId: "791381-m28", title: "الملخّص الشامل", order: 28 });   // the final summary, the last module
    expect(findLearningModule("791381", "791381-m31")).toBeNull();
    expect(findLearningModule("999999", "791381-m01")).toBeNull();
    expect(listLearningModules("999999")).toEqual([]);
  });
});

describe("registry — canonicalizeLearningModuleIds (storage-side, never throws)", () => {
  it("re-orders into canonical order, drops duplicates, blanks and unknown ids", () => {
    expect(canonicalizeLearningModuleIds("791381", ["791381-m10", "791381-m07", " 791381-m01 ", "791381-m01", "", null, "791381-m31", "791381-m999"])).toEqual(["791381-m01", "791381-m07", "791381-m10"]);
    expect(canonicalizeLearningModuleIds("791381", ["791381-m28", "791381-m06", "791381-m01"])).toEqual(["791381-m01", "791381-m06", "791381-m28"]);   // final summary: m28 canonicalizes LAST (order 28)
    expect(canonicalizeLearningModuleIds("791381", ["791381-m06", "791381-m25", "791381-m01"])).toEqual(["791381-m01", "791381-m25", "791381-m06"]);   // Batch 10: m06 canonicalizes LAST (order 27), never by its id
    expect(canonicalizeLearningModuleIds("791381", ["791381-m04", "791381-m19", "791381-m03"])).toEqual(["791381-m03", "791381-m19", "791381-m04"]);   // Batch 7: by order 15 → 16 → 17, never by id
    expect(canonicalizeLearningModuleIds("791381", ["791381-m03", "791381-m01"])).toEqual(["791381-m01", "791381-m03"]);   // Batch 6: m03 canonicalizes LAST (order 15), never by its id
    expect(canonicalizeLearningModuleIds("791381", M.slice().reverse())).toEqual(M);
    expect(canonicalizeLearningModuleIds("791381", ["791381-m12", "791381-m11"])).toEqual(["791381-m11", "791381-m12"]);
    expect(canonicalizeLearningModuleIds("791381", ["791381-m13", "791381-m12"])).toEqual(["791381-m12", "791381-m13"]);
    expect(canonicalizeLearningModuleIds("791381", ["791381-m16", "791381-m14", "791381-m15", "791381-m13"])).toEqual(["791381-m13", "791381-m14", "791381-m15", "791381-m16"]);
    expect(canonicalizeLearningModuleIds("791381", ["791381-m18", "791381-m17", "791381-m16"])).toEqual(["791381-m16", "791381-m17", "791381-m18"]);
  });
  it("[] / non-array / unknown course → []", () => {
    expect(canonicalizeLearningModuleIds("791381", [])).toEqual([]);
    expect(canonicalizeLearningModuleIds("791381", "791381-m01")).toEqual([]);
    expect(canonicalizeLearningModuleIds("999999", M)).toEqual([]);
  });
});

describe("registry — validateLearningModuleIds (request-side, throws httpStatus 400)", () => {
  const status = fn => { try { fn(); return null; } catch (e) { return e.httpStatus; } };
  it("accepts any subset in any order and returns canonical order; [] is valid (attached, nothing released)", () => {
    expect(validateLearningModuleIds("791381", ["791381-m07", "791381-m01"])).toEqual(["791381-m01", "791381-m07"]);
    expect(validateLearningModuleIds("791381", [])).toEqual([]);
    expect(validateLearningModuleIds("791381", undefined)).toEqual([]);
    expect(validateLearningModuleIds("791381", ["791381-m02", "791381-m02"])).toEqual(["791381-m02"]);   // duplicates normalize
    expect(validateLearningModuleIds("791381", ["791381-m12", "791381-m11"])).toEqual(["791381-m11", "791381-m12"]);   // Units 7–8 canonicalize by registry order
    expect(validateLearningModuleIds("791381", ["791381-m13", "791381-m12"])).toEqual(["791381-m12", "791381-m13"]);   // Batch 3 canonicalizes after Unit 8
    expect(validateLearningModuleIds("791381", ["791381-m16", "791381-m15", "791381-m14"])).toEqual(["791381-m14", "791381-m15", "791381-m16"]);   // Batch 4 canonicalizes by registry order
    expect(validateLearningModuleIds("791381", ["791381-m18", "791381-m17"])).toEqual(["791381-m17", "791381-m18"]);   // Batch 5 canonicalizes by registry order
    expect(validateLearningModuleIds("791381", ["791381-m03", "791381-m02", "791381-m18"])).toEqual(["791381-m02", "791381-m18", "791381-m03"]);   // Batch 6: m03 after m18 by order 15, not between m02 and m07
  });
  it("unknown course → 400; unknown module → 400; non-manifest id → 400; non-array → 400", () => {
    expect(status(() => validateLearningModuleIds("794589", []))).toBe(400);
    expect(status(() => validateLearningModuleIds("791381", ["791381-m999"]))).toBe(400);
    expect(status(() => validateLearningModuleIds("791381", ["791381-m31"]))).toBe(400);
    expect(status(() => validateLearningModuleIds("791381", ["791381-m28"]))).toBeNull();   // final summary: m28 is publishable
    expect(status(() => validateLearningModuleIds("791381", ["791381-m06"]))).toBeNull();   // Batch 10: m06 is publishable
    expect(status(() => validateLearningModuleIds("791381", ["791381-m05"]))).toBeNull();   // Batch 9: m05 is publishable
    expect(status(() => validateLearningModuleIds("791381", ["791381-m03"]))).toBeNull();   // Batch 6: m03 is publishable
    expect(validateLearningModuleIds("791381", ["791381-m04", "791381-m19"])).toEqual(["791381-m19", "791381-m04"]);   // Batch 7: m19 and m04 are publishable, canonical by order
    expect(status(() => validateLearningModuleIds("791381", "791381-m01"))).toBe(400);
  });
});
