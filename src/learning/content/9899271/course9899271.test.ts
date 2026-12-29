// BGB-D1 (docs/enterprise-bagrut-exam-book-9899271.md) — «9899271 امتحانات بجروت مبنى المعطيات» is an independent course, built on the
// base of the C# Bagrut book 899371b (BGB-C1): chapter 1 (مبنى المعطيات) of the Bagrut exams of نموذج 899271.
//   • identity — the catalog card with the owner's name and id for it (9899271), every id prefixed `9899271-`; the overview's sections
//     equal the manifest's batches; the app's body list, the server registry and the committed page index agree; the tools of
//     مبنى المعطيات (899271d, the same set: the C# editor that runs is what offers «افتح في محرر C#» under every program), and its
//     classes in that editor (course-library.js);
//   • the committed files are exactly what scripts/build-bagrut-course.mjs produces from the authored exams (no hand edit);
//   • the manifest is the one derived from the bodies; the whole course passes the content validator;
//   • the owner's rules: the exam is «book» (sourced to the exam PDF page); every check is the teacher's, in REVEAL mode with its worked
//     solution; a multiple-choice question has exactly one right option; every question page can be answered AND holds a worked
//     C# program (a whole program, with `Main`) that the student opens in the C# editor, written against the book's own classes (it
//     never declares Node / Queue / Stack / BinNode itself, so it runs as the book's editor runs it);
//   • what the browser is given: no option flag, answer, accepted spelling or solution of a check in a served body (the worked programs
//     ARE served: a program to read and try, not a key); the check index shows a written answer exactly as authored.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, existsSync, statSync } from "fs";
import { fileURLToPath } from "url";
import manifest from "./manifest";
import { COURSE_CONTENT_MODULE_IDS, registeredCourseIds } from "../registry";
import { loadBundledModuleContent } from "../bundledModules";
import { deriveManifest, LEARNING_CONTENT_SCHEMA_VERSION, type ContentBlock, type ContentModule, type LearningCourseContent } from "../types";
import { validateLearningCourseContent } from "../validation";
import { findLearningCourse } from "../../catalog";
import { readDsSolution } from "../../activities/ds";
import { buildPageIndex } from "../../progress/buildPageIndex";
import { COURSE_STUDENT_TOOLS } from "../../../studentTools/courseTools";
// @ts-expect-error — the server registry is an untyped CommonJS module; it is imported here on purpose to cross-check it.
import * as apiRegistry from "../../../../api/src/lib/learning-materials-registry.js";
// @ts-expect-error — the server's course library is an untyped CommonJS module; the book's programs run with its classes.
import * as courseLibrary from "../../../../api/src/lib/course-library.js";
// @ts-expect-error — plain ESM authoring tool; untyped on purpose.
import { render } from "../../../../scripts/build-bagrut-course.mjs";

const CID = "9899271";
const library = courseLibrary as unknown as { libraryClasses: (c: string) => { key: string }[] };
const server = apiRegistry as unknown as { listLearningModules: (c: string) => { moduleId: string; title: string; order: number }[] };
const root = (rel: string) => fileURLToPath(new URL("../../../../" + rel, import.meta.url));
async function loadAll(): Promise<ContentModule[]> {
  const out: ContentModule[] = [];
  for (const m of manifest.modules) out.push(await loadBundledModuleContent(CID, m.id));
  return out;
}
const pagesOf = (mods: ContentModule[]) => mods.flatMap(m => m.lessons.flatMap(l => l.pages));
type Practice = Extract<ContentBlock, { type: "practice" }>;
type Code = Extract<ContentBlock, { type: "code" }>;
const practicesOf = (mods: ContentModule[]) => pagesOf(mods).flatMap(p => p.blocks).filter((b): b is Practice => b.type === "practice");
type GuidedBlock = Extract<ContentBlock, { type: "guided" }>;
const isProgram = (b: ContentBlock): b is Code => b.type === "code" && b.origin === "teacher-enrichment";
// the exams in display order: module, title, batch, the last question number of its chapter 1 (its questions are 1..n)
const EXAMS: [string, string, string, number][] = [
  ["m03", "بجروت موعد بديل صيف 2026", "b1", 3], ["m02", "بجروت موعد بديل صيف 2025", "b1", 3], ["m01", "بجروت صيف 2024", "b1", 5],
  ["m04", "امتحان تجريبي 1", "b2", 3], ["m05", "امتحان تجريبي 2", "b2", 3], ["m06", "امتحان تجريبي 3", "b2", 3],
  ["m07", "امتحان تجريبي 4", "b2", 3], ["m08", "امتحان تجريبي 5", "b2", 3], ["m09", "امتحان تجريبي 6", "b2", 3], ["m10", "امتحان تجريبي 7", "b2", 3],
];
const MOCKS: string[] = ["m04", "m05", "m06", "m07", "m08", "m09", "m10"];
const ASSUMPTIONS = 8;

