// EDU-14 — every exam question names what it needs from the teaching book: each page exists there under that name, is of the kind the label says,
// teaches the question's own subject, and tells no decision; nothing of it is outside the staged help.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { HELP, LESSONS } from "./899271b/help.mjs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { CLOSER, IN_TEXT, NO_SIMULATOR, PAGE_TITLES, PATHS, SUBJECT, pathOf } from "./899271b/connections.mjs";
import { readStagedHelp } from "../../src/learning/activities/stagedHelp";

type Page = { id: string; title: string; blocks: { type: string; guidedType?: string; config?: object }[] };
const bodies = (book: string) => readdirSync("api/src/data/learning-content/" + book).flatMap(f => (JSON.parse(readFileSync(`api/src/data/learning-content/${book}/${f}`, "utf8")) as { lessons: { pages: Page[] }[] }).lessons.flatMap(l => l.pages));
const bare = (s: string) => s.replace(/[\u2066-\u2069]/g, "").replace(/\u00a0/g, " ").replace(/\u2060/g, "");   // EDU-17: a short run keeps its spaces from breaking (U+00A0, and U+2060 after «|» and «-»)
const teach = new Map(bodies("899271").map(p => [p.id.replace("899271-", ""), p])), exam = bodies("899271b");
const titles = PAGE_TITLES as Record<string, string>, paths = PATHS as Record<string, string[]>, closer = CLOSER as Record<string, Record<number, string>>;
const lessons = LESSONS as Record<string, string[]>, help = HELP as Record<string, string[]>;
const has = (id: string, ...types: string[]) => teach.get(id)!.blocks.some(b => types.includes(b.type));
const subject = SUBJECT as Record<string, string>, inText = IN_TEXT as Set<string>;
const rowOf = (id: string) => paths[subject[id] ?? help[id][0]].map((at, i) => closer[id]?.[i] ?? at);
const words = (id: string) => bare(JSON.stringify(teach.get(id)!.blocks));
/** The words of the question itself, without its help. */
const asks = (id: string) => bare(JSON.stringify(exam.find(p => p.id === "899271b-" + id)!.blocks.filter(b => b.guidedType !== "staged-help")));
/** EDU-17 Review Fix 2 — the named exceptions to «the simulator runs the kind of machine the language needs»: the language needs counting,
 * but the next item asks whether it is regular, so the help names no simulator at all (and no «تحتاج إلى عدّ»). */
const HOLD: Record<string, string> = {
  "m02-l02-p01": "7 ب يسأل هل L1 نظاميّة (المفتاح: لا)، ويطلب آلتها: محاكي أوتومات الراصّة يقول الجواب، ومحاكي الأوتومات المنتهي يقول عكسه",
  "m03-l04-p02": "9 ب (2) يسأل هل L نظاميّة (المفتاح: لا): محاكي أوتومات الراصّة يقول الجواب، ومحاكي الأوتومات المنتهي يقول عكسه",
};
const LABELS = ["المفهوم", "يلزمك قبل السؤال", "مثال محلول", "جرّب المحاكي", "تدرّب على سؤال مشابه"];
/** EDU-17 RF1 — does the set {word | condition} need counting? The powers of the word, and the clauses of its condition. */
const POWER: Record<string, string> = { "ⁿ": "n", "ᵐ": "m", "ᵏ": "k", "ᶻ": "z", "ₖ": "k", "ⁱ": "i", "ʲ": "j" };
function needsCounting(set: string): boolean {
  const bar = set.indexOf("|");
  if (bar < 0) return false;
  const named = [...set.slice(1, bar)].map(c => POWER[c]).filter(Boolean);
  if (new Set(named).size < named.length) return true;   // one power twice in the word
  const powers = new Set(named), condition = set.slice(bar + 1, -1);
  const bounded = new Set([...condition.matchAll(/\b([a-z])\s*[<≤]\s*\d/g)].map(m => m[1]));
  return condition.split(/[,،•:]/).some(clause => !/%|mod/.test(clause) && /[=≥≤<>≠]/.test(clause)
    && new Set((clause.match(/\b[a-z]\b/g) ?? []).filter(v => powers.has(v) && !bounded.has(v))).size >= 2);
}

