// @vitest-environment happy-dom
// EDU-04 — the figures: each stands beside its text, moves no published id, and shows what the machine or the definition really gives. The facts
// are recomputed here from the course's own machines and from the definitions, then compared with what the SVG draws.
import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readdirSync } from "node:fs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { buildCourse } from "../build-automata-course.mjs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { FIGURES, STAR_PAGE_ID, AB_STAR, EXPRESSIONS, isFigure, withFigures } from "./figures.mjs";
import { resolveVisual, REGISTERED_VISUAL_IDS } from "../../src/learning/visuals/registry";

type Pda = { from: string; read: string; top: string; op: string; write: string; to: string };
type Fa = { start: string; accept: string[]; transitions: [string, string, string][] };
type Block = { id: string; type: string; title?: string; visualId?: string; alt?: string; caption?: string; origin?: string; motion?: boolean; studyEligible?: boolean; _bookOnly?: boolean; spans?: { text: string }[]; rows?: unknown; headers?: unknown; question?: { options: { text: string; correct?: boolean }[] }; config?: { automaton: never } };
type Page = { id: string; title: string; blocks: Block[] };
const { modules, raw } = buildCourse() as { modules: { lessons: { pages: Page[] }[] }[]; raw: { pageId: string; block: Block }[] };
const pages = modules.flatMap(m => m.lessons.flatMap(l => l.pages));
const page = (id: string) => pages.find(p => p.id === "899271-" + id)!;
const bare = (s: string) => s.replace(/[\u2066-\u2069\u200e\u200f]/g, "").replace(/\u00a0/g, " ").replace(/\u2060/g, "");   // EDU-17: a short run keeps its spaces from breaking (U+00A0, and U+2060 after «|» and «-»)
const machine = <M,>(pid: string, title: string) => page(pid).blocks.find(b => b.type === "simulation" && bare(b.title!).startsWith(title))!.config!.automaton as M;
const draw = async (name: string) => { const C = (await resolveVisual("899271/" + name)!.load()).default, el = document.createElement("div"); el.innerHTML = renderToStaticMarkup(createElement(C, { ariaLabel: "x", reducedMotion: true })); return el; };
const all = (el: Element, sel: string) => [...el.querySelectorAll(sel)];
const texts = (el: Element, sel: string) => all(el, sel).map(e => e.textContent!);
const step = (m: Fa, S: string[], x: string) => [...new Set(m.transitions.filter(([f, r]) => S.includes(f) && r === x).map(t => t[2]))];
const states = (m: Fa, w: string) => [...w].reduce((S, x) => step(m, S, x), [m.start]);
const words = (n: number) => { let last = [""]; const out = [""]; while (n--) { last = last.flatMap(w => [w + "a", w + "b"]); out.push(...last); } return out; };

describe("EDU-04 — where the figures are", () => {
  const figures = pages.flatMap(p => p.blocks.map((b, i) => ({ p, b, i }))).filter(x => isFigure(x.b.id));
  it("sixteen new figures: fifteen beside a text and one on the star's page; every registered figure of the course is used", () => {
    expect(figures).toHaveLength(15);
    const used = new Set(pages.flatMap(p => p.blocks).map(b => b.visualId).filter(Boolean));
    expect([...used].sort()).toEqual(REGISTERED_VISUAL_IDS.filter(id => id.startsWith("899271/")).sort());
    expect(readdirSync("src/learning/visuals/899271").filter(d => d.startsWith("u"))).toEqual(["u01", "u02", "u04", "u05", "u06", "u07", "u08", "u09", "u10"]);
  });
  it("each follows the block it explains, has its own id, is marked as enrichment and says in words what it shows", () => {
    const planned = Object.entries(FIGURES as Record<string, { after: string } | { after: string }[]>).flatMap(([id, f]) => [f].flat().map((x, i) => [id + "-v0" + (i + 1), x.after]));
    expect(figures.map(f => f.b.id).sort()).toEqual(planned.map(f => f[0]).sort());
    for (const { p, b, i } of figures) {
      const before = p.blocks[i - 1], after = planned.find(f => f[0] === b.id)![1];
      expect(bare(before.title ?? "") + bare((before.spans ?? []).map(s => s.text).join("")) + bare(JSON.stringify(before.headers ?? "")), b.id).toContain(after);
      expect([b.type, b.origin, b.motion], b.id).toEqual(["visual", "teacher-enrichment", undefined]);
      expect([b.alt!.length > 40, (b.caption ?? "").length > 20], b.id).toEqual([true, true]);
    }
  });
  it("a figure whose text is gone stops the build", () => {
    const unit = (title: string) => [{ n: 1, lessons: [{ no: 3, pages: [{ no: 2, blocks: [{ type: "callout", title }] }] }] }];
    expect(() => withFigures(unit("نص آخر"))).toThrow(/m01-l03-p02: no block/);
    expect(() => withFigures(unit("تمييز مهم"))).toThrow(/a figure for no page: m01-l03-p03/);
  });
});

