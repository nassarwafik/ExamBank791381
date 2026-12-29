// EDU-01 (docs/enterprise-edu01-accuracy.md) — the corrections of the two automata books, read from what the SERVER SENDS (the committed
// content and check files), never from the authored text:
//   • notation is shown in its own order: outside the isolates no run is left that a browser re-orders inside an Arabic line;
//   • each corrected rule comes with its counterexample, RUN here on every word up to a length;
//   • the word bank of the proof has one valid filling, the key's;
//   • the marks never enter a key, a bank, a machine or the assistant's search terms.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { readAutomatonConfig, runAutomaton, splitWord, type Machine } from "../../src/learning/activities/automaton";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { dfa, pda } from "./dsl.mjs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { isolate } from "./rtl.mjs";
// @ts-expect-error — the API is CommonJS JavaScript.
import { tokenize } from "../../api/src/lib/assistant/retrieval-text.js";

const DATA = path.resolve(__dirname, "../../api/src/data");
const json = (rel: string) => JSON.parse(fs.readFileSync(path.join(DATA, rel), "utf8"));
type Block = { id: string; type: string } & Record<string, unknown>;
type Page = { id: string; title: string; blocks: Block[] };
const pagesOf = (course: string): Page[] => fs.readdirSync(path.join(DATA, "learning-content", course)).filter(f => /-m\d+\.json$/.test(f)).sort()
  .flatMap(f => json(`learning-content/${course}/${f}`).lessons.flatMap((l: { pages: Page[] }) => l.pages));
const BOOK = pagesOf("899271"), EXAMS = pagesOf("899271b");
const bare = (s: string) => s.replace(/[\u2066\u2069]/g, "").replace(/\u00a0/g, " ").replace(/\u2060/g, "");   // EDU-17: a short run keeps its spaces from breaking (U+00A0, and U+2060 after «|» and «-»)
const page = (id: string) => [...BOOK, ...EXAMS].find(p => p.id === id)!;
/** All the text of a page as one string, spans joined, without the marks. */
const textOf = (v: unknown): string => {
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return v.map(textOf).join(v.every(x => x && typeof x === "object" && "text" in x && !("id" in x)) ? "" : "\n");
  return v && typeof v === "object" ? Object.entries(v).filter(([k]) => k !== "style" && k !== "dir" && k !== "id").map(([, x]) => textOf(x)).join("\n") : "";
};
const said = (id: string) => bare(textOf(page(id)));

/** Every plain text a student reads (a field with no direction of its own), with where it is. */
const plainTexts = (course: string, pages: Page[]) => {
  const out: [string, string][] = [];
  const skip = new Set(["automaton", "reference", "examples", "answers", "accept", "bank", "answer", "fallback", "code", "alt", "keywords", "source", "id", "words", "word", "layout", "figure"]);   // EDU-12 — a figure draws its labels left to right (MachineFigureActivity)
  const take = new Set(["title", "prompt", "text", "note", "result", "explanation", "caption", "term", "intro", "description"]);
  const lists = new Set(["hints", "headers", "segments"]);
  const walk = (v: unknown, at: string, key = ""): void => {
    if (Array.isArray(v)) return v.forEach(x => (typeof x === "string" ? (lists.has(key) || key === "cells") && out.push([at, x]) : walk(x, at, Array.isArray(x) ? "cells" : key)));
    if (!v || typeof v !== "object") return;
    const o = v as Record<string, unknown>;
    if (o.type === "code" || o.dir === "ltr") return;
    // cells of a left-to-right column have their direction
    const dirs = o.columnDirs as string[] | undefined;
    for (const [k, x] of Object.entries(o)) {
      if (skip.has(k)) continue;
      if (k === "rows") (x as unknown[][]).forEach(r => r.forEach((c, i) => { if (typeof c === "string" && dirs?.[i] !== "ltr") out.push([at, c]); }));
      else if (typeof x === "string") { if (take.has(k)) out.push([at, x]); }
      else walk(x, at, k);
    }
  };
  for (const p of pages) { out.push([p.id, p.title]); for (const b of p.blocks) walk(b, b.id); }
  walk(json(`learning-check/${course}.json`), "check:" + course);
  return out;
};
const TEXTS = [...plainTexts("899271", BOOK), ...plainTexts("899271b", EXAMS)];

