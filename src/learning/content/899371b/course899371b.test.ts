// BGB-C1 (docs/enterprise-bagrut-exam-books.md §10) — «899371 حلول امتحانات بجروت» is an independent course, built on the BGB1 base:
//   • identity — the catalog card with the owner's name for it, every id prefixed `899371b-`; the overview's sections equal the
//     manifest's batches; the app's body list, the server registry and the committed page index agree; the tools of 899371 (the same
//     set: the C# editor that runs is what offers «افتح في محرر C#» under every program);
//   • the committed files are exactly what scripts/build-bagrut-course.mjs produces from the authored exams (no hand edit);
//   • the manifest is the one derived from the bodies; the whole course passes the content validator;
//   • the owner's rules: the exam is «book» (sourced to the exam PDF page); every check is the teacher's, in REVEAL mode with its worked
//     solution; a multiple-choice question has exactly one right option; every question page can be answered AND ends with where
//     the worked C# program (a whole program, with `Main`, that the student opens in the C# editor) appears;
//   • what the browser is given: no option flag, answer, accepted spelling or solution of a check in a served body — since CS4 (docs/enterprise-cs4-bagrut-899371b.md) not
//     even the worked program of a question, which the server sends with the explanation of the page's last check; the check index shows a written answer exactly as authored.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, existsSync, statSync } from "fs";
import { fileURLToPath } from "url";
import manifest from "./manifest";
import { COURSE_CONTENT_MODULE_IDS, registeredCourseIds } from "../registry";
import { loadBundledModuleContent } from "../bundledModules";
import { deriveManifest, LEARNING_CONTENT_SCHEMA_VERSION, type ContentBlock, type ContentModule, type LearningCourseContent } from "../types";
import { validateLearningCourseContent } from "../validation";
import { findLearningCourse } from "../../catalog";
import { buildPageIndex } from "../../progress/buildPageIndex";
import { solutionParts } from "../../reader/solutionParts";
import { splitSolution } from "../../reader/splitSolution";
import { COURSE_STUDENT_TOOLS } from "../../../studentTools/courseTools";
// @ts-expect-error — the server registry is an untyped CommonJS module; it is imported here on purpose to cross-check it.
import * as apiRegistry from "../../../../api/src/lib/learning-materials-registry.js";
// @ts-expect-error — plain ESM authoring tool; untyped on purpose.
import { render } from "../../../../scripts/build-bagrut-course.mjs";

const CID = "899371b";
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

