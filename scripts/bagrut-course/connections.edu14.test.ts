// EDU-14 — every exam question names what it needs from the teaching book: each page exists there under that name, is of the kind the label says,
// teaches the question's own subject, and tells no decision; nothing of it is outside the staged help.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { HELP, LESSONS } from "./899271b/help.mjs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { CLOSER, IN_TEXT, PAGE_TITLES, PATHS, SUBJECT, pathOf } from "./899271b/connections.mjs";
import { readStagedHelp } from "../../src/learning/activities/stagedHelp";

type Page = { id: string; title: string; blocks: { type: string; guidedType?: string; config?: object }[] };
const bodies = (book: string) => readdirSync("api/src/data/learning-content/" + book).flatMap(f => (JSON.parse(readFileSync(`api/src/data/learning-content/${book}/${f}`, "utf8")) as { lessons: { pages: Page[] }[] }).lessons.flatMap(l => l.pages));
const bare = (s: string) => s.replace(/[\u2066-\u2069]/g, "");
const teach = new Map(bodies("899271").map(p => [p.id.replace("899271-", ""), p])), exam = bodies("899271b");
const titles = PAGE_TITLES as Record<string, string>, paths = PATHS as Record<string, string[]>, closer = CLOSER as Record<string, Record<number, string>>;
const lessons = LESSONS as Record<string, string[]>, help = HELP as Record<string, string[]>;
const has = (id: string, ...types: string[]) => teach.get(id)!.blocks.some(b => types.includes(b.type));
const subject = SUBJECT as Record<string, string>, inText = IN_TEXT as Set<string>;
const rowOf = (id: string) => paths[subject[id] ?? help[id][0]].map((at, i) => closer[id]?.[i] ?? at);
const words = (id: string) => bare(JSON.stringify(teach.get(id)!.blocks));
/** The words of the question itself, without its help. */
const asks = (id: string) => bare(JSON.stringify(exam.find(p => p.id === "899271b-" + id)!.blocks.filter(b => b.guidedType !== "staged-help")));
const LABELS = ["المفهوم", "يلزمك قبل السؤال", "مثال محلول", "جرّب المحاكي", "تدرّب على سؤال مشابه"];

describe("EDU-14 — from an exam question to the teaching book", () => {
  it("all 87 questions carry the five steps, in order, as the learner's page reads them", () => {
    const asked = exam.filter(p => p.blocks.some(b => b.guidedType === "staged-help"));
    expect(asked).toHaveLength(87);
    for (const p of asked) {
      const id = p.id.replace("899271b-", ""), path = readStagedHelp(p.blocks.find(b => b.guidedType === "staged-help") as never)!.path;
      expect(path.map(r => r.label), id).toEqual(LABELS.map((l, i) => (i === 2 && inText.has(rowOf(id)[2]) ? "مثال" : l)));
      expect(path.map(r => r.label + " " + bare(r.text)), id).toEqual((pathOf(id, help[id][0]) as { label: string; text: string }[]).map(r => r.label + " " + bare(r.text)));
    }
  });
  it("every page named is a page of 899271 under that name, and every name is used", () => {
    const wrong = Object.entries(titles).filter(([id, t]) => !teach.has(id) || bare(teach.get(id)!.title) !== t).map(([id]) => id);
    expect(wrong).toEqual([]);
    const used = new Set([...Object.values(paths).flatMap(r => r.slice(1)), ...Object.values(closer).flatMap(c => Object.values(c))]);
    expect([...used].sort()).toEqual(Object.keys(titles).sort());
  });
  it("a solved example has a solution, a simulator page a simulator, and a practice page something to do", () => {
    for (const id of [...Object.values(paths).map(r => r[2]), ...Object.values(closer).flatMap(c => c[2] ?? [])]) {
      if (inText.has(id)) expect(words(id), id).toMatch(/مثال:/); else expect(has(id, "example", "guided"), id + " example").toBe(true);
    }
    for (const id of [...Object.values(paths).map(r => r[3]), ...Object.values(closer).flatMap(c => c[3] ?? [])]) expect(has(id, "simulation"), id + " simulator").toBe(true);
    for (const r of Object.values(paths)) expect(has(r[4], "practice", "simulation", "guided"), r[4] + " practice").toBe(true);
  });
  it("a subject has four different pages, every subject is used, and every named question is a question of the book", () => {
    for (const [k, r] of Object.entries(paths)) expect(new Set(r.slice(1)).size, k).toBe(4);
    expect([...new Set(Object.keys(help).map(id => subject[id] ?? help[id][0]))].sort()).toEqual(Object.keys(paths).sort());
    for (const id of [...Object.keys(closer), ...Object.keys(subject)]) expect(help[id], id).toBeDefined();
    for (const k of new Set(Object.values(help).map(h => h[0]))) expect(lessons[k], k).toBeDefined();
  });
  // the independent review: a question on (L₁·L₂)ⁿ was sent to union and intersection, and its page of the power was named nowhere
  it("a question on an operation is sent to pages that have this operation, not to another one's", () => {
    const of = (k: string) => Object.keys(help).filter(id => (subject[id] ?? help[id][0]) === k);
    expect(Object.keys(help).filter(id => help[id][0] === "ops" && !["sets", "join", "reverse", "star"].includes(subject[id]))).toEqual([]);
    for (const id of of("sets")) expect(asks(id), id).toMatch(/∩|∪|تقاطع|L3/);
    for (const id of of("join")) expect(asks(id), id).toMatch(/·/);
    for (const id of of("reverse")) expect(asks(id), id).toMatch(/ᴿ|R\(L/);
    for (const id of of("star")) expect(asks(id), id).toMatch(/L\*/);
    expect(paths.join.slice(1, 4).every(id => /تسلسل/.test(words(id)))).toBe(true);
    expect(paths.reverse.slice(2, 4).every(id => /عكس/.test(titles[id]))).toBe(true);
    expect(titles[paths.star[3]]).toContain("النجمة");
    expect(paths.sets.slice(1, 4).every(id => /تقاطع|∩/.test(words(id)))).toBe(true);
  });
  it("a question whose answer may be either side is sent to pages about both", () => {
    const either = Object.keys(help).filter(id => /نظاميّة أم لا|هل هي نظاميّة|بالضرورة (?:لغة )?(?:ليست |غير )?نظاميّة/.test(asks(id)));
    expect(either.length).toBeGreaterThan(5);
    expect(either.filter(id => !["limits", "decide"].includes(subject[id] ?? help[id][0]))).toEqual([]);
    for (const k of ["limits", "decide"]) {
      expect(paths[k].slice(2).map(id => titles[id]).join(" "), k).not.toMatch(/غير منتظمة(?!\?)|المكدّس/);
      for (const id of paths[k].slice(2, 4)) expect(/aⁿbⁿ/.test(words(id)) && /aⁿbᵐ/.test(words(id)), k + " " + id).toBe(true);
    }
    // three questions on special cases: the machine works, stops or runs on; no title says which
    expect(paths.halt.slice(1).map(id => titles[id]).join(" ")).not.toMatch(/لا تتوقف/);
  });
  it("a subject or a page that is gone stops the build", () => {
    expect(() => pathOf("m02-l03-p05", "nothing")).toThrow(/no path/);
    const t = titles["m07-l04-p02"]; delete titles["m07-l04-p02"];
    try { expect(() => pathOf("m02-l03-p05", "clos")).toThrow(/no such page/); } finally { titles["m07-l04-p02"] = t; }
  });
});
