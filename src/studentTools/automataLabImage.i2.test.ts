// AUTO-I2 (docs/enterprise-automata-image-i2.md) — «آلة من صورة», the lab's side of the second phase. The reply is UNTRUSTED:
//   • the states' places are read with the machine, as a file's are — places the lab refuses are left out, never the machine with them;
//   • what to look at first names only states that are in the draft and arrows it has, each once, a bounded number;
//   • a push-down automaton and a Turing machine become the lab's own rows — or are refused where this lab does not open that kind.
import { describe, it, expect } from "vitest";
import { readImageReply, readSummary, reviewOf } from "./automataLabImage";
import { checkDraft, removeState, type AutomatonKind, type LabDraft } from "./automataLab";

const ALL: AutomatonKind[] = ["DFA", "NFA", "PDA", "TM"];
const DFA = { kind: "DFA", states: ["A", "B", "C"], alphabet: ["0", "1"], start: "A", accept: ["C"], transitions: [["A", "0", "B"], ["B", "0", "C"], ["C", "1", "C"]] };
const PDA = {
  kind: "PDA", states: ["q0", "q1", "q2"], alphabet: ["a", "b"], start: "q0", accept: ["q2"], bottom: "⏊",
  transitions: [{ from: "q0", read: "a", top: "⏊", op: "push", write: "S", to: "q0" }, { from: "q0", read: "a", top: "S", op: "push", write: "S", to: "q0" }, { from: "q0", read: "b", top: "S", op: "pop", write: "S", to: "q1" }, { from: "q1", read: "b", top: "S", op: "pop", write: "", to: "q1" }],
};
const TM = {
  kind: "TM", states: ["q0", "q1"], alphabet: ["a", "b"], start: "q0", accept: ["q1"], blank: "∆",
  transitions: [{ from: "q0", read: "a", write: "b", move: "R", to: "q0" }, { from: "q0", read: "∆", write: "∆", move: "S", to: "q1" }],
};
const ok = (body: Record<string, unknown>, kinds = ALL) => {
  const r = readImageReply({ status: 200, body: { ok: true, notes: [], ...body } }, kinds);
  if (!r.ok) throw new Error("refused: " + r.message);
  return r;
};

describe("I2 — the states' places", () => {
  it("places the lab accepts are the draft's layout", () => {
    const r = ok({ automaton: DFA, layout: { A: [0, 1], B: [1, 0], C: [2, 1] } });
    expect(r.placed).toBe(true);
    expect(r.draft.layout).toEqual({ A: [0, 1], B: [1, 0], C: [2, 1] });
    expect(checkDraft(r.draft).machine?.states).toEqual(["A", "B", "C"]);
  });
  it("no places in the reply: the lab's own layout, and it is known", () => {
    const r = ok({ automaton: DFA });
    expect(r.placed).toBe(false);
    expect(r.draft.layout).toBeUndefined();
  });
  it("places the lab refuses never cost the machine: a state that is not in it, a cell outside the grid, anything that is not a table of cells", () => {
    for (const layout of [{ A: [0, 0], Z: [1, 0] }, { A: [0, 0], B: [21, 0] }, { A: [0, 0], B: [-1, 0] }, { A: [0, 0], B: ["1", 0] }, { A: [0, 0], B: [1] }, { A: null }, "A:0,0", [[0, 0]], 7]) {
      const r = ok({ automaton: DFA, layout });
      expect(r.placed, JSON.stringify(layout)).toBe(false);
      expect(r.draft.layout).toBeUndefined();
      expect(r.draft.states).toEqual(["A", "B", "C"]);
    }
  });
  it("places never make a machine out of a reply that is not one", () => {
    const r = readImageReply({ status: 200, body: { ok: true, automaton: { ...DFA, start: "Z" }, layout: { A: [0, 0] }, notes: [] } }, ALL);
    expect(r).toMatchObject({ ok: false, again: false });
  });
});

