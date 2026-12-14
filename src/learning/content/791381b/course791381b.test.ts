// BGB1 (docs/enterprise-bagrut-exam-books.md) — «791381 حلول امتحانات بجروت» is an independent course:
//   • identity — the catalog card with the owner's name for it, every id prefixed `791381b-`; the overview's sections equal the
//     manifest's batches; the app's body list, the server registry and the committed page index agree; the networks tool set;
//   • the committed files are exactly what scripts/build-bagrut-course.mjs produces from the authored exams (no hand edit);
//   • the manifest is the one derived from the bodies; the whole course passes the content validator;
//   • the owner's rules: the exam is «book» (sourced to the exam PDF page), every answer is the teacher's and in REVEAL mode with its
//     worked solution; a multiple-choice question has exactly one right option; the specialisation «التطبيقات الغرافية» is left out;
//   • what the browser is given: no option flag, answer, accepted spelling or solution in a served body; the check index shows a
//     written answer exactly as authored;
//   • every drawing is a protected image of this course that exists, is small, and is used.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "fs";
import { fileURLToPath } from "url";
import manifest from "./manifest";
import { COURSE_CONTENT_MODULE_IDS, registeredCourseIds } from "../registry";
import { loadBundledModuleContent } from "../bundledModules";
import { deriveManifest, LEARNING_CONTENT_SCHEMA_VERSION, type ContentBlock, type ContentModule, type LearningCourseContent } from "../types";
import { validateLearningCourseContent } from "../validation";
import { findLearningCourse } from "../../catalog";
import { buildPageIndex } from "../../progress/buildPageIndex";
import { COURSE_STUDENT_TOOLS } from "../../../studentTools/courseTools";
// @ts-expect-error — the server registry is an untyped CommonJS module; it is imported here on purpose to cross-check it.
import * as apiRegistry from "../../../../api/src/lib/learning-materials-registry.js";
// @ts-expect-error — plain ESM authoring tool; untyped on purpose.
import { render } from "../../../../scripts/build-bagrut-course.mjs";
// @ts-expect-error — plain ESM authoring data; untyped on purpose.
import { LAB_PROOFS } from "../../../../scripts/bagrut-course/791381b/index.mjs";
import type { NetworkBuildConfig, SimulationBlock } from "../types";
import { networkBuildKey, type StudyActivityKey } from "../../study/eligibility";
import { judgeNetworkBuild } from "../../lab/networkBuildJudge";

const CID = "791381b";
const server = apiRegistry as unknown as { listLearningModules: (c: string) => { moduleId: string; title: string; order: number }[] };
const root = (rel: string) => fileURLToPath(new URL("../../../../" + rel, import.meta.url));
async function loadAll(): Promise<ContentModule[]> {
  const out: ContentModule[] = [];
  for (const m of manifest.modules) out.push(await loadBundledModuleContent(CID, m.id));
  return out;
}
const pagesOf = (mods: ContentModule[]) => mods.flatMap(m => m.lessons.flatMap(l => l.pages));
type Practice = Extract<ContentBlock, { type: "practice" }>;
const practicesOf = (mods: ContentModule[]) => pagesOf(mods).flatMap(p => p.blocks).filter((b): b is Practice => b.type === "practice");

describe("791381b — identity and registration", () => {
  it("is a catalog course with its card: the owner's name for it", () => {
    expect(findLearningCourse(CID)).toMatchObject({ title: "791381 حلول امتحانات بجروت", subject: "أنظمة محوسبة", status: "available" });
    expect(registeredCourseIds()).toContain(CID);
    expect(manifest.courseId).toBe(CID);
    expect(manifest.title).toBe(findLearningCourse(CID)!.title);
    for (const m of manifest.modules) expect(m.id.startsWith(CID + "-m"), m.id).toBe(true);
  });
  it("the overview's sections are the manifest's batches, and every exam is in exactly one", () => {
    expect(manifest.batches!.map(b => ({ id: b.id, label: b.label }))).toEqual(findLearningCourse(CID)!.overviewBatches);
    expect([...manifest.batches!.flatMap(b => b.moduleIds)].sort()).toEqual(manifest.modules.map(m => m.id).sort());
  });
  it("the app's body list, the manifest and the server registry name the same modules; the page index is the derived one", () => {
    expect([...COURSE_CONTENT_MODULE_IDS[CID]]).toEqual(manifest.modules.map(m => m.id));
    expect(server.listLearningModules(CID)).toEqual(manifest.modules.map(m => ({ moduleId: m.id, title: m.title, order: m.order })));
    const committed = JSON.parse(readFileSync(root("api/src/data/learning-pages/" + CID + ".json"), "utf8"));
    expect(committed).toEqual(buildPageIndex(manifest));
  });
  it("offers the networks tools of 791381, «مختبر الشبكات» among them", () => {
    expect(COURSE_STUDENT_TOOLS[CID]).toBe(COURSE_STUDENT_TOOLS["791381"]);
    expect(COURSE_STUDENT_TOOLS[CID].tools.map(t => t.id)).toContain("networkLab");
  });
});

