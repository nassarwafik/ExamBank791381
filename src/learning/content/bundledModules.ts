// Learning Materials — the BUNDLED module bodies: one `import()` per module of the authored TypeScript content.
//
// Phase L.6a — production code never imports this file: in the deployed app every module body is served by the API after the
// publication check (GET /api/learning-content/{course}/{module}, see moduleBodySource.server.ts), so no module body is a public
// asset. This loader is used only where the authored source itself is the input:
//   • the build scripts that generate the server's data (scripts/build-learning-content.mjs, build-learning-study-index.mjs);
//   • the sync tests that pin that data to the content;
//   • the test environment, where moduleBodySource.ts resolves to moduleBodySource.bundled.ts (vite.config.ts).
// The production bundle is checked to carry no module body (scripts/check-bundle-budget.mjs).
import type { ContentModule } from "./types";
import { LearningContentError } from "./registry";
import { withExtras } from "./791381/extra";

type ModuleLoader = () => Promise<{ default: ContentModule }>;

// Module BODY loaders per course. Each converted module body is registered here as its own
// `import("./791381/modules/<id>")` chunk (m01, m02, m07–m18, m03, m19, m04, m20–m22, m23, m24, m05, m25–m27, m06 and m28 today — every
// module of the 791381 manifest); a manifest module without an entry would be skeleton-only and the Reader would show it as «قيد الإعداد».
export const COURSE_MODULE_LOADERS: Record<string, Record<string, ModuleLoader>> = {
  // REAL module bodies, each its own lazy chunk; the main bundle imports none of these eagerly.
  //   m01 — Unit 1 (PDF 7–13), complete (Phase 3B)
  //   m02 — Unit 2 (PDF 14–23), complete (Phase 3B–3D)
  //   m07 — Unit 3 «عناوين IP» (PDF 24–33), complete (Phase 3E). It is `m07` (the next free stable module id), NOT
  //         `m03`: the historical m03 skeleton (CLI/VLAN, PDF 123+) keeps its id; reading position comes from `order`.
  //   m08 — Unit 4 «Class و Subnet و CIDR» (PDF 34–46), m09 — Unit 5 «أجهزة الشبكات» (PDF 48–56; PDF 47 is the batch
  //         divider), m10 — Unit 6 «أنواع شبكات الاتصال» (PDF 57–60): complete (Units 4–6 phase), orders 4–6.
  //   m11 — Unit 7 «الكوابل وعنوان MAC» (PDF 61–65), m12 — Unit 8 «أنواع الرسائل» + the batch-2 summary (PDF 66–75):
  //         complete (Units 7–8 phase), orders 7–8.
  //   m13 — Batch 3 «نماذج الاتصال · OSI و TCP/IP» (PDF 77–86; PDF 76 is the batch divider): complete, order 9.
  //   m14 — Batch 4 «البروتوكولات» (PDF 87–92): complete, order 10.
  //   m15 — Batch 4 «أوامر فحص الشبكة» (PDF 93–97): complete, order 11.
  //   m16 — Batch 4 «المجالات والمفاهيم» (PDF 98–106): complete, order 12.
  //   m17 — Batch 5 «أمان الشبكات» (PDF 108–115; PDF 107 is the part cover): complete, order 13.
  //   m18 — Batch 5 «تجزئة البيانات» (PDF 116–119): complete, order 14.
  //   m03 — Batch 6 «برمجة السويتش CLI و VLAN» (PDF 121–138; PDF 120 is the batch cover): the historical Phase-2
  //         skeleton COMPLETED IN PLACE (same id, title, lesson l01 and historical page ids p01/p02), order 15.
  //   m19 — Batch 7 «إدارة VLAN: VTP» (PDF 140–144; PDF 139 is the section cover): NEW stable id, order 16.
  //   m04 — Batch 7 «Trunk و Router on a Stick» (PDF 146–157; PDF 145 is the section cover): the historical Phase-2
  //         skeleton COMPLETED IN PLACE (same id, title, lesson l01 and historical page id p01), order 17.
  //   m20 — Batch 8 «Wi-Fi والشبكات اللاسلكية» (PDF 159–165; PDF 158 is the fifth-batch cover): NEW stable id, order 18.
  //   m21 — Batch 8 «IPv6 والمنافذ» (PDF 166–168): NEW stable id, order 19.
  //   m22 — Batch 8 «بروتوكول DHCP» (PDF 169–179; the first module with interactive CLI exercises): NEW stable id, order 20.
  //   m23 — Batch 9 «Port Security» (PDF 180–184): NEW stable id, order 21.
  //   m24 — Batch 9 «حماية أجهزة Cisco» (PDF 185–191): NEW stable id, order 22.
  //   m05 — Batch 9 «مرجع أوامر Cisco» (PDF 192–199): the historical Phase-2 skeleton COMPLETED IN PLACE (same id,
  //         title, lesson l01 and historical page ids p01/p02), order 23.
  //   m25 — Batch 10 «مراجعة الأوامر» (PDF 200 cover + 201–206): NEW stable id, order 24.
  //   m26 — Batch 10 «الشبكة الواسعة WAN» (PDF 207–209): NEW stable id, order 25.
  //   m27 — Batch 10 «بروتوكولات التوجيه» (PDF 210–222): NEW stable id, order 26.
  //   m06 — Batch 10 «قوائم التحكم ACL» (PDF 223–229): the historical Phase-2 skeleton COMPLETED IN PLACE (same id,
  //         title, lesson l01 and historical page id p01), order 27.
  //   m28 — Final summary «الملخّص الشامل» (PDF 230 cover + 231–263; PDF 264 back cover not converted): NEW stable id,
  //         order 28, the LAST module (fills the manifest's «summary» batch).
  // Every skeleton module of the Phase-2 manifest now has a body; nothing is shown as «قيد الإعداد».
  "791381": {
    "791381-m01": () => withExtras(import("./791381/modules/m01")),
    "791381-m02": () => withExtras(import("./791381/modules/m02")),
    "791381-m07": () => withExtras(import("./791381/modules/m07")),
    "791381-m08": () => withExtras(import("./791381/modules/m08")),
    "791381-m09": () => withExtras(import("./791381/modules/m09")),
    "791381-m10": () => withExtras(import("./791381/modules/m10")),
    "791381-m11": () => withExtras(import("./791381/modules/m11")),
    "791381-m12": () => withExtras(import("./791381/modules/m12")),
    "791381-m13": () => withExtras(import("./791381/modules/m13")),
    "791381-m14": () => withExtras(import("./791381/modules/m14")),
    "791381-m15": () => withExtras(import("./791381/modules/m15")),
    "791381-m16": () => withExtras(import("./791381/modules/m16")),
    "791381-m17": () => withExtras(import("./791381/modules/m17")),
    "791381-m18": () => withExtras(import("./791381/modules/m18")),
    "791381-m03": () => withExtras(import("./791381/modules/m03")),
    "791381-m19": () => withExtras(import("./791381/modules/m19")),
    "791381-m04": () => withExtras(import("./791381/modules/m04")),
    "791381-m20": () => withExtras(import("./791381/modules/m20")),
    "791381-m21": () => withExtras(import("./791381/modules/m21")),
    "791381-m22": () => withExtras(import("./791381/modules/m22")),
    "791381-m23": () => withExtras(import("./791381/modules/m23")),
    "791381-m24": () => withExtras(import("./791381/modules/m24")),
    "791381-m05": () => withExtras(import("./791381/modules/m05")),
    "791381-m25": () => withExtras(import("./791381/modules/m25")),
    "791381-m26": () => withExtras(import("./791381/modules/m26")),
    "791381-m27": () => withExtras(import("./791381/modules/m27")),
    "791381-m06": () => withExtras(import("./791381/modules/m06")),
    "791381-m28": () => withExtras(import("./791381/modules/m28")),
    "791381-m29": () => withExtras(import("./791381/modules/m29")),
    "791381-m30": () => withExtras(import("./791381/modules/m30")),
  },
  // 791381s — the summary booklet «أوراق تلخيص للمراجعة»: module mNN = the booklet's section NN (m00 = its cover / introduction),
  // a verbatim, book-only conversion of booklet PDF pages 1 and 4–112 (the contents pages 2–3 and the blank note pages 113–122 are not
  // content).
  "791381s": {
    "791381s-m00": () => import("./791381s/modules/m00"),
    "791381s-m01": () => import("./791381s/modules/m01"),
    "791381s-m02": () => import("./791381s/modules/m02"),
    "791381s-m03": () => import("./791381s/modules/m03"),
    "791381s-m04": () => import("./791381s/modules/m04"),
    "791381s-m05": () => import("./791381s/modules/m05"),
    "791381s-m06": () => import("./791381s/modules/m06"),
    "791381s-m07": () => import("./791381s/modules/m07"),
    "791381s-m08": () => import("./791381s/modules/m08"),
    "791381s-m09": () => import("./791381s/modules/m09"),
    "791381s-m10": () => import("./791381s/modules/m10"),
    "791381s-m11": () => import("./791381s/modules/m11"),
    "791381s-m12": () => import("./791381s/modules/m12"),
    "791381s-m13": () => import("./791381s/modules/m13"),
    "791381s-m14": () => import("./791381s/modules/m14"),
    "791381s-m15": () => import("./791381s/modules/m15"),
    "791381s-m16": () => import("./791381s/modules/m16"),
    "791381s-m17": () => import("./791381s/modules/m17"),
    "791381s-m18": () => import("./791381s/modules/m18"),
    "791381s-m19": () => import("./791381s/modules/m19"),
    "791381s-m20": () => import("./791381s/modules/m20"),
    "791381s-m21": () => import("./791381s/modules/m21"),
    "791381s-m22": () => import("./791381s/modules/m22"),
    "791381s-m23": () => import("./791381s/modules/m23"),
    "791381s-m24": () => import("./791381s/modules/m24"),
    "791381s-m25": () => import("./791381s/modules/m25"),
    "791381s-m26": () => import("./791381s/modules/m26"),
    "791381s-m27": () => import("./791381s/modules/m27"),
    "791381s-m28": () => import("./791381s/modules/m28"),
    "791381s-m29": () => import("./791381s/modules/m29"),
    "791381s-m30": () => import("./791381s/modules/m30"),
    "791381s-m31": () => import("./791381s/modules/m31"),
    "791381s-m32": () => import("./791381s/modules/m32"),
    "791381s-m33": () => import("./791381s/modules/m33"),
    "791381s-m34": () => import("./791381s/modules/m34"),
    "791381s-m35": () => import("./791381s/modules/m35"),
    "791381s-m36": () => import("./791381s/modules/m36"),
    "791381s-m37": () => import("./791381s/modules/m37"),
    "791381s-m38": () => import("./791381s/modules/m38"),
    "791381s-m39": () => import("./791381s/modules/m39"),
    "791381s-m40": () => import("./791381s/modules/m40"),
    "791381s-m41": () => import("./791381s/modules/m41"),
    "791381s-m42": () => import("./791381s/modules/m42"),
  },
  // 899371 — «أسس علم الحاسوب»: module mNN = chapter NN (m00 = the opening), generated from the owner's Word source
  // (scripts/convert-899371.mjs). P2: m00–m04 · P3: m05–m12.
  "899371": {
    "899371-m00": () => import("./899371/modules/m00"),
    "899371-m01": () => import("./899371/modules/m01"),
    "899371-m02": () => import("./899371/modules/m02"),
    "899371-m03": () => import("./899371/modules/m03"),
    "899371-m04": () => import("./899371/modules/m04"),
    "899371-m05": () => import("./899371/modules/m05"),
    "899371-m06": () => import("./899371/modules/m06"),
    "899371-m07": () => import("./899371/modules/m07"),
    "899371-m08": () => import("./899371/modules/m08"),
    "899371-m09": () => import("./899371/modules/m09"),
    "899371-m10": () => import("./899371/modules/m10"),
    "899371-m11": () => import("./899371/modules/m11"),
    "899371-m12": () => import("./899371/modules/m12"),
  },
  // BEGIN 899271 (generated by scripts/build-automata-course.mjs — do not edit by hand)
  "899271": {
    "899271-m01": () => import("./899271/modules/m01"),
    "899271-m02": () => import("./899271/modules/m02"),
    "899271-m03": () => import("./899271/modules/m03"),
    "899271-m04": () => import("./899271/modules/m04"),
    "899271-m05": () => import("./899271/modules/m05"),
    "899271-m06": () => import("./899271/modules/m06"),
    "899271-m07": () => import("./899271/modules/m07"),
    "899271-m08": () => import("./899271/modules/m08"),
    "899271-m09": () => import("./899271/modules/m09"),
    "899271-m10": () => import("./899271/modules/m10"),
    "899271-m11": () => import("./899271/modules/m11"),
  },
  // END 899271
  // BEGIN 899271d (generated by scripts/build-ds-course.mjs — do not edit by hand)
  "899271d": {
    "899271d-m00": () => import("./899271d/modules/m00"),
    "899271d-m01": () => import("./899271d/modules/m01"),
    "899271d-m02": () => import("./899271d/modules/m02"),
    "899271d-m03": () => import("./899271d/modules/m03"),
    "899271d-m04": () => import("./899271d/modules/m04"),
    "899271d-m05": () => import("./899271d/modules/m05"),
    "899271d-m06": () => import("./899271d/modules/m06"),
    "899271d-m07": () => import("./899271d/modules/m07"),
    "899271d-m08": () => import("./899271d/modules/m08"),
  },
  // END 899271d
  // BEGIN 791283 (generated by scripts/build-hw-course.mjs — do not edit by hand)
  "791283": {
    "791283-m01": () => import("./791283/modules/m01"),
    "791283-m02": () => import("./791283/modules/m02"),
    "791283-m03": () => import("./791283/modules/m03"),
    "791283-m04": () => import("./791283/modules/m04"),
  },
  // END 791283
  // BEGIN 883589w (generated by scripts/build-web-course.mjs — do not edit by hand)
  "883589w": {
    "883589w-m01": () => import("./883589w/modules/m01"),
    "883589w-m02": () => import("./883589w/modules/m02"),
    "883589w-m03": () => import("./883589w/modules/m03"),
    "883589w-m04": () => import("./883589w/modules/m04"),
    "883589w-m05": () => import("./883589w/modules/m05"),
    "883589w-m06": () => import("./883589w/modules/m06"),
    "883589w-m07": () => import("./883589w/modules/m07"),
    "883589w-m08": () => import("./883589w/modules/m08"),
    "883589w-m09": () => import("./883589w/modules/m09"),
    "883589w-m10": () => import("./883589w/modules/m10"),
    "883589w-m11": () => import("./883589w/modules/m11"),
    "883589w-m12": () => import("./883589w/modules/m12"),
    "883589w-m13": () => import("./883589w/modules/m13"),
    "883589w-m14": () => import("./883589w/modules/m14"),
    "883589w-m15": () => import("./883589w/modules/m15"),
    "883589w-m16": () => import("./883589w/modules/m16"),
    "883589w-m17": () => import("./883589w/modules/m17"),
    "883589w-m18": () => import("./883589w/modules/m18"),
    "883589w-m19": () => import("./883589w/modules/m19"),
    "883589w-m20": () => import("./883589w/modules/m20"),
    "883589w-m21": () => import("./883589w/modules/m21"),
    "883589w-m22": () => import("./883589w/modules/m22"),
    "883589w-m23": () => import("./883589w/modules/m23"),
    "883589w-m24": () => import("./883589w/modules/m24"),
  },
  // END 883589w
  // BEGIN 791381b (generated by scripts/build-bagrut-course.mjs — do not edit by hand)
  "791381b": {
    "791381b-m03": () => import("./791381b/modules/m03"),
    "791381b-m02": () => import("./791381b/modules/m02"),
    "791381b-m01": () => import("./791381b/modules/m01"),
    "791381b-m04": () => import("./791381b/modules/m04"),
    "791381b-m05": () => import("./791381b/modules/m05"),
    "791381b-m06": () => import("./791381b/modules/m06"),
    "791381b-m07": () => import("./791381b/modules/m07"),
    "791381b-m08": () => import("./791381b/modules/m08"),
    "791381b-m09": () => import("./791381b/modules/m09"),
    "791381b-m10": () => import("./791381b/modules/m10"),
    "791381b-m11": () => import("./791381b/modules/m11"),
    "791381b-m12": () => import("./791381b/modules/m12"),
  },
  // END 791381b
  // BEGIN 899371b (generated by scripts/build-bagrut-course.mjs — do not edit by hand)
  "899371b": {
    "899371b-m04": () => import("./899371b/modules/m04"),
    "899371b-m02": () => import("./899371b/modules/m02"),
    "899371b-m01": () => import("./899371b/modules/m01"),
    "899371b-m03": () => import("./899371b/modules/m03"),
    "899371b-m05": () => import("./899371b/modules/m05"),
    "899371b-m06": () => import("./899371b/modules/m06"),
    "899371b-m07": () => import("./899371b/modules/m07"),
    "899371b-m08": () => import("./899371b/modules/m08"),
    "899371b-m09": () => import("./899371b/modules/m09"),
    "899371b-m10": () => import("./899371b/modules/m10"),
  },
  // END 899371b
  // BEGIN 899271b (generated by scripts/build-bagrut-course.mjs — do not edit by hand)
  "899271b": {
    "899271b-m03": () => import("./899271b/modules/m03"),
    "899271b-m02": () => import("./899271b/modules/m02"),
    "899271b-m01": () => import("./899271b/modules/m01"),
    "899271b-m04": () => import("./899271b/modules/m04"),
    "899271b-m05": () => import("./899271b/modules/m05"),
    "899271b-m06": () => import("./899271b/modules/m06"),
    "899271b-m07": () => import("./899271b/modules/m07"),
    "899271b-m08": () => import("./899271b/modules/m08"),
    "899271b-m09": () => import("./899271b/modules/m09"),
    "899271b-m10": () => import("./899271b/modules/m10"),
  },
  // END 899271b
  // BEGIN 9899271 (generated by scripts/build-bagrut-course.mjs — do not edit by hand)
  "9899271": {
    "9899271-m03": () => import("./9899271/modules/m03"),
    "9899271-m02": () => import("./9899271/modules/m02"),
    "9899271-m01": () => import("./9899271/modules/m01"),
    "9899271-m04": () => import("./9899271/modules/m04"),
    "9899271-m05": () => import("./9899271/modules/m05"),
    "9899271-m06": () => import("./9899271/modules/m06"),
    "9899271-m07": () => import("./9899271/modules/m07"),
    "9899271-m08": () => import("./9899271/modules/m08"),
    "9899271-m09": () => import("./9899271/modules/m09"),
    "9899271-m10": () => import("./9899271/modules/m10"),
  },
  // END 9899271
};

/** Load a single module BODY from the authored source. Throws for an unknown course/module. */
export async function loadBundledModuleContent(courseId: string, moduleId: string): Promise<ContentModule> {
  const perCourse = COURSE_MODULE_LOADERS[courseId];
  if (!perCourse) throw new LearningContentError("unknown-course", `no content registered for course "${courseId}"`);
  const loader = perCourse[moduleId];
  if (!loader) throw new LearningContentError("unknown-module", `no body registered for module "${moduleId}" of course "${courseId}"`);
  return (await loader()).default;
}
