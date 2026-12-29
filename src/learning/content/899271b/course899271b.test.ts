// BGB-A1 (docs/enterprise-bagrut-exam-book-899271b.md) — «899271 حلول امتحانات بجروت» is an independent course:
//   • identity — the catalog card, every id prefixed `899271b-`; the overview's sections equal the manifest's batches; the app's body list,
//     the server registry and the committed page index agree; the automata tools of 899271 («مختبر الآلات»);
//   • the committed files are exactly what scripts/build-bagrut-course.mjs produces from the authored exams (no hand edit);
//   • the manifest is the one derived from the bodies; the whole course passes the content validator;
//   • the owner's rules: the exam is «book» (sourced to the exam PDF page), every answer is the teacher's and in REVEAL mode with its worked
//     solution; a multiple-choice question has exactly one right option; only the track «موديلات حسابية» is in the book;
//   • what the browser is given: no option flag, answer, reference machine or solution in a served body;
//   • every machine of the book is PROVEN: a «ابنِ الآلة» reference accepts exactly its declared language, its examples agree, and it passes
//     the REAL server judge under the task's own rules (a machine that accepts everything / nothing does not); a machine to run reads in the
//     book's engine and leaves on its tape what the solutions say;
//   • every drawing is a protected image of this course that exists, is small, and is used;
//   • TN1 — a teacher note (the server's limits, part of a solution) is never on a page: it joins the worked solution of the answer — or of
//     the design activity — it is about, sent only after a check; what the student needs to read the exam stays on the page, titled as such.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "fs";
import { createHash } from "crypto";
import { fileURLToPath } from "url";
import manifest from "./manifest";
import { COURSE_CONTENT_MODULE_IDS, registeredCourseIds } from "../registry";
import { loadBundledModuleContent } from "../bundledModules";
import { deriveManifest, LEARNING_CONTENT_SCHEMA_VERSION, type ContentBlock, type ContentModule, type LearningCourseContent, type SimulationBlock } from "../types";
import { validateLearningCourseContent } from "../validation";
import { findLearningCourse } from "../../catalog";
import { buildPageIndex } from "../../progress/buildPageIndex";
import { COURSE_STUDENT_TOOLS } from "../../../studentTools/courseTools";
import { readAutomatonConfig, runAutomaton, splitWord, type Machine } from "../../activities/automaton";
import { servedBlock } from "../../study/checkIndex";
import { automatonDesignKey } from "../../study/eligibility";
import { machineDesignJudgeKey } from "../../study/judgeWords";
// @ts-expect-error — the server registry is an untyped CommonJS module; it is imported here on purpose to cross-check it.
import * as apiRegistry from "../../../../api/src/lib/learning-materials-registry.js";
// @ts-expect-error — the server judges (untyped CommonJS), imported to prove every exercise against the real judge.
import { evaluateAutomatonDesign } from "../../../../api/src/lib/learning-automaton-design.js";
// @ts-expect-error — idem.
import { evaluateMachineDesign } from "../../../../api/src/lib/learning-machine-design.js";
// @ts-expect-error — plain ESM authoring tool; untyped on purpose.
import { render, buildCourse } from "../../../../scripts/build-bagrut-course.mjs";
// @ts-expect-error — the book's authoring helpers (untyped ESM), to build a made-up page through the real builder.
import * as dsl from "../../../../scripts/bagrut-course/dsl.mjs";
// @ts-expect-error — the authored exams (with their authoring-only proofs `_lang` / `_tapes`), untyped on purpose.
import { UNITS } from "../../../../scripts/bagrut-course/899271b/index.mjs";

const CID = "899271b";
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
const isDesign = (b: ContentBlock) => b.type === "simulation" && (b.simulationType === "automaton-design" || b.simulationType === "machine-design");