describe("9899271 — identity and registration", () => {
  it("is a catalog course with its card: the owner's name for it", () => {
    expect(findLearningCourse(CID)).toMatchObject({ title: "899271 حلول امتحانات بجروت مبنى المعطيات", code: "899271", subject: "علم الحاسوب", status: "available" });
    expect(registeredCourseIds()).toContain(CID);
    expect(manifest.courseId).toBe(CID);
    expect(manifest.title).toBe(findLearningCourse(CID)!.title);
    for (const m of manifest.modules) expect(m.id.startsWith(CID + "-m"), m.id).toBe(true);
  });
  it("the overview's sections are the manifest's batches, and every exam is in exactly one", () => {
    expect(manifest.batches!.map(b => ({ id: b.id, label: b.label }))).toEqual(findLearningCourse(CID)!.overviewBatches);
    const inBatches = manifest.batches!.flatMap(b => b.moduleIds);
    expect(new Set(inBatches).size).toBe(inBatches.length);
    expect([...inBatches].sort()).toEqual(manifest.modules.map(m => m.id).sort());
  });
  it("the app's body list, the manifest and the server registry name the same modules; the page index is the derived one", () => {
    expect([...COURSE_CONTENT_MODULE_IDS[CID]]).toEqual(manifest.modules.map(m => m.id));
    expect(server.listLearningModules(CID)).toEqual(manifest.modules.map(m => ({ moduleId: m.id, title: m.title, order: m.order })));
    const committed = JSON.parse(readFileSync(root("api/src/data/learning-pages/" + CID + ".json"), "utf8"));
    expect(committed).toEqual(buildPageIndex(manifest));
  });
  it("offers the tools of مبنى المعطيات (899271d) — the same set — with the C# editor that runs, and the book's classes in it", () => {
    expect(COURSE_STUDENT_TOOLS[CID]).toBe(COURSE_STUDENT_TOOLS["899271d"]);
    expect(COURSE_STUDENT_TOOLS[CID].tools).toContainEqual({ id: "csharpEditor", allowRun: true });
    expect(library.libraryClasses(CID).map(c => c.key)).toEqual(["Node/0", "Node/1", "BinNode/1", "Stack/1", "Queue/1"]);
  });
});

describe("9899271 — generated, never hand-edited", () => {
  it("every committed file equals what the generator produces from the authored exams", async () => {
    const files = (await render(CID)) as Record<string, string>;
    expect(Object.keys(files).length).toBe(manifest.modules.length + 5);   // one module file each, the manifest, and the four lists
    for (const [rel, text] of Object.entries(files)) expect(readFileSync(root(rel), "utf8"), rel).toBe(text);
  });
});