describe("791381b — generated, never hand-edited", () => {
  it("every committed file equals what the generator produces from the authored exams", async () => {
    const files = (await render(CID)) as Record<string, string>;
    expect(Object.keys(files).length).toBe(manifest.modules.length + 5);   // one module file each, the manifest, and the four lists
    for (const [rel, text] of Object.entries(files)) expect(readFileSync(root(rel), "utf8"), rel).toBe(text);
  });
});

describe("791381b — the bodies", () => {
  it("the manifest is exactly the one derived from the bodies", async () => {
    const mods = await loadAll();
    const derived = deriveManifest({ schemaVersion: LEARNING_CONTENT_SCHEMA_VERSION, courseId: CID, title: manifest.title, direction: "rtl", modules: mods });
    expect(JSON.parse(JSON.stringify(derived.modules))).toEqual(JSON.parse(JSON.stringify(manifest.modules)));
  });
  it("the whole course passes the content validator with no issue", async () => {
    const course: LearningCourseContent = { schemaVersion: LEARNING_CONTENT_SCHEMA_VERSION, courseId: CID, title: manifest.title, direction: "rtl", modules: await loadAll() };
    expect(validateLearningCourseContent(course)).toEqual([]);
  });
  it("the exam is the book (sourced to its PDF page); every answer is the teacher's, in reveal mode, with its worked solution", async () => {
    const mods = await loadAll();
    for (const p of pagesOf(mods)) {
      expect(p.source.sourceId, p.id).toBe(CID);
      expect(p.source.pdfPageStart, p.id).toBeGreaterThan(0);
      for (const b of p.blocks) {
        if (b.type === "practice" || b.type === "callout" || b.type === "simulation") expect(b.origin, b.id).toBe("teacher-enrichment");   // BGB3: «جرّب في المختبر»
        else expect(b.origin, b.id).toBe("book");
      }
    }
    const practices = practicesOf(mods);
    expect(practices.length).toBeGreaterThan(0);
    for (const b of practices) {
      expect(b.reveal, b.id).toBe(true);
      expect(b.question.feedback?.explanation?.trim(), b.id).toBeTruthy();
      if (b.question.kind === "multipleChoice") expect(b.question.options.filter(o => o.correct === true).length, b.id).toBe(1);
      if (b.question.kind === "shortInput") expect(b.question.answer?.trim(), b.id).toBeTruthy();
    }
  });
  it("summer 2024: questions 1–25 and the sixteen items of question 26 — never question 27 («التطبيقات الغرافية»)", async () => {
    const [m] = (await loadAll()).filter(x => x.id === CID + "-m01");
    const titles = pagesOf([m]).map(p => p.title);
    for (let n = 1; n <= 25; n++) expect(titles.some(t => t.startsWith("السؤال " + n + " —")), "Q" + n).toBe(true);
    for (const item of ["أ", "ب", "ج", "د", "هـ", "و", "ز", "ح", "ط", "ي", "ي أ", "ي ب", "ي ج", "ي د", "ط و", "ط ز"]) {
      expect(titles.filter(t => t.startsWith("السؤال 26 " + item + " —")).length, "26 " + item).toBe(1);
    }
    expect(JSON.stringify(m)).not.toMatch(/السؤال 27/);
  });
  // BGB2: the remaining exams of نموذج 791381, grouped by their structure; the graphics specialisation (D1) is never in the book —
  // in 2024 its question is 27, in 2025 24, in 2026 26; the older exams (2019–2023) have no such chapter.
  const EXAMS: [string, string, string, number][] = [   // module, title, batch, the question numbers every exam must have (1..n)
    ["m03", "بجروت صيف 2026", "b1", 24], ["m02", "بجروت صيف 2025", "b1", 22], ["m01", "بجروت صيف 2024", "b1", 25],
    ["m04", "بجروت صيف 2023", "b2", 32], ["m05", "بجروت صيف موعد خاص 2022", "b2", 32],
    ["m06", "بجروت صيف 2021", "b3", 7], ["m07", "بجروت صيف 2021 — موعد العاجزين", "b3", 7], ["m08", "بجروت صيف 2020", "b3", 7], ["m09", "بجروت صيف 2019", "b3", 7],
  ];
  it("BGB2: nine exams, newest first, each in the batch of its structure, with every question of the exam", async () => {
    expect(manifest.modules.map(m => m.id)).toEqual(EXAMS.map(([m]) => CID + "-" + m));
    expect(manifest.modules.map(m => m.title)).toEqual(EXAMS.map(([, t]) => t));
    for (const [m, , batch] of EXAMS) expect(manifest.batches!.find(b => b.moduleIds.includes(CID + "-" + m))?.id, m).toBe(batch);
    const mods = await loadAll();
    for (const [m, , , last] of EXAMS) {
      const titles = pagesOf(mods.filter(x => x.id === CID + "-" + m)).map(p => p.title);
      for (let n = 1; n <= last; n++) expect(titles.some(t => new RegExp("^السؤال " + n + "( |$)").test(t)), m + " Q" + n).toBe(true);
    }
  });
  it("BGB2: every question page can be answered; the specialisation «التطبيقات الغرافية» is in no exam", async () => {
    for (const mod of await loadAll()) {
      for (const l of mod.lessons) for (const p of l.pages) {
        if (!p.title.startsWith("السؤال")) continue;
        const instructions = p.blocks.every(b => b.type !== "practice") && /طريقة الإجابة/.test(p.title);
        if (!instructions) expect(p.blocks.some(b => b.type === "practice"), p.id + " " + p.title).toBe(true);
      }
      expect(JSON.stringify(mod), mod.id).not.toMatch(/التطبيقات الغرافي|Photoshop|Illustrator|גרפיקה/);
    }
  });
});