describe("notation is shown in its own order", () => {
  const outside = (s: string) => s.replace(/\u2066[^\u2069]*\u2069/g, "\u0001");
  it("no run with a symbol inside is left without its isolate (1#111, 000$$, 0,⏊/S, 3%2, n ≥ 1)", () => {
    expect(TEXTS.length).toBeGreaterThan(3000);
    const left = TEXTS.filter(([, s]) => /[A-Za-z0-9][#$%,/^|+*=(){}⏊∆-]+[A-Za-z0-9]|\d[#$]|[#$]\d|[A-Za-z0-9] [=≤≥<>→∪∩−+%] [A-Za-z0-9]/.test(outside(s)));
    expect(left.map(([at, s]) => at + " «" + s.slice(0, 80) + "»")).toEqual([]);
  });
  it("two Latin symbols with an arrow or a mark between them are two runs (q0 ← q1; aa. q1)", () => {
    const left = TEXTS.filter(([, s]) => /[A-Za-z0-9][.:،؛]? ?[←–—]? ?[A-Za-z]/.test(outside(s).replace(/[A-Za-z]{2,}(?: [A-Za-z]{2,})+/g, "")) && /[A-Za-z0-9](?:[.:] | ?[←–—] ?)[A-Za-z]/.test(outside(s)));
    expect(left.map(([at, s]) => at + " «" + s.slice(0, 80) + "»")).toEqual([]);
  });
  // EDU-16 — a bracket-like sign is mirrored by the browser when the line around it is Arabic: «تكتب <» was read «تكتب >»
  it("a sign that turns round (< > ⊆ ⊂ ⊣) standing alone in an Arabic sentence is isolated; ∈ between Arabic names is not", () => {
    const left = TEXTS.filter(([, s]) => /[\u0600-\u06ff]/.test(s) && /(?:^|[\s«(])[<>≤≥⊆⊂⊇⊃⊢⊣](?=$|[\s»).،,:؛])/.test(outside(s)) && !/\{[^}]*\|/.test(s));
    expect(left.map(([at, s]) => at + " «" + s.slice(0, 80) + "»")).toEqual([]);
    expect(isolate("تكتب <، فالأوّل أصغر")).toBe("تكتب \u2066<\u2069، فالأوّل أصغر");
    expect(isolate("المخرَج: ├ ∆ 1 >.")).toBe("المخرَج: \u2066├\u00a0∆\u00a01\u00a0>\u2069.");   // EDU-17: a short run does not break
    expect(isolate("الإشارة ⊆ تعني مجموعة جزئية")).toBe("الإشارة \u2066⊆\u2069 تعني مجموعة جزئية");
    expect(isolate("في الامتحان علامة البداية مكتوبة ⊣، وفي محاكي الكتاب ├.")).toBe("في الامتحان علامة البداية مكتوبة \u2066⊣\u2069، وفي محاكي الكتاب ├.");   // the independent review
    expect(isolate("علامة البداية في الامتحان (⊢) هي ├")).toBe("علامة البداية في الامتحان (\u2066⊢\u2069) هي ├");
    expect(isolate("نكتب ≤ أو ≥ هنا")).toBe("نكتب \u2066≤\u2069 أو \u2066≥\u2069 هنا");
    expect(isolate("أحمد ∈ {أحمد، سامي}")).toBe("أحمد ∈ {أحمد، سامي}");
    expect(isolate("إذا كان n < 3 نتوقّف")).toBe("إذا كان \u2066n\u00a0<\u00a03\u2069 نتوقّف");
  });
  it("the marks are balanced, never nested, and never hold the Arabic word of a stack operation", () => {
    for (const [at, s] of TEXTS) {
      expect(s.replace(/\u2066[^\u2066\u2069]*\u2069/g, ""), at).not.toMatch(/[\u2066\u2069]/);
      expect(s, at).not.toMatch(/\u2066[^\u2069]*(?:ادفع|اسحب|بلا تغيير)/);
    }
  });
  it("no authored mark is shown as a character: no backtick, and the blanks of m02-l03-p03 are blanks", () => {
    expect(TEXTS.filter(([, s]) => s.includes("`")).map(([at]) => at)).toEqual([]);
    for (const p of BOOK) for (const b of p.blocks) if (b.type === "heading") expect(b.text, b.id).not.toContain("`");
    expect(said("899271-m02-l03-p03")).toContain("Σ = ……، Q = ……، F = ……");
  });
  it("a numbered list does not repeat its numbers in the text", () => {
    for (const p of BOOK) for (const b of p.blocks) if (b.type === "example" || b.guidedType === "ds-solution") for (const s of b.steps as { text: unknown }[])
      expect(bare(textOf(s.text)), b.id).not.toMatch(/^\s*\d+[.)] /);
  });
  it("the marks never enter a key, a bank, an answer or a machine; the assistant reads the same terms with and without them", () => {
    const walk = (v: unknown, key: string): void => {
      if (typeof v === "string") { if (["answers", "accept", "bank", "answer", "automaton", "reference", "examples", "words", "word", "id"].includes(key)) expect(v).not.toMatch(/[\u2066\u2069]/); return; }
      if (Array.isArray(v)) return v.forEach(x => walk(x, key));
      if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, ["answers", "automaton", "reference", "examples"].includes(key) ? key : k);
    };
    [...BOOK, ...EXAMS].forEach(p => walk(p.blocks, ""));
    walk(json("learning-check/899271.json"), ""); walk(json("learning-check/899271b.json"), "");
    const marked = TEXTS.filter(([, s]) => s.includes("\u2066"));
    expect(marked.length).toBeGreaterThan(500);
    for (const [at, s] of marked) expect(tokenize(s), at).toEqual(tokenize(bare(s)));
  });
});

