// BNET3 (docs/enterprise-bnet-excellence.md) — «مساعدة على مراحل» on every question page of the networks exams: the idea, the rule, the first step.
// It tells no answer, moves no published id, is not a source of the assistant, and names pages of the two books that exist under those titles.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { buildCourse, loadCourse } from "../../../build-bagrut-course.mjs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { leaksOf } from "./leaks.mjs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { TEACH, SHEETS, TOPICS } from "./topics.mjs";
import teaching from "../../../../src/learning/content/791381/manifest";
import sheets from "../../../../src/learning/content/791381s/manifest";
import { productionActivityRegistry } from "../../../../src/learning/activities/engine";
import { readStagedHelp } from "../../../../src/learning/activities/stagedHelp";
// @ts-expect-error — the API is plain CommonJS
import { courseIndex } from "../../../../api/src/lib/assistant/retrieval-index.js";

type Block = { id: string; type: string; _own?: string; guidedType?: string; origin?: string; revision?: true };
type Page = { id: string; title: string; blocks: Block[] };
const course = await loadCourse("791381b");
const modules = (buildCourse(course) as { modules: { lessons: { pages: Page[] }[] }[] }).modules;
const pages = modules.flatMap(m => m.lessons.flatMap(l => l.pages));
const asked = pages.filter(p => p.blocks.some(b => b.type === "practice"));
const bare = (s: string) => s.replace(/[\u2066-\u2069`]/g, "");
// Words the check stops at that tell nothing: the question prints «VLANs», and «واحد» is in a title of the teaching book.
// The same question asked again in another exam (2022 and 2020) may have the same help.
const ASKED_TWICE = ["m05-l02-p10 = m08-l02-p04", "m05-l03-p08 = m08-l03-p05", "m05-l03-p04 = m08-l03-p10", "m05-l03-p09 = m08-l04-p01", "m05-l03-p07 = m08-l02-p04"].map(s => s.replace(/m\d\d/g, "791381b-$&"));
const NO_LEAK = ["791381b-m03-l03-p04 vlan", "791381b-m05-l03-p04 واحد"];

describe("791381b — BNET3: the staged help", () => {
  it("every page with an answer opens with its card and has one whole help before its first answer; no other page has one", () => {
    expect(asked.length).toBeGreaterThan(350);
    for (const p of pages) {
      const helps = p.blocks.filter(b => b.guidedType === "staged-help");
      if (!asked.includes(p)) { expect(helps, p.id).toEqual([]); continue; }
      expect(helps, p.id).toHaveLength(1);
      expect(p.blocks[0], p.id).toMatchObject({ id: p.id.slice(8) + "-t01", type: "text", origin: "teacher-enrichment", revision: true });
      expect(helps[0], p.id).toMatchObject({ id: p.id.slice(8) + "-h01", origin: "teacher-enrichment", revision: true });
      expect(p.blocks.indexOf(helps[0]), p.id).toBeLessThan(p.blocks.findIndex(b => b.type === "practice"));
      expect(productionActivityRegistry.resolve(helps[0] as never)?.key, p.id).toBe("staged-help");
      const stages = readStagedHelp(helps[0] as never)!.stages;
      expect(stages.every(s => s.length > 20), p.id).toBe(true);
      expect(new Set(stages).size, p.id).toBe(stages.length);
    }
  });
  it("tells no answer of its page", () => {
    const titles = new Map(modules.flatMap(m => m.lessons.flatMap(l => l.pages.map(p => [p.id, l.title + " — " + p.title] as const))));   // the button «راجع في الكتاب» prints one
    const told = asked.flatMap(p => (leaksOf(p, titles) as [string, string][]).map(([no, what]) => p.id + " " + (NO_LEAK.includes(p.id + " " + what) ? "" : no + " «" + what + "»"))).filter(s => s.includes("«"));
    expect(told).toEqual([]);
  });
  it("no two pages share a hint: each is written for its question", () => {
    const seen = new Map<string, string>(), twice: string[] = [];
    for (const p of asked) for (const s of readStagedHelp(p.blocks.find(b => b.guidedType === "staged-help") as never)!.stages) { if (seen.has(s)) twice.push(seen.get(s) + " = " + p.id); else seen.set(s, p.id); }
    expect(twice.filter(s => !ASKED_TWICE.includes(s))).toEqual([]);
  });
  it("a card and a stage are no source of the assistant", () => {
    const indexed = (courseIndex("791381b") as { passages: { text: string }[] }).passages.map(x => bare(x.text)).join("\n");
    expect(indexed).not.toMatch(/المهارة: |مساعدة على مراحل/);
    for (const p of asked) for (const s of readStagedHelp(p.blocks.find(b => b.guidedType === "staged-help") as never)!.stages) expect(indexed.includes(bare(s)), p.id + ": " + s).toBe(false);
  });
  it("the pages of the two books exist, under the unit and the title the help names", () => {
    for (const [cid, map, book] of [["791381", TEACH, teaching], ["791381s", SHEETS, sheets]] as const) for (const [id, [unit, title]] of Object.entries(map as Record<string, [string, string]>)) {
      const m = book.modules.find(x => x.id === cid + "-" + id.slice(0, 3)), page = m?.lessons.flatMap(l => l.pages).find(x => x.id === cid + "-" + id);
      expect([m && bare(m.title), page && bare(page.title)], cid + " " + id).toEqual([unit, title]);
    }
    for (const [t, row] of Object.entries(TOPICS as Record<string, (string | null)[]>)) {
      const [, , concept, detail, sheet, train, lab] = row;
      for (const id of [concept, detail, lab]) if (id) expect((TEACH as Record<string, unknown>)[id], t + " " + id).toBeTruthy();
      for (const id of [sheet, train]) if (id) expect((SHEETS as Record<string, unknown>)[id], t + " " + id).toBeTruthy();
    }
  });
  it("no published id moves: the block numbers of every page are those of the exam file alone", () => {
    const manifestIds = JSON.parse(readFileSync("scripts/bagrut-course/791381b/published-ids.json", "utf8")) as Record<string, string>;
    const now = Object.fromEntries(pages.map(p => [p.id, p.blocks.map(b => b.id.slice(b.id.lastIndexOf("-") + 1)).filter(x => /^[bds]\d/.test(x)).join(" ")]));
    for (const [id, blocks] of Object.entries(manifestIds)) expect(now[id], id).toBe(blocks);
  });
});
