// EDU-06 — what a run tells beside its step, compared with the machine's own rules: the record, the paths of an NFA (against the set
// simulation, on every short word), and a proof that a Turing machine never stops — never claimed of one that stops or merely runs long.
import { describe, it, expect } from "vitest";
import { epsilonClosure, readAutomatonConfig, runAutomaton, type FaMachine, type PdaMachine, type TmMachine } from "./automaton";
import { nfaPaths, provenEndless, runHistory } from "./automatonHistory";

const read = <M>(automaton: unknown) => readAutomatonConfig({ automaton })!.machine as unknown as M;
const T = (from: string, r: string, write: string, move: string, to: string) => ({ from, read: r, write, move, to });
const tm = (transitions: unknown[], accept: string[] = [], extra = {}) => read<TmMachine>({ kind: "TM", states: ["q0", "q1", "q2"], alphabet: ["a", "b"], start: "q0", accept, transitions, ...extra });
const NFA = read<FaMachine>({ kind: "NFA", states: ["q0", "q1", "q2", "q3"], alphabet: ["a", "b"], start: "q0", accept: ["q2"], transitions: [["q0", "a", "q0"], ["q0", "b", "q0"], ["q0", "b", "q1"], ["q1", "a", "q2"], ["q1", "b", "q2"], ["q2", "ε", "q3"], ["q3", "ε", "q0"]] });
const words = (n: number): string[] => (n === 0 ? [""] : words(n - 1).flatMap(w => (w.length === n - 1 ? [w, w + "a", w + "b"] : [w])));

describe("EDU-06 — the paths of an NFA", () => {
  it("on every word up to six symbols: accepted exactly when one path is, and the paths end where the set of states says", () => {
    for (const w of words(6)) {
      const run = runAutomaton(NFA, [...w]), { paths, more } = nfaPaths(NFA, [...w]);
      expect(more).toBe(false);
      expect(paths.some(p => p.end === "accept"), w).toBe(run.verdict === "accept");
      const ends = new Set(paths.filter(p => p.at === w.length).map(p => p.states.at(-1)));
      expect([...ends].sort(), w).toEqual([...run.steps.at(-1)!.active].sort());
      for (const p of paths) {
        expect(p.read.filter(s => s !== "ε").join("")).toBe(w.slice(0, p.at));
        p.states.slice(1).forEach((s, i) => expect(NFA.transitions.some(t => t.from === p.states[i] && t.symbol === p.read[i] && t.to === s)).toBe(true));
      }
      expect(new Set(paths.map(p => p.states.join() + p.read.join())).size).toBe(paths.length);
    }
    expect(epsilonClosure(NFA, ["q2"]).states).toEqual(["q0", "q2", "q3"]);
  });
  it("puts accepted paths first, then the longest", () => {
    const { paths } = nfaPaths(NFA, ["b", "a", "b"]);
    const rank = paths.map(p => ({ accept: 0, reject: 1, stuck: 2 })[p.end]);
    expect(rank).toEqual([...rank].sort());
  });
  it("stops counting a run away of paths, and says so", () => {
    const wide = read<FaMachine>({ kind: "NFA", states: ["q0", "q1"], alphabet: ["a"], start: "q0", accept: [], transitions: [["q0", "a", "q0"], ["q0", "a", "q1"], ["q1", "a", "q0"], ["q1", "a", "q1"]] });
    const r = nfaPaths(wide, [..."a".repeat(20)]);
    expect([r.more, r.paths.length]).toEqual([true, 2000]);
  });
});

describe("EDU-06 — the record of a run", () => {
  it("has one row a step: what is left, the stack from its top, the tape with its head", () => {
    const pda = read<PdaMachine>({ kind: "PDA", states: ["q0", "q1", "q2"], alphabet: ["a", "b"], start: "q0", accept: ["q2"], transitions: [{ from: "q0", read: "a", top: "⏊", op: "push", write: "S", to: "q1" }, { from: "q1", read: "b", top: "S", op: "pop", write: "S", to: "q2" }] });
    const rows = runHistory(pda, ["a", "b"], runAutomaton(pda, ["a", "b"]));
    expect(rows.map(r => [r.states, r.rest, r.stack])).toEqual([["q0", "ab", "⏊"], ["q1", "b", "S ⏊"], ["q2", "ε", "⏊"], ["q2", "ε", "⏊"]]);
    const m = tm([T("q0", "a", "b", "R", "q1")], ["q1"]), t = runHistory(m, ["a"], runAutomaton(m, ["a"]));
    expect(t.map(r => r.tape!.match(/\[.\]/)![0])).toEqual(["[a]", "[∆]", "[∆]"]);
    expect(t[0].rest).toBeUndefined();
  });
});

describe("EDU-06 — a machine that never stops", () => {
  it("the same state, tape and head again", () => {
    const m = tm([T("q0", "a", "b", "R", "q1"), T("q1", "∆", "∆", "L", "q2"), T("q2", "b", "a", "S", "q0")]);
    expect(runAutomaton(m, ["a"]).verdict).toBe("nohalt");
    expect(provenEndless(m, ["a"], 1000)).toEqual({ why: "repeat", first: 0, again: 3 });
  });
  it("walking on the empty tape", () => {
    expect(provenEndless(tm([T("q0", "a", "a", "R", "q0"), T("q0", "∆", "∆", "R", "q0")]), ["a"], 1000)).toEqual({ why: "runaway", state: "q0", move: "R" });
    expect(provenEndless(tm([T("q0", "∆", "∆", "L", "q0"), T("q0", "a", "a", "L", "q0")]), ["a"], 1000)).toEqual({ why: "runaway", state: "q0", move: "L" });
  });
  it("is not claimed when there is a symbol ahead, when ├ is ahead, when the machine writes for ever, or when it stops", () => {
    // blanks, then a symbol ahead that stops it: it walks L over blanks to «a»
    const back = tm([T("q0", "a", "a", "R", "q1"), T("q1", "∆", "∆", "R", "q2"), T("q2", "∆", "∆", "L", "q2")], ["q2"]);
    expect([runAutomaton(back, ["a"]).verdict, provenEndless(back, ["a"], 1000)]).toEqual(["accept", null]);
    const forth = tm([T("q0", "a", "a", "L", "q1"), T("q1", "∆", "∆", "L", "q2"), T("q2", "∆", "∆", "R", "q2")], ["q2"]);
    expect([runAutomaton(forth, ["a"]).verdict, provenEndless(forth, ["a"], 1000)]).toEqual(["accept", null]);
    const end = tm([T("q0", "∆", "∆", "L", "q0")], ["q0"], { leftEnd: "├" });
    expect([runAutomaton(end, []).verdict, provenEndless(end, [], 1000)]).toEqual(["accept", null]);
    const writes = tm([T("q0", "∆", "a", "R", "q0")]);
    expect([runAutomaton(writes, []).verdict, provenEndless(writes, [], 1000)]).toEqual(["nohalt", null]);
  });
});