describe("I2 — what to look at first", () => {
  it("states that are in the draft and arrows it has", () => {
    const r = ok({ automaton: DFA, review: { states: ["B"], arrows: [["A", "B"], ["C", "C"]] } });
    expect(r.review).toEqual({ states: ["B"], arrows: [["A", "B"], ["C", "C"]] });
  });
  it("no `review`, or one that is not the shape: nothing is marked — the machine is read all the same", () => {
    for (const review of [undefined, null, "B", ["B"], { states: "B", arrows: "A B" }, { states: [7, null, {}], arrows: [["A"], ["A", "B", "C"], "A B", [1, 2], null] }]) {
      expect(ok({ automaton: DFA, review }).review, JSON.stringify(review)).toEqual({ states: [], arrows: [] });
    }
  });
  it("a name that is not a state, an arrow the machine does not have, a repeated mark: left out", () => {
    const r = ok({ automaton: DFA, review: { states: ["B", "Z", "B", "constructor", "A"], arrows: [["A", "C"], ["B", "A"], ["A", "B"], ["A", "B"], ["Z", "A"], ["C", "C"]] } });
    expect(r.review).toEqual({ states: ["B", "A"], arrows: [["A", "B"], ["C", "C"]] });
  });
  it("a bounded number: 24 states, 60 arrows", () => {
    const states = Array.from({ length: 24 }, (_, i) => "s" + i);
    const transitions = states.flatMap(a => states.slice(0, 4).map(b => [a, "0", b]));
    const nfa = { kind: "NFA", states, alphabet: ["0"], start: "s0", accept: [], transitions };
    const r = ok({ automaton: nfa, review: { states: [...states, ...states], arrows: transitions.map(t => [t[0], t[2]]) } });
    expect(r.review.states).toHaveLength(24);
    expect(r.review.arrows).toHaveLength(60);
  });
  it("the marks follow the machine as the teacher corrects it: a state removed, or an arrow, is no longer named", () => {
    const r = ok({ automaton: DFA, review: { states: ["B", "C"], arrows: [["A", "B"], ["B", "C"], ["C", "C"]] } });
    const withoutB: LabDraft = removeState(r.draft, "B");
    expect(reviewOf(r.review, withoutB)).toEqual({ states: ["C"], arrows: [["C", "C"]] });
    const noLoop: LabDraft = { ...r.draft, cells: { ...r.draft.cells, "C|1": [] } };
    expect(reviewOf(r.review, noLoop)).toEqual({ states: ["B", "C"], arrows: [["A", "B"], ["B", "C"]] });
  });
});

describe("I2 — a push-down automaton and a Turing machine", () => {
  it("a push-down automaton becomes the lab's rows, checked as a file's; its arrows can be marked", () => {
    const r = ok({ automaton: PDA, layout: { q0: [0, 0], q1: [1, 0], q2: [2, 0] }, review: { states: [], arrows: [["q0", "q1"], ["q1", "q2"]] } });
    expect(r.draft.kind).toBe("PDA");
    expect(r.draft.pda).toHaveLength(4);
    expect(r.draft.pda[2]).toEqual({ from: "q0", read: "b", top: "S", op: "pop", write: "S", to: "q1" });
    expect(checkDraft(r.draft).machine?.kind).toBe("PDA");
    expect(r.review.arrows).toEqual([["q0", "q1"]]);                      // q1 → q2 is not an arrow of the machine
    expect(readSummary(r.draft)).toBe("3 حالات و4 انتقالات".replace("3", "٣").replace("4", "٤"));
  });
  it("a Turing machine without a left end stays without one; with one, it has it", () => {
    const plain = ok({ automaton: TM, review: { states: ["q1"], arrows: [["q0", "q0"]] } });
    expect(plain.draft.kind).toBe("TM");
    expect(plain.draft.leftEnd).toBe(false);
    expect(plain.draft.tm).toHaveLength(2);
    expect(plain.review).toEqual({ states: ["q1"], arrows: [["q0", "q0"]] });
    expect(readSummary(plain.draft)).toBe("حالتان وانتقالان");
    const withEnd = ok({ automaton: { ...TM, leftEnd: "├", transitions: [...TM.transitions, { from: "q0", read: "├", write: "├", move: "R", to: "q0" }] } });
    expect(withEnd.draft.leftEnd).toBe(true);
    expect(checkDraft(withEnd.draft).machine?.kind).toBe("TM");
  });
  it("a kind this lab does not open is refused, with the kind's name — whatever places and marks came with it; sending again would not help", () => {
    for (const [automaton, name] of [[PDA, "أوتومات مكدّس"], [TM, "آلة تورنغ"]] as const) {
      const r = readImageReply({ status: 200, body: { ok: true, automaton, layout: { q0: [0, 0] }, review: { states: ["q0"], arrows: [] }, notes: [] } }, ["DFA", "NFA"]);
      expect(r).toMatchObject({ ok: false, again: false });
      expect(r.ok === false && r.message).toContain(name);
    }
  });
  it("a push-down automaton the course's reader refuses (two moves for one state, symbol and top) is refused whole", () => {
    const two = { ...PDA, transitions: [...PDA.transitions, { from: "q0", read: "a", top: "⏊", op: "push", write: "T", to: "q1" }] };
    expect(readImageReply({ status: 200, body: { ok: true, automaton: two, notes: [] } }, ALL)).toMatchObject({ ok: false, again: false });
  });
});
