// EDU-08 — the page of levels of each unit: four questions from the easiest to the Bagrut's, each with the page to go back to; every computable
// answer agrees with a computation made apart from the key; the deeper explanations' numbers are computed too; nothing else in the book moves.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { buildCourse } from "../build-automata-course.mjs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { LEVEL_PAGES, LEVEL_PAGE_IDS, LEVELS, statesNeeded, isLevelBlock } from "./levels.mjs";
import { nfaPaths } from "../../src/learning/activities/automatonHistory";
import { readAutomatonConfig } from "../../src/learning/activities/automaton";

type Option = { text: string; correct?: boolean };
type Block = { id: string; type: string; text?: string; origin: string; rows?: string[][]; reviewPageId?: string; studyEligible?: boolean; question?: { prompt: string; options: Option[]; feedback: { hints?: string[]; explanation: string } }; _by?: () => unknown; _bookOnly?: boolean; reveal?: boolean };
type Page = { id: string; title: string; order: number; blocks: Block[] };
const built = buildCourse() as { modules: { id: string; lessons: { title: string; pages: Page[] }[] }[]; raw: { pageId: string; block: Block }[] };
const lessons = built.modules.flatMap(m => m.lessons.map(l => ({ m: m.id.slice(-3), ...l }))), pages = lessons.flatMap(l => l.pages);
const bare = (s: string) => s.replace(/[\u2066-\u2069`*]/g, "").replace(/\u00a0/g, " ").replace(/\u2060/g, "");   // EDU-17: a short run keeps its spaces from breaking (U+00A0, and U+2060 after «|» and «-»)
const ids = LEVEL_PAGE_IDS as string[], ours = ids.map(id => pages.find(p => p.id === "899271-" + id)!);
const count = (w: string, x: string) => [...w].filter(c => c === x).length;

describe("EDU-08 — a page of levels in every unit", () => {
  it("eleven pages, each the first of its unit's exercises, with four questions in the order of the levels", () => {
    expect(ours.map(p => bare(p.title))).toEqual(Array.from({ length: 11 }, (_, i) => "مستواك في الوحدة " + (i + 1)));
    for (const p of ours) {
      const l = lessons.find(x => x.pages.includes(p))!;
      expect([l.title, l.pages[0]], p.id).toEqual([p.id.includes("-m11-") ? "مراجعة شاملة" : "تدريبات الوحدة", p]);
      const heads = p.blocks.flatMap((b, i) => (/^المستوى \d/.test(b.text ?? "") ? [[bare(b.text!), p.blocks[i + 1].type]] : []));
      expect(heads, p.id).toEqual([["المستوى 1: تأسيسي", "practice"], ["المستوى 2: متوسط", "practice"], ["المستوى 3: متقدم", "practice"], ["المستوى 4: البجروت", "practice"]]);
      expect(p.blocks.at(-1)!.type).toBe("guided");
      expect(p.blocks.every(b => b.origin === "teacher-enrichment"), p.id).toBe(true);
    }
  });
  it("each question has one right answer, a hint, a reason, and a page of the book to go back to", () => {
    for (const p of ours) for (const b of p.blocks.filter(x => x.type === "practice")) {
      expect(b.question!.options.filter(o => o.correct), b.id).toHaveLength(1);
      expect(new Set(b.question!.options.map(o => o.text)).size, b.id).toBe(b.question!.options.length);
      expect(b.question!.feedback.hints?.[0]?.length, b.id).toBeGreaterThan(10);
      expect(b.question!.feedback.hints!.some(h => h.includes(b.question!.options.find(o => o.correct)!.text) && b.question!.options.find(o => o.correct)!.text.length > 2), b.id + " the hint tells the answer").toBe(false);
      const back = pages.find(x => x.id === b.reviewPageId)!;
      expect(back && !ids.includes(back.id.slice(7)), b.id).toBe(true);
      if (!p.id.includes("-m11-")) expect(back.id.slice(0, 10), b.id).toBe(p.id.slice(0, 10));   // unit 11 revises the others
    }
  });
  it("every computable answer is the computed one (29 of the 44)", () => {
    const computed = built.raw.filter(r => isLevelBlock(r.block.id) && r.block._by);
    expect(computed).toHaveLength(29);
    for (const { block } of computed) expect(String(block._by!()), block.id).toBe(bare(block.question!.options.find(o => o.correct)!.text));
  });
  it("each level names pages of its own unit, and the hardest ones are not in the first level", () => {
    const place = new Map(pages.map((p, i) => [p.id.slice(7), i]));
    for (const [u, e] of Object.entries(LEVEL_PAGES as Record<string, { go: string[][] }>)) {
      expect(e.go).toHaveLength(LEVELS.length);
      const all = e.go.flat();
      expect(new Set(all).size, u).toBe(all.length);
      for (const id of all) expect([id.slice(0, 3), place.has(id)], u + " " + id).toEqual(["m" + u.padStart(2, "0"), true]);
    }
    for (const p of ours) {
      const t = p.blocks.find(b => b.rows)!, go = (LEVEL_PAGES as Record<string, { go: string[][] }>)[Number(p.id.slice(8, 10))].go;
      expect(t.rows!.map(r => bare(r[1])), p.id).toEqual(go.map(xs => xs.map(id => bare(pages.find(x => x.id === "899271-" + id)!.title)).join(" · ")));
    }
  });
  it("the numbers of the deeper explanations", () => {
    expect([0, 1, 2, 3].map(n => 2 ** n).reduce((a, b) => a + b)).toBe(15);
    expect(statesNeeded((w: string) => w.includes("aa"))).toBe(3);
    const third = (w: string) => w.at(-3) === "a";
    expect(statesNeeded(third)).toBe(8);
    const m = readAutomatonConfig({ automaton: { kind: "NFA", alphabet: ["a", "b"], states: ["q0", "q1", "q2", "q3"], start: "q0", accept: ["q3"], transitions: [["q0", "a", "q0"], ["q0", "b", "q0"], ["q0", "a", "q1"], ["q1", "a", "q2"], ["q1", "b", "q2"], ["q2", "a", "q3"], ["q2", "b", "q3"]] } })!.machine;
    for (let n = 0; n < 7; n++) for (let k = 0; k < 2 ** n; k++) { const w = k.toString(2).padStart(n, "0").replace(/0/g, "a").replace(/1/g, "b").slice(0, n); expect(nfaPaths(m as never, [...w]).paths.some(p => p.end === "accept"), w).toBe(third(w)); }
    expect(statesNeeded((w: string) => (count(w, "a") - count(w, "b")) % 3 === 0)).toBe(3);
    expect(2 ** 10).toBe(1024);
  });
  it("a question here may be tried again, is not counted in the unit's Strength, and its answer is only the server's", () => {
    const body = ids.map(id => readFileSync("api/src/data/learning-content/899271/899271-" + id.slice(0, 3) + ".json", "utf8")).join("");
    for (const p of ours) for (const b of p.blocks.filter(x => x.type === "practice")) {
      expect([b.studyEligible, b.reveal], b.id).toEqual([false, undefined]);
      expect(body.includes(JSON.stringify(b.question!.feedback.explanation)), b.id).toBe(false);
    }
    expect(built.raw.filter(r => isLevelBlock(r.block.id) && r.block.type === "practice").every(r => r.block._bookOnly)).toBe(true);
  });
});
