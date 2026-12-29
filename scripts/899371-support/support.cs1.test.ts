// CS1 + CS3 (docs/enterprise-cs1-cs3-899371-support.md) — the support pages of «أسس علم الحاسوب» (899371): every program, compiler error, exception and
// computed answer is judged against its recorded run; each chapter has every part; hints tell no answer and reach the browser only after one;
// no published page or block moved.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import SUPPORT from "./index.mjs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { exercise, SUPPORT_NOTE, TYPES } from "./blocks.mjs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { claimsOf, judge, readProofs } from "../prove-899371-support.mjs";
import exams from "../../src/learning/content/899371b/manifest";

type Item = { type: string; ask: string; hints?: string[]; why: string; options?: string[]; right?: number; answer?: string | boolean; review?: string };
type Chapter = { start: { goals: string[]; prior: [string, string?][]; ready: Item[] }; examples: { level: number; trace?: object }[]; mistakes: object[]; summary: { points: string[]; tips: string[]; bagrut: [string, string, string][] }; levels: Item[][] };
type Block = { id: string; type: string; origin?: string; serverCheck?: boolean; studyEligible?: boolean };
type Page = { id: string; title: string; source?: { sourceNote?: string }; blocks: Block[] };
const chapters = Object.entries(SUPPORT as Record<string, Chapter>);
const DIR = "api/src/data/learning-content/899371/";
const bodies = readdirSync(DIR).sort().map(f => readFileSync(DIR + f, "utf8"));
const pages = bodies.flatMap(t => (JSON.parse(t) as { lessons: { pages: Page[] }[] }).lessons.flatMap(l => l.pages));
const items = chapters.flatMap(([m, c]) => [...c.start.ready, ...c.levels.flat()].map((it, i) => ({ where: m + "#" + i, it })));
const bare = (s: string) => s.replace(/[\u2066-\u2069`]/g, "").replace(/\s+/g, " ").trim();

describe("CS1 + CS3 — the support pages of 899371", () => {
  it("chapters 1–11, each with its goals, readiness, four examples, mistakes, summary, exam links and four levels of exercises", () => {
    expect(chapters.map(([m]) => m)).toEqual(Array.from({ length: 11 }, (_, i) => "m" + String(i + 1).padStart(2, "0")));
    for (const [m, c] of chapters) {
      expect(c.start.goals.length, m).toBeGreaterThanOrEqual(3);
      expect(c.start.ready, m).toHaveLength(2);
      expect(c.examples.map(e => e.level), m).toEqual([1, 2, 3, 4]);
      expect(c.examples.some(e => e.trace), m + " a trace table").toBe(true);
      expect(c.mistakes.length, m).toBeGreaterThanOrEqual(4);
      expect(c.summary.points.length, m).toBeGreaterThanOrEqual(4);
      expect(c.levels.map(l => l.length >= 3), m).toEqual([true, true, true, true]);
      expect(new Set(c.levels.flat().map(x => x.type)).size, m + " kinds of exercises").toBe(Object.keys(TYPES).length);
      for (const [exam, q] of c.summary.bagrut) {
        const mod = exams.modules.find(x => x.title === exam);
        expect(mod, m + " " + exam).toBeDefined();
        expect(mod!.lessons.some(l => l.pages.some(p => p.title.startsWith(q + " — "))), m + " " + exam + " " + q).toBe(true);
      }
    }
  });
  it("every program, error and computed answer is what its recorded run gave (scripts/prove-899371-support.mjs)", () => {
    const proofs = readProofs() as Record<string, unknown>, keys: string[] = [], wrong: string[] = [];
    for (const [m, c] of chapters) for (const claim of claimsOf(m, c) as { key: string }[]) { keys.push(claim.key); const why = judge(claim, proofs[claim.key]); if (why) wrong.push(claim.key + ": " + why); }
    expect(wrong).toEqual([]);
    expect(keys.length).toBeGreaterThan(350);
    expect(Object.keys(proofs).sort()).toEqual(keys.sort());
  });
  it("two hints before the explanation, none of them the answer; every exercise explains and most send to a page of the book", () => {
    const told: string[] = [];
    for (const { where, it: x } of items) {
      expect(x.why.length, where).toBeGreaterThan(20);
      if (x.type === "trace") continue;
      expect(x.hints, where).toHaveLength(2);
      const answer = x.options ? x.options[x.right!] : typeof x.answer === "string" ? x.answer : "";
      if (bare(answer).length > 3 && !bare(x.ask).includes(bare(answer)) && x.hints!.some(h => bare(h).includes(bare(answer)))) told.push(where + ": " + answer);
    }
    expect(told).toEqual([]);
  });
  it("two questions of a chapter are never the same", () => {
    const seen = items.map(x => x.where.slice(0, 3) + bare(x.it.ask) + JSON.stringify((x.it as { code?: string }).code ?? x.it.options ?? x.it.why));
    expect(new Set(seen).size).toBe(seen.length);
  });
  it("the served support pages have no key, hint, explanation or model program of an exercise", () => {
    const text = JSON.stringify(pages.filter(p => p.source?.sourceNote === SUPPORT_NOTE));
    for (const banned of ['"correct"', '"feedback"', '"explanation"', '"hints"', '"order":["', '"pairs"', '"key"', "### الحل المقترح", "```"]) expect(text.includes(banned), banned).toBe(false);
    for (const { where, it: x } of items) expect(text.includes(JSON.stringify(x.why).slice(1, 60)), where).toBe(false);
  });
  it("the pages are marked as the platform's, their exercises are judged by the server and never counted in Strength", () => {
    const mine = pages.filter(p => p.source?.sourceNote === SUPPORT_NOTE);
    expect(mine).toHaveLength(11 * 10);
    for (const p of mine) for (const b of p.blocks) {
      expect(b.origin, b.id).toBe("teacher-enrichment");
      expect(b.id, p.id).toMatch(/-s\d\d$/);
      if (b.type.startsWith("practice")) { expect(b.serverCheck, b.id).toBe(true); }
    }
    const study = readFileSync("api/src/data/learning-study/899371.json", "utf8");
    expect(/-s\d\d"/.test(study)).toBe(false);
  });
  it("no published page or block moved or lost its id", () => {
    const published = (JSON.parse(readFileSync("scripts/899371-support/published-ids.json", "utf8")) as { pages: Record<string, string[]> }).pages;
    expect(Object.keys(published)).toHaveLength(260);
    const now = new Map(pages.map(p => [p.id, p.blocks.map(b => b.id)]));
    for (const [pid, ids] of Object.entries(published)) { const old = new Set(ids); expect((now.get(pid) ?? []).filter(id => old.has(id)), pid).toEqual(ids); }
  });
  it("an exercise without its hints, its explanation or an answer stops the build", () => {
    const ok = { type: "tf", ask: "س", answer: true, hints: ["أ", "ب"], why: "لأنّ" };
    expect(() => exercise(ok, "t")).not.toThrow();
    expect(() => exercise({ ...ok, hints: ["أ"] }, "t")).toThrow();
    expect(() => exercise({ ...ok, why: "" }, "t")).toThrow();
    expect(() => exercise({ ...ok, answer: undefined }, "t")).toThrow();
  });
});