describe("EDU-04 — what the figures draw is right", () => {
  it("the figures of the first units: the parts of aaba, the set inside its set, the length of aab, the two gates", async () => {
    const parts = texts(await draw("u01/prefix-suffix"), ".eb-visual-meta"), n = [1, 2, 3];
    expect(parts).toEqual([...n.map(k => "aaba".slice(-k)), ...n.map(k => "aaba".slice(0, k))]);
    const venn = await draw("u01/subset-venn"), [, inner] = all(venn, "ellipse").map(e => ["cx", "cy", "rx", "ry"].map(k => Number(e.getAttribute(k))));
    const inside = all(venn, ".eb-visual-token").filter(e => ((Number(e.getAttribute("x")) - inner[0]) / inner[2]) ** 2 + ((Number(e.getAttribute("y")) - inner[1]) / inner[3]) ** 2 < 1).map(e => e.textContent);
    expect(inside).toEqual(["aa", "abb", "bb"]);
    const word = await draw("u01/word-anatomy");
    expect([texts(word, ".eb-visual-token").join(""), texts(word, ".eb-visual-part-label")]).toEqual(["aab", ["|aab| = 3"]]);
    const gate = await draw("u02/turnstile");
    expect([texts(gate, ".eb-visual-node-label"), texts(gate, ".eb-visual-part-label"), texts(gate, ".eb-visual-meta")]).toEqual([["مقفلة", "غير مقفلة"], ["بطاقة", "دفع"], ["دفع", "بطاقة"]]);
  });
  it("a subword: ab is taken from neighbours and is in aaba; aaa is not in it", async () => {
    const taken = all(await draw("u01/substring-window"), "svg > g").map(g => [texts(g, ".eb-visual-row-label")[0], all(g, "[data-taken]").map(e => e.getAttribute("data-taken")).join("")]);
    expect(taken).toEqual([["ab", "ab"], ["aaa", "aaa"]]);
    expect(taken.map(([w]) => "aaba".includes(w))).toEqual([true, false]);
  });
  it("the two paths are the machine's", async () => {
    const m = machine<Fa>("m02-l02-p02", "تتبّع الآلة"), rows = all(await draw("u02/accept-reject-path"), "svg > g").map(g => [texts(g, ".eb-visual-token").join(""), texts(g, "[data-state]"), texts(g, ".eb-visual-part-label")[0]] as const);
    expect(rows.map(r => r[0])).toEqual(["abb", "bab"]);
    for (const [w, path, say] of rows) { expect(path).toEqual([...w, ""].map((_, i) => states(m, w.slice(0, i))[0])); expect(say.includes("مقبولة")).toBe(m.accept.includes(path.at(-1)!)); }
  });
  it("the tree has every path of bb in the machine, no other, and one ends in the accepting state", async () => {
    const m = machine<Fa>("m05-l01-p01", "مثال 1"), el = await draw("u05/branch-tree");
    const nodes = all(el, "text[data-state]").map(e => ({ q: e.textContent!, x: Number(e.getAttribute("x")), y: Number(e.getAttribute("y")) - 5 }));
    const near = (x: number, y: number) => nodes.findIndex(n => Math.hypot(n.x - x, n.y - y) < 30);
    const edges = all(el, "path").map(e => /^M(\S+) (\S+)L(\S+) (\S+)M/.exec(e.getAttribute("d")!)!.slice(1).map(Number)).map(([a, b, c, d]) => [near(a, b), near(c, d)]);
    const kids = (i: number) => edges.filter(e => e[0] === i).map(e => nodes[e[1]].q);
    const root = nodes.findIndex(n => n.y === Math.min(...nodes.map(k => k.y))), level1 = edges.filter(e => e[0] === root).map(e => e[1]);
    expect([nodes[root].q, edges.length, texts(el, ".eb-visual-token")]).toEqual(["q0", nodes.length - 1, ["b", "b", "b", "b"]]);
    expect(kids(root).sort()).toEqual(step(m, ["q0"], "b").sort());
    for (const i of level1) expect(kids(i).sort()).toEqual(step(m, [nodes[i].q], "b").sort());
    expect(level1.flatMap(kids).filter(q => m.accept.includes(q))).toHaveLength(1);
  });
  it("complement, concatenation and reversal of L1 = {a, ab} and L2 = {b, ab}", async () => {
    const L1 = ["a", "ab"], L2 = ["b", "ab"], venn = await draw("u07/complement-venn"), mirror = await draw("u07/reverse-mirror");
    expect(texts(venn, "[data-side=in]")).toEqual(L1);
    const outside = texts(venn, "[data-side=out]").map(w => w.replace("ε", ""));
    expect([outside.some(w => L1.includes(w)), outside.every(w => /^[ab]*$/.test(w)), outside.includes("")]).toEqual([false, true, true]);
    expect(all(await draw("u07/concat-grid"), "[data-word]").map(e => [e.getAttribute("data-word"), texts(e, ".eb-visual-token").join("")])).toEqual(L1.flatMap(u => L2.map(v => [u + v, u + v])));
    for (const w of L1) expect([texts(mirror, `[data-from=${w}]`).join(""), texts(mirror, `[data-to=${w}]`).join("")]).toEqual([w, [...w].reverse().join("")]);
  });
  it("the stack after every letter of aabb is the machine's", async () => {
    const m = machine<{ start: string; accept: string[]; transitions: Pda[] }>("m08-l02-p02", "تتبّع aaabbb");
    let q = m.start, stack = ""; const want = [[stack, q]];
    for (const x of "aabb") { const t = m.transitions.find(t => t.from === q && t.read === x && t.top === (stack.at(-1) ?? "⏊"))!; stack = t.op === "push" ? stack + t.write : stack.slice(0, -1); q = t.to; want.push([stack, q]); }
    const el = await draw("u08/stack-steps");
    expect(all(el, "[data-stack]").map(e => [e.getAttribute("data-stack"), e.getAttribute("data-state")])).toEqual(want);
    expect(all(el, "[data-stack]").map(e => texts(e, ".eb-visual-seg ~ .eb-visual-token").join(""))).toEqual(want.map(([s]) => "⏊" + s));
    expect(m.accept).toContain(q);
  });
  it("the mirror pairs equal letters; one Turing step writes, moves and changes the state", async () => {
    const mirror = await draw("u09/mirror-word"), letters = texts(mirror, ".eb-visual-seg ~ .eb-visual-token");
    expect(letters).toEqual([...letters].reverse());
    expect(all(mirror, "[data-pair]").map(e => e.getAttribute("data-pair"))).toEqual([letters[0] + letters[3], letters[1] + letters[2]]);
    const [before, after] = all(await draw("u10/one-step"), "[data-tape]").map(e => ({ tape: [...e.getAttribute("data-tape")!], head: Number(e.getAttribute("data-head")), q: e.getAttribute("data-state") }));
    const [q, read, to, write, move] = ["q0", "a", "q3", "A", "R"];
    expect([before.q, before.tape[before.head]]).toEqual([q, read]);
    expect(after).toEqual({ q: to, tape: before.tape.map((c, i) => (i === before.head ? write : c)), head: before.head + (move === "R" ? 1 : -1) });
  });
  it("the rows of L* are the powers of {a, bb}", async () => {
    const el = await draw("u07/kleene-star"); let power = [""];
    for (let n = 0; n < 3; n++) { expect(texts(el, `[data-power="${n}"]`).map(w => w.replace("ε", "")).sort(), "L^" + n).toEqual([...power].sort()); power = [...new Set(power.flatMap(w => ["a", "bb"].map(x => w + x)))]; }
  });
  it("the examples of the language maps are where the course puts them", async () => {
    // aⁿbᵐ with n + m even is regular: four states accept exactly its words (parity, and whether b began)
    const m: Fa = { start: "a0", accept: ["a0", "b0"], transitions: [["a0", "a", "a1"], ["a1", "a", "a0"], ["a0", "b", "b1"], ["a1", "b", "b0"], ["b0", "b", "b1"], ["b1", "b", "b0"]] };
    for (const w of words(9)) expect(states(m, w).some(q => m.accept.includes(q)), w).toBe(/^a*b*$/.test(w) && w.length % 2 === 0);
    const tokens = async (n: string) => texts(await draw(n), ".eb-visual-token");
    expect(await tokens("u06/regular-map")).toEqual(["aᵏ", "aⁿbᵐ", "{ab, aab}"]);
    expect(await tokens("u10/language-families")).toEqual(["aⁿbⁿcⁿ", "aⁿbⁿ", "aⁿbᵐ"]);
  });
});

