import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import * as W from "./worked.mjs";
import { buildCourse } from "../build-automata-course.mjs";
import { readAutomatonConfig, runAutomaton } from "../../src/learning/activities/automaton";

// EDU-03 (docs/enterprise-edu03-worked-examples.md) — the worked examples, the wrong machines and the new tasks. Everything a page says
// about a machine is checked here against the machine; every machine against a language written a second time, not taken from worked.mjs.
type Block = { id: string; type: string; title?: string; origin?: string; _bookOnly?: boolean; _machine?: unknown; _lang?: (w: string) => boolean; [k: string]: unknown };
type Page = { id: string; title: string; blocks: Block[] };
const built = buildCourse() as unknown as { modules: { lessons: { pages: Page[] }[] }[]; raw: { page?: unknown; block: Block }[] };
const pages = built.modules.flatMap(m => m.lessons).flatMap(l => l.pages);
const ours = W.WORKED_PAGE_IDS.map(id => pages.find(p => p.id === "899271-" + id)!);
const isOurs = (id: string) => W.WORKED_PAGE_IDS.some(p => id.startsWith(p + "-"));
const words = (alphabet: string[], n: number) => { const out = [""]; let level = [""]; for (let i = 0; i < n; i++) { level = level.flatMap(w => alphabet.map(s => w + s)); out.push(...level); } return out; };
const machine = (m: unknown) => readAutomatonConfig({ automaton: m })!.machine;
const accepts = (m: unknown) => { const x = machine(m); return (w: string) => runAutomaton(x, [...w]).verdict === "accept"; };
const count = (w: string, x: string) => [...w].filter(c => c === x).length;
const text = (v: unknown): string => JSON.stringify(v).replace(/[\u2066-\u2069]/g, "");
const powers = (w: string, letters: string) => { let at = 0; const n = [...letters].map(x => { let k = 0; while (w[at] === x) { at++; k++; } return k; }); return at === w.length ? n : null; };

