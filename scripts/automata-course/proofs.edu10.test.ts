// EDU-10 (docs/enterprise-edu10-written-reasoning.md) — the pages on writing a proof, and «اكتب تعليلك أولًا» in both books.
// The proofs are checked on the languages themselves: every pair of words up to a bound, every word up to a length.
import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { REASONING_KINDS } from "../../src/learning/activities/reasoning";
import { isFrameBlock } from "./structure.mjs";   // EDU-02: the opening and closing pages; its lessons are read in another order, so the ids are sorted
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { isCheckBlock } from "./checks.mjs";   // EDU-07: a check has its own id (-q01)
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { isFigure, STAR_PAGE_ID } from "./figures.mjs";   // EDU-04: so has a figure (-v01); one page added
import { WORKED_PAGE_IDS } from "./worked.mjs";   // EDU-03: pages added at the end of lessons after this baseline
import { isLevelBlock } from "./levels.mjs";   // EDU-08: the pages of levels
import { isGuideBlock } from "./experience.mjs";   // EDU-15: the guide to the book
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { isWordOpsBlock } from "./words-ops.mjs";   // EDU-17: two worked examples on words, pages of their own
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { isSynonymBlock } from "./synonyms.mjs";   // EDU-17: the page of the terms

type Block = { id: string; type: string; guidedType?: string; config?: { kind?: string; terms?: string }; question?: { kind: string; prompt: string; options?: { id: string; text: string; correct?: boolean }[]; answer?: unknown; answers?: Record<string, string>; feedback: { explanation: string } }; [k: string]: unknown };
type Page = { id: string; title: string; blocks: Block[]; source: { sourceNote: string } };
type Module = { lessons: { pages: Page[] }[] };
type Irregular = { lang: (w: string) => boolean; W: (i: number) => string; suffix: (i: number) => string; inFirst: boolean };
type Closure = { lang: (w: string) => boolean; by: (w: string) => boolean };
const PROOFS = "./proofs.mjs", DSL = "./dsl.mjs";
const { IRREGULAR, CLOSURES } = (await import(PROOFS)) as { IRREGULAR: Record<string, Irregular>; CLOSURES: Record<string, Closure> };
const { WRITE, WRITE_KINDS } = (await import(DSL)) as { WRITE: (k: string, p: string) => Block; WRITE_KINDS: string[] };

const root = join(__dirname, "../..");
const served = (course: string): Page[] => {
  const dir = join(root, "api/src/data/learning-content", course);
  return readdirSync(dir).filter(f => /-m\d+\.json$/.test(f)).sort().flatMap(f => (JSON.parse(readFileSync(join(dir, f), "utf8")) as Module).lessons.flatMap(l => l.pages));
};
const modules = (course: string) => Object.values(course === "899271"
  ? import.meta.glob("../../src/learning/content/899271/modules/*.ts", { import: "default", eager: true })
  : import.meta.glob("../../src/learning/content/899271b/modules/*.ts", { import: "default", eager: true })) as Module[];
const pages = (course: string) => modules(course).flatMap(m => m.lessons.flatMap(l => l.pages));
const isWriting = (b: Block) => b.type === "guided" && b.guidedType === "write-reasoning";
const plain = (v: unknown): string => JSON.stringify(v).replace(/\\u206[69]|[\u2066\u2069]/g, "").replace(/\u00a0/g, " ").replace(/\u2060/g, "");   // EDU-17: U+00A0 in a short run
const bare = (s: string) => s.normalize("NFD").replace(/[\u064b-\u0652\u0670]/g, "").normalize("NFC");
const words = (alphabet: string, n: number) => { let last = [""]; const all = [""]; for (let i = 0; i < n; i++) { last = last.flatMap(w => [...alphabet].map(c => w + c)); all.push(...last); } return all; };

describe("the irregularity proofs of unit 6", () => {
  it("the suffix of every pair i < j puts exactly the word the proof names in the language", () => {
    expect(Object.keys(IRREGULAR)).toHaveLength(5);
    for (const [name, p] of Object.entries(IRREGULAR)) for (let j = 2; j <= 12; j++) for (let i = 1; i < j; i++) {
      expect([p.lang(p.W(i) + p.suffix(i)), p.lang(p.W(j) + p.suffix(i))], `${name} i=${i} j=${j}`).toEqual([p.inFirst, !p.inFirst]);
    }
  });
  it("where only i ≠ j is assumed the suffix also works for i > j; n > m and n² need i < j, and their pages say so", () => {
    const both = (p: Irregular) => { for (let i = 1; i <= 8; i++) for (let j = 1; j <= 8; j++) if (i !== j && p.lang(p.W(i) + p.suffix(i)) === p.lang(p.W(j) + p.suffix(i))) return false; return true; };
    expect(Object.entries(IRREGULAR).filter(([, p]) => both(p)).map(([n]) => n)).toEqual(["aⁿb²ⁿ", "#a = #b", "w c wᴿ"]);
    const page = (t: string) => plain(pages("899271").find(p => plain(p.title).includes(t))!.blocks).replace(/\u00a0/g, " ").replace(/\u2060/g, "");
    expect(page("n > m")).toContain("i < j");
    expect(page("k = n²")).toContain("i < j");
  });
  it("the completed proof has one word per blank, and its wrong suffix is wrong", () => {
    const page = pages("899271").find(p => p.id === "899271-m06-l02-p05")!;
    const q = page.blocks.find(b => b.question?.kind === "wordBank")!.question!;
    expect(Object.values(q.answers!)).toEqual(["{aⁿ | n ≥ 1}", "الحالة نفسها", "b²ⁱ", "في اللغة", "ليست في اللغة", "تناقض"]);
    for (let i = 1; i < 8; i++) expect(IRREGULAR["aⁿb²ⁿ"].lang("a".repeat(i) + "b".repeat(i))).toBe(false);
  });
});

