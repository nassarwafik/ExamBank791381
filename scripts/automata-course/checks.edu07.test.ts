// EDU-07 — a short check on every teaching page: present, answered rightly (computed apart from the key), with hints and a second attempt,
// protected (the served page carries no answer), not counted in Strength, and absent from the published exams.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { buildCourse } from "../build-automata-course.mjs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { CHECKS, NO_CHECK, isCheckBlock } from "./checks.mjs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { isFigure } from "./figures.mjs";   // EDU-04: a figure has its own id too
import { checkResponse, loadCheckIndex, findCheckActivity } from "../../api/src/lib/learning-check.js";

type Q = { kind: string; prompt: string; options?: { id: string; text: string; correct?: boolean }[]; answer?: string; assign?: Record<string, string>; items?: { id: string; text: string }[]; feedback: { explanation: string; hints?: string[] } };
type Block = { id: string; type: string; origin?: string; title?: string; simulationType?: string; guidedType?: string; reveal?: boolean; studyEligible?: boolean; question?: Q; _by?: () => unknown; _bookOnly?: boolean };
type Page = { id: string; title: string; blocks: Block[] };
const { modules, raw } = buildCourse() as { modules: { lessons: { pages: Page[] }[] }[]; raw: { block: Block }[] };
const pages = modules.flatMap(m => m.lessons.flatMap(l => l.pages));
const checks = raw.map(r => r.block).filter(b => isCheckBlock(b.id));
const asks = (b: Block) => b.type === "practice" || b.type === "practice-table" || /-design$/.test(b.simulationType ?? "");
const bare = (s: string) => s.replace(/[\u2066-\u2069\u200e\u200f]/g, "").replace(/\u00a0/g, " ").replace(/\u2060/g, "");   // EDU-17: a short run keeps its spaces from breaking (U+00A0, and U+2060 after «|» and «-»)
const right = (q: Q) => q.options!.filter(o => o.correct).map(o => o.text);

describe("EDU-07 — where the checks are", () => {
  it("every page translated from the course has a question, but the two that name their reason", () => {
    const without = pages.filter(p => p.blocks.some(b => b.origin === "book") && !p.blocks.some(asks)).map(p => p.id.slice(7));
    expect(without).toEqual(Object.keys(NO_CHECK));
    for (const why of Object.values(NO_CHECK)) expect(String(why).length).toBeGreaterThan(10);
  });
  it("one check a page, at its end: only a source note may follow it, and the numbered ids of the page have no gap", () => {
    expect(checks).toHaveLength(Object.keys(CHECKS).length);
    for (const p of pages) {
      const at = p.blocks.findIndex(b => isCheckBlock(b.id));
      if (at < 0) continue;
      expect(p.blocks[at].id).toBe(p.id.slice(7) + "-q01");
      expect(p.blocks.slice(at + 1).map(b => b.title), p.id).toEqual(p.blocks.some(b => b.title === "من أين هذا السؤال؟") ? ["من أين هذا السؤال؟"] : []);
      expect(p.blocks.filter(b => !isCheckBlock(b.id) && !isFigure(b.id)).map(b => b.id.slice(-3)), p.id).toEqual(p.blocks.filter(b => !isCheckBlock(b.id) && !isFigure(b.id)).map((_, i) => "b" + String(i + 1).padStart(2, "0")));
    }
  });
  it("five kinds of answer are used, not multiple choice alone", () => {
    const kinds = checks.reduce<Record<string, number>>((k, b) => ({ ...k, [b.question!.kind]: (k[b.question!.kind] ?? 0) + 1 }), {});
    expect(Object.keys(kinds).sort()).toEqual(["classify", "matching", "multipleChoice", "ordering", "shortInput"]);
    expect(kinds.multipleChoice / checks.length).toBeLessThan(0.62);
  });
});