describe("EDU-14 — from an exam question to the teaching book", () => {
  it("all 87 questions carry the five steps, in order, as the learner's page reads them", () => {
    const asked = exam.filter(p => p.blocks.some(b => b.guidedType === "staged-help"));
    expect(asked).toHaveLength(87);
    for (const p of asked) {
      const id = p.id.replace("899271b-", ""), path = readStagedHelp(p.blocks.find(b => b.guidedType === "staged-help") as never)!.path;
      expect(path.map(r => r.label), id).toEqual(LABELS.map((l, i) => (i === 2 && inText.has(rowOf(id)[2]) ? "مثال" : l)).filter((_, i) => i !== 3 || !(id in HOLD)));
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
    expect(Object.keys(help).filter(id => help[id][0] === "ops" && !["sets", "join", "member", "reverse", "star"].includes(subject[id]))).toEqual([]);
    for (const id of of("sets")) expect(asks(id), id).toMatch(/∩|∪|تقاطع|L3/);
    for (const id of of("join")) expect(asks(id), id).toMatch(/·/);
    for (const id of of("member")) expect(asks(id), id).toMatch(/·/);   // EDU-17 — is a word in a concatenation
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
  // EDU-17 (docs/enterprise-edu17-books-quick-fixes.md §3) — the audit found two questions on words sent to the construction of a reversal
  // automaton, and nine with no worked example at all (only a line of the text)
  const wordLevel = (id: string) => ["words", "wordscf", "sets", "join", "member", "reverse", "star"].includes(subject[id] ?? help[id][0]);
  /** The page's worked example ends in a machine: its result or its title is a machine to build. */
  const buildsAMachine = (id: string) => /نبني|ابنِ|بناء/.test(titles[id] ?? "") || teach.get(id)!.blocks.some(b => ["example", "guided"].includes(b.type) && /أوتومات|آلة/.test(bare(JSON.stringify((b as { result?: unknown }).result ?? ""))));
  it("a question on words is sent to a worked example on words, never to the construction of a machine", () => {
    expect(buildsAMachine("m07-l04-p01")).toBe(true);   // the page the two questions on reversal were sent to
    const word = Object.keys(help).filter(wordLevel);
    expect(word.length).toBeGreaterThan(30);
    expect(word.filter(id => buildsAMachine(rowOf(id)[2])).map(id => id + " → " + rowOf(id)[2])).toEqual([]);
    for (const id of ["m01-l03-p02", "m04-l04-p03"]) expect(rowOf(id)[2], id).not.toBe("m07-l04-p01");
    // a question that asks whether a word is in a concatenation goes to the page that cuts words
    for (const id of Object.keys(help).filter(id => /تتبع للّغة L2/.test(asks(id)) && /L2 = [^.]*·/.test(asks(id)))) expect(subject[id], id).toBe("member");
    expect(words(paths.member[2])).toMatch(/أين نقسم/);
  });
  it("every question has a worked example; none is only a line of the text", () => {
    expect([...inText]).toEqual([]);
    for (const id of Object.keys(help)) {
      const at = rowOf(id)[2];
      expect(has(at, "example", "guided"), id + " → " + at).toBe(true);
      expect((pathOf(id, help[id][0]) as { label: string }[])[2].label, id).toBe("مثال محلول");
    }
  });
  it("the simulator runs the kind of machine the question's language needs", () => {
    const sim = (id: string) => (teach.get(id)!.blocks.filter(b => b.type === "simulation") as { config?: { automaton?: { kind?: string } } }[]).map(b => b.config?.automaton?.kind);
    // a language needs counting (no finite automaton accepts it) when its words name one power twice (aⁿbᵏaᵏc²ⁿ, w₁…wₖ dᵏ⁺¹), or when
    // its condition ties two unbounded powers together (n + m ≥ k, m = n, m = n + k); a condition on a remainder (n%2 = k%2) or a
    // power bounded by a number (m < 30) does not count (Review Fix 1: the rule read the superscripts only)
    const counting = (id: string) => (asks(id).replace(/\\n/g, " ").match(/\{[^{}"]*[ⁿᵏᵐᶻₖ][^{}"]*\}/g) ?? []).some(needsCounting);
    for (const [set, yes] of [["{ 0ᵏ 1ⁿ 0ᵐ | k, n, m > 0 ,  n + m ≥ k }", true], ["{ 0ᵏ 1ⁿ | n, k > 0 ,  n mod 2 = k mod 2 }", false],
      ["{ aⁿ bᵐ cᵏ |  •  n%2 = 0 :  m = n ,  k%2 = 0 ,  n > 0 }", true], ["{ aⁿ b aᵐ | m < 30 ,  n ≥ m }", false],
      ["{ aᶻ w₁ w₂ … wₖ dᵏ⁺¹ | z%2 = 1 ,  wᵢ ∈ L1 ,  k > 0 }", true], ["{ aⁿbᵐ | n, m ≥ 1 }", false], ["{ aⁿ bᵏ aᵏ c²ⁿ | n, k ≥ 1 }", true]] as const)
      expect(needsCounting(set), set).toBe(yes);
    const words = Object.keys(help).filter(id => ["words", "wordscf"].includes(subject[id] ?? help[id][0]) && !(id in HOLD));
    // the named exceptions: a counting language, the neutral subject `words`, and no simulator in the help
    expect(Object.keys(NO_SIMULATOR as Record<string, string>).sort()).toEqual(Object.keys(HOLD).sort());
    for (const id of Object.keys(HOLD)) {
      expect(counting(id), id).toBe(true);
      expect(subject[id] ?? help[id][0], id).toBe("words");
      expect((pathOf(id, help[id][0]) as { label: string }[]).map(r => r.label), id).not.toContain("جرّب المحاكي");
    }
    expect(words.filter(id => (subject[id] === "wordscf") !== counting(id) || !sim(rowOf(id)[3]).includes(counting(id) ? "PDA" : "DFA"))
      .map(id => id + (counting(id) ? " needs counting" : " is regular") + " → " + rowOf(id)[3])).toEqual([]);
    expect(words.filter(counting).length).toBeGreaterThanOrEqual(7);
  });
  // EDU-17 Review Fix 2 — the help of an item must not decide the next item: «هل L نظاميّة؟» after «اكتبوا الكلمة الأقصر في L»
  it("the help before an item that asks whether a language is regular does not tell the class", () => {
    const decides = /نظاميّة أم لا|هل (?:هي |اللغة )?(?:L\d? )?نظاميّة|إذا كانت اللغة [^.]*نظاميّة[^.]*غير نظاميّة/;
    const lessonsOf = new Map<string, Page[]>();
    for (const p of exam) { const key = p.id.slice(0, -4); lessonsOf.set(key, [...(lessonsOf.get(key) ?? []), p]); }
    const own = (p: Page) => bare(p.title + JSON.stringify(p.blocks.filter(b => b.guidedType !== "staged-help" && !/-g\d\d$/.test((b as { id?: string }).id ?? ""))));
    const told: string[] = [], before: string[] = [];
    for (const pages of lessonsOf.values()) pages.forEach((p, i) => {
      if (!decides.test(own(p))) return;
      const q = pages.slice(0, i).findLast(x => x.blocks.some(b => b.guidedType === "staged-help"));
      if (!q || decides.test(own(q))) return;   // an item that decides too has help about both sides (the rule above)
      const id = q.id.replace("899271b-", ""), staged = readStagedHelp(q.blocks.find(b => b.guidedType === "staged-help") as never)!;
      before.push(id);
      const text = bare(JSON.stringify(staged));
      if (staged.path.some(r => r.label === "جرّب المحاكي")) told.push(id + " a simulator");
      for (const w of text.match(/تحتاج إلى عدّ|مكدّس|راصّة|منتظمة|نظاميّة|منتهٍ|منته(?:ي|ية)/g) ?? []) told.push(id + " " + w);
    });
    expect(before.sort()).toEqual(Object.keys(HOLD).sort());
    expect(told).toEqual([]);
  });
  it("one page is the worked example of more than eight questions only for a reason written here", () => {
    const WHY: Record<string, string> = {
      "m01-l04-p02": "كل أسئلة الكلمات في لغة معطاة بشروط: نقرأ الشروط ونفحص الكلمة شرطًا شرطًا، وهذا ما تحلّه «المهمة 2» على ثلاث لغات",
      "m06-l04-p02": "كل أسئلة «نظاميّة أم لا»: صفحة واحدة تحلّ اللغتين، المنتظمة وغير المنتظمة، كي لا يدلّ اسم الصفحة على الجواب",
      "m07-l04-p03": "التسلسل والقوة والعكس على لغات منتهية، وفحص ادّعاء بلغات صغيرة (مثال مناقض لـ R(L1·L2) = R(L1)·R(L2)). الصفحة لا تحلّ النجمة: سؤال النجمة يأخذ منها طريقة فحص الادّعاء فقط",
      "m08-l05-p01": "كل أسئلة «ابنوا أوتومات راصّة»: المثال يبني أوتومات مكدّس خطوة خطوة، وهذا ما تطلبه الأسئلة نفسها",
      "m10-l02-p01": "كل أسئلة تتبّع آلة تورنغ: المثال يتتبّع الآلة على الشريط خطوة خطوة، وهذا ما تطلبه الأسئلة نفسها",
    };
    const count = new Map<string, number>();
    for (const id of Object.keys(help)) count.set(rowOf(id)[2], (count.get(rowOf(id)[2]) ?? 0) + 1);
    expect([...count].filter(([, n]) => n > 8).map(([at]) => at).sort()).toEqual(Object.keys(WHY).sort());
  });
  it("a subject or a page that is gone stops the build", () => {
    expect(() => pathOf("m02-l03-p05", "nothing")).toThrow(/no path/);
    const t = titles["m07-l04-p02"]; delete titles["m07-l04-p02"];
    try { expect(() => pathOf("m02-l03-p05", "clos")).toThrow(/no such page/); } finally { titles["m07-l04-p02"] = t; }
  });
});
