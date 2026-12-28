import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { servedBlock } from "../../src/learning/study/checkIndex";
import { validateLearningCourseContent } from "../../src/learning/content/validation";
import { cloneCourse } from "../../src/learning/content/content.fixtures";
import { readAutomatonConfig, runAutomaton } from "../../src/learning/activities/automaton";
import { machineDesignJudgeKey } from "../../src/learning/study/judgeWords";
import type { ContentBlock, SimulationBlock } from "../../src/learning/content/types";
// The authored courses carry the private proof fields (_lang / _fn).
import * as u08 from "./u08.mjs";
import * as u09 from "./u09.mjs";
import * as u10 from "./u10.mjs";
import * as u11 from "./u11.mjs";
import * as exams from "../bagrut-course/899271b/index.mjs";

// EDU-13 (docs/enterprise-edu13-judge-words.md) — over three symbols the judge tries every word up to length 6 only, so a machine with
// most of its arrows missing was told «agrees», although it refuses the page's own examples. Here, on the GENERATED check index of both
// books: every arrow of every reference is needed by a word the judge runs, and a machine that is right on the short words only is wrong.
const require_ = createRequire(path.join(process.cwd(), "api", "package.json"));
const { evaluateMachineDesign, readRules, readMachine, lengthFor, tmHalt } = require_(path.join(process.cwd(), "api/src/lib/learning-machine-design.js"));

type T = { from: string; read: string; to: string; top?: string; op?: string; write?: string | string[] };
type Ref = { states: string[]; start: string; accept: string[]; transitions: T[] };
type Key = { kind: string; rules: { machine: "PDA" | "TM"; alphabet: string[]; mode?: string }; reference: Ref; words?: string[] };
const keys: { id: string; page: string; key: Key }[] = ["899271", "899271b"].flatMap(book => {
  const index = JSON.parse(fs.readFileSync(path.join(process.cwd(), "api/src/data/learning-check/" + book + ".json"), "utf8")) as { pages: Record<string, { activities: Record<string, { key: Key }> }> };
  return Object.entries(index.pages).flatMap(([page, p]) => Object.entries(p.activities).filter(([, a]) => a.key?.kind === "machine-design").map(([id, a]) => ({ id: book + " " + id, page, key: a.key })));
});
const judge = (key: Key, machine: Ref) => evaluateMachineDesign(key, { kind: "machine-design", machine }) as { status: string; correct: boolean; counterexample?: { word: string; shouldAccept?: boolean } };
const name = (t: T) => t.from + " " + t.read + "→ " + t.to;
/** Arrows of two printed Turing machines that no input ever uses (proven below on every input up to a length): nothing can need them. */
const UNUSED: Record<string, string[]> = { "899271b m09-l03-p01-b07": ["q8 X→ q8"], "899271b m10-l04-p01-b05": ["q3 0→ q3", "q5 0→ q5"] };
/** Arrows of a function's reference that only read the rest of the input, so that an input of the wrong form is not accepted (A10b: the
 *  judge then skips it). They write nothing: a learner's machine without them gives the same answers (proven below). */
const FORM_ONLY: Record<string, string[]> = { "899271 m11-l01-p04-b05": ["V1 1→ V1", "V1 #→ V2", "V2 1→ V2", "V2 ∆→ acc"] };

function wordsUpTo(alphabet: string[], n: number): string[] {
  const out = [""]; let level = [""];
  for (let i = 0; i < n; i++) { level = level.flatMap(w => alphabet.map(s => w + s)); out.push(...level); }
  return out;
}
/** The arrows a deterministic push-down automaton uses on a word (up to where it stops). */
function pdaArrows(m: Ref, word: string): number[] {
  const used: number[] = [], stack: string[] = []; let q = m.start;
  for (const x of word) {
    const i = m.transitions.findIndex(t => t.from === q && t.read === x && t.top === (stack.at(-1) ?? "⏊"));
    if (i < 0) return used;
    const t = m.transitions[i]; used.push(i); q = t.to;
    if (t.op === "push") stack.push(...(t.write ?? [])); else if (t.op === "pop") stack.pop();
  }
  return used;
}