describe("899371b — identity and registration", () => {
  it("is a catalog course with its card: the owner's name for it", () => {
    expect(findLearningCourse(CID)).toMatchObject({ title: "899371 حلول امتحانات بجروت", subject: "علم الحاسوب", status: "available" });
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
  it("offers the tools of 899371 — the same set — with the C# editor that runs", () => {
    expect(COURSE_STUDENT_TOOLS[CID]).toBe(COURSE_STUDENT_TOOLS["899371"]);
    expect(COURSE_STUDENT_TOOLS[CID].tools).toContainEqual({ id: "csharpEditor", allowRun: true });
  });
});

describe("899371b — generated, never hand-edited", () => {
  it("every committed file equals what the generator produces from the authored exams", async () => {
    const files = (await render(CID)) as Record<string, string>;
    expect(Object.keys(files).length).toBe(manifest.modules.length + 5);   // one module file each, the manifest, and the four lists
    for (const [rel, text] of Object.entries(files)) expect(readFileSync(root(rel), "utf8"), rel).toBe(text);
  });
});

describe("899371b — the bodies", () => {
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
    const BOOK = ["text", "table", "code", "diagram"], TEACHER = ["practice", "callout", "heading", "code", "table", "text", "guided", "practice-table"];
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
  it("the owner settled every doubt (2026-12-14): no «ملاحظة للمعلم» is left; what the solution assumes is told to the student", async () => {
    let assumptions = 0;
    for (const p of pagesOf(await loadAll())) for (const b of p.blocks) {
      if (b.type !== "callout") continue;
      expect(b.title, b.id).not.toMatch(/للمعلم/);
      if (b.title === "انتبه: ما اعتمدناه في الحل") assumptions++;
    }
    expect(assumptions).toBe(20);
  });
  it("every question page can be answered at once, and its last check ends with a whole worked program to try in the C# editor (CS4)", async () => {
    let questions = 0;
    for (const p of pagesOf(await loadAll())) {
      if (!p.title.startsWith("السؤال")) continue;
      questions++;
      const last = p.blocks.filter((b): b is Practice => b.type === "practice").at(-1)!;
      expect(last, p.id + " " + p.title).toBeTruthy();
      const programs = solutionParts(splitSolution(last.question.feedback!.explanation!).solution).flatMap(x => (x.kind === "code" ? [x.text] : []));
      expect(programs.length, p.id).toBeGreaterThan(0);
      for (const c of programs) expect(c, p.id).toMatch(/static void Main\(\)/);
      expect(p.blocks.at(-1), p.id + ": the page closes with where the solution appears").toMatchObject({ type: "callout", title: "كيف ترى الحل؟" });
    }
    expect(questions).toBe(60);
  });
  const EXAMS: [string, string, string, number][] = [   // module, title, batch, the question numbers the exam must have (1..n)
    ["m04", "بجروت صيف 2026 — موعد بديل", "b1", 6], ["m02", "بجروت صيف 2025", "b1", 6], ["m01", "بجروت صيف 2024", "b1", 6], ["m03", "بجروت صيف 2023", "b1", 6],
    ["m05", "امتحان تجريبي 1 (شباط 2025)", "b2", 6], ["m06", "نموذج امتحان (דוגמה)", "b2", 6], ["m07", "امتحان تجريبي 2", "b2", 6],
    ["m08", "نموذج تدريب 1: مصفوفات، نصوص وفئات", "b3", 6], ["m09", "نموذج تدريب 2: استقبال، نصوص وفئات", "b3", 6],
    ["m10", "نموذج تدريب 3: نصوص، مصفوفات وروبوتات", "b3", 6],
  ];
  it("every exam that is not an official one says so on its first page; the translated ones say who translated them", async () => {
    for (const mod of await loadAll()) {
      const about = JSON.stringify(mod.lessons[0].pages[0]);
      if (["m05", "m06", "m07", "m08", "m09", "m10"].some(m => mod.id.endsWith("-" + m))) expect(about, mod.id).toMatch(/ترجم/);
      if (["m08", "m09", "m10"].some(m => mod.id.endsWith("-" + m))) expect(about, mod.id).toMatch(/ليس امتحان بجروت رسميًّا/);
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

describe("899371b — an explanation never answers a later question of its page", () => {
  it("a tracing page gives its whole trace with the later answer that depends on it, and loses none of it", async () => {
    const said = (await loadAll()).flatMap(m => m.lessons.flatMap(l => l.pages.flatMap(p => p.blocks))).filter((b): b is Practice => b.type === "practice");
    const of = (id: string) => splitSolution(said.find(b => b.id === id)!.question.feedback!.explanation!).text;
    for (const [early, late, trace] of [["m01-l02-p01-b06", "m01-l02-p01-b07", "i = 5: 458"], ["m02-l02-p01-b06", "m02-l02-p01-b07", "i = 2: "], ["m03-l02-p01-b07", "m03-l02-p01-b08", "i = 6: "],
      ["m04-l02-p01-b06", "m04-l02-p01-b08", "i = 2: "], ["m06-l02-p01-b08", "m06-l02-p01-b09", "i = 6: "], ["m08-l02-p01-b05", "m08-l02-p01-b10", "الدورة 2: "]]) {
      expect(of(early), early).not.toContain(trace);
      expect(of(late), late).toContain("التتبّع كاملًا:");
      expect(of(late), late).toContain(trace);
    }
  });
});

describe("899371b — what the browser and the server are given", () => {
  it("a served body carries no right option, answer, accepted spelling or solution of a check — every check is judged by the server", async () => {
    for (const m of manifest.modules) {
      const served = JSON.parse(readFileSync(root(`api/src/data/learning-content/${CID}/${m.id}.json`), "utf8"));
      const text = JSON.stringify(served);
      for (const banned of ['"correct"', '"answer"', '"accept"', '"feedback"', '"explanation"', '"_expect"', '"_stdin"']) expect(text.includes(banned), m.id + " " + banned).toBe(false);
      const blocks = (served.lessons as { pages: { blocks: { type: string; serverCheck?: boolean; reveal?: boolean; origin?: string; code?: string }[] }[] }[]).flatMap(l => l.pages.flatMap(p => p.blocks));
      for (const b of blocks.filter(x => x.type === "practice")) { expect(b.serverCheck).toBe(true); expect(b.reveal).toBe(true); }
      // CS4: a worked program is an answer: none is served before the last check of its page is answered (a code block with a `Main` is always
      // the exam's own listing, or a listing to read in a similar question)
      const worked = (await loadBundledModuleContent(CID, m.id)).lessons.flatMap(l => l.pages.flatMap(p => p.blocks)).filter((b): b is Practice => b.type === "practice")
        .flatMap(b => solutionParts(splitSolution(b.question.feedback!.explanation!).solution)).flatMap(x => (x.kind === "code" ? [x.text] : []));
      expect(worked.length, m.id).toBeGreaterThanOrEqual(6);
      const shown = new Set(blocks.filter(b => b.type === "code").map(b => b.code));
      for (const c of worked) { expect(shown.has(c), m.id).toBe(false); expect(text.includes(JSON.stringify(c).slice(1, -1)), m.id).toBe(false); }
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

describe("899371b — the drawings", () => {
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