describe("EDU-07 — what a check is", () => {
  it("has a hint that does not tell the answer, an explanation, no Strength, and stays open after a wrong answer (no reveal mode)", () => {
    for (const { id, question: q, reveal, studyEligible } of checks) {
      expect([reveal, studyEligible], id).toEqual([undefined, false]);
      expect(q!.feedback.explanation.length, id).toBeGreaterThan(30);
      expect(q!.feedback.hints!.length, id).toBeGreaterThan(0);
      const answers = q!.kind === "multipleChoice" ? right(q!) : q!.kind === "shortInput" ? [q!.answer!] : [];
      for (const h of q!.feedback.hints!) for (const a of answers) expect(q!.kind === "shortInput" ? bare(h).split(/[\s.،:؟]+/).includes(bare(a)) : bare(h).includes(bare(a)), id + ": " + h).toBe(false);
    }
  });
  it("a choice has one right option and different options; the right one is not always in the same place", () => {
    const place = [0, 0, 0, 0];
    for (const { id, question: q } of checks.filter(b => b.question!.kind === "multipleChoice")) {
      expect(right(q!), id).toHaveLength(1);
      expect(new Set(q!.options!.map(o => o.text)).size, id).toBe(q!.options!.length);
      place[q!.options!.findIndex(o => o.correct)]++;
    }
    for (const n of place.slice(0, 3)) expect(n).toBeGreaterThan(6);
  });
  for (const b of checks.filter(b => b._by)) it(b.id + " — the key is the computed answer", () => {
    const q = b.question!, by = b._by!();
    if (q.kind === "classify") expect(q.items!.map(i => Number(q.assign![i.id].slice(1)) - 1)).toEqual(by);
    else expect(bare(q.kind === "shortInput" ? q.answer! : right(q)[0])).toBe(by);
  });
});

describe("EDU-07 — the server judges a check and protects its answer", () => {
  const index = loadCheckIndex("899271");
  it("a wrong answer gets the hints and never the answer or the explanation; the right one gets the explanation; neither is counted", () => {
    for (const b of checks.filter(b => b.question!.kind === "multipleChoice")) {
      const found = findCheckActivity(index, "899271-" + b.id.slice(0, 11), b.id)!, q = b.question!;
      expect(found.study, b.id).toBe(false);
      const wrong = checkResponse(found, { kind: "multipleChoice", optionId: q.options!.find(o => !o.correct)!.id }) as Record<string, never> & { correct: boolean; feedback: { hints?: string[]; explanation?: string }; reveal?: unknown };
      expect([wrong.correct, wrong.feedback.explanation, wrong.reveal, (wrong.feedback.hints ?? []).length], b.id).toEqual([false, undefined, undefined, q.feedback.hints!.length]);
      const good = checkResponse(found, { kind: "multipleChoice", optionId: q.options!.find(o => o.correct)!.id }) as typeof wrong;
      expect([good.correct, typeof good.feedback.explanation], b.id).toEqual([true, "string"]);
    }
  });
  it("the served pages carry no key, hint or explanation of a check", () => {
    const dir = "api/src/data/learning-content/899271", served = readdirSync(dir).filter(f => /-m\d+\.json$/.test(f)).flatMap(f => (JSON.parse(readFileSync(join(dir, f), "utf8")) as { lessons: { pages: Page[] }[] }).lessons.flatMap(l => l.pages.flatMap(p => p.blocks))).filter(b => isCheckBlock(b.id));
    expect(served).toHaveLength(checks.length);
    for (const b of served) expect(JSON.stringify(b), b.id).not.toMatch(/"correct"|"feedback"|"hints"|"explanation"|"answer"|"answers"|"assign"|"pairs"|"order"/);
  });
  it("no check is in the published exams", () => {
    for (const b of checks) expect(b._bookOnly, b.id).toBe(true);
    const dir = "api/src/data/exam-library", all = readdirSync(dir, { recursive: true }).map(String).filter(f => /899271.*\.json$/.test(f)).map(f => readFileSync(join(dir, f), "utf8")).join("");
    expect(all.length).toBeGreaterThan(1000);
    expect(all).not.toContain("-q01");
  });
});