describe("EDU-13 — every arrow of a book machine is needed by a word the judge runs", () => {
  it("both books: 17 exercises of 899271 (six from EDU-03) and 16 of 899271b", () => { expect(keys.map(k => k.id.split(" ")[0]).filter(b => b === "899271").length).toBe(17); expect(keys.length).toBe(33); });
  for (const { id, key } of keys) {
    it(id + " — without any one arrow the machine is wrong", () => {
      expect(judge(key, key.reference)).toMatchObject({ status: "judged", correct: true });
      const unseen = key.reference.transitions.filter(t => judge(key, { ...key.reference, transitions: key.reference.transitions.filter(x => x !== t) }).correct).map(name);
      expect(unseen).toEqual(UNUSED[id] ?? FORM_ONLY[id] ?? []);
    });
  }
  for (const [id, arrows] of Object.entries(UNUSED)) {
    it(id + " — the arrows named unused are never used, on any input tried", () => {
      const { key } = keys.find(k => k.id === id)!;
      const rules = readRules(key.rules), m = readMachine(key.reference, rules, { reference: true }).machine;
      const without = { ...m, transitions: m.transitions.filter((t: T) => !arrows.includes(name(t))) };
      const inputs = key.rules.alphabet.includes("#") ? wordsUpTo(["0", "1"], 4).filter(Boolean).flatMap(x => wordsUpTo(["0", "1"], 4).filter(y => y.length === x.length).map(y => x + "#" + y)) : wordsUpTo(["0", "1"], 6);
      for (const w of inputs) expect(tmHalt(without, [...w], 10000), w).toEqual(tmHalt(m, [...w], 10000));
    });
  }
});

describe("EDU-03 — the arrows that only check the form of an input", () => {
  for (const [id, arrows] of Object.entries(FORM_ONLY)) {
    it(id + " — they change no tape", () => {
      const { key } = keys.find(k => k.id === id)!;
      const rules = readRules(key.rules), m = readMachine(key.reference, rules, { reference: true }).machine;
      const without = { ...m, transitions: m.transitions.filter((t: T) => !arrows.includes(name(t))) };
      expect(m.transitions.length - without.transitions.length).toBe(arrows.length);
      for (const w of wordsUpTo(key.rules.alphabet, 9)) expect(tmHalt(without, [...w], 10000).tape, w).toEqual(tmHalt(m, [...w], 10000).tape);
    });
  }
});

describe("EDU-13 — a machine that is right on the short words only is not accepted", () => {
  // the arrows used by some word up to the length tried that the machine accepts; every other arrow is left out
  const shortOnly = (key: Key): Ref => {
    const n = lengthFor(readRules(key.rules)), m = readAutomatonConfig({ automaton: { kind: "PDA", alphabet: key.rules.alphabet, bottom: "⏊", ...key.reference } })!.machine;
    const used = new Set<number>();
    for (const w of wordsUpTo(key.rules.alphabet, n)) if (runAutomaton(m, [...w]).verdict === "accept") pdaArrows(key.reference, w).forEach(i => used.add(i));
    return { ...key.reference, transitions: key.reference.transitions.filter((_, i) => used.has(i)) };
  };
  const pages: [string, string][] = [
    ["بجروت 2024، 10 ب", "899271b m01-l03-p06-b04"], ["بجروت 2026، 7 ب (2)", "899271b m03-l02-p03-b04"], ["تجريبي 1، 8 ج", "899271b m04-l03-p03-b05"], ["تجريبي 1، 9 أ (2)", "899271b m04-l04-p02-b02"],
    ["تجريبي 3، 8 ب", "899271b m06-l03-p02-b04"], ["تجريبي 4، 7 أ (2)", "899271b m07-l02-p02-b02"], ["تجريبي 5، 8 ج", "899271b m08-l03-p03-b05"],
  ];
  for (const [exam, id] of pages) {
    it(exam, () => {
      const { key } = keys.find(k => k.id === id)!;
      const wrong = shortOnly(key);
      expect(wrong.transitions.length).toBeLessThan(key.reference.transitions.length);
      const { words: _words, ...lengthOnly } = key;
      expect(judge(lengthOnly, wrong).correct, "the length alone does not see it").toBe(true);
      const v = judge(key, wrong);
      expect(v.correct).toBe(false);
      expect(v.counterexample!.word.length).toBeGreaterThan(lengthFor(readRules(key.rules)));
      expect(v.counterexample!.shouldAccept).toBe(true);
    });
  }
});