const words = (alphabet: string[], max: number) => { const out = [""]; let layer = [""]; for (let n = 1; n <= max; n++) { layer = layer.flatMap(w => alphabet.map(s => w + s)); out.push(...layer); } return out; };
const read = (automaton: unknown): Machine => { const c = readAutomatonConfig({ automaton }); if (!c) throw new Error("unreadable machine"); return c.machine; };
const accepts = (m: Machine, w: string) => { const s = splitWord(m, w); if (!s.ok) throw new Error(w); return runAutomaton(m, s.symbols).verdict === "accept"; };

describe("the corrected rules, with their counterexamples run", () => {
  it("«relation between unbounded powers» is a warning sign, not a rule: aⁿbᵐ with n + m even has a relation and a finite automaton", () => {
    const m = read(dfa({ states: ["e", "o", "f", "g", "t"], start: "e", alphabet: ["a", "b"], accept: ["e", "f"], t: ["e a o", "o a e", "e b g", "o b f", "f b g", "g b f", "f a t", "g a t", "t a,b t"] }));
    for (const w of words(["a", "b"], 10)) expect(accepts(m, w), w).toBe(/^a*b*$/.test(w) && w.length % 2 === 0);
    const all = BOOK.filter(p => p.id.startsWith("899271-m06")).map(p => said(p.id)).join("\n");
    expect(all).toContain("{aⁿbᵐ | n + m زوجي}");
    // said where the rule is first stated, and again where it is summed up
    expect(said("899271-m06-l02-p01")).toMatch(/علامة تحذير\s*وليست قاعدة/);
    expect(all).toContain("وجود علاقة بين القوى علامة تحذير، وليس برهانًا");
    expect(all).not.toMatch(/علاقة بين قوى غير محدودة ← غير منتظمة|مقارنة بين أجزاء غير منتهية من الكلمة — فلن ننجح/);
  });
  it("three powers do not rule a stack out: aⁿbᵐcⁿ⁺ᵐ has a push-down automaton; the reason for aⁿbⁿcⁿ is the number needed twice", () => {
    // the sum is read on the machine itself: S marks the bottom, A every further symbol; c takes one out, S last
    const m = read(pda({ states: ["q0", "q1", "q2", "q3", "q4"], alphabet: ["a", "b", "c"], accept: ["q0", "q4"], stack: ["S", "A"], t: [
      "q0 → q1 : ادفع a,⏊/S", "q1 → q1 : ادفع a,S/A", "q1 → q1 : ادفع a,A/A", "q0 → q2 : ادفع b,⏊/S", "q1 → q2 : ادفع b,S/A", "q1 → q2 : ادفع b,A/A",
      "q2 → q2 : ادفع b,S/A", "q2 → q2 : ادفع b,A/A", "q1 → q3 : اسحب c,A/A", "q1 → q4 : اسحب c,S/S", "q2 → q3 : اسحب c,A/A", "q2 → q4 : اسحب c,S/S",
      "q3 → q3 : اسحب c,A/A", "q3 → q4 : اسحب c,S/S"] }));
    for (const w of words(["a", "b", "c"], 8)) { const p = /^(a*)(b*)(c*)$/.exec(w); expect(accepts(m, w), w).toBe(!!p && p[1].length + p[2].length === p[3].length); }
    const all = BOOK.filter(p => /-m(09|10|11)-/.test(p.id)).map(p => said(p.id)).join("\n") + bare(textOf(json("learning-check/899271.json")));
    expect(all).toContain("{aⁿbᵐcⁿ⁺ᵐ | n, m ≥ 0}");
    expect(all).not.toMatch(/(?:بين|مقارنة) ثلاث قوى غير منتهية|ثلاثة أجزاء(?: ←|،) تحتاج/);
  });
  it("the proof's word bank has exactly one valid filling, the key's", () => {
    const b = BOOK.flatMap(p => p.blocks).find(x => (x.question as { kind?: string; prompt?: string })?.kind === "wordBank" && bare((x.question as { prompt: string }).prompt) === "أكمل خطوة البرهان:")!;
    const q = b.question as { segments: (string | { blank: string })[]; bank: string[] };
    const key = json("learning-check/899271.json");
    const found: Record<string, string>[] = [];
    const find = (v: unknown): void => { if (v && typeof v === "object") { const a = (v as { answers?: Record<string, string> }).answers; if (a && Object.values(a).includes("aʲbⁱ")) found.push(a); Object.values(v).forEach(find); } };
    find(key);
    expect(found).toHaveLength(1);
    // the sentence says both words are read with the suffix bⁱ; without it (the baseline) aʲbʲ / aⁱbʲ is as right
    const text = bare(q.segments.map(s => (typeof s === "string" ? s : "＿")).join(""));
    const suffix = /نقرأ الآن bⁱ بعد كل منهما/.test(text);
    const N: Record<string, [number, number]> = { "aⁱbⁱ": [2, 2], "aʲbⁱ": [3, 2], "aʲbʲ": [3, 3], "aⁱbʲ": [2, 3] };
    const inL = (w: string) => N[w][0] === N[w][1];
    const right = q.bank.flatMap(x => q.bank.flatMap(y => q.bank.map(z => [x, y, z]))).filter(([x, y, z]) => N[x] && N[y] && (z === "ليست" || z === "هي")
      && inL(x) && N[x][0] !== N[y][0] && N[x][1] === N[y][1] && (!suffix || N[x][1] === 2) && (z === "ليست") === !inL(y));
    expect(right).toEqual([["aⁱbⁱ", "aʲbⁱ", "ليست"]]);
    expect(Object.values(found[0])).toEqual(["aⁱbⁱ", "aʲbⁱ", "ليست"]);
  });
  it("Bagrut 2021: the pairs with the same number of b are odd-then-even (1,2) (3,4) (5,6)", () => {
    const foo = (n: number) => Math.floor(n / 2) + (n % 2);
    for (let n = 1; n < 20; n += 2) { expect(foo(n)).toBe(foo(n + 1)); expect(foo(n + 1)).not.toBe(foo(n + 2)); }
    const t = BOOK.filter(p => p.id.includes("-m11-")).map(p => said(p.id)).join("\n");
    expect(t).toContain("لكل n فردي والزوجي الذي بعده");
    expect(t).not.toContain("لكل n زوجي وفردي متتاليين");
  });
  it("the non-halting machine: after each b comes an a IMMEDIATELY (the loose wording also fits bba, which the machine refuses)", () => {
    const p = BOOK.find(x => x.title === "آلة تورنغ لا تتوقف")!;
    const m = read((p.blocks.find(b => b.type === "simulation")!.config as { automaton: unknown }).automaton);
    const now = (w: string) => /^b/.test(w) && /a$/.test(w) && !w.includes("bb"), loose = (w: string) => /^b.*a$/.test(w);
    for (const w of words(["a", "b"], 6).filter(w => !w.startsWith("a"))) expect(accepts(m, w), w).toBe(now(w));
    expect([loose("bba"), accepts(m, "bba")]).toEqual([true, false]);
    expect(said(p.id)).toContain("وبعد كل b يأتي مباشرة a");
  });
  it("definitions: a word is an ordered sequence; the product needs COMPLETE automata; aⁿ and | are explained where they first appear", () => {
    const w = said("899271-m01-l03-p01");
    expect(w).toContain("تسلسل منتهٍ"); expect(w).toContain("ab ≠ ba"); expect(w).not.toContain("الكلمة هي تجمّع");
    const prod = BOOK.filter(p => p.id.includes("-m04-")).map(p => said(p.id)).join("\n");
    expect(prod).toContain("نكمّله بحالة مصيدة");
    const first = said("899271-m01-l02-p01");
    expect(first).toContain("a³ = aaa"); expect(first).toContain("«بحيث»");
    // the reason: an incomplete A1 (a*) with A2 (words of length 2) — the pair stops on ab, which A2 accepts
    const step = (t: Record<string, string>, s: string | undefined, c: string) => (s === undefined ? undefined : t[s + c]);
    const A1 = { qa: "q" }, A2 = { "0a": "1", "0b": "1", "1a": "2", "1b": "2" };
    let s1: string | undefined = "q", s2: string | undefined = "0", pair = true;
    for (const c of "ab") { s1 = step(A1, s1, c); s2 = step(A2, s2, c); pair = pair && s1 !== undefined && s2 !== undefined; }
    expect([s2, pair]).toEqual(["2", false]);
  });
});
