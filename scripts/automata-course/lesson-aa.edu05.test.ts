// EDU-05 (docs/enterprise-edu05-aa-lesson.md) — the reference lesson «الكلمات التي تحوي aa» is proven, and it moves nothing already published:
// its machines on every word up to a length, each answer of its questions by computation, its place and its ids.
import { describe, it, expect } from "vitest";
// @ts-expect-error — plain ESM authoring tools; untyped on purpose.
import { buildCourse } from "../build-automata-course.mjs";
// @ts-expect-error — see above.
import { AA, AA_MISTAKE, AA_EVEN_B, AA_PAGES } from "./u03-aa.mjs";
// @ts-expect-error — see above.
import { bare } from "./rtl.mjs";
import { readAutomatonConfig, runAutomaton, type Machine } from "../../src/learning/activities/automaton";

type Block = { id: string; type: string; origin: string; simulationType?: string; question?: Record<string, unknown>; _bookOnly?: boolean };
const machine = (automaton: unknown) => readAutomatonConfig({ automaton })!.machine;
const accepts = (m: Machine, w: string) => runAutomaton(m, [...w]).verdict === "accept";
const words: string[] = [""];
for (let i = 0; words[i].length < 9; i++) words.push(words[i] + "a", words[i] + "b");
const count = (w: string, s: string) => [...w].filter(c => c === s).length;
const { modules } = buildCourse() as { modules: { id: string; lessons: { id: string; pages: { id: string; order: number; title: string; blocks: Block[] }[] }[] }[] };
const lesson = modules.find(m => m.id === "899271-m03")!.lessons[1];

describe("EDU-05 — the machines", () => {
  it("the lesson's machine accepts exactly the words with aa; the mistake accepts exactly the words with two a; the last one, aa and an even number of b (1023 words)", () => {
    expect(words).toHaveLength(1023);
    const right = machine(AA), wrong = machine(AA_MISTAKE), even = machine(AA_EVEN_B);
    expect(words.filter(w => accepts(right, w) !== w.includes("aa"))).toEqual([]);
    expect(words.filter(w => accepts(wrong, w) !== (count(w, "a") >= 2))).toEqual([]);
    expect(words.filter(w => accepts(even, w) !== (w.includes("aa") && count(w, "b") % 2 === 0))).toEqual([]);
  });
  it("fewer states never do: ε, a, aa are told apart by a suffix (3 states), and the six cases of the last exercise too", () => {
    const apart = (list: string[], lang: (w: string) => boolean) => list.every((u, i) => list.slice(i + 1).every(v => words.some(x => x.length < 6 && lang(u + x) !== lang(v + x))));
    expect(apart(["", "a", "aa"], w => w.includes("aa"))).toBe(true);
    expect(apart(["", "a", "aa", "b", "ba", "aab"], w => w.includes("aa") && count(w, "b") % 2 === 0)).toBe(true);
  });
  it("the classification follows the language", () => {
    const q = (AA_PAGES as { blocks: { question?: { kind: string; items: { id: string; text: string }[]; assign: Record<string, string> } }[] }[])[0].blocks.map(b => b.question).find(x => x?.kind === "classify")!;
    expect(q.items.map(i => q.assign[i.id] === "g1")).toEqual(q.items.map(i => i.text.includes("aa")));
  });
});

describe("EDU-05 — the place of the lesson", () => {
  it("opens the lesson «مهام: التسلسل aa»; the published pages keep their ids after it", () => {
    expect(lesson.pages.map(p => [p.order, p.id, bare(p.title)])).toEqual([
      [1, "899271-m03-l02-p03", "نبني معًا: الكلمات التي تحوي aa"], [2, "899271-m03-l02-p04", "صمّم وحدك: الكلمات التي تحوي aa"],
      [3, "899271-m03-l02-p01", "المهمة 1: الكلمات التي تحوي aa"], [4, "899271-m03-l02-p02", "المهمتان 2 و 3: aa مع شرط على النهاية"],
    ]);
  });
  it("page and block ids are unique in the whole course", () => {
    const pages = modules.flatMap(m => m.lessons.flatMap(l => l.pages)), ids = [...pages.map(p => p.id), ...pages.flatMap(p => p.blocks.map(b => b.id))];
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("is enrichment, and none of its exercises enters the exam library", () => {
    const raw = (buildCourse() as { raw: { pageId: string; block: Block }[] }).raw.filter(r => /-m03-l02-p0[34]$/.test(r.pageId)).map(r => r.block);
    expect(raw.every(b => b.origin === "teacher-enrichment")).toBe(true);
    const exercises = raw.filter(b => b.type === "practice" || b.simulationType === "automaton-design");
    expect([exercises.length, exercises.every(b => b._bookOnly === true)]).toEqual([6, true]);
  });
});