describe("899271b — identity and registration", () => {
  it("is a catalog course with its card", () => {
    expect(findLearningCourse(CID)).toMatchObject({ title: "899271 حلول امتحانات بجروت الموديلات الحسابية", subject: "علم الحاسوب", status: "available" });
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
  it("offers the automata tools of 899271, «مختبر الآلات» among them", () => {
    expect(COURSE_STUDENT_TOOLS[CID]).toBe(COURSE_STUDENT_TOOLS["899271"]);
    expect(COURSE_STUDENT_TOOLS[CID].tools.map(t => t.id)).toContain("automataLab");
  });
});

describe("899271b — generated, never hand-edited", () => {
  it("every committed file equals what the generator produces from the authored exams", async () => {
    const files = (await render(CID)) as Record<string, string>;
    expect(Object.keys(files).length).toBe(manifest.modules.length + 5);   // one module file each, the manifest, and the four lists
    for (const [rel, text] of Object.entries(files)) expect(readFileSync(root(rel), "utf8"), rel).toBe(text);
  });
});

describe("899271b — the bodies", () => {
  it("the manifest is exactly the one derived from the bodies", async () => {
    const mods = await loadAll();
    const derived = deriveManifest({ schemaVersion: LEARNING_CONTENT_SCHEMA_VERSION, courseId: CID, title: manifest.title, direction: "rtl", modules: mods });
    expect(JSON.parse(JSON.stringify(derived.modules))).toEqual(JSON.parse(JSON.stringify(manifest.modules)));
  });
  it("the whole course passes the content validator with no issue", async () => {
    const course: LearningCourseContent = { schemaVersion: LEARNING_CONTENT_SCHEMA_VERSION, courseId: CID, title: manifest.title, direction: "rtl", modules: await loadAll() };
    expect(validateLearningCourseContent(course)).toEqual([]);
  });
  // EDU-09 — the solver's own paragraphs and tables: the runs' and solutions' lead-ins, the drill of mock 5 Q7ب, the words of two drawings, the maps
  const SOLVERS = new Set(["m01-l04-p05-b01", "m06-l04-p05-b01", "m08-l02-p04-b01", "m08-l04-p05-b01", "m09-l04-p05-b01", "m08-l02-p03-b09", "m04-l03-p03-b04", "m08-l03-p03-b04",
    ...["01", "02", "03", "04", "05", "06", "07", "08", "09", "10"].flatMap(n => ["m" + n + "-l01-p01-s01", "m" + n + "-l01-p01-s02"])]);
  it("the exam is the book (sourced to its PDF page); every answer is the teacher's, in reveal mode, with its worked solution", async () => {
    const mods = await loadAll();
    for (const p of pagesOf(mods)) {
      expect(p.source.sourceId, p.id).toBe(CID);
      expect(p.source.pdfPageStart, p.id).toBeGreaterThan(0);
      for (const b of p.blocks) {
        if (b.type === "practice" || b.type === "callout" || b.type === "simulation" || b.type === "guided" || b.type === "interactive-diagram") expect(b.origin, b.id).toBe("teacher-enrichment");
        else if (SOLVERS.has(b.id)) expect(b.origin, b.id).toBe("teacher-enrichment");
        else if (/-l01-p01-t01$/.test(b.id)) expect(b.origin, b.id).toBe("teacher-enrichment");   // EDU-17 — the table of the terms, on every exam's first page
        else expect(b.origin, b.id).toBe("book");
      }
    }
    const practices = practicesOf(mods);
    expect(practices.length).toBeGreaterThan(0);
    for (const b of practices) {
      expect(b.reveal, b.id).toBe(true);
      expect(b.question.feedback?.explanation?.trim(), b.id).toBeTruthy();
      if (b.question.kind === "multipleChoice") expect(b.question.options.filter(o => o.correct === true).length, b.id).toBe(1);
    }
    const designs = pagesOf(mods).flatMap(p => p.blocks).filter(isDesign) as SimulationBlock[];
    expect(designs.length).toBeGreaterThan(0);
    for (const b of designs) {
      expect(b.reveal, b.id).toBe(true);
      expect((b.config as { feedback?: { explanation?: string } }).feedback?.explanation?.trim(), b.id).toBeTruthy();
    }
  });
  // the exams in the book, newest first: module, title, batch, and the question numbers of the track «موديلات حسابية»
  const EXAMS: [string, string, string, number[]][] = [
    ["m03", "بجروت موعد بديل صيف 2026", "b1", [7, 8, 9]], ["m02", "بجروت موعد بديل صيف 2025", "b1", [7, 8, 9]], ["m01", "بجروت صيف 2024", "b1", [9, 10, 11]],
    ["m04", "امتحان تجريبي 1", "b2", [7, 8, 9]], ["m05", "امتحان تجريبي 2", "b2", [7, 8, 9]],
    ["m06", "امتحان تجريبي 3", "b2", [7, 8, 9]], ["m07", "امتحان تجريبي 4", "b2", [7, 8, 9]],
    ["m08", "امتحان تجريبي 5", "b2", [7, 8, 9]], ["m09", "امتحان تجريبي 6", "b2", [7, 8, 9]], ["m10", "امتحان تجريبي 7", "b2", [7, 8, 9]],
  ];
  it("the exams, each in its batch, with every question of the track «موديلات حسابية» — and nothing of the other chapters", async () => {
    expect(manifest.modules.map(m => m.id)).toEqual(EXAMS.map(([m]) => CID + "-" + m));
    expect(manifest.modules.map(m => m.title)).toEqual(EXAMS.map(([, t]) => t));
    for (const [m, , batch] of EXAMS) expect(manifest.batches!.find(b => b.moduleIds.includes(CID + "-" + m))?.id, m).toBe(batch);
    const mods = await loadAll();
    for (const [m, , , numbers] of EXAMS) {
      const titles = pagesOf(mods.filter(x => x.id === CID + "-" + m)).map(p => p.title);
      for (const n of numbers) expect(titles.some(t => new RegExp("^السؤال " + n + "( |$)").test(t)), m + " Q" + n).toBe(true);
      const asked = titles.map(t => /^السؤال (\d+)/.exec(t)?.[1]).filter(Boolean).map(Number);
      expect([...new Set(asked)].sort((a, b) => a - b), m + ": only the track's questions").toEqual(numbers);
    }
    for (const mod of mods) expect(JSON.stringify(mod), mod.id).not.toMatch(/ extends |BFS|DFS|Dijkstra|דייקסטרה/);
  });
  it("every question page can be answered", async () => {
    for (const p of pagesOf(await loadAll())) {
      if (!p.title.startsWith("السؤال")) continue;
      expect(p.blocks.some(b => b.type === "practice" || isDesign(b)), p.id + " " + p.title).toBe(true);
    }
  });
});

describe("899271b — what the browser and the server are given", () => {
  it("a served body carries no right option, answer, reference machine or solution — every answer is checked by the server", () => {
    for (const m of manifest.modules) {
      const served = JSON.parse(readFileSync(root(`api/src/data/learning-content/${CID}/${m.id}.json`), "utf8"));
      // a design task's example words are public, and so is a machine the exam prints (the simulator to run it; EDU-12 its drawing,
      // which figures.edu12.test.ts keeps to what the image shows)
      const answered = (served.lessons as { pages: { blocks: { simulationType?: string; interactionType?: string }[] }[] }[]).flatMap(l => l.pages.flatMap(p => p.blocks)).filter(b => b.simulationType !== "automaton-trace" && b.interactionType !== "machine-figure");
      const text = JSON.stringify(answered, (k, v) => (k === "examples" ? undefined : v));
      for (const banned of ['"correct"', '"answer"', '"accept"', '"feedback"', '"explanation"', '"reference"', '"hints"']) expect(text.includes(banned), m.id + " " + banned).toBe(false);
      const blocks = (served.lessons as { pages: { blocks: { type: string; simulationType?: string; serverCheck?: boolean; reveal?: boolean }[] }[] }[]).flatMap(l => l.pages.flatMap(p => p.blocks));
      for (const b of blocks.filter(x => x.type === "practice" || x.simulationType === "automaton-design" || x.simulationType === "machine-design")) {
        expect(b.serverCheck).toBe(true);
        expect(b.reveal).toBe(true);
      }
    }
  });
  it("the check index holds every key in reveal mode", async () => {
    const index = JSON.parse(readFileSync(root(`api/src/data/learning-check/${CID}.json`), "utf8"));
    for (const p of pagesOf(await loadAll())) for (const b of p.blocks) {
      if (b.type !== "practice" && !isDesign(b)) continue;
      expect(index.pages[p.id].activities[b.id].reveal, b.id).toBe(true);
    }
  });
});

// ── the machines, proven ────────────────────────────────────────────────────────────────────────────────────────────────────
type Authored = Record<string, unknown> & { type: string; simulationType?: string; config?: Record<string, unknown>; title?: string };
const authored: { exam: string; page: string; block: Authored }[] = [];
for (const u of UNITS as { title: string; lessons: { pages: { title: string; blocks: Authored[] }[] }[] }[]) {
  for (const l of u.lessons) for (const p of l.pages) for (const b of p.blocks) authored.push({ exam: u.title, page: p.title, block: b });
}
const words = (alphabet: string[], max: number): string[] => {
  const out = [""];
  let layer = [""];
  for (let n = 1; n <= max && out.length < 60000; n++) { layer = layer.flatMap(w => alphabet.map(s => w + s)); out.push(...layer); }
  return out;
};
const runOn = (m: Machine, w: string) => {
  const s = splitWord(m, w);
  if (!s.ok) throw new Error("word «" + w + "» is not over the alphabet");
  return runAutomaton(m, s.symbols);
};
const accepted = (m: Machine, w: string) => runOn(m, w).verdict === "accept";

describe("899271b — every «ابنِ الآلة» is proven through the real server judge", () => {
  const designs = authored.filter(a => a.block.type === "simulation" && (a.block.simulationType === "automaton-design" || a.block.simulationType === "machine-design"));
  it("there are machines to build", () => { expect(designs.length).toBeGreaterThan(0); });
  for (const { exam, page, block } of designs) {
    it(exam + " · " + page, () => {
      const cfg = block.config as { task: { machine: string; alphabet: string[]; maxStates?: number; examples?: { accept?: string[]; reject?: string[] } }; reference: Record<string, unknown> };
      const sim = { ...block, id: "x" } as unknown as SimulationBlock;
      const served = servedBlock(sim) as unknown as { config: Record<string, unknown>; serverCheck?: boolean; reveal?: boolean };
      expect(Object.keys(served.config)).toEqual(["task"]);
      expect([served.serverCheck, served.reveal]).toEqual([true, true]);
      const fa = block.simulationType === "automaton-design";
      const machine = fa ? { kind: cfg.task.machine, alphabet: cfg.task.alphabet, ...cfg.reference } : block._machine;
      const m = readAutomatonConfig({ automaton: machine })!.machine;
      expect(m, "the reference reads in the book's engine").toBeTruthy();
      expect(m.states.length, "the reference fits the task's state limit").toBeLessThanOrEqual(cfg.task.maxStates ?? 12);
      const all = words(cfg.task.alphabet, (block._langMax as number) ?? 7);
      if ((cfg.task as { mode?: string }).mode === "compute") {
        // a Turing machine that computes: on the function's domain the reference accepts and leaves fn(w) between the first two $;
        // outside it (fn gives null) it halts without accepting, so the judge skips the word
        const fn = block._fn as (w: string) => string | null;
        expect(typeof fn).toBe("function");
        const answer = (w: string) => { const c = runOn(m, w).steps.at(-1)!.tape!.cells.filter(x => x !== "├"); const i = c.indexOf("$"), j = c.indexOf("$", i + 1); return i < 0 || j < 0 ? null : c.slice(i + 1, j).join(""); };
        expect(all.filter(w => (fn(w) === null ? accepted(m, w) : !accepted(m, w) || answer(w) !== fn(w))).slice(0, 5), "words on which the reference computes something else").toEqual([]);
        for (const ex of (cfg.task.examples as { compute?: { word: string; answer: string }[] } | undefined)?.compute ?? []) expect(fn(ex.word), "example «" + ex.word + "»").toBe(ex.answer);
        const v = evaluateMachineDesign(machineDesignJudgeKey(sim), { kind: "machine-design", machine: block._machine });
        expect([v.status, v.correct]).toEqual(["judged", true]);
        return;
      }
      const lang = block._lang as (w: string) => boolean;
      expect(typeof lang).toBe("function");
      expect(all.filter(w => accepted(m, w) !== lang(w)).slice(0, 5), "words the reference judges differently from its language").toEqual([]);
      for (const w of cfg.task.examples?.accept ?? []) expect(lang(w), "example «" + w + "» is accepted").toBe(true);
      for (const w of cfg.task.examples?.reject ?? []) expect(lang(w), "example «" + w + "» is rejected").toBe(false);
      if (fa) {
        const key = automatonDesignKey(sim);
        expect(evaluateAutomatonDesign(key, { kind: "automaton-design", machine: cfg.reference })).toEqual({ status: "judged", correct: true });
        const everything = { states: ["q0"], start: "q0", accept: ["q0"], transitions: cfg.task.alphabet.map(a => ["q0", a, "q0"]) };
        const v = evaluateAutomatonDesign(key, { kind: "automaton-design", machine: everything });
        expect(v.correct).toBe(false);
        expect(lang(v.counterexample.word)).toBe(false);
      } else {
        const key = machineDesignJudgeKey(sim);
        const v = evaluateMachineDesign(key, { kind: "machine-design", machine: block._machine });
        expect([v.status, v.correct]).toEqual(["judged", true]);
        const nothing = evaluateMachineDesign(key, { kind: "machine-design", machine: { states: ["q0"], start: "q0", accept: [], transitions: [] } });
        expect(nothing.correct).toBe(false);
        expect(lang(nothing.counterexample.word)).toBe(true);
      }
    });
  }
});

describe("899271b — every «الكلمة … تتبع للّغة» answer is proven on the word itself", () => {
  const proven = authored.filter(a => a.block._prove);
  it("there are such answers", () => { expect(proven.length).toBeGreaterThan(0); });
  for (const { exam, page, block } of proven) {
    const p = block._prove as { lang: (w: string) => boolean; word: string };
    it(exam + " · " + page + " · «" + (p.word || "ε") + "»", () => {
      expect((block.question as { kind: string; answer: boolean }).kind).toBe("trueFalse");
      expect(p.lang(p.word)).toBe((block.question as { answer: boolean }).answer);
    });
  }
});

describe("899271b — every machine to run reads, and leaves on its tape what the solutions say", () => {
  const traces = authored.filter(a => a.block.type === "simulation" && a.block.simulationType === "automaton-trace");
  for (const { exam, page, block } of traces) {
    it(exam + " · " + page, () => {
      const cfg = readAutomatonConfig(block.config)!;
      expect(cfg, "readable").toBeTruthy();
      for (const w of cfg.words) expect(splitWord(cfg.machine, w).ok, w).toBe(true);
      for (const [input, expected] of (block._tapes as [string, string][] | undefined) ?? []) {
        const r = runOn(cfg.machine, input);
        expect(r.verdict, "«" + input + "» halts in an accepting state").toBe("accept");
        expect(r.steps.at(-1)!.tape!.cells.filter(c => c !== "├").join("").replace(/^∆+|∆+$/g, ""), "tape after «" + input + "»").toBe(expected);
      }
      const lang = block._lang as ((w: string) => boolean) | undefined;
      if (lang) expect(words(cfg.machine.alphabet, (block._langMax as number) ?? 7).filter(w => accepted(cfg.machine, w) !== lang(w)).slice(0, 5)).toEqual([]);
    });
  }
});

describe("899271b — the drawings", () => {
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

// ── TN1 — the teacher notes ─────────────────────────────────────────────────────────────────────────────────────────────────────
type CheckIndex = { pages: Record<string, { activities: Record<string, { key?: { kind?: string }; feedback?: { explanation?: string } }> }> };
const servedPages = () => manifest.modules.flatMap(m => (JSON.parse(readFileSync(root(`api/src/data/learning-content/${CID}/${m.id}.json`), "utf8")) as { lessons: { pages: { id: string; blocks: { id: string; type: string; title?: string }[] }[] }[] }).lessons.flatMap(l => l.pages));
// the seven notes that were callouts and are now only in a worked solution: their numbers stay empty
const DROPPED = ["m01-l03-p06-b05", "m01-l04-p04-b05", "m02-l04-p01-b07", "m03-l02-p03-b05", "m03-l04-p01-b11", "m05-l04-p01-b08", "m10-l04-p01-b07"];

describe("899271b — teacher notes (TN1): in the worked solution, never on the page", () => {
  it("no page carries a «ملاحظة للمعلم»: a note that names a limit of the check or part of a solution was visible before the answer", () => {
    for (const p of servedPages()) {
      expect(JSON.stringify(p).includes("ملاحظة للمعلم"), p.id).toBe(false);
      for (const b of p.blocks) if (b.type === "callout") expect(b.title, b.id).not.toMatch(/للمعلم/);
    }
  });
  it("each note joins the solution of the answer or the machine it is about, once", () => {
    const check = JSON.parse(readFileSync(root(`api/src/data/learning-check/${CID}.json`), "utf8")) as CheckIndex;
    const withNote = Object.values(check.pages).flatMap(p => Object.entries(p.activities)).filter(([, a]) => /ملاحظة للمعلم: /.test(a.feedback?.explanation ?? ""));
    for (const [id, a] of withNote) expect((a.feedback!.explanation!.match(/ملاحظة للمعلم: /g) ?? []).length, id).toBe(1);
    expect(withNote.map(([id, a]) => id + " " + (a.key?.kind ?? "")).sort()).toEqual([
      "m01-l03-p06-b04 machine-design", // 2024 Q10ب — the check's length
      "m01-l04-p04-b03 trueFalse", // 2024 Q11د — about case 2 (not case 3, the answer before the note)
      "m02-l03-p05-b07 automaton-design", "m02-l04-p01-b06 machine-design", "m03-l02-p03-b04 machine-design", "m03-l04-p01-b10 automaton-design",
      "m04-l03-p03-b05 machine-design", "m05-l04-p01-b07 machine-design", "m07-l04-p01-b06 machine-design", "m08-l03-p03-b05 machine-design",
      "m09-l03-p01-b07 machine-design",
      "m10-l04-p01-b05 machine-design", // mock 7 Q9 — past the student's «انتبه» callout, to the machine
    ]);
  });
  it("what the student needs to read the exam stays on the page, titled for the student", () => {
    const titled = servedPages().flatMap(p => p.blocks).filter(b => b.type === "callout" && /^ملاحظة عن /.test(b.title ?? "")).map(b => b.id + " " + b.title).sort();
    expect(titled).toEqual([
      "m02-l03-p05-b08 ملاحظة عن نصّ الامتحان", "m04-l03-p03-b06 ملاحظة عن محرّر الكتاب", "m06-l03-p01-b07 ملاحظة عن نصّ الامتحان",
      "m07-l03-p01-b07 ملاحظة عن نصّ الامتحان", "m07-l04-p01-b07 ملاحظة عن نصّ الامتحان", "m08-l03-p03-b06 ملاحظة عن محرّر الكتاب",
      "m09-l03-p01-b08 ملاحظة عن نصّ الامتحان", "m10-l02-p01-b06 ملاحظة عن نصّ الامتحان", "m10-l03-p01-b10 ملاحظة عن نصّ الامتحان",
    ]);
    // mock 3 Q8أ: the reading of the claims, without the verdict («كلاهما غير صحيح») that the true/false answers ask for
    const t3 = servedPages().find(p => p.id === CID + "-m06-l03-p01")!;
    expect(JSON.stringify(t3)).not.toMatch(/كلاهما غير صحيح/);
    // mock 1 / mock 5: the editor's rule in general, never which numbered transitions it applies to
    for (const id of ["m04-l03-p03-b06", "m08-l03-p03-b06"]) expect(JSON.stringify(servedPages().flatMap(p => p.blocks).find(b => b.id === id))).not.toMatch(/الانتقال(ات)? \d/);
  });
  it("no block id moved: the dropped notes leave their numbers empty, so no recorded answer moves", () => {
    // EDU-10 — «اكتب تعليلك أولًا» takes ids of its own (-wNN) and no block number: without them the set is unchanged
    // EDU-17 — `-gNN`: the reminder of the givens; `-t01`: the table of the terms
    const ids = servedPages().flatMap(p => p.blocks.map(b => b.id)).filter(id => !/-[wsdhgt]\d\d$/.test(id));   // EDU-09 — `-sNN`: the source box and the map; EDU-12 — `-dNN`: a figure; EDU-11 — `-hNN`: the staged help
    for (const id of DROPPED) expect(ids, id).not.toContain(id);
    // MK1 moved ONE block, and it is answered by nobody: the step-by-step run of mock 7's SOLUTION machine left the «ابنِ الآلة»
    // page of Q9 (where it showed the answer before the check) for a page of its own after it. Mapped back, the set is unchanged.
    const moved = servedPages().flatMap(p => p.blocks).find(b => b.id === "m10-l04-p02-b01")!;
    expect([moved.type, (moved as { simulationType?: string }).simulationType]).toEqual(["simulation", "automaton-trace"]);
    const before = ids.map(id => (id === "m10-l04-p02-b01" ? "m10-l04-p01-b08" : id));
    // the block ids before TN1 (main 0600277d), all of them: the served ids and the seven dropped ones
    expect(createHash("sha256").update([...before, ...DROPPED].sort().join("\n")).digest("hex")).toBe("11398a284f6a7d1414eb66467a9e06b4d9d71e5305f703c138f80f51713ddd30");
  });
  it("MK1: no page shows a machine to build next to a run of its own answer (the solution's run is a page after it)", () => {
    const same = (a: { transitions: unknown }, b: { transitions: unknown }) =>
      JSON.stringify([...(a.transitions as unknown[])].map(t => JSON.stringify(t)).sort()) === JSON.stringify([...(b.transitions as unknown[])].map(t => JSON.stringify(t)).sort());
    let pages = 0;
    for (const { exam, page, block } of authored) {
      if (block.type !== "simulation" || (block.simulationType !== "automaton-design" && block.simulationType !== "machine-design")) continue;
      const answer = (block._machine ?? (block.config as { reference: { transitions: unknown } }).reference) as { transitions: unknown };
      const runs = authored.filter(a => a.exam === exam && a.page === page && a.block.type === "simulation" && a.block.simulationType === "automaton-trace");
      for (const r of runs) expect(same((r.block.config as { automaton: { transitions: unknown } }).automaton, answer), exam + " · " + page).toBe(false);
      pages++;
    }
    expect(pages).toBeGreaterThan(20);
    // mock 7 Q9: the solution's run is its own page, after the page that asks for the machine
    const t7 = servedPages().filter(p => p.id.startsWith(CID + "-m10-l04-"));
    expect(t7.map(p => p.blocks.filter(b => (b as { simulationType?: string }).simulationType === "automaton-trace").length)).toEqual([0, 1]);
  });
  it("the builder: a note joins a checked design's solution, passes a callout and a machine to run, and TEACHER_TOO keeps its block", () => {
    const COURSE = { id: "zz", sourceNote: "s" };
    const practice = (prompt: string) => ({ type: "practice", question: { kind: "trueFalse", prompt, answer: true, feedback: { explanation: "P " + prompt } } });
    const design = { type: "simulation", simulationType: "machine-design", reveal: true, config: { task: {}, feedback: { explanation: "D" } } };
    const trace = { type: "simulation", simulationType: "automaton-trace", config: {} };
    const blocks = [practice("أ"), design, dsl.NOTE("انتبه", "نصّ للطالب"), trace, dsl.TEACHER("عن الآلة"),
      dsl.TEACHER_TOO(dsl.NOTE("ملاحظة عن نصّ الامتحان", "قراءة"), "عن أ", "أ"), practice("ب")];
    const { modules } = buildCourse({ COURSE, UNITS: [{ n: 1, title: "t", lessons: [{ title: "l", pages: [{ title: "p", pdf: 1, blocks }] }] }] });
    const out = modules[0].lessons[0].pages[0].blocks as { id: string; type: string; title?: string; question?: { feedback: { explanation: string } }; config?: { feedback?: { explanation: string } } }[];
    expect(out.map(b => b.id.slice(-3) + " " + b.type)).toEqual(["b01 practice", "b02 simulation", "b03 callout", "b04 simulation", "b06 callout", "b07 practice"]);
    expect(out[1].config!.feedback!.explanation).toBe("D\n\nملاحظة للمعلم: عن الآلة");
    expect(out[0].question!.feedback.explanation).toBe("P أ\n\nملاحظة للمعلم: عن أ");
    expect(out[4].title).toBe("ملاحظة عن نصّ الامتحان");
    expect(JSON.stringify(out[4])).not.toMatch(/_teacher|عن أ/);
    expect(out[3].config).toEqual({});
    // a design the server does not check (no `reveal`) is a page block: a note never joins it
    const open = { ...design, reveal: undefined };
    expect(() => buildCourse({ COURSE, UNITS: [{ n: 1, title: "t", lessons: [{ title: "l", pages: [{ title: "p", pdf: 1, blocks: [open, dsl.TEACHER("x")] }] }] }] })).toThrow(/follows no practice block/);
  });
});