type Block = Record<string, unknown> & { config: { task: { alphabet: string[]; examples?: { accept?: string[]; reject?: string[]; compute?: { word: string }[] } }; probes?: string[]; reference: Ref } };
const authored: Block[] = [];
const walk = (v: unknown): void => {
  if (Array.isArray(v)) { v.forEach(walk); return; }
  if (!v || typeof v !== "object") return;
  const o = v as Record<string, unknown>;
  if (o.type === "simulation" && o.simulationType === "machine-design") { authored.push(o as Block); return; }
  Object.values(o).forEach(walk);
};
[u08, u09, u10, u11, exams].forEach(m => Object.values(m as Record<string, unknown>).forEach(walk));

describe("EDU-13 — through the learner's check itself (learning-check.js)", () => {
  it("practice exam 3, 8 ب: a machine without its b arrows is «not yet», and the page's own example «aabcccc» is the word named", () => {
    const { checkResponse } = require_(path.join(process.cwd(), "api/src/lib/learning-check.js"));
    const { key } = keys.find(k => k.id === "899271b m06-l03-p02-b04")!;
    const machine = { ...key.reference, transitions: key.reference.transitions.filter(t => t.read !== "b") };
    const out = checkResponse({ key, feedback: {}, reveal: true }, { kind: "machine-design", machine });
    expect(out).toMatchObject({ correct: false, counterexample: { word: "aabcccc", shouldAccept: true } });
    expect(checkResponse({ key, feedback: {} }, { kind: "machine-design", machine: key.reference })).toMatchObject({ correct: true, agreesUpTo: { length: 6, longer: 5 } });
  });
});

describe("EDU-13 — the private longer words", () => {
  it("every machine exercise of both books was read", () => { expect(new Set(authored).size).toBe(33); });
  it("the reference is right on every probe: it answers as the declared language or function does", () => {
    let probes = 0;
    for (const b of authored) for (const w of b.config.probes ?? []) {
      probes++;
      const kind = (b.config.task as unknown as { machine: "PDA" | "TM"; mode?: string }), rules = readRules({ ...b.config.task });
      const m = readMachine(b.config.reference, rules, { reference: true }).machine;
      if (kind.mode === "compute") {
        const h = tmHalt(m, [...w], 10000), want = (b._fn as (x: string) => string | null)(w);
        expect(want, w + " is an input of the function").not.toBeNull();
        expect([h.verdict, h.tape.split("$")[1]], w).toEqual(["accept", want]);
      } else expect(runAutomaton(m, [...w]).verdict === "accept", String(b.title) + " " + w).toBe((b._lang as (x: string) => boolean)(w));
    }
    expect(probes).toBeGreaterThan(40);
  });
  it("the key carries the page's examples and the probes; the browser gets no probe", () => {
    for (const b of authored) {
      const served = servedBlock(b as unknown as ContentBlock) as unknown as { config: Record<string, unknown> };
      expect(Object.keys(served.config)).toEqual(["task"]);
      expect(JSON.stringify(served.config)).not.toContain("probes");
      const ex = b.config.task.examples ?? {};
      const listed = [...(ex.accept ?? []), ...(ex.reject ?? []), ...(ex.compute ?? []).map(x => x.word), ...(b.config.probes ?? [])];
      const key = keys.find(k => JSON.stringify(k.key.reference) === JSON.stringify(b.config.reference))!.key;
      expect(key.words).toEqual([...new Set(listed)]);
      expect((machineDesignJudgeKey(b as unknown as SimulationBlock) as { words?: string[] }).words).toEqual(key.words);
    }
  });
  it("the validator refuses probes that are not words over the alphabet, repeated, too long or too many", () => {
    const base = JSON.parse(JSON.stringify(authored.find(b => b.config.probes)!)) as Block;
    const issues = (probes: unknown) => {
      const c = cloneCourse();
      c.modules[0].lessons[0].pages[0].blocks = [{ ...base, id: "probe-1", config: { ...base.config, probes } } as unknown as ContentBlock];
      return validateLearningCourseContent(c).filter(i => i.code === "invalid-machine-design" && /probes/.test(i.message)).length;
    };
    expect(issues(["aaabbbbbb"])).toBe(0);
    for (const bad of [[], ["xyz"], ["ab", "ab"], ["a".repeat(21)], Array.from({ length: 13 }, (_, i) => "a".repeat(i)), "ab", [1]]) expect(issues(bad), JSON.stringify(bad)).toBe(1);
  });
});
