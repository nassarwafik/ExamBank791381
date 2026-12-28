// EDU-14 — every exam question names what it needs from the teaching book: each page exists there under that name, is of the kind the label says,
// teaches the question's own subject, and tells no decision; nothing of it is outside the staged help.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { HELP, LESSONS } from "./899271b/help.mjs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { CLOSER, PAGE_TITLES, PATHS, pathOf } from "./899271b/connections.mjs";
import { readStagedHelp } from "../../src/learning/activities/stagedHelp";

type Page = { id: string; title: string; blocks: { type: string; guidedType?: string; config?: object }[] };
const bodies = (book: string) => readdirSync("api/src/data/learning-content/" + book).flatMap(f => (JSON.parse(readFileSync(`api/src/data/learning-content/${book}/${f}`, "utf8")) as { lessons: { pages: Page[] }[] }).lessons.flatMap(l => l.pages));
const bare = (s: string) => s.replace(/[\u2066-\u2069]/g, "");
const teach = new Map(bodies("899271").map(p => [p.id.replace("899271-", ""), p])), exam = bodies("899271b");
const titles = PAGE_TITLES as Record<string, string>, paths = PATHS as Record<string, string[]>, closer = CLOSER as Record<string, Record<number, string>>;
const lessons = LESSONS as Record<string, string[]>, help = HELP as Record<string, string[]>;
const has = (id: string, ...types: string[]) => teach.get(id)!.blocks.some(b => types.includes(b.type));
const LABELS = ["المفهوم", "يلزمك قبل السؤال", "مثال محلول", "جرّب المحاكي", "تدرّب على سؤال مشابه"];

describe("EDU-14 — from an exam question to the teaching book", () => {
  it("all 87 questions carry the five steps, in order, as the learner's page reads them", () => {
    const asked = exam.filter(p => p.blocks.some(b => b.guidedType === "staged-help"));
    expect(asked).toHaveLength(87);
    for (const p of asked) {
      const id = p.id.replace("899271b-", ""), path = readStagedHelp(p.blocks.find(b => b.guidedType === "staged-help") as never)!.path;
      expect(path.map(r => r.label), id).toEqual(LABELS);
      expect(path.map(r => bare(r.text)), id).toEqual((pathOf(id, help[id][0]) as { text: string }[]).map(r => bare(r.text)));
    }
  });
  it("every page named is a page of 899271 under that name, and every name is used", () => {
    const wrong = Object.entries(titles).filter(([id, t]) => !teach.has(id) || bare(teach.get(id)!.title) !== t).map(([id]) => id);
    expect(wrong).toEqual([]);
    const used = new Set([...Object.values(paths).flatMap(r => r.slice(1)), ...Object.values(closer).flatMap(c => Object.values(c))]);
    expect([...used].sort()).toEqual(Object.keys(titles).sort());
  });
  it("a solved example has a solution, a simulator page a simulator, and a practice page something to do", () => {
    for (const id of [...Object.values(paths).map(r => r[2]), ...Object.values(closer).flatMap(c => c[2] ?? [])]) expect(has(id, "example", "guided"), id + " example").toBe(true);
    for (const id of [...Object.values(paths).map(r => r[3]), ...Object.values(closer).flatMap(c => c[3] ?? [])]) expect(has(id, "simulation"), id + " simulator").toBe(true);
    for (const r of Object.values(paths)) expect(has(r[4], "practice", "simulation", "guided"), r[4] + " practice").toBe(true);
  });
  it("a subject has a path of its own, with four different pages, and at least one in the unit its lesson is in", () => {
    expect(Object.keys(paths).sort()).toEqual(Object.keys(lessons).sort());
    for (const [k, r] of Object.entries(paths)) {
      expect(new Set(r.slice(1)).size, k).toBe(4);
      expect(r.slice(2).some(id => id.startsWith(lessons[k][0])), k).toBe(true);
    }
    for (const id of Object.keys(closer)) expect(help[id], id).toBeDefined();
  });
  it("a «regular or not» question is sent to no page of one side only", () => {
    expect(paths.decide.slice(1).map(id => titles[id]).join(" ")).not.toMatch(/غير منتظمة(?!\?)|المكدّس/);
    expect(paths.decide.slice(2).every(id => id.startsWith("m06"))).toBe(true);
  });
  it("a subject or a page that is gone stops the build", () => {
    expect(() => pathOf("m01-l02-p01", "nothing")).toThrow(/no path/);
    const t = titles["m07-l04-p02"]; delete titles["m07-l04-p02"];
    try { expect(() => pathOf("m01-l02-p01", "clos")).toThrow(/no such page/); } finally { titles["m07-l04-p02"] = t; }
  });
});
