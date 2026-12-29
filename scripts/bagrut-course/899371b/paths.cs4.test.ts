// CS4 (docs/enterprise-cs4-bagrut-899371b.md) — the additions to «899371 حلول امتحانات بجروت»: every question has its card, staged help, similar
// question and hidden worked program; no hint tells an answer; no published block changed its id; the pages it sends to exist in the teaching book.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { buildCourse, loadCourse } from "../../build-bagrut-course.mjs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { PAGE_TITLES, TOPICS, UNIT_TITLES } from "./paths.mjs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { withExtra } from "./extra.mjs";
import teaching from "../../../src/learning/content/899371/manifest";
import { productionActivityRegistry } from "../../../src/learning/activities/engine";
import { readStagedHelp } from "../../../src/learning/activities/stagedHelp";

type Q = { prompt?: string; options?: { text: string; correct?: boolean }[]; answer?: string | boolean; accept?: string[]; feedback: { explanation: string } };
type Block = { id: string; type: string; _own?: string; _proof?: { code: string; expect: string }; guidedType?: string; config?: { stages: { text: string }[] }; origin?: string; studyEligible?: boolean; question?: Q; rows?: unknown[][] };
type Page = { id: string; title: string; blocks: Block[] };
type Unit = { n: number; title: string; lessons: { title: string; pages: Page[] }[] };
const course = (await loadCourse("899371b")) as { UNITS: Unit[] };
const built = (buildCourse(course) as { modules: { id: string; lessons: { id: string; title: string; pages: Page[] }[] }[] }).modules;
const pages = built.flatMap(m => m.lessons.flatMap(l => l.pages));
const questions = pages.filter(p => /^السؤال \d/.test(p.title)), similar = pages.filter(p => p.title.startsWith("تدريب على السؤال"));
const bare = (s: string) => s.replace(/[\u2066-\u2069`]/g, "").replace(/\s+/g, " ").trim();
const PUBLISHED = JSON.parse(readFileSync("scripts/bagrut-course/899371b/published-ids.json", "utf8")) as { pages: Record<string, string[]>; programs: string[] };

describe("CS4 — the additions of the exam solutions of 899371", () => {
  it("60 questions, each with a card, a whole staged help before its first check, and a similar question of its own", () => {
    expect(questions).toHaveLength(60);
    expect(similar).toHaveLength(60);
    for (const p of questions) {
      expect(p.blocks[0], p.id).toMatchObject({ type: "text", origin: "teacher-enrichment" });
      const at = p.blocks.findIndex(b => b.guidedType === "staged-help"), first = p.blocks.findIndex(b => b.type === "practice");
      expect(at, p.id).toBeGreaterThan(0);
      expect(at, p.id).toBeLessThan(first);
      expect(productionActivityRegistry.resolve(p.blocks[at] as never)?.key, p.id).toBe("staged-help");
      expect(readStagedHelp(p.blocks[at] as never)!.book, p.id).toBe("أسس علم الحاسوب 899371");
    }
    expect(new Set(similar.map(p => p.id.slice(0, 11) + p.title)).size).toBe(60);
    expect(new Set(similar.map(p => p.title.replace(/^تدريب على السؤال \d+ — /, ""))).size, "two similar questions with one title").toBe(60);
    for (const p of similar) for (const b of p.blocks) { expect(b.origin, b.id).toBe("teacher-enrichment"); if (b.question) expect(b.studyEligible, b.id).toBe(false); }
  });
  it("no published page, check or block changed its id or its place among the others (only the visible worked programs left)", () => {
    const now = new Map(pages.map(p => [p.id, p.blocks.map(b => b.id)]));
    expect(Object.keys(PUBLISHED.pages)).toHaveLength(70);
    const gone = new Set(PUBLISHED.programs);
    expect(gone.size).toBe(60);
    for (const [pid, ids] of Object.entries(PUBLISHED.pages)) {
      const kept = new Set(ids);
      expect((now.get(pid) ?? []).filter(id => kept.has(id)), pid).toEqual(ids.filter(id => !gone.has(id)));
    }
  });
  it("no hint tells an answer of its page: not a right option, a written answer or another spelling of it", () => {
    const told: string[] = [];
    for (const p of questions) {
      const help = bare(p.blocks.find(b => b.guidedType === "staged-help")!.config!.stages.map(s => s.text).join("\n"));
      const printed = bare(JSON.stringify(p.blocks.filter(b => b.origin === "book")));
      for (const b of p.blocks) for (const a of [...(b.question?.options ?? []).filter(o => o.correct).map(o => o.text), ...(typeof b.question?.answer === "string" ? [b.question.answer] : []), ...(b.question?.accept ?? [])].map(bare))
        if (a.length > 5 && help.includes(a) && !printed.includes(JSON.stringify(a).slice(1, -1))) told.push(b.id + ": " + a);
    }
    expect(told).toEqual([]);
  });
  it("every trace table is bound to a program whose printed rows are its cells", () => {
    const authored = course.UNITS.flatMap(u => u.lessons.flatMap(l => l.pages.flatMap(p => p.blocks))).filter(b => b && b.type === "practice-table" && b._own === "t");
    expect(authored).toHaveLength(12);
    for (const b of authored) {
      expect(b._proof!.code).toContain("static void Main()");
      expect(b._proof!.expect.split("\n").map(r => r.split("|"))).toEqual((b.rows as (string | { key: string })[][]).map(r => r.map(c => (typeof c === "string" ? c : c.key))));
    }
  });
  it("nothing of a solution is served: no program, case table proof or authoring field in a body", () => {
    const dir = "api/src/data/learning-content/899371b/";
    for (const f of readdirSync(dir)) {
      const text = readFileSync(dir + f, "utf8");
      for (const banned of ["_proof", "_worked", "_alt", "_cases", "### الحل المقترح", "### حل آخر", "```", "جرّب برنامجك على هذه الحالات", "\\t"]) expect(text.includes(banned), f + " " + banned).toBe(false);
    }
  });
  it("every page of the teaching book it names exists, under the title it gives", () => {
    const at = new Map(teaching.modules.flatMap(m => m.lessons.flatMap(l => l.pages.map(p => [p.id.replace("899371-", ""), p.title] as const))));
    for (const [id, title] of Object.entries(PAGE_TITLES as Record<string, string>)) expect(at.get(id), id).toBe(title);
    for (const [id, title] of Object.entries(UNIT_TITLES as Record<string, string>)) expect(teaching.modules.find(m => m.id === "899371-" + id)?.title, id).toBe(title);
    for (const [k, [, , ...ids]] of Object.entries(TOPICS as Record<string, string[]>)) for (const id of ids) expect(PAGE_TITLES[id], k + " " + id).toBeTruthy();
  });
  it("an exam whose question has no additions, or additions of no question, stops the build", () => {
    expect(() => withExtra(course.UNITS, {})).toThrow();
  });
});
