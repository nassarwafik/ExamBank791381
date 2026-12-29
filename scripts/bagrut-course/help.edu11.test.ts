// EDU-11 — the staged help of every question page: three stages before the answer that tell no answer and no decision; the notebook answer,
// the common mistake and the verification only in what the server sends after an answer, each with its own answer; every word they name for a
// check is proven on the exam's language; the lessons they send to exist; no published id moves.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { buildCourse, loadCourse } from "../build-bagrut-course.mjs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { HELP, LESSONS, LESSON_TITLES, afterText, withHelp } from "./899271b/help.mjs";
import teaching from "../../src/learning/content/899271/manifest";
import { productionActivityRegistry } from "../../src/learning/activities/engine";
// @ts-expect-error — the API is plain CommonJS
import { courseIndex } from "../../api/src/lib/assistant/retrieval-index.js";
import { readStagedHelp, RUBRICS } from "../../src/learning/activities/stagedHelp";

type After = { book?: string; trap?: string; check?: string; yes?: string[]; no?: string[]; runs?: string[] };
type Block = { id: string; type: string; _own?: string; _net?: boolean; _lang?: (w: string) => boolean; _fn?: (w: string) => string | null; guidedType?: string; simulationType?: string; origin?: string; prompt?: { text: string }[]; steps?: { text: { text: string }[] }[]; question?: { type: string; options?: { text: string; correct?: boolean }[]; answer?: unknown; accept?: string[]; feedback?: { explanation: string } }; config?: { kind?: string; feedback?: { explanation: string } } };
type Page = { id: string; title: string; blocks: Block[] };
type Unit = { n: number; lessons: { pages: Page[] }[] };
const course = await loadCourse("899271b");
const pagesOf = (c: unknown) => (buildCourse(c) as { modules: { lessons: { pages: Page[] }[] }[] }).modules.flatMap(m => m.lessons.flatMap(l => l.pages));
const pages = pagesOf(course), bare = (s: string) => s.replace(/[\u2066-\u2069`]/g, "").replace(/\u00a0/g, " ").replace(/\u2060/g, "");   // EDU-17: a short run keeps its spaces from breaking (U+00A0, and U+2060 after «|» and «-»)
const isAnswer = (b: Block) => b.type === "practice" || b.simulationType === "automaton-design" || b.simulationType === "machine-design";
const asked = pages.filter(p => p.blocks.some(isAnswer));
const helpOf = (p: Page) => p.blocks.find(b => b.guidedType === "staged-help")!;
const served = (b: Block) => bare([...readStagedHelp(b as never)!.stages, JSON.stringify(b.config)].join("\n"));
const H = HELP as Record<string, [string, string, string, string, string, Record<string, After>]>;
const check = JSON.parse(readFileSync("api/src/data/learning-check/899271b.json", "utf8")).pages as Record<string, { activities: Record<string, { feedback?: { explanation?: string } }> }>;
const explained = (pid: string, no: string) => bare(check["899271b-" + pid].activities[pid + "-" + no].feedback!.explanation!);
const authored = (course.UNITS as Unit[]).flatMap(u => u.lessons.flatMap((l, li) => l.pages.map((p, pi) => ({ id: `m${String(u.n).padStart(2, "0")}-l${String(li + 1).padStart(2, "0")}-p${String(pi + 1).padStart(2, "0")}`, blocks: p.blocks }))));

describe("EDU-11 — the staged help of the exams", () => {
  it("87 question pages, each with one whole help before its first answer and its writing; no other page has one", () => {
    expect(asked).toHaveLength(87);
    expect(pages.filter(p => p.blocks.some(b => b.guidedType === "staged-help"))).toHaveLength(87);
    for (const p of asked) {
      const at = p.blocks.findIndex(b => b.guidedType === "staged-help"), b = p.blocks[at];
      expect(b, p.id).toMatchObject({ id: p.id.slice(8) + "-h01", type: "guided", origin: "teacher-enrichment" });
      expect(p.blocks.slice(0, at).some(x => isAnswer(x) || x.guidedType === "write-reasoning"), p.id).toBe(false);
      expect(productionActivityRegistry.resolve(b as never)?.key).toBe("staged-help");
      expect(readStagedHelp(b as never)!.stages.every(s => s.length > 5), p.id).toBe(true);
    }
  });
  it("the stages are not in the assistant's index: a hint is no explanation, and must not outrank the question", () => {
    const indexed = (courseIndex("899271b") as { passages: { text: string }[] }).passages.map(x => bare(x.text)).join("\n");
    for (const p of asked) for (const s of readStagedHelp(helpOf(p) as never)!.stages) {
      expect(indexed.includes(bare(s)), p.id + ": " + s).toBe(false);
      expect(bare(JSON.stringify({ ...helpOf(p), config: undefined })).includes(JSON.stringify(bare(s)).slice(1, -1)), p.id + " outside its config: " + s).toBe(false);   // what the builder makes
    }
  });
  it("no published id moves: without the help, every other block keeps its id", () => {
    const without = { ...course, UNITS: (course.UNITS as Unit[]).map(u => ({ ...u, lessons: u.lessons.map(l => ({ ...l, pages: l.pages.map(p => ({ ...p, blocks: p.blocks.filter(b => b?._own !== "h") })) })) })) };
    const ids = (ps: Page[]) => ps.flatMap(p => p.blocks.map(b => b.id)).filter(id => !/-h\d\d$/.test(id));
    expect(ids(pages)).toEqual(ids(pagesOf(without)));
  });
  it("tells no answer: neither a right option, an accepted answer nor a decision is in a stage", () => {
    const told: string[] = [];
    for (const p of asked) {
      const text = served(helpOf(p));
      for (const b of p.blocks) {
        const q = b.question; if (!q) continue;
        for (const s of [...(q.options ?? []).filter(o => o.correct).map(o => o.text), ...[q.answer ?? ""].flat(), ...(q.accept ?? [])].filter((x): x is string => typeof x === "string").map(bare)) if (s.length > 2 ? text.includes(s) : s.length === 2 && new RegExp("(?<![\\w])" + s.replace(/\W/g, "\\$&") + "(?![\\w])").test(text)) told.push(p.id + " ← " + s);
      }
      // the decision itself, written of this question's own claim, language or machine (a proof question gives it: «برهان أنّ L نظاميّة»)
      if (/(الادّعاء|القرار|الجواب)( هنا)? (غير )?(صحيح|خطأ)|(?<!برهان أنّ )\bL\d? (غير )?نظاميّة|الجواب هو|تعمل صحيحًا/.test(text)) told.push(p.id + " a decision");
    }
    expect(told).toEqual([]);
  });
  it("the parts after the answer are the server's, whole, each with its own answer, and never in a served body", () => {
    const bodies = readdirSync("api/src/data/learning-content/899271b").map(f => bare(readFileSync("api/src/data/learning-content/899271b/" + f, "utf8"))).join("\n");
    let books = 0;
    for (const [pid, entry] of Object.entries(H)) for (const [no, add] of Object.entries(entry[5])) {
      expect(explained(pid, no).includes(bare(afterText(add))), pid + " " + no).toBe(true);
      for (const s of [add.book, add.trap, add.check]) if (s) expect(bodies.includes(JSON.stringify(bare(s)).slice(1, -1)), pid + " " + no + " is served").toBe(false);
      if (add.book) books++;
      // the same on what the builder makes, not only on the committed files
      const page = pages.find(p => p.id === "899271b-" + pid)!, b = page.blocks.find(x => x.id === pid + "-" + no)!;
      expect(bare((b.question?.feedback ?? b.config!.feedback)!.explanation), pid + " " + no).toContain(bare(afterText(add)));
      for (const s of [add.book, add.trap, add.check]) if (s) expect(bare(JSON.stringify(helpOf(page))), pid + " " + no + " in the help").not.toContain(JSON.stringify(bare(s)).slice(1, -1));
      for (const other of Object.keys(check["899271b-" + pid].activities)) if (add.book && other !== pid + "-" + no) expect(explained(pid, other.slice(-3)), pid + " " + other).not.toContain(bare(add.book));
    }
    expect(books).toBeGreaterThan(80);
  });
  it("every written answer and every machine has its notebook answer; every page a common mistake and a way to verify", () => {
    for (const p of asked) {
      const pid = p.id.slice(8), after = Object.values(H[pid][5]);
      expect(after.some(a => a.trap) && after.some(a => a.check || a.yes || a.runs), pid).toBe(true);
      if (["claim", "regular", "closure", "trace", "cases"].includes(helpOf(p).config!.kind!)) expect(after.some(a => a.book), pid).toBe(true);
      p.blocks.filter(b => isAnswer(b) && b.type !== "practice").forEach(b => expect(H[pid][5][b.id.slice(-3)]?.book, b.id).toBeTruthy());
    }
  });
  it("the words to verify a machine on are proven on the exam's own language or function", () => {
    let words = 0;
    for (const [pid, entry] of Object.entries(H)) for (const add of Object.values(entry[5])) {
      if (!add.yes && !add.runs) continue;
      const machines = authored.find(p => p.id === pid)!.blocks.filter(b => b?._lang || b?._fn);
      expect(machines, pid).toHaveLength(1);
      for (const w of add.yes ?? []) { words++; expect(machines[0]._lang!(w), pid + " yes " + w).toBe(true); }
      for (const w of add.no ?? []) { words++; expect(machines[0]._lang!(w), pid + " no " + w).toBe(false); }
      for (const w of add.runs ?? []) { words++; expect(machines[0]._fn!(w), pid + " run " + w).not.toBeNull(); }
    }
    expect(words).toBeGreaterThan(90);
  });
  it("every lesson it sends to is a lesson of 899271, by its title", () => {
    const lessons = new Map(teaching.modules.flatMap(m => m.lessons.map(l => [l.id.replace("899271-", ""), bare(l.title)] as const)));
    for (const [unit, ...ls] of Object.values(LESSONS as Record<string, string[]>)) for (const l of ls) { expect(l.startsWith(unit)).toBe(true); expect(lessons.get(l), l).toBe((LESSON_TITLES as Record<string, string>)[l]); }
    expect(LESSONS.decide, "a «regular or not» question names both lessons, so the reference tells no decision").toEqual(["m06", "m06-l01", "m06-l02"]);
    for (const ls of Object.values(LESSONS as Record<string, string[]>)) expect(ls.includes("m06-l01")).toBe(ls.includes("m06-l02"));
  });
  it("the suggested self-assessment is out of ten, for every kind", () => {
    for (const [kind, rows] of Object.entries(RUBRICS)) expect(rows.reduce((n, r) => n + r[1], 0), kind).toBe(10);
  });
  it("a question page without its help stops the build, and so does a help of no question page", () => {
    const q = { type: "practice", question: { feedback: { explanation: "x" } } };
    expect(() => withHelp([{ n: 99, lessons: [{ pages: [{ title: "x", blocks: [q] }] }] }])).toThrow(/without its staged help/);
    expect(() => withHelp([])).toThrow(/of no question page/);
  });
});