describe("EDU-03 — the pages", () => {
  it("eighteen pages, each last in its lesson, all enrichment, with exercises that stay out of the published exams", () => {
    expect(ours.filter(Boolean)).toHaveLength(18);
    for (const l of built.modules.flatMap(m => m.lessons)) { const at = l.pages.map(p => isOurs(p.id.slice(7) + "-")); expect(at.indexOf(true) < 0 || at.slice(at.indexOf(true)).every(Boolean)).toBe(true); }
    for (const p of ours) for (const b of p.blocks) expect(b.origin, b.id).toBe("teacher-enrichment");
    const mine = built.raw.map(r => r.block).filter(b => isOurs(b.id) && (b.type === "practice" || b.type === "simulation"));
    expect(mine.length).toBeGreaterThan(25);
    expect(mine.filter(b => b._bookOnly !== true).map(b => b.id)).toEqual([]);
  });
  it("a worked example without one of its parts stops the build", () => {
    const all = { title: "t", read: "r", given: "g", need: "n", plan: "p", steps: ["a", "b"], result: "r", show: [{}], check: ["c"], mistakes: ["m"] };
    expect(() => W.WORKED(all)).not.toThrow();
    for (const k of Object.keys(all)) { expect(() => W.WORKED({ ...all, [k]: "" }), k).toThrow(/missing/); if (Array.isArray(all[k as keyof typeof all])) expect(() => W.WORKED({ ...all, [k]: [] }), k).toThrow(/missing/); }
  });
  it("a mark in a table cell or caption stops the build", () => {
    expect(() => W.T(["h"], [["x"]])).not.toThrow();
    for (const args of [[["h"], [["**x**"]]], [["h"], [["`x`"]]], [["**h**"], [["x"]]], [["h"], [["x"]], { caption: "`c`" }]]) expect(() => (W.T as (...a: unknown[]) => unknown)(...args)).toThrow(/a mark/);
  });
  it("no table cell, title or caption shows an authored mark (** or a backtick)", () => {
    for (const p of ours) for (const b of p.blocks.filter(b => b.type === "table" || b.type === "heading")) expect(text([b.headers, b.rows, b.caption, b.text, b.title]), b.id).not.toMatch(/\*\*|`/);
  });
  it("five worked examples in units 4, 5, 8, 9 and 10: reading, given, asked, plan, steps with reasons, machine, check, mistakes", () => {
    const worked = ours.filter(p => text(p.blocks).includes("كيف نختار الطريق؟") && text(p.blocks).includes("كيف نتحقّق؟"));
    expect(worked.map(p => p.id.slice(7))).toEqual(["m04-l02-p05", "m05-l03-p03", "m08-l02-p04", "m09-l01-p05", "m10-l03-p05"]);
    for (const p of worked) for (const part of ["كيف نقرأ السؤال؟", "ما المعطى؟", "ما المطلوب؟", "لماذا", "أخطاء شائعة"]) expect(text(p.blocks), p.id + " " + part).toContain(part);
  });
});

describe("EDU-03 — the machines are right about their languages (every word up to a length)", () => {
  const AB = ["a", "b"];
  const cases: [string, unknown, string[], number, (w: string) => boolean][] = [
    ["the wrong «exactly two a» accepts two or more", W.TWO_A_WRONG, AB, 10, w => count(w, "a") >= 2],
    ["first and last a, length ≥ 2", W.A_TO_A, AB, 9, w => /^a.*a$/.test(w)],
    ["ends with bb", W.ENDS_BB, AB, 9, w => /bb$/.test(w)],
    ["aⁿbⁿ", W.ANBN, AB, 11, w => { const n = powers(w, "ab"); return !!n && n[0] === n[1]; }],
    ["aⁿ⁺¹bⁿ", W.ONE_MORE_A, AB, 11, w => { const n = powers(w, "ab"); return !!n && n[0] === n[1] + 1; }],
    ["the wrong aⁿbⁿ accepts 1 ≤ b ≤ a", W.ANBN_WRONG, AB, 11, w => { const n = powers(w, "ab"); return !!n && n[1] >= 1 && n[1] <= n[0]; }],
    ["aⁿbᵐcⁿ⁺ᵐ", W.SUM_AB_C, ["a", "b", "c"], 8, w => { const n = powers(w, "abc"); return !!n && n[0] > 0 && n[1] > 0 && n[2] === n[0] + n[1]; }],
  ];
  for (const [name, m, alphabet, n, lang] of cases) it(name, () => { const ok = accepts(m); expect(words(alphabet, n).filter(w => ok(w) !== lang(w))).toEqual([]); });

  it("x − y on every 9 ≥ x ≥ y ≥ 1, with exactly y rounds", () => {
    const m = machine(W.MINUS);
    for (let x = 1; x < 10; x++) for (let y = 1; y <= x; y++) {
      const word = "1".repeat(x) + "#" + "1".repeat(y), rows = W.tapeRows(W.MINUS, word);
      expect(rows.at(-1)![0], word).toBe("q5");
      expect(rows.at(-1)![1].replace(/[[\]]/g, "").split("$")[1], word).toBe("1".repeat(x - y));
      expect(W.rounds(word)).toHaveLength(y + 1);
    }
    expect(runAutomaton(m, [..."1111#11"]).verdict).toBe("accept");
  });
  it("Bagrut 2020 in nine states: right for every x, y, z from 0 to 6", () => {
    expect(W.F2020.states).toHaveLength(9);
    for (let x = 0; x < 7; x++) for (let y = 0; y < 7; y++) for (let z = 0; z < 7; z++) {
      const rows = W.tapeRows(W.F2020, [x, y, z].map(n => "1".repeat(n)).join("#"));
      expect(rows.at(-1)![0]).toBe("acc");
      expect(rows.at(-1)![1].replace(/[[\]]/g, "").split("$")[1].length, [x, y, z].join()).toBe(x === 0 ? y + z : x % 2 ? x : x + y);
    }
  });
});

describe("EDU-03 — the non-deterministic machines, by trying every guess", () => {
  type Guess = { start: string; accept: string[]; emptyStack: boolean; arrows: string[][] };
  const runs = (g: Guess, word: string) => {
    let at: [string, string][] = [[g.start, ""]];
    for (const x of word) at = [...new Set(at.flatMap(([q, st]) => g.arrows.filter(([f, r, tops]) => f === q && r === x && tops.includes(st.at(-1) ?? "⏊")).map(([, , , op, sym, to]) => to + " " + (op === "push" ? st + sym : op === "pop" ? st.slice(0, -1) : st))))].map(s => s.split(" ") as [string, string]);
    return at.some(([q, st]) => g.accept.includes(q) && (!g.emptyStack || st === ""));
  };
  it("the mirror accepts exactly wᴿw", () => { for (const w of words(["a", "b"], 10)) expect(runs(W.MIRROR_GUESS, w), w).toBe(w.length % 2 === 0 && w === [...w].reverse().join("")); });
  it("item ج accepts exactly a²ⁿbᵐcᵏ, 0 < k ≤ n + m, with an empty stack", () => {
    for (const w of words(["a", "b", "c"], 8)) { const n = powers(w, "abc"); expect(runs(W.ITEM_C_GUESS, w), w).toBe(!!n && n[0] % 2 === 0 && n[2] > 0 && n[2] <= n[0] / 2 + n[1]); }
  });
  it("aaaa: only the guess that starts to pop at the third a is accepted (the question of the page)", () => {
    const good = [2, 3, 4].filter(k => { let q = "q0", st = ""; for (let i = 1; i <= 4; i++) { const t = W.MIRROR_GUESS.arrows.find(([f, r, tops, op]: string[]) => f === q && r === "a" && tops.includes(st.at(-1) ?? "⏊") && op === (i >= k ? "pop" : "push")); if (!t) return false; q = t[5]; st = t[3] === "push" ? st + t[4] : st.slice(0, -1); } return W.MIRROR_GUESS.accept.includes(q); });
    expect(good).toEqual([3]);
  });
});

describe("EDU-03 — the tables are the machines", () => {
  type Row = string[];
  const next = (rows: Row[], from: string, x: string) => rows.find(r => r[0] === from)![x === "a" ? 1 : 2];
  const walk = (rows: Row[], w: string) => rows.find(r => r[0] === [...w].reduce((q, x) => next(rows, q, x), rows[0][0]))![3] === "نعم";
  const all = words(["a", "b"], 9);
  it("the pair tables, followed row by row, accept the intersection / union", () => {
    const and = W.productRows(W.EVEN_A, W.ENDS_B, "intersection"), or = W.productRows(W.HAS_A, W.EVEN_B, "union"), one = W.productRows(W.ONLY_A, W.ONLY_B, "union");
    expect([and.length, or.length]).toEqual([4, 4]);
    for (const w of all) {
      expect(walk(and, w), w).toBe(count(w, "a") % 2 === 0 && w.endsWith("b"));
      expect(walk(or, w), w).toBe(w.includes("a") || count(w, "b") % 2 === 0);
      expect(walk(one, w), w).toBe(w === "a" || w === "b");
    }
  });
  it("the set tables accept what the non-deterministic machines accept", () => {
    for (const m of [W.A_TO_A, W.ENDS_BB]) { const rows = W.subsetRows(m), ok = accepts(m); for (const w of all) expect(walk(rows, w), w).toBe(ok(w)); }
  });
  it("the stack tables end where the simulator ends; the three rejected words fail for the three reasons the page gives", () => {
    const last = (w: string) => W.stackRows(W.ANBN, w).at(-1)!;
    expect([last("aab")[1], last("aab")[2]]).toEqual(["q3", "⏊S"]);
    expect([W.stackRows(W.ANBN, "abb").at(-2)![1], last("abb")[1], last("abb")[2]]).toEqual(["q2", "—", "⏊"]);
    expect([last("aba")[0], last("aba")[1]]).toEqual(["a", "—"]);
    for (const m of [W.ANBN, W.ONE_MORE_A]) { const ok = accepts(m); for (const w of words(["a", "b"], 8)) expect((m.accept as string[]).includes(W.stackRows(m, w).at(-1)![1]), w).toBe(ok(w)); }
  });
  it("the tables to fill: every key is among its options, no key is the only option, and the machine gives it", () => {
    const index = JSON.parse(fs.readFileSync(path.join(process.cwd(), "api/src/data/learning-check/899271.json"), "utf8").replace(/[\u2066-\u2069]/g, "")) as { pages: Record<string, { activities: Record<string, { key: { kind: string; cells: Record<string, string> } }> }> };
    const cells = (page: string) => Object.values(index.pages["899271-" + page].activities).find(a => a.key.kind === "practice-table")!.key.cells;
    const pairs = cells("m04-l02-p06"), sets = cells("m05-l03-p04"), tape = cells("m10-l03-p06");
    const or = W.productRows(W.HAS_A, W.EVEN_B, "union"), bb = W.subsetRows(W.ENDS_BB);
    expect([Object.keys(pairs).length, Object.keys(sets).length, Object.keys(tape).length]).toEqual([10, 9, 3]);
    for (const [at, v] of Object.entries(pairs)) { const [r, c] = at.split(":").map(Number); expect(v, at).toBe(or[r][c]); }
    for (const [at, v] of Object.entries(sets)) { const [r, c] = at.split(":").map(Number); expect(v, at).toBe(bb[r][c]); }
    expect(Object.values(tape)).toEqual(["├X111#11", "├XX11#1", "├XXX1#"]);
  });
});

describe("EDU-03 — the independent tasks are new", () => {
  it("eight design tasks; no machine shown anywhere in the book answers one of the six that recognise a language, and none is drawn beside the two that compute", () => {
    const shown = built.raw.map(r => r.block).filter(b => b.type === "simulation" && b.simulationType === "automaton-trace");
    const tasks = built.raw.map(r => r.block).filter(b => isOurs(b.id) && (b.simulationType === "automaton-design" || b.simulationType === "machine-design"));
    expect(tasks).toHaveLength(8);
    expect(tasks.filter(t => typeof t._lang === "function")).toHaveLength(6);
    const copied: string[] = [];
    for (const t of tasks.filter(t => typeof t._lang === "function")) {
      const task = (t.config as { task: { alphabet: string[]; machine: string } }).task, all = words(task.alphabet, task.alphabet.length > 2 ? 6 : 7);
      for (const s of shown) {
        const m = machine(((s.config ?? s._machine) as { automaton?: unknown }).automaton ?? s._machine);
        if (m.kind !== task.machine || [...m.alphabet].sort().join() !== [...task.alphabet].sort().join()) continue;
        if (all.every(w => (runAutomaton(m, [...w]).verdict === "accept") === t._lang!(w))) copied.push(t.id + " = " + s.id);
      }
    }
    expect(copied).toEqual([]);
    for (const p of ["m10-l03-p06", "m11-l01-p04"]) expect(ours.find(x => x.id.endsWith(p))!.blocks.some(b => b.simulationType === "automaton-trace"), p).toBe(false);
  });
});