describe("the closure proofs of unit 7", () => {
  it("every decomposition equals its language on every word up to length 12", () => {
    const all = words("ab", 12);
    for (const [name, c] of Object.entries(CLOSURES)) { const wrong = all.filter(w => c.lang(w) !== c.by(w)); expect(wrong, name).toEqual([]); expect(all.filter(c.lang).length, name).toBeGreaterThan(20); }
  });
  it("the words the pages give are in or out as they say", () => {
    const L = Object.fromEntries(Object.entries(CLOSURES).map(([k, c]) => [k, c.lang]));
    expect([L["even, no aa"]("abab"), L["even, no aa"]("baab")]).toEqual([true, false]);
    expect(["aaab", "aabb", "", "aab"].map(L["n + m even"])).toEqual([true, true, true, false]);
    const firstCase = (w: string) => { const m = /^(a*)(b*)$/.exec(w); return !!m && m[1].length % 2 === 0 && m[2].length % 2 === 0; };
    expect(["aaab", "aabb", "", "aab"].map(firstCase)).toEqual([false, true, true, false]);
    expect(["abbab", "abab", "abbb"].map(L["three conditions"])).toEqual([true, false, false]);
  });
  it("the claims' answers and their counterexamples hold", () => {
    const page = pages("899271").find(p => p.title.includes("لا يُعكس"))!;
    expect(page.blocks.filter(b => b.question?.kind === "trueFalse").map(b => b.question!.answer)).toEqual([false, true, true, false]);
    const eq = (from: number) => (w: string) => { const m = /^(a*)(b*)$/.exec(w); return !!m && m[1].length === m[2].length && m[1].length >= from; };
    const rev = (w: string) => { const m = /^(b*)(a*)$/.exec(w); return !!m && m[1].length === m[2].length && m[1].length >= 1; };
    const all = words("ab", 10);
    expect(all.filter(w => eq(1)(w) && rev(w))).toEqual([]);                                             // the intersection is empty
    expect(all.every(w => [...Array(w.length + 1).keys()].some(i => eq(0)(w.slice(i))))).toBe(true);     // Σ* · {aⁿbⁿ} is everything
    const balanced = (w: string) => w.split("a").length === w.split("b").length;
    expect(all.filter(w => balanced(w) && /^a*b*$/.test(w))).toEqual(all.filter(eq(0)));                 // the short irregularity proof
  });
});

describe("the closure proofs of the exams (899271b): one right option, and each wrong one is a real mistake", () => {
  const proof = (id: string) => pages("899271b").find(p => p.id === "899271b-" + id)!.blocks.find(b => b.question?.kind === "multipleChoice")!.question!;
  const IDS = { "m02-l03-p05": 2, "m03-l02-p01": 2, "m05-l03-p02": 1, "m06-l02-p02": 0 };
  it("the right option kept its place (a recorded answer stays right), and no option denies the question", () => {
    for (const [id, right] of Object.entries(IDS)) {
      const q = proof(id);
      expect(q.options!.map(o => o.correct === true).indexOf(true), id).toBe(right);
      expect(q.options!.filter(o => o.correct), id).toHaveLength(1);
      for (const o of q.options!) expect(o.text, id).not.toMatch(/غير نظاميّة/);
      const len = q.options!.map(o => bare(plain(o.text)).length);
      if (id !== "m03-l02-p01") expect(Math.max(...len) / Math.min(...len), id).toBeLessThan(2.6);
    }
  });
  it("2025 / 8 ب", () => {
    const n000 = (w: string) => { let n = 0; for (let i = 0; i + 3 <= w.length; i++) if (w.startsWith("000", i)) n++; return n; };
    const A = (w: string) => w.length >= 2, C = (w: string) => n000(w) >= 2, L = (w: string) => A(w) && n000(w) <= 1;
    const all = words("01", 11);
    expect(all.filter(w => (A(w) && !C(w)) !== L(w))).toEqual([]);
    expect([A("0000") && C("0000"), L("0000")]).toEqual([true, false]);     // without the complement
    expect([A("1") || !C("1"), L("1")]).toEqual([true, false]);             // a union
  });
  it("2026 / 7 أ: the fourth option misses exactly the odd runs of a with no b", () => {
    const L = (w: string) => { const m = /^(a*)(b*)$/.exec(w); return !!m && m[1].length % 2 !== m[2].length % 2; };
    const right = (w: string) => /^(aa)*b(bb)*$/.test(w) || /^a(aa)*(bb)*$/.test(w), fourth = (w: string) => /^(aa)*b(bb)*$/.test(w) || /^a(aa)*bb(bb)*$/.test(w);
    const all = words("ab", 11);
    expect(all.filter(w => right(w) !== L(w))).toEqual([]);
    expect(all.filter(w => fourth(w) !== L(w))).toEqual(["a", "aaa", "aaaaa", "aaaaaaa", "aaaaaaaaa", "aaaaaaaaaaa"]);
  });
});

