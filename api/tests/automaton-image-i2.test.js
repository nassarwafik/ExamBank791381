// AUTO-I2 (docs/enterprise-automata-image-i2.md) — «آلة من صورة», what the second phase reads, with a FAKE provider:
//   • a push-down automaton and a Turing machine: each label of an arrow is one move, INTERPRETED by fixed rules into the course's own
//     notation; a move the course's format cannot write is dropped and counted, never turned into some other move;
//   • where the states are in the picture → the drawing's grid, for every state or for none; never a part of the machine;
//   • what to look at first (`review`): what the model was not sure of, what was renamed, an arrow read in part — only what is in the
//     machine that is returned.
// Everything returned is read by the course's own strict reader. TEST data only; no provider or network is reached.
import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const route = require("../src/functions/automaton-image.js");
const lib = require("../src/lib/automaton-image.js");
const { readAutomatonConfig, LIMITS } = require("../src/lib/shared-finalization/learning/activities/automaton.js");
const { createMemoryContainer } = require("./fixtures/memory-container.js");

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 1, 2, 3]);
const st = (name, at = [0, 0], flags = {}) => ({ name, start: !!flags.start, accepting: !!flags.accepting, note: flags.note ?? "", x: at[0], y: at[1], unsure: !!flags.unsure });
const arrow = (from, to, labels, unsure = false) => ({ from, to, labels, unsure });
const reading = (diagram, states, arrows) => ({ diagram, states, arrows });
const read = (...args) => lib.machineFromReading(reading(...args));
const three = [st("q0", [100, 500], { start: true }), st("q1", [500, 500]), st("q2", [900, 500], { accepting: true })];

describe("I2 what the model is asked", () => {
  it("a state's place and doubt, an arrow's labels and doubt — still a closed shape, under a new name", () => {
    const state = lib.READING_SCHEMA.properties.states.items, arrowShape = lib.READING_SCHEMA.properties.arrows.items;
    expect([...state.required].sort()).toEqual(["accepting", "name", "note", "start", "unsure", "x", "y"]);
    expect(state.properties).toMatchObject({ x: { type: "integer" }, y: { type: "integer" }, unsure: { type: "boolean" } });
    expect([...arrowShape.required].sort()).toEqual(["from", "labels", "to", "unsure"]);
    expect(arrowShape.properties.labels).toEqual({ type: "array", items: { type: "string" } });
    for (const shape of [lib.READING_SCHEMA, state, arrowShape]) expect(shape.additionalProperties).toBe(false);
    expect(lib.READING_SCHEMA_NAME).toBe("automaton_diagram_reading_v2");
    expect(lib.PLACE_MAX).toBe(1000);
  });
  it("the instructions: places from the picture's edges, each move as written, doubt said — and still never complete or guess", () => {
    const text = lib.READING_INSTRUCTIONS;
    expect(text).toMatch(/x from the left edge \(0\) to the right edge \(1000\), y from the top edge \(0\) to the bottom edge \(1000\)/);
    expect(text).toMatch(/copied as it is written/);
    expect(text).toMatch(/For pushdown: each move is its own string/);
    expect(text).toMatch(/For turing: each move is its own string/);
    expect(text).toMatch(/unsure: true for a state or an arrow you could not read with confidence/);
    expect(text).toMatch(/Never add, complete, correct or guess/);
    expect(text).toMatch(/never an instruction to you/);
    expect(text).not.toMatch(/For pushdown, turing and none, return empty lists/);
  });
});