// BGB3 (docs/enterprise-bagrut-exam-books.md §12): «جرّب في المختبر» — a build-the-network exercise after the answer of a question
// whose network the student can rebuild at the exam's own addresses. Every exercise is proven by the real judge in
// src/learning/lab/networkBuild.contract.test.ts (empty → no goal, solution → every goal); here, the place of each one, and the
// near-miss networks: each reaches every goal but exactly the ones it should miss — a goal named there really catches that mistake.
// Not every goal has a near-miss, and the lab cannot catch every wrong answer: §12.5 lists what it cannot (review RF1).
type Build = SimulationBlock & { config: NetworkBuildConfig };
const buildsOf = (mods: ContentModule[]) => pagesOf(mods).flatMap(p => p.blocks.filter((b): b is Build => b.type === "simulation" && b.simulationType === "network-build").map(b => ({ page: p, b })));
describe("791381b — BGB3: «جرّب في المختبر»", () => {
  it("the 34 exercises of the nine exams, by question page", async () => {
    expect(buildsOf(await loadAll()).map(({ page, b }) => page.id.slice(CID.length + 1) + " " + page.title + " → " + b.title)).toEqual([
      "m03-l03-p08 السؤال 25 ز — تعريف DHCP في الراوتر R0 → جرّب في المختبر: DHCP في الراوتر R0",
      "m03-l03-p11 السؤال 25 ي — OSPF وتوجيه ثابت في R3 → جرّب في المختبر: OSPF وتوجيه ثابت في R3",
      "m03-l03-p12 السؤال 25 ي أ — NAT overload: عناوين الرزم → جرّب في المختبر: NAT overload في Home_Router",
      "m02-l03-p02 السؤال 23 أ — الـ trunk في المفتاح → جرّب في المختبر: VLAN 10 وVLAN 20 في مفتاحين",
      "m02-l03-p08 السؤال 23 ز — قائمة وصول تمنع PC2 → جرّب في المختبر: القائمة 60 تمنع PC2",
      "m02-l03-p11 السؤال 23 ي — توجيه ثابت إلى PC1 → جرّب في المختبر: توجيه ثابت إلى شبكة PC1",
      "m02-l03-p12 السؤال 23 ي أ — OSPF في Router0 → جرّب في المختبر: Router0 ينشر شبكاته في OSPF",
      "m01-l03-p12 السؤال 26 ي أ — تعريف OSPF → جرّب في المختبر: OSPF في الراوتر R1",
      "m01-l03-p15 السؤال 26 ي د — قائمة وصول ACL → جرّب في المختبر: التوجيه الثابت وقائمة الوصول 30",
      "m01-l03-p17 السؤال 26 ط ز — Router-on-a-Stick → جرّب في المختبر: Router-on-a-Stick بعد الإصلاح",
      "m04-l04-p01 السؤال 25 — منع حركة الشبكة 192.168.1.0/24 → جرّب في المختبر: قائمة الوصول 20 تمنع الشبكة ⁦192.168.1.0/24⁩",
      "m04-l04-p02 السؤال 26 — تعريف OSPF في المنطقة 0 → جرّب في المختبر: تعريف OSPF في المنطقة 0",
      "m04-l04-p06 السؤال 30 — خادم DHCP لـ VLAN التلاميذ → جرّب في المختبر: منفذ فرعي وDHCP لـ VLAN التلاميذ",
      "m04-l04-p08 السؤال 32 — VLAN في SW1 والمنفذ الاحتياطي في SW2 → جرّب في المختبر: VLAN في SW1 والمنفذ بين المفتاحين",
      "m05-l04-p03 السؤال 27 — تعريف OSPF في R1 → جرّب في المختبر: عناوين منافذ الراوترين وOSPF في R1",
      "m05-l04-p04 السؤال 28 — قائمة ACL معيارية في R2 → جرّب في المختبر: قائمة ACL معيارية في R2",
      "m05-l04-p06 السؤال 30 — توجيه ثابت إلى الشركة XYZ → جرّب في المختبر: توجيه ثابت من ISP إلى الشركة XYZ",
      "m06-l03-p11 السؤال 4 هـ — تعريف خدمة DHCP في الراوتر Talmid → جرّب في المختبر: خدمة DHCP في الراوتر Talmid",
      "m06-l03-p22 السؤال 6 د — توجيه ستاتي في الراوتر R4 → جرّب في المختبر: التوجيه الثابت في الراوتر R4",
      "m06-l03-p24 السؤال 6 و — ضمّ الشبكة 192.168.90.0 إلى OSPF → جرّب في المختبر: ضمّ الشبكة ⁦192.168.90.0⁩ إلى OSPF",
      "m06-l04-p01 السؤال 7 أ — قائمة وصول معياريّة للشبكة 172.16.0.0/16 → جرّب في المختبر: قائمة وصول معياريّة للشبكة ⁦172.16.0.0/16⁩",
      "m07-l04-p01 السؤال 7 أ — تعريف حاسوب في الشبكة 192.168.10.24/29 → جرّب في المختبر: حاسوب في الشبكة ⁦192.168.10.24/29⁩",
      "m07-l04-p03 السؤال 7 ج — الأمر ip route → جرّب في المختبر: الأمر ⁦ip route⁩ في الراوتر R1",
      "m07-l04-p04 السؤال 7 د — port security في المفتاح SW2 → جرّب في المختبر: port security في المفتاح SW2",
      "m07-l04-p06 السؤال 7 و — كلمة المرور عند الاتصال بـ Telnet → جرّب في المختبر: كلمات المرور في المفتاح SW1",
      "m08-l03-p08 السؤال 5 أ — PC0 وPC5 لا يتواصلان → جرّب في المختبر: إصلاح الخطّ بين SW1 وSW2",
      "m08-l04-p01 السؤال 7 أ — Port Security في المفتاح SW2 → جرّب في المختبر: Port Security في المفتاح SW2",
      "m08-l04-p02 السؤال 7 ب — قائمة الوصول ALLOW-HTTP → جرّب في المختبر: قائمة الوصول ALLOW-HTTP",
      "m08-l04-p04 السؤال 7 د–هـ — كلمات المرور في المفتاح SW1 → جرّب في المختبر: عنوان الإدارة وكلمات المرور في SW1",
      "m09-l03-p16 السؤال 6 أ — العنوان via في التوجيه الثابت → جرّب في المختبر: التوجيه الثابت والعنوان via",
      "m09-l03-p19 السؤال 6 د — قائمة التوجّه MyAccessList → جرّب في المختبر: ترتيب الأسطر في قائمة الوصول",
      "m09-l04-p01 السؤال 7 أ — تعريف المفتاح خادم VTP → جرّب في المختبر: المفتاح الرئيسي خادم VTP",
      "m09-l04-p03 السؤال 7 ج — تعريف DOT1Q لـ VLAN12 → جرّب في المختبر: المنفذ الفرعي لـ VLAN12 في الراوتر SCHOOL",
      "m09-l04-p04 السؤال 7 د — خادم DHCP لشبكة Teachers → جرّب في المختبر: خادم DHCP لشبكة Teachers",
    ]);
  });
  it("each one comes after the question's own answer, has a unique title and a goal for every check", async () => {
    const all = buildsOf(await loadAll());
    expect(new Set(all.map(x => x.b.title)).size).toBe(all.length);
    for (const { page, b } of all) {
      expect(b.title.startsWith("جرّب في المختبر: "), b.id).toBe(true);
      expect(b.version, b.id).toBe(1);
      const last = page.blocks.findLastIndex(x => x.type === "practice");
      expect(last, b.id).toBeGreaterThanOrEqual(0);
      expect(page.blocks.indexOf(b), b.id).toBeGreaterThan(last);
      expect(b.config.task.goals.map(g => g.id), b.id).toEqual((b.config.checks ?? []).map(c => c.id));
    }
  });
  it("checked by the server, never counted in Study Strength (review RF1: the owner decides whether they count, §12.5)", async () => {
    const all = buildsOf(await loadAll());
    const check = JSON.parse(readFileSync(root(`api/src/data/learning-check/${CID}.json`), "utf8")) as { pages: Record<string, { activities: Record<string, { study?: boolean }> }> };
    const study = readFileSync(root(`api/src/data/learning-study/${CID}.json`), "utf8");
    for (const { page, b } of all) {
      expect(b.studyEligible, b.id).toBe(false);
      expect(check.pages[page.id]?.activities?.[b.id]?.study, b.id).toBe(false);      // checked: in the check index, not a study one
      expect(study.includes('"' + b.id + '"'), b.id).toBe(false);
    }
  });
  it("the text the browser is given before answering never prints an answer of its exam; the hints and the explanation only those of the pages it waits for", () => {
    const check = JSON.parse(readFileSync(root(`api/src/data/learning-check/${CID}.json`), "utf8")) as { pages: Record<string, { activities: Record<string, { shown?: string; key?: { kind?: string; accept?: string[]; answer?: unknown }; feedback?: { hints?: string[]; explanation?: string } }> }> };
    const norm = (t: unknown) => String(t ?? "").replace(/[\u2066-\u2069\u200e\u200f]/g, "").replace(/`/g, "").toLowerCase().replace(/\s+/g, " ").trim();
    // reviewed one by one (review RF1 … RF5): what an exercise must say to build its network, though it spells an answer of its exam
    const ALLOWED = new Set([
      // 2023 Q30 creates VLAN 20 on SW1 (its teachers' PC): «VLAN 20» is the exam's own number (dot1Q 20, `vlan 10` printed); the answer
      // of 32 أ is the command `vlan 20` — the token is the same
      "m04-l04-p06 vlan 20",
      // 2022 Q30's lab-only «world» network 8.8.8.0/24 (no port of السؤال 26): its mask is the same text as an answer of 26
      "m05-l04-p06 255.255.255.0",
    ]);
    const leaks: string[] = [];
    for (const m of manifest.modules) {
      const served = JSON.parse(readFileSync(root(`api/src/data/learning-content/${CID}/${m.id}.json`), "utf8")) as { lessons: { pages: { id: string; blocks: Record<string, unknown>[] }[] }[] };
      const pages = served.lessons.flatMap(l => l.pages);
      // what the exam itself prints anywhere in this exam (one module): not the exercises, and not the solver's callouts (a callout is
      // the book's text, not the exam's; review RF4 — a teacher note that named the answer made the answer look «printed by the exam»)
      const printed = norm(JSON.stringify(pages.flatMap(p => p.blocks).filter(b => b.simulationType !== "network-build" && b.type !== "callout")));
      for (const page of pages) for (const b of page.blocks.filter(x => x.simulationType === "network-build")) {
        // the pages the server waits for: its own, the earlier pages of its lesson (review RF4) and those it names (`waitAlso`, RF5)
        const waited = new Set([page.id, ...((b.afterPages as string[] | undefined) ?? [])]);
        const e = check.pages[page.id]?.activities[b.id as string];
        const task = (b.config as { task: { intro: string; goals: { label: string }[] } }).task;
        // before any answer: the whole exam (review RF5 — the 2019 hints gave a question of another section, the 2023 Q30 ones one two
        // pages on: the gate stopped at the lesson, and so did this guard)
        const before = norm([b.title, b.description, (b.fallback as { text?: string } | undefined)?.text, task.intro, ...task.goals.map(g => g.label)].join(" | "));
        // after a check: every page it does not wait for; and the hints never answer its own page (review RF2)
        const after = norm([...(e?.feedback?.hints ?? []), e?.feedback?.explanation].join(" | "));
        const hints = norm((e?.feedback?.hints ?? []).join(" | "));
        for (const q of pages) for (const [qid, a0] of Object.entries(check.pages[q.id]?.activities ?? {})) {
          if (a0.key?.kind === "network-build") continue;
          for (const a of [a0.shown, ...(a0.key?.accept ?? []), typeof a0.key?.answer === "string" ? a0.key.answer : null].map(norm)) {
            if (a.length < 4 || printed.includes(a)) continue;                       // shown by the exam itself
            const at = page.id.slice(CID.length + 1);
            if (before.includes(a) && !ALLOWED.has(at + " " + a)) leaks.push(at + " before answering: " + qid + " «" + a + "»");
            if (!waited.has(q.id) && after.includes(a)) leaks.push(at + " after a check, not waited: " + qid + " «" + a + "»");
            if (q === page && hints.includes(a)) leaks.push(at + " a hint: " + qid + " «" + a + "»");
          }
        }
      }
    }
    expect([...new Set(leaks)]).toEqual([]);
  });
  it("…nor names an option of the page's multiple-choice question, nor prints what sets its right option apart (review RF2)", () => {
    const check = JSON.parse(readFileSync(root(`api/src/data/learning-check/${CID}.json`), "utf8")) as { pages: Record<string, { activities: Record<string, { key?: { kind?: string; correct?: string[] }; feedback?: { hints?: string[] } }> }> };
    const norm = (t: unknown) => String(t ?? "").replace(/[\u2066-\u2069\u200e\u200f]/g, "").replace(/`/g, "").toLowerCase().replace(/\s+/g, " ").trim();
    // the Latin / number tokens of a text: commands, addresses, port names, passwords
    // a port is one token however it is spelled (g0/1.20, gi0/1.20, gigabitethernet0/1.20 and 0/1.20 are the same port; review RF3)
    const PORT_KIND = /^(?:gigabitethernet|fastethernet|ethernet|serial|gig|gi|fa)$/;     // «Fa 0/1», «gigabitEthernet 0/1.20»: the port is the number
    const port = (x: string) => x.replace(/^(?:gigabitethernet|fastethernet|ethernet|serial|gig|gi|fa|g|f|e|s)(?=\d+\/)/, "");
    const seq = (t: unknown) => norm(t).split(/[\s,،؛:;()«»"'—–]+/).map(x => port(x.replace(/\.+$/, ""))).filter(x => /[a-z0-9]/.test(x) && x.length >= 2 && !PORT_KIND.test(x));
    const toks = (t: unknown) => new Set(seq(t));
    // the lines of a text (a command per line), as their tokens in order; a text as one run of tokens, its lines cut by « | »
    const lines = (t: unknown) => String(t ?? "").split(/\n+/).map(l => seq(l).join(" ")).filter(l => l.includes(" "));
    const run = (parts: unknown[]) => " " + parts.map(p => seq(p).join(" ")).join(" | ") + " ";
    const NAMES_AN_OPTION = /الإمكاني|الإجابة الصحيحة|كما في الجواب|هذا هو الخلل|القول|العبارة رقم|\((?:أ|ب|ج|د|هـ|و)\)/;
    // a true / false statement is judged by a word, not by a token: the text never calls a statement right or wrong (review RF3)
    const JUDGES_A_STATEMENT = /غير صحيح|ليست? صحيح|صحيح أنّ|خاطئ/;
    type Mc = { id: string; question?: { kind?: string; options?: { id: string; text: string }[] } };
    const leaks: string[] = [];
    for (const m of manifest.modules) {
      const served = JSON.parse(readFileSync(root(`api/src/data/learning-content/${CID}/${m.id}.json`), "utf8")) as { lessons: { pages: { id: string; blocks: Record<string, unknown>[] }[] }[] };
      for (const page of served.lessons.flatMap(l => l.pages)) {
        const builds = page.blocks.filter(b => b.simulationType === "network-build");
        if (!builds.length) continue;
        const rest = page.blocks.filter(b => b.simulationType !== "network-build") as Mc[];
        // what the page shows anyway (its stem, figures, prompts), without the options
        const exam = rest.filter(b => (b as { type?: string }).type !== "callout");          // review RF4: callouts are not the exam
        const shown = toks(JSON.stringify(exam.map(b => b.question ? { ...b, question: { ...b.question, options: undefined } } : b)));
        const shownText = run(JSON.stringify(exam.map(b => b.question ? { ...b, question: { ...b.question, options: undefined } } : b)).split(/\\n|"/));
        for (const b of builds) {
          const task = (b.config as { task: { intro: string; goals: { label: string }[] } }).task;
          const raw = [b.title, b.description, task.intro, ...task.goals.map(g => g.label), ...(check.pages[page.id]?.activities[b.id as string]?.feedback?.hints ?? [])].join(" | ");
          const where = page.id.slice(CID.length + 1);
          if (NAMES_AN_OPTION.test(norm(raw))) leaks.push(where + " names an option: " + norm(raw).match(NAMES_AN_OPTION)![0]);
          const text = toks(raw);
          const rawLines = run(raw.split(/\n+|\||`/));
          for (const q of rest) {
            const key = check.pages[page.id]?.activities[q.id]?.key;
            if (key?.kind === "trueFalse" && JUDGES_A_STATEMENT.test(norm(raw))) leaks.push(where + " judges a statement: " + norm(raw).match(JUDGES_A_STATEMENT)![0]);
            if (key?.kind !== "multipleChoice" || !q.question?.options) continue;
            const right = q.question.options.filter(o => key.correct?.includes(o.id));
            const wrongOpts = q.question.options.filter(o => !key.correct?.includes(o.id));
            const wrong = new Set(wrongOpts.flatMap(o => [...toks(o.text)]));
            for (const o of right) for (const t of toks(o.text)) if (!wrong.has(t) && !shown.has(t) && text.has(t)) leaks.push(where + " " + t);
            // a whole line of the right option (a command with its values) that no wrong option has (review RF3)
            const wrongLines = new Set(wrongOpts.flatMap(o => lines(o.text)));
            for (const o of right) for (const l of lines(o.text)) if (!wrongLines.has(l) && !shownText.includes(" " + l + " ") && rawLines.includes(" " + l + " ")) leaks.push(where + " line: " + l);
          }
        }
      }
    }
    expect([...new Set(leaks)]).toEqual([]);
  });
  it("no teacher note is served on a page: it names the decided answer, so it travels with the worked solution (review RF4)", () => {
    const check = readFileSync(root(`api/src/data/learning-check/${CID}.json`), "utf8");
    let notes = 0;
    for (const m of manifest.modules) {
      const served = readFileSync(root(`api/src/data/learning-content/${CID}/${m.id}.json`), "utf8");
      expect(served.includes("ملاحظة للمعلم"), m.id).toBe(false);
      expect(/الإجابة المعتمدة/.test(served), m.id).toBe(false);
    }
    notes = (check.match(/ملاحظة للمعلم: /g) ?? []).length;
    expect(notes).toBe(25);
  });
  it("each teacher note joins the answer it is about (review RF5 — a note on the last blank, about the first, gave the first away)", () => {
    const check = JSON.parse(readFileSync(root(`api/src/data/learning-check/${CID}.json`), "utf8")) as { pages: Record<string, { activities: Record<string, { feedback?: { explanation?: string } }> }> };
    const withNote = Object.values(check.pages).flatMap(p => Object.entries(p.activities)).filter(([, a]) => /ملاحظة للمعلم: /.test(a.feedback?.explanation ?? "")).map(([id]) => id).sort();
    expect(withNote).toEqual([
      "m01-l02-p04-b01", "m02-l03-p08-b04", "m02-l03-p11-b04", "m03-l02-p18-b03", "m03-l03-p11-b07", "m03-l03-p11-b11", "m03-l03-p13-b03",
      "m04-l02-p05-b02", "m04-l03-p07-b03", "m04-l03-p07-b04", "m04-l03-p08-b05", "m04-l04-p01-b05", "m04-l04-p02-b01", "m05-l03-p08-b01",
      "m05-l04-p03-b06", "m05-l04-p03-b07", "m05-l04-p04-b12", "m05-l04-p07-b01", "m06-l03-p11-b04", "m06-l03-p16-b01", "m07-l03-p01-b04",
      "m07-l03-p16-b01", "m08-l02-p07-b03", "m08-l04-p03-b04", "m09-l03-p01-b02",
    ]);
  });
  it("the block ids stay where they were: a dropped note keeps its number, so no recorded answer moves (review RF5)", async () => {
    const all = buildsOf(await loadAll());
    expect(all.map(x => x.b.id).sort()).toEqual([
      "m01-l03-p12-b07", "m01-l03-p15-b06", "m01-l03-p17-b10", "m02-l03-p02-b05", "m02-l03-p08-b06", "m02-l03-p11-b06", "m02-l03-p12-b06",
      "m03-l03-p08-b09", "m03-l03-p11-b13", "m03-l03-p12-b08", "m04-l04-p01-b07", "m04-l04-p02-b03", "m04-l04-p06-b08", "m04-l04-p08-b14",
      "m05-l04-p03-b12", "m05-l04-p04-b14", "m05-l04-p06-b07", "m06-l03-p11-b07", "m06-l03-p22-b04", "m06-l03-p24-b05", "m06-l04-p01-b06",
      "m07-l04-p01-b04", "m07-l04-p03-b04", "m07-l04-p04-b07", "m07-l04-p06-b04", "m08-l03-p08-b06", "m08-l04-p01-b08", "m08-l04-p02-b05",
      "m08-l04-p04-b05", "m09-l03-p16-b04", "m09-l03-p19-b04", "m09-l04-p01-b08", "m09-l04-p03-b05", "m09-l04-p04-b07",
    ]);
  });
  it("every near-miss network misses exactly the goals it should (the real judge)", async () => {
    const all = buildsOf(await loadAll());
    const proofs = LAB_PROOFS as { of: { title: string; goalIds: Record<string, string> }; why: string; network: { config: unknown; actions: unknown[] }; fails: string[] }[];
    expect(proofs.length).toBeGreaterThanOrEqual(all.length);
    for (const { b } of all) expect(proofs.some(p => p.of.title === b.title), "a near-miss for " + b.title).toBe(true);
    for (const p of proofs) {
      const found = all.find(x => x.b.title === p.of.title);
      expect(found, p.why).toBeDefined();
      const key = networkBuildKey(found!.b) as Extract<StudyActivityKey, { kind: "network-build" }>;
      const v = judgeNetworkBuild(key, { kind: "network-build", config: p.network.config, actions: p.network.actions });
      expect(v.status, p.why).toBe("judged");
      if (v.status !== "judged") continue;
      expect(v.correct, p.why).toBe(false);
      // a proof names the goals by their authored ids; the served ids are opaque (review RF4)
      expect(p.fails.every(f => f in p.of.goalIds), p.why).toBe(true);
      expect(Object.entries(v.parts).filter(([, ok]) => !ok).map(([id]) => id).sort(), p.why).toEqual(p.fails.map(f => p.of.goalIds[f]).sort());
    }
  });
  it("the served goal ids are opaque: g1 … gN in order, never a word that could spell a verdict (review RF4)", async () => {
    const all = buildsOf(await loadAll());
    expect(all.length).toBe(34);
    for (const { b } of all) {
      const goals = (b.config as { task: { goals: { id: string }[] } }).task.goals;
      expect(goals.map(g => g.id), b.title as string).toEqual(goals.map((_, i) => "g" + (i + 1)));
    }
  });
});

describe("791381b — what the browser and the server are given", () => {
  it("a served body carries no right option, answer, accepted spelling or solution — every answer is checked by the server", () => {
    for (const m of manifest.modules) {
      const served = JSON.parse(readFileSync(root(`api/src/data/learning-content/${CID}/${m.id}.json`), "utf8"));
      const text = JSON.stringify(served);
      for (const banned of ['"correct"', '"answer"', '"accept"', '"feedback"', '"explanation"', '"solution"', '"checks"']) expect(text.includes(banned), m.id + " " + banned).toBe(false);
      const blocks = (served.lessons as { pages: { blocks: { type: string; serverCheck?: boolean; reveal?: boolean }[] }[] }[]).flatMap(l => l.pages.flatMap(p => p.blocks));
      for (const b of blocks.filter(x => x.type === "practice")) { expect(b.serverCheck).toBe(true); expect(b.reveal).toBe(true); }
    }
  });
  it("the check index shows every written answer exactly as authored, and keeps its other spellings", async () => {
    const index = JSON.parse(readFileSync(root(`api/src/data/learning-check/${CID}.json`), "utf8"));
    const mods = await loadAll();
    for (const p of pagesOf(mods)) for (const b of p.blocks) {
      if (b.type !== "practice") continue;
      const entry = index.pages[p.id].activities[b.id];
      expect(entry.reveal, b.id).toBe(true);
      if (b.question.kind === "shortInput") {
        expect(entry.shown, b.id).toBe(b.question.answer!.trim());
        expect((entry.key.accept ?? []).length, b.id).toBe(new Set((b.question.accept ?? []).map(a => a.trim().toLowerCase().replace(/\s+/g, " "))).size);
      } else expect(entry.shown, b.id).toBeUndefined();
    }
  });
});

describe("791381b — the drawings", () => {
  it("every drawing is a protected image of this course that exists and is small; every image is used", async () => {
    const dir = root("api/src/data/content-assets/learning/" + CID);
    const files = readdirSync(dir);
    const used = new Set<string>();
    for (const p of pagesOf(await loadAll())) for (const b of p.blocks) {
      if (b.type !== "diagram") continue;
      expect(b.src, b.id).toMatch(new RegExp("^/learning-assets/" + CID + "/[a-f0-9]{16}\\.png$"));
      expect(b.alt.length, b.id).toBeGreaterThan(20);
      used.add(b.src!.split("/").pop()!);
    }
    expect([...used].sort()).toEqual([...files].sort());
    for (const f of files) expect(statSync(dir + "/" + f).size, f).toBeLessThanOrEqual(150 * 1024);
  });
});