describe("«اكتب تعليلك أولًا» in the pages", () => {
  const ASKS = /عللوا|برهنوا|فندوه|فسروا لماذا|تتبعوا|اذكروا اي شرط/;
  it("every page of 899271b whose text asks to justify, prove, refute or trace has it before the first answer", () => {
    const missing: string[] = []; let with_ = 0;
    for (const p of pages("899271b")) {
      const at = p.blocks.findIndex(isWriting), answer = p.blocks.findIndex(b => b.type === "practice");
      const asks = p.blocks.filter(b => b.type === "text" || b.type === "practice").some(b => ASKS.test(bare(plain(b.type === "text" ? b.spans : b.question!.prompt)).replace(/أ|إ/g, "ا")));
      if (at >= 0) { with_++; expect(answer, p.id).toBe(at + 1); expect(p.blocks[at].id, p.id).toBe(p.id.slice("899271b-".length) + "-w01"); expect(p.blocks.filter(isWriting), p.id).toHaveLength(1); }
      else if (asks) missing.push(p.id);
    }
    expect(missing).toEqual([]);
    expect(with_).toBe(37);
  });
  it("in 899271 it comes before the solution window or the answers of its page, and speaks the course's words", () => {
    const found = pages("899271").flatMap(p => p.blocks.map((b, i) => ({ p, b, i })).filter(x => isWriting(x.b)));
    expect(found).toHaveLength(6);
    for (const { p, b, i } of found) {
      expect(b.config!.terms, p.id).toBe("course");
      const after = p.blocks.findIndex(x => x.guidedType === "ds-solution" || x.type === "practice");
      expect(after, p.id).toBeGreaterThan(i);
    }
  });
  it("the block tells no answer: a prompt of its kind, a known kind, no solution fields; the authoring helper refuses the rest", () => {
    expect(WRITE_KINDS).toEqual([...REASONING_KINDS]);
    for (const course of ["899271", "899271b"]) for (const p of served(course)) for (const b of p.blocks.filter(isWriting)) {
      expect(REASONING_KINDS as readonly string[], b.id).toContain(b.config!.kind);
      expect(Object.keys(b.config!).sort(), b.id).toEqual(course === "899271" ? ["kind", "terms"] : ["kind"]);
      expect(b, b.id).not.toHaveProperty("result"); expect(b, b.id).not.toHaveProperty("explanation");
    }
    expect(() => WRITE("essay", "x")).toThrow(/unknown kind/);
    expect(() => WRITE("claim", " ")).toThrow(/what to write/);
  });
  it("no published id of 899271 moved: without the ten new pages the ids and kinds of blocks are the baseline's (899271b: course899271b.test.ts)", () => {
    const added = /^m06-l02-p0[4-9]-|^m07-l02-p(?:0[789]|10)-/, aaLesson = /^m03-l02-p0[34]-/;   // the aa lesson (EDU-05) came through main after this baseline
    const all = served("899271").flatMap(p => p.blocks.filter(b => b.title !== "من أين هذا السؤال؟" /* EDU-09: a note after the last block */).map(b => b.id + ":" + b.type)), old = all.filter(x => !added.test(x) && !aaLesson.test(x) && !WORKED_PAGE_IDS.some(id => x.startsWith(id + "-")) && !isFrameBlock(x.split(":")[0]) && !isCheckBlock(x.split(":")[0]) && !isFigure(x.split(":")[0]) && !isLevelBlock(x) && !isGuideBlock(x) && !x.startsWith(STAR_PAGE_ID) && !isWordOpsBlock(x) && !isSynonymBlock(x)).sort();
    expect(new Set(served("899271").map(p => p.id).filter(id => added.test(id.slice("899271-".length) + "-"))).size).toBe(10);
    expect(old).toHaveLength(551);
    expect(createHash("sha256").update(old.join("\n")).digest("hex")).toBe("f26b9e13f2c62147723d466f6557be7b3c99021eb35dc410de730e2b362aa11f");
  });
});