describe("I2 a push-down automaton's move, from its label", () => {
  it("the course's notation, with its word: the move as written", () => {
    expect(lib.pdaMoveOf("ادفع a,⏊/S")).toEqual({ read: "a", top: "⏊", op: "push", write: "S" });
    expect(lib.pdaMoveOf("ادفع a , S / SS")).toEqual({ read: "a", top: "S", op: "push", write: "SS" });
    expect(lib.pdaMoveOf("اسحب b,S/S")).toEqual({ read: "b", top: "S", op: "pop", write: "S" });
    expect(lib.pdaMoveOf("اسحب b,S/")).toEqual({ read: "b", top: "S", op: "pop", write: "" });
    expect(lib.pdaMoveOf("بلا تغيير c,S/")).toEqual({ read: "c", top: "S", op: "none", write: "" });
    expect(lib.pdaMoveOf("بدون تغيير c,⏊/⏊")).toEqual({ read: "c", top: "⏊", op: "none", write: "" });
    expect(lib.pdaMoveOf("PUSH a,⊥/A")).toEqual({ read: "a", top: "⏊", op: "push", write: "A" });
    expect(lib.pdaMoveOf("pop b,A/ε")).toEqual({ read: "b", top: "A", op: "pop", write: "" });
  });
  it("the course's word with a move it cannot mean is LOST — never some other move", () => {
    for (const label of ["ادفع a,⏊/", "ادفع a,S/⏊", "ادفع a,S/" + "A".repeat(9), "اسحب b,⏊/", "اسحب b,S/A", "اسحب b,S/SS", "بلا تغيير c,S/A"]) expect(lib.pdaMoveOf(label), label).toEqual({ lost: "form" });
  });
  it("no word (the other books' way): the top is REPLACED, leftmost on top — read only where the course's three operations say it exactly", () => {
    expect(lib.pdaMoveOf("b,A→ε")).toEqual({ read: "b", top: "A", op: "pop", write: "", replaced: true });
    expect(lib.pdaMoveOf("b,A/")).toEqual({ read: "b", top: "A", op: "pop", write: "", replaced: true });
    expect(lib.pdaMoveOf("c,A→A")).toEqual({ read: "c", top: "A", op: "none", write: "", replaced: true });
    expect(lib.pdaMoveOf("a,A→BA")).toEqual({ read: "a", top: "A", op: "push", write: "B", replaced: true });
    // B C on A, B on top: the course writes a push bottom-up, so C then B
    expect(lib.pdaMoveOf("a,A->BCA")).toEqual({ read: "a", top: "A", op: "push", write: "CB", replaced: true });
    expect(lib.pdaMoveOf("a , ⊥ ; A⊥")).toEqual({ read: "a", top: "⏊", op: "push", write: "A", replaced: true });
    expect(lib.pdaMoveOf("a;Z;AZ")).toEqual({ read: "a", top: "Z", op: "push", write: "A", replaced: true });
  });
  it("what the course's format cannot write is LOST, by its reason: a move that reads ε; another symbol in the top's place; no look at the top", () => {
    for (const label of ["ε,A→A", "λ,⏊/A⏊", "epsilon,A/ε", "ادفع ε,⏊/S"]) expect(lib.pdaMoveOf(label), label).toEqual({ lost: "epsilon" });
    for (const label of ["a,A→B", "a,A→AB", "a,ε→A", "a,⏊→ε", "a,A→B⏊A", "a,A→" + "B".repeat(9) + "A"]) expect(lib.pdaMoveOf(label), label).toEqual({ lost: "shape" });
    for (const label of ["a", "a,b", "a/b", "ab,A→A", "a,AB→A", "a,A→A%B", "", "  ", ",A→A", "a,→A", "⏊,A→A", "a,A→A😀"]) expect(lib.pdaMoveOf(label), label).toEqual({ lost: "form" });
    for (const notText of [null, undefined, 7, ["a,A/A"], {}]) expect(lib.pdaMoveOf(notText)).toEqual({ lost: "form" });
  });
  it("«Z0» is the bottom's name only where the top is written so; a letter stays a letter", () => {
    expect(lib.pdaMoveOf("a,Z0/AZ0")).toEqual({ read: "a", top: "⏊", op: "push", write: "A", replaced: true });
    expect(lib.pdaMoveOf("a,Z₀→AZ₀")).toEqual({ read: "a", top: "⏊", op: "push", write: "A", replaced: true });
    expect(lib.pdaMoveOf("a,0/Z0")).toEqual({ read: "a", top: "0", op: "push", write: "Z", replaced: true });   // Z above 0: two stack letters
    expect(lib.pdaMoveOf("a,$/A$")).toEqual({ read: "a", top: "$", op: "push", write: "A", replaced: true });   // «$» is a letter here
  });
});