describe("EDU-04 — the star's page", () => {
  const p = page(STAR_PAGE_ID);
  it("is the last teaching page of unit 7, all enrichment, out of Strength and of the published exams", () => {
    const lesson = modules[6].lessons.find(l => l.pages.includes(p))!;
    expect([lesson.pages.at(-1), bare(p.title).startsWith("إثراء"), p.blocks.every(b => b.origin === "teacher-enrichment")]).toEqual([p, true, true]);
    expect(p.blocks.filter(b => b.type === "practice").map(b => b.studyEligible)).toEqual([false]);
    const mine = raw.filter(r => r.pageId === p.id && (r.block.type === "practice" || r.block.type === "simulation"));
    expect(mine.map(r => r.block._bookOnly)).toEqual([true, true]);
  });
  it("the machine accepts exactly {ab}*, and every expression has the words the table gives", () => {
    for (const w of words(8)) expect(states(AB_STAR as Fa, w).some(q => (AB_STAR as Fa).accept.includes(q)), w).toBe(/^(ab)*$/.test(w));
    for (const [e, , re, yes, no] of EXPRESSIONS as [string, string, RegExp, string[], string][]) {
      expect(new RegExp("^" + e.replace(/ ∪ /g, "|") + "$").source.replace(/\(a\|b\)\*/g, "(a|b)*"), e).toBe(re.source);
      for (const w of yes) expect(re.test(w.replace("ε", "")), e + " " + w).toBe(true);
      expect(re.test(no.replace("ε", "")), e + " " + no).toBe(false);
    }
  });
  it("the question: exactly one option is not in {ab, b}*", () => {
    const options = p.blocks.find(b => b.type === "practice")!.question!.options;
    for (const o of options) expect(/^(ab|b)*$/.test(bare(o.text).replace("ε", "")), o.text).toBe(!o.correct);
    expect(options.filter(o => o.correct)).toHaveLength(1);
  });
});