describe("9899271 — the bodies", () => {
  it("the manifest is exactly the one derived from the bodies", async () => {
    const mods = await loadAll();
    const derived = deriveManifest({ schemaVersion: LEARNING_CONTENT_SCHEMA_VERSION, courseId: CID, title: manifest.title, direction: "rtl", modules: mods });
    expect(JSON.parse(JSON.stringify(derived.modules))).toEqual(JSON.parse(JSON.stringify(manifest.modules)));
  });
  it("the whole course passes the content validator with no issue", async () => {
    const course: LearningCourseContent = { schemaVersion: LEARNING_CONTENT_SCHEMA_VERSION, courseId: CID, title: manifest.title, direction: "rtl", modules: await loadAll() };
    expect(validateLearningCourseContent(course)).toEqual([]);
  });
  it("the exam is the book (its words, tables, listings, drawings); the checks, notes, headings, worked programs and added tables are the teacher's", async () => {
    const mods = await loadAll();
    const BOOK = ["text", "table", "code", "diagram"], TEACHER = ["practice", "callout", "heading", "code", "table", "text", "list", "guided", "interactive-diagram", "simulation"];   // DS4: the layer around each question
    for (const p of pagesOf(mods)) {
      expect(p.source.sourceId, p.id).toBe(CID);
      expect(p.source.pdfPageStart, p.id).toBeGreaterThan(0);
      for (const b of p.blocks) {
        expect([...(b.origin === "book" ? BOOK : TEACHER)], b.id + " " + b.type + " " + b.origin).toContain(b.type);
        if (b.type === "code") expect(b.language, b.id).toBe("csharp");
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
  it("no «ملاحظة للمعلم»: what a solution assumes is told to the student (as the owner settled for 899371b)", async () => {
    let assumptions = 0;
    for (const p of pagesOf(await loadAll())) for (const b of p.blocks) {
      if (b.type !== "callout") continue;
      expect(b.title, b.id).not.toMatch(/للمعلم/);
      if (b.title === "انتبه: ما اعتمدناه في الحل") assumptions++;
    }
    expect(assumptions).toBe(ASSUMPTIONS);
  });
  it("DS4: every question page has its card, is answered at once, and keeps its whole worked program in the closed «الحل» window, after the checks", async () => {
    for (const p of pagesOf(await loadAll())) {
      if (!p.title.startsWith("السؤال")) continue;
      const at = (f: (b: ContentBlock) => boolean) => p.blocks.findIndex(f);
      const isWindow = (b: ContentBlock) => b.type === "guided" && b.guidedType === "ds-solution";
      expect(p.blocks[0].type === "table" && p.blocks[0].headers[0], p.id).toBe("بطاقة السؤال");
      const checks = p.blocks.flatMap((b, i) => (b.type === "practice" && b.id.includes("-b") ? [i] : []));
      expect(checks.length, p.id + " " + p.title).toBeGreaterThan(0);
      const window = at(b => isWindow(b) && readDsSolution((b as GuidedBlock).config)?.runs === true);
      expect(window, p.id + ": the worked program is in a window after the checks").toBeGreaterThan(checks.at(-1)!);
      const w = readDsSolution((p.blocks[window] as GuidedBlock).config)!;
      expect(p.blocks[window].id, "the window has the id the program had").toMatch(/-b\d\d$/);
      expect(w.code).toMatch(/static void Main\(\)/);
      // the book's classes come from the editor (course-library.js): a program never declares them, or it would replace them
      expect(w.code, p.id).not.toMatch(/\bclass\s+(Node|Queue|Stack|BinNode)\b/);
      expect(w.hints!.length, p.id).toBeGreaterThanOrEqual(2);
      expect(w.tests!.length, p.id).toBeGreaterThanOrEqual(2);
      expect(w.mistakes!.length, p.id).toBeGreaterThanOrEqual(2);
      expect(w.efficiency, p.id).toMatch(/O\(/);
      // nothing of the solution stands open on the page: the book's only open code is what an original question gives (a header, a listing to trace)
      for (const b of p.blocks) if (isProgram(b)) { expect(b.id).toMatch(/-[hk]\d\d$/); if (!b.code.includes("// ← اكتب هنا العملية المطلوبة")) expect(b.code, b.id).not.toMatch(/static void Main/); }   // DS6: the ready Main that checks the learner's own answer
      expect(p.blocks.some(b => b.type === "callout" && ["فكرة الحل", "جرّبوا بأنفسكم"].includes(b.title ?? "")), p.id).toBe(false);
      // an original question of the same kind, said to be the book's, with a window of its own
      const similar = at(b => b.type === "callout" && b.title === "ليس سؤال بجروت");
      expect(similar, p.id).toBeGreaterThan(window);
      expect(p.blocks.slice(similar).some(isWindow), p.id).toBe(true);
    }
  });
  it("every mock exam says on its first page that it is not an official Bagrut exam, and that it was translated from Hebrew", async () => {
    for (const mod of await loadAll()) {
      const about = JSON.stringify(mod.lessons[0].pages[0]);
      if (!MOCKS.some(m => mod.id.endsWith("-" + m))) continue;
      expect(about, mod.id).toMatch(/مترجم من العبريّة|تُرجم/);
      expect(about, mod.id).toMatch(/ليس امتحان بجروت رسميًّا|ليس بجروت رسميًّا/);
    }
  });
  it("the exams in order, each in the batch of its structure, with every question of the exam", async () => {
    expect(manifest.modules.map(m => m.id)).toEqual(EXAMS.map(([m]) => CID + "-" + m));
    expect(manifest.modules.map(m => m.title)).toEqual(EXAMS.map(([, t]) => t));
    for (const [m, , batch] of EXAMS) expect(manifest.batches!.find(b => b.moduleIds.includes(CID + "-" + m))?.id, m).toBe(batch);
    const mods = await loadAll();
    for (const [m, , , last] of EXAMS) {
      const titles = pagesOf(mods.filter(x => x.id === CID + "-" + m)).map(p => p.title);
      for (let n = 1; n <= last; n++) expect(titles.filter(t => new RegExp("^السؤال " + n + "( |$)").test(t)).length, m + " Q" + n).toBeGreaterThan(0);
      expect(titles.some(t => new RegExp("^السؤال " + (last + 1) + "( |$)").test(t)), m + " no Q" + (last + 1)).toBe(false);
    }
  });
});

describe("9899271 — what the browser and the server are given", () => {
  it("a served body carries no right option, answer, accepted spelling or solution of a check — every check is judged by the server", async () => {
    for (const m of manifest.modules) {
      const served = JSON.parse(readFileSync(root(`api/src/data/learning-content/${CID}/${m.id}.json`), "utf8"));
      const text = JSON.stringify(served);
      for (const banned of ['"correct"', '"answer"', '"accept"', '"feedback"', '"explanation"', '"_expect"', '"_stdin"']) expect(text.includes(banned), m.id + " " + banned).toBe(false);
      const blocks = (served.lessons as { pages: { blocks: { type: string; serverCheck?: boolean; reveal?: boolean; origin?: string; code?: string }[] }[] }[]).flatMap(l => l.pages.flatMap(p => p.blocks));
      for (const b of blocks.filter(x => x.type === "practice")) { expect(b.serverCheck).toBe(true); expect(b.reveal).toBe(true); }
      // the worked programs are served as they are (a program to read and run, not a key)
      const authored = (await loadBundledModuleContent(CID, m.id)).lessons.flatMap(l => l.pages.flatMap(p => p.blocks)).filter(isProgram).map(b => b.code);
      expect(blocks.filter(b => b.type === "code" && b.origin === "teacher-enrichment").map(b => b.code)).toEqual(authored);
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

describe("9899271 — the drawings", () => {
  it("every drawing is a protected image of this course that exists and is small; every image is used", async () => {
    const dir = root("api/src/data/content-assets/learning/" + CID);
    const files = existsSync(dir) ? readdirSync(dir) : [];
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