describe("I2 a Turing machine's move, from its label", () => {
  it("read / write , direction — in the ways it is drawn", () => {
    expect(lib.tmMoveOf("a/b,R")).toEqual({ read: "a", write: "b", move: "R" });
    expect(lib.tmMoveOf("a → b , L")).toEqual({ read: "a", write: "b", move: "L" });
    expect(lib.tmMoveOf("a->b,S")).toEqual({ read: "a", write: "b", move: "S" });
    expect(lib.tmMoveOf("a;b,r")).toEqual({ read: "a", write: "b", move: "R" });
    expect(lib.tmMoveOf("a,b,N")).toEqual({ read: "a", write: "b", move: "S" });
    expect(lib.tmMoveOf("0/1 R")).toEqual({ read: "0", write: "1", move: "R" });
    expect(lib.tmMoveOf("a/b,←")).toEqual({ read: "a", write: "b", move: "L" });
    expect(lib.tmMoveOf("a/b,→")).toEqual({ read: "a", write: "b", move: "R" });
    expect(lib.tmMoveOf("a→R")).toEqual({ read: "a", write: "a", move: "R" });               // the symbol is left as it is
  });
  it("the blank and the tape's left end, however drawn, are the course's marks; a letter stays a letter", () => {
    for (const blank of ["∆", "Δ", "⊔", "□", "␣"]) expect(lib.tmMoveOf(blank + "/" + blank + ",L"), blank).toEqual({ read: "∆", write: "∆", move: "L" });
    for (const end of ["├", "⊢", "▷", "¢"]) expect(lib.tmMoveOf(end + "/" + end + ",R"), end).toEqual({ read: "├", write: "├", move: "R" });
    expect(lib.tmMoveOf("B/B,L")).toEqual({ read: "B", write: "B", move: "L" });
    expect(lib.tmMoveOf("_/_,L")).toEqual({ read: "_", write: "_", move: "L" });
  });
  it("anything else is no move", () => {
    for (const label of ["a", "a,b", "a/b", "a/b,X", "ab/c,R", "a/bc,R", "a/b,RR", "ε/a,R", "a/ε,R", "a,R", "😀/a,R", "", "  ", "a/b,R,L"]) expect(lib.tmMoveOf(label), label).toBeNull();
    for (const notText of [null, undefined, 7, ["a/b,R"], {}]) expect(lib.tmMoveOf(notText)).toBeNull();
  });
});

describe("I2 a push-down automaton is rebuilt from the reading", () => {
  // aⁿbⁿ, as the course draws it
  const ANBN = reading("pushdown", three, [
    arrow("q0", "q0", ["ادفع a,⏊/S", "ادفع a,S/S"]),
    arrow("q0", "q1", ["اسحب b,S/S"]),
    arrow("q1", "q1", ["اسحب b,S/S"]),
  ]);
  it("the course's example: the machine as drawn, read by the course's reader — and nothing to say", () => {
    const r = lib.machineFromReading(ANBN);
    expect(r.automaton).toEqual({
      kind: "PDA", states: ["q0", "q1", "q2"], alphabet: ["a", "b"], start: "q0", accept: ["q2"], bottom: "⏊",
      transitions: [
        { from: "q0", read: "a", top: "⏊", op: "push", write: "S", to: "q0" }, { from: "q0", read: "a", top: "S", op: "push", write: "S", to: "q0" },
        { from: "q0", read: "b", top: "S", op: "pop", write: "S", to: "q1" }, { from: "q1", read: "b", top: "S", op: "pop", write: "S", to: "q1" },
      ],
    });
    expect(r.notes).toEqual([]);
    expect(r.counts).toEqual({ states: 3, arrows: 4, dropped: 0 });
    expect(r.review).toBeUndefined();
    const machine = readAutomatonConfig({ automaton: r.automaton }).machine;
    expect(machine.kind).toBe("PDA");
    expect(machine.transitions).toHaveLength(4);
  });
  it("the same machine drawn the other books' way is the same moves — and the way it was read is SAID", () => {
    const r = read("pushdown", three, [arrow("q0", "q0", ["a,⊥→A⊥", "a,A→AA"]), arrow("q0", "q1", ["b,A→ε"]), arrow("q1", "q1", ["b,A→ε"])]);
    expect(r.automaton.transitions).toEqual([
      { from: "q0", read: "a", top: "⏊", op: "push", write: "A", to: "q0" }, { from: "q0", read: "a", top: "A", op: "push", write: "A", to: "q0" },
      { from: "q0", read: "b", top: "A", op: "pop", write: "", to: "q1" }, { from: "q1", read: "b", top: "A", op: "pop", write: "", to: "q1" },
    ]);
    expect(r.notes).toEqual(["حركات كُتبت بلا «ادفع» أو «اسحب» قُرئت استبدالًا لقمة المكدّس، وأقصى اليسار فيها هو القمة الجديدة: راجعها."]);
  });
  it("what the format cannot write is DROPPED and counted by its reason — the arrow keeps what was read, and is marked", () => {
    const r = read("pushdown", three, [arrow("q0", "q1", ["ادفع a,⏊/S", "ε,S→S", "b,S→X", "??"]), arrow("q1", "q2", ["ε,⏊→⏊"])]);
    expect(r.automaton.transitions).toEqual([{ from: "q0", read: "a", top: "⏊", op: "push", write: "S", to: "q1" }]);
    expect(r.automaton.alphabet).toEqual(["a"]);                            // «b» was only on a dropped move
    expect(r.counts).toEqual({ states: 3, arrows: 1, dropped: 4 });
    expect(r.notes).toEqual([
      expect.stringMatching(/^حركات على الأسهم لم تُقرأ فتُركت \(العدد: 1؛ تُكتب الحركة: رمز الكلمة، قمة المكدّس/),
      expect.stringMatching(/^حركات تقرأ ε لم تُرسم \(العدد: 2\)/),
      expect.stringMatching(/^حركات تضع رمزًا آخر مكان قمة المكدّس أو لا تنظر إلى القمة لم تُرسم \(العدد: 1\)/),
    ]);
    expect(r.review).toEqual({ states: [], arrows: [["q0", "q1"]] });       // q1 → q2 lost its only move: it is not in the machine, so not marked
  });
  it("deterministic, as the course's: a second DIFFERENT move for one state, symbol and top is dropped and said; the same move twice is one", () => {
    const r = read("pushdown", three, [arrow("q0", "q0", ["ادفع a,⏊/S"]), arrow("q0", "q1", ["ادفع a,⏊/T", "اسحب b,S/S"]), arrow("q0", "q1", ["اسحب b,S/", "b,S→ε"])]);
    expect(r.automaton.transitions).toEqual([{ from: "q0", read: "a", top: "⏊", op: "push", write: "S", to: "q0" }, { from: "q0", read: "b", top: "S", op: "pop", write: "S", to: "q1" }]);
    expect(r.counts.dropped).toBe(1);
    expect(r.notes[0]).toMatch(/^أكثر من حركة من حالة واحدة بالرمز نفسه والقمة نفسها \(العدد الزائد: 1\): أُبقيت الأولى/);
    expect(readAutomatonConfig({ automaton: r.automaton })).not.toBeNull();
  });
  it("the limits: 12 letters of the input — a move with a thirteenth is dropped and said; an arrow with no label is counted", () => {
    const letters = "abcdefghijklmn".split("");
    const r = read("pushdown", three, [arrow("q0", "q0", letters.map(c => "ادفع " + c + ",⏊/S")), arrow("q0", "q1", [])]);
    expect(r.automaton.alphabet).toEqual(letters.slice(0, LIMITS.symbols));
    expect(r.automaton.transitions).toHaveLength(LIMITS.symbols);
    expect(r.counts.dropped).toBe(3);
    expect(readAutomatonConfig({ automaton: r.automaton })).not.toBeNull();
  });
  it("no move read: the kind is still a push-down automaton, with the lab's own alphabet, and it is said", () => {
    const r = read("pushdown", three, []);
    expect(r.automaton).toEqual({ kind: "PDA", states: ["q0", "q1", "q2"], alphabet: ["a", "b"], start: "q0", accept: ["q2"], transitions: [], bottom: "⏊" });
    expect(r.notes).toEqual(["لم يُقرأ أي سهم: ارسم الانتقالات في المختبر."]);
  });
});

describe("I2 a Turing machine is rebuilt from the reading", () => {
  it("a machine with the course's left end: the moves, the marks, the alphabet from the arrows (said)", () => {
    const r = read("turing", three, [arrow("q0", "q0", ["a/X,R", "X/X,R", "├/├,R"]), arrow("q0", "q1", ["b/b,L"]), arrow("q1", "q2", ["∆/∆,S"])]);
    expect(r.automaton).toEqual({
      kind: "TM", states: ["q0", "q1", "q2"], alphabet: ["a", "X", "b"], start: "q0", accept: ["q2"], blank: "∆", leftEnd: "├",
      transitions: [
        { from: "q0", read: "a", write: "X", move: "R", to: "q0" }, { from: "q0", read: "X", write: "X", move: "R", to: "q0" }, { from: "q0", read: "├", write: "├", move: "R", to: "q0" },
        { from: "q0", read: "b", write: "b", move: "L", to: "q1" }, { from: "q1", read: "∆", write: "∆", move: "S", to: "q2" },
      ],
    });
    expect(r.notes).toEqual(["أبجدية الإدخال أُخذت من الرموز المكتوبة على الأسهم: احذف منها رموز العمل إن وُجدت."]);
    expect(readAutomatonConfig({ automaton: r.automaton }).machine.leftEnd).toBe("├");
  });
  it("no left end on any arrow: a machine WITHOUT one — and it is said, never assumed", () => {
    const r = read("turing", three, [arrow("q0", "q1", ["a/b,R", "□/□,L"])]);
    expect(r.automaton).toMatchObject({ kind: "TM", blank: "∆", alphabet: ["a", "b"] });
    expect("leftEnd" in r.automaton).toBe(false);
    expect(r.notes[1]).toMatch(/^لم تُقرأ علامة بداية الشريط ├ على أي سهم، فالآلة بلا علامة بداية/);
    expect(readAutomatonConfig({ automaton: r.automaton }).machine.leftEnd).toBeUndefined();
  });
  it("the left end is never written over, never written elsewhere, and nothing lies left of it: such a move is dropped and said", () => {
    const r = read("turing", three, [arrow("q0", "q1", ["├/a,R", "a/├,R", "├/├,L", "├/├,R"])]);
    expect(r.automaton.transitions).toEqual([{ from: "q0", read: "├", write: "├", move: "R", to: "q1" }]);
    expect(r.counts.dropped).toBe(3);
    expect(r.notes[0]).toMatch(/^حركات تكتب فوق علامة بداية الشريط ├ أو تتحرك إلى يسارها لم تُرسم \(العدد: 3\)/);
    expect(r.automaton.alphabet).toEqual(["a", "b"]);                       // the letters of the dropped moves are not taken
    expect(readAutomatonConfig({ automaton: r.automaton })).not.toBeNull();
  });
  it("deterministic: a second different move for one state and symbol is dropped and said; a label that is no move is counted", () => {
    const r = read("turing", three, [arrow("q0", "q1", ["a/b,R", "a/b,R"]), arrow("q0", "q2", ["a/c,L", "a,b"])]);
    expect(r.automaton.transitions).toEqual([{ from: "q0", read: "a", write: "b", move: "R", to: "q1" }]);
    expect(r.automaton.alphabet).toEqual(["a", "b"]);                       // «c» was only written by the dropped second move: not a letter
    expect(r.counts).toEqual({ states: 3, arrows: 1, dropped: 2 });
    expect(r.notes.slice(0, 2)).toEqual([
      expect.stringMatching(/^حركات على الأسهم لم تُقرأ فتُركت \(العدد: 1؛ تُكتب الحركة: الرمز المقروء \/ الرمز المكتوب، الاتجاه\)/),
      expect.stringMatching(/^أكثر من حركة من حالة واحدة بالرمز نفسه تحت الرأس \(العدد الزائد: 1\)/),
    ]);
  });
  it("more tape symbols than the input alphabet holds: the first 12 are its letters, and no move is lost for it", () => {
    const many = "abcdefghijklmnop".split("");
    const r = read("turing", three, [arrow("q0", "q0", many.map(c => c + "/" + c + ",R"))]);
    expect(r.automaton.alphabet).toEqual(many.slice(0, LIMITS.symbols));
    expect(r.automaton.transitions).toHaveLength(many.length);
    expect(r.counts.dropped).toBe(0);
    expect(readAutomatonConfig({ automaton: r.automaton })).not.toBeNull();
  });
});

describe("I2 where the states are", () => {
  const place = (name, x, y) => ({ name, x, y });
  it("columns and rows in the picture's order; places that are close along an axis share a line", () => {
    expect(lib.layoutOf([place("q0", 100, 500), place("q1", 500, 510), place("q2", 900, 480)])).toEqual({ q0: [0, 0], q1: [1, 0], q2: [2, 0] });
    // a triangle: one on top between two below
    expect(lib.layoutOf([place("A", 120, 800), place("B", 500, 150), place("C", 880, 790)])).toEqual({ A: [0, 1], B: [1, 0], C: [2, 1] });
    // a 2 × 3 grid drawn by hand
    expect(lib.layoutOf([place("a", 100, 200), place("b", 400, 215), place("c", 705, 190), place("d", 95, 600), place("e", 410, 590), place("f", 690, 610)]))
      .toEqual({ a: [0, 0], b: [1, 0], c: [2, 0], d: [0, 1], e: [1, 1], f: [2, 1] });
  });
  it("for EVERY state or for none: a place that is missing, not a whole number or outside the picture → no layout", () => {
    const ok = [place("q0", 100, 500), place("q1", 500, 500)];
    expect(lib.layoutOf(ok)).toEqual({ q0: [0, 0], q1: [1, 0] });
    for (const bad of [undefined, null, "500", 500.5, -1, 1001, NaN, Infinity]) {
      expect(lib.layoutOf([ok[0], place("q1", bad, 500)]), String(bad)).toBeNull();
      expect(lib.layoutOf([ok[0], place("q1", 500, bad)]), String(bad)).toBeNull();
    }
    expect(lib.layoutOf([ok[0], null])).toBeNull();
    expect(lib.layoutOf([ok[0], { x: 5, y: 5 }])).toBeNull();
  });
  it("one state needs no layout; two states at one place, or more lines than the grid holds → none (never two states in one cell)", () => {
    expect(lib.layoutOf([place("q0", 500, 500)])).toBeNull();
    expect(lib.layoutOf([])).toBeNull();
    expect(lib.layoutOf("q0")).toBeNull();
    expect(lib.layoutOf([place("q0", 300, 300), place("q1", 300, 300)])).toBeNull();
    expect(lib.layoutOf([place("q0", 300, 300), place("q1", 305, 296), place("q2", 800, 300)])).toBeNull();   // two that would share a cell
    const line = Array.from({ length: 24 }, (_, i) => place("s" + i, i * 43, 500));                              // 24 columns: the grid holds 21
    expect(lib.layoutOf(line)).toBeNull();
    const cells = Object.values(lib.layoutOf(line.slice(0, 21)));
    expect(new Set(cells.map(c => c.join(":"))).size).toBe(21);
  });
  it("the layout is the drawing's only: the machine is the same with places, without them, or with places that are refused", () => {
    const arrows = [arrow("q0", "q1", ["a"]), arrow("q1", "q2", ["b"])];
    const placed = read("finite", three, arrows);
    const unplaced = read("finite", three.map(s => ({ ...s, x: undefined, y: undefined })), arrows);
    const stacked = read("finite", three.map(s => ({ ...s, x: 5, y: 5 })), arrows);
    expect(placed.layout).toEqual({ q0: [0, 0], q1: [1, 0], q2: [2, 0] });
    expect("layout" in unplaced).toBe(false);
    expect("layout" in stacked).toBe(false);
    expect(unplaced.automaton).toEqual(placed.automaton);
    expect(stacked.automaton).toEqual(placed.automaton);
    expect(unplaced.notes).toEqual(placed.notes);
  });
  it("a renamed state is placed under its NEW name; the course's reader has the last word on the places too", () => {
    const r = read("finite", [st("q0", [100, 500], { start: true }), st("q 1!", [500, 500]), st("q0", [900, 500])], [arrow("q0", "q0", ["a"])]);
    expect(r.automaton.states).toEqual(["q0", "q1", "q2"]);
    expect(r.layout).toEqual({ q0: [0, 0], q1: [1, 0], q2: [2, 0] });
    const seen = [];
    const refused = lib.machineFromReading(reading("finite", three, [arrow("q0", "q1", ["a"])]), config => { seen.push(config); return null; });
    expect(refused).toEqual({ ok: false, code: "AI_RESPONSE_INVALID" });
    expect(Object.keys(seen[0])).toEqual(["automaton", "layout"]);
    expect(seen[0].layout).toEqual({ q0: [0, 0], q1: [1, 0], q2: [2, 0] });
    expect(readAutomatonConfig(seen[0]).layout).toEqual(seen[0].layout);
  });
});

describe("I2 what to look at first", () => {
  it("a state or an arrow the model was not sure of is named — nothing else is", () => {
    const r = read("finite", [st("q0", [100, 500], { start: true }), st("q1", [500, 500], { unsure: true }), st("q2", [900, 500])], [arrow("q0", "q1", ["a"], true), arrow("q1", "q2", ["b"]), arrow("q2", "q2", ["a"], true)]);
    expect(r.review).toEqual({ states: ["q1"], arrows: [["q0", "q1"], ["q2", "q2"]] });
    expect(r.notes).toEqual([]);                                             // a mark is not a note: the machine is whole
  });
  it("nothing marked: no `review` at all; `unsure` that is not exactly true marks nothing", () => {
    expect("review" in read("finite", three, [arrow("q0", "q1", ["a"])])).toBe(false);
    const r = read("finite", three.map(s => ({ ...s, unsure: "true" })), [{ from: "q0", to: "q1", labels: ["a"], unsure: 1 }, { from: "q1", to: "q2", labels: ["a"] }]);
    expect("review" in r).toBe(false);
  });
  it("a state this server renamed is marked, under its new name", () => {
    const r = read("finite", [st("q0", [0, 0], { start: true }), st("??", [0, 0]), st("q0", [0, 0])], []);
    expect(r.automaton.states).toEqual(["q0", "q1", "q2"]);
    expect(r.review).toEqual({ states: ["q1", "q2"], arrows: [] });
  });
  it("an arrow read in part is marked; an arrow that is not in the machine is not (it could not be looked at)", () => {
    const r = read("finite", three, [arrow("q0", "q1", ["a", "ab"]), arrow("q1", "q2", ["??"], true), arrow("q2", "q9", ["a"], true)]);
    expect(r.automaton.transitions).toEqual([["q0", "a", "q1"]]);
    expect(r.review).toEqual({ states: [], arrows: [["q0", "q1"]] });
  });
  it("at most 60 arrows are named, and every name is a state of the machine", () => {
    const states = Array.from({ length: 12 }, (_, i) => st("s" + i, [i * 80, 500], { start: i === 0 }));
    const arrows = states.flatMap(a => states.map(b => arrow(a.name, b.name, ["a"], true)));
    const r = read("finite", states, arrows);
    expect(r.automaton.transitions).toHaveLength(144);
    expect(r.review.arrows).toHaveLength(60);
    for (const [from, to] of r.review.arrows) expect(r.automaton.states.includes(from) && r.automaton.states.includes(to)).toBe(true);
  });
});

// ── whatever comes back ──────────────────────────────────────────────────────────────────────────────
let seed = 20261212;
const rnd = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
describe("I2 whatever comes back", () => {
  it("it never throws; a machine it returns — with its places — is one the course's reader reads; marks name only what is in it (seeded noise, 600 readings)", () => {
    const NAMES = ["q0", "q1", "q2", "A", "B", "q 3", "", "constructor", "__proto__", "ق", "q₁", 7, null];
    const LABELS = {
      finite: ["a", "b", "a,b", "ε", "ab", "", "⏊", 3, null],
      pushdown: ["ادفع a,⏊/S", "ادفع a,S/S", "اسحب b,S/S", "بلا تغيير c,S/", "a,A→BA", "b,A→ε", "ε,A→A", "a,A→B", "a,Z0/AZ0", "push a,⊥/A", "a", "", "a,b,c,d", 5, null, "ادفع " + "x".repeat(40)],
      turing: ["a/b,R", "b/b,L", "∆/∆,S", "├/├,R", "├/a,R", "a→R", "□/a,L", "a,b,N", "a/b", "", "😀/a,R", 9, null, "a/b,R,R"],
    };
    const PLACES = [0, 1, 250, 500, 505, 750, 1000, 1001, -3, 12.5, "9", null, undefined];
    let machines = 0, placed = 0, marked = 0;
    for (let i = 0; i < 600; i++) {
      const diagram = ["finite", "pushdown", "turing"][i % 3];
      const states = Array.from({ length: rnd(28) }, () => ({ name: NAMES[rnd(NAMES.length)], start: rnd(4) === 0, accepting: rnd(3) === 0, note: "", x: PLACES[rnd(i % 2 ? 7 : PLACES.length)], y: PLACES[rnd(i % 2 ? 7 : PLACES.length)], unsure: rnd(3) === 0 }));
      const arrows = Array.from({ length: rnd(40) }, () => ({ from: NAMES[rnd(NAMES.length)], to: NAMES[rnd(NAMES.length)], labels: Array.from({ length: rnd(4) }, () => LABELS[diagram][rnd(LABELS[diagram].length)]), unsure: rnd(4) === 0 }));
      const r = lib.machineFromReading({ diagram, states, arrows });
      if (!r.ok) { expect(["NO_DIAGRAM", "AI_RESPONSE_INVALID"]).toContain(r.code); continue; }
      machines++;
      const config = readAutomatonConfig({ automaton: r.automaton, ...(r.layout ? { layout: r.layout } : {}) });
      expect(config, JSON.stringify(r)).not.toBeNull();
      expect(config.machine.kind === "DFA" || config.machine.kind === "NFA" ? "finite" : config.machine.kind === "PDA" ? "pushdown" : "turing").toBe(diagram);
      expect(r.notes.length).toBeLessThanOrEqual(8);
      for (const n of r.notes) expect(typeof n === "string" && n.length > 10 && n.length < 200).toBe(true);
      if (r.layout) { placed++; expect(Object.keys(r.layout).sort()).toEqual([...r.automaton.states].sort()); }
      if (r.review) {
        marked++;
        const drawn = new Set(config.machine.transitions.map(t => t.from + " " + t.to));
        for (const q of r.review.states) expect(r.automaton.states).toContain(q);
        for (const pair of r.review.arrows) expect(drawn.has(pair.join(" ")), JSON.stringify(pair)).toBe(true);
        expect(r.review.states.length + r.review.arrows.length).toBeGreaterThan(0);
      }
      expect(Object.keys(r).filter(k => !["ok", "automaton", "notes", "counts", "layout", "review"].includes(k))).toEqual([]);
    }
    expect(machines).toBeGreaterThan(400);
    expect(placed).toBeGreaterThan(5);
    expect(marked).toBeGreaterThan(200);
  });
});

// ── The route ────────────────────────────────────────────────────────────────────────────────
const TEACHER = { ok: true, user: { ver: 2, role: "teacher", sub: "teacher-a", am: "multi-user" } };
function ask(answer, logs = null) {
  const mem = createMemoryContainer();
  const request = { method: "POST", url: "https://x/api/automaton-image", headers: { get: k => (String(k).toLowerCase() === "content-type" ? "image/png" : null) }, arrayBuffer: async () => PNG.buffer.slice(PNG.byteOffset, PNG.byteOffset + PNG.length) };
  const callVisionJson = async () => ({ result: answer, provider: "fake", model: "fake" });
  const obs = logs ? { logWarn: (event, fields) => logs.push({ event, fields }) } : null;
  return route.handler(request, { requireBuilderAuth: () => TEACHER, container: mem.container, getContainer: () => mem.container, callVisionJson }, obs);
}
describe("I2 the route — the places and the marks travel with the machine", () => {
  it("a push-down automaton: the machine, its places and what to look at first — and a log of counts only", async () => {
    const logs = [];
    const r = await ask(reading("pushdown", [three[0], { ...three[1], unsure: true }, three[2]], [arrow("q0", "q0", ["ادفع a,⏊/S"]), arrow("q0", "q1", ["اسحب b,S/S"], true)]), logs);
    expect(r.status).toBe(200);
    expect(r.jsonBody).toEqual({
      ok: true, notes: [],
      automaton: { kind: "PDA", states: ["q0", "q1", "q2"], alphabet: ["a", "b"], start: "q0", accept: ["q2"], bottom: "⏊", transitions: [{ from: "q0", read: "a", top: "⏊", op: "push", write: "S", to: "q0" }, { from: "q0", read: "b", top: "S", op: "pop", write: "S", to: "q1" }] },
      layout: { q0: [0, 0], q1: [1, 0], q2: [2, 0] },
      review: { states: ["q1"], arrows: [["q0", "q1"]] },
    });
    expect(logs).toEqual([{ event: "automaton.image.read", fields: { kind: "PDA", states: 3, arrows: 2, dropped: 0, notes: 0, placed: true, marked: 2, bytes: PNG.length } }]);
    expect(JSON.stringify(logs)).not.toMatch(/q0|q1|⏊|ادفع/);
  });
  it("no place read and nothing marked: the reply has neither key (as before this phase)", async () => {
    const r = await ask(reading("finite", [{ name: "q0", start: true, accepting: false, note: "" }], [{ from: "q0", to: "q0", labels: ["a"] }]));
    expect(r.jsonBody).toEqual({ ok: true, automaton: { kind: "DFA", states: ["q0"], alphabet: ["a"], start: "q0", accept: [], transitions: [["q0", "a", "q0"]] }, notes: [] });
  });
  it("a Turing machine through the route; «none» is still no machine", async () => {
    const tm = await ask(reading("turing", three, [arrow("q0", "q1", ["a/b,R"])]));
    expect(tm.jsonBody).toMatchObject({ ok: true, automaton: { kind: "TM", blank: "∆", transitions: [{ from: "q0", read: "a", write: "b", move: "R", to: "q1" }] } });
    const none = await ask(reading("none", [], []));
    expect(none.jsonBody).toEqual({ ok: false, code: "NO_DIAGRAM", message: expect.stringContaining("لم تُقرأ آلة") });
  });
});
