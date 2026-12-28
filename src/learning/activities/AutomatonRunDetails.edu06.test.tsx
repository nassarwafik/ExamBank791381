// @vitest-environment happy-dom
// EDU-06 — a book's simulator: it plays by itself only when asked, pauses, changes speed and never with reduced motion; its record moves the
// run; the paths of an NFA; the meaning of the state; a proven endless run. The shared player alone has none of it.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import AutomatonTraceActivity from "./AutomatonTraceActivity";
import { AutomatonPlayer } from "./AutomatonPlayer";
import { gridLayout, readAutomatonConfig } from "./automaton";
import { buildScene } from "./automatonScene";
import type { LearningActivityProps } from "./engine";

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });
const DFA = { kind: "DFA", states: ["q0", "q1"], alphabet: ["a", "b"], start: "q0", accept: ["q1"], stateLabels: { q0: "عدد a زوجي", q1: "عدد a فردي" }, transitions: [["q0", "a", "q1"], ["q0", "b", "q0"], ["q1", "a", "q0"], ["q1", "b", "q1"]] };
const NFA = { kind: "NFA", states: ["q0", "q1"], alphabet: ["a", "b"], start: "q0", accept: ["q1"], transitions: [["q0", "a", "q0"], ["q0", "b", "q0"], ["q0", "b", "q1"]] };
const TM = { kind: "TM", states: ["q0"], alphabet: ["a"], start: "q0", accept: [], transitions: [{ from: "q0", read: "a", write: "a", move: "R", to: "q0" }, { from: "q0", read: "∆", write: "∆", move: "R", to: "q0" }] };
const ui = (automaton: unknown, words: string[], reducedMotion = false) => <AutomatonTraceActivity {...({ block: { id: "s", type: "simulation", config: { automaton, words } }, commands: { reset: 0 }, emit: vi.fn(), reducedMotion } as unknown as LearningActivityProps)} />;
const at = () => document.querySelector(".learning-automaton-counter")!.textContent;
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

describe("EDU-06 — the run plays by itself", () => {
  it("only when asked, a step at a time, pauses, and stops at the end", () => {
    render(ui(DFA, ["ab"]));
    wait(9000); expect(at()).toBe("الخطوة 1 / 4");
    press("تشغيل تلقائي");
    wait(1200); expect(at()).toBe("الخطوة 2 / 4");
    press("إيقاف مؤقت");
    wait(9000); expect(at()).toBe("الخطوة 2 / 4");
    press("تشغيل تلقائي");
    wait(1200); wait(1200); wait(5000);
    expect(at()).toBe("الخطوة 4 / 4");
    press("تشغيل تلقائي");
    expect(at()).toBe("الخطوة 1 / 4");
    wait(1200); expect(at()).toBe("الخطوة 2 / 4");
  });
  it("keeps the speed chosen, and the learner's own step stops it", () => {
    render(ui(DFA, ["abab"]));
    fireEvent.change(screen.getByRole("combobox", { name: "السرعة" }), { target: { value: "2" } });
    press("تشغيل تلقائي");
    wait(500); expect(at()).toBe("الخطوة 2 / 6");
    press("الخطوة السابقة");
    wait(5000); expect(at()).toBe("الخطوة 1 / 6");
    press("الخطوة التالية");
    wait(5000); expect(at()).toBe("الخطوة 2 / 6");
    press("تشغيل تلقائي"); press("شغّل");
    wait(5000); expect(at()).toBe("الخطوة 1 / 6");
  });
  it("is not offered with reduced motion; the manual steps are", () => {
    render(ui(DFA, ["ab"], true));
    expect(screen.queryByRole("button", { name: "تشغيل تلقائي" })).toBeNull();
    press("الخطوة التالية"); expect(at()).toBe("الخطوة 2 / 4");
  });
});

describe("EDU-06 — what a run tells", () => {
  it("the record has the current step marked, and a row opens its step", () => {
    render(ui(DFA, ["ab"]));
    const rec = within(screen.getByRole("group", { name: "سجلّ التنفيذ", hidden: true }));
    fireEvent.click(rec.getByRole("button", { name: "اذهب إلى الخطوة 3", hidden: true }));
    expect(at()).toBe("الخطوة 3 / 4");
    expect(rec.getAllByRole("row", { hidden: true }).filter(r => r.getAttribute("aria-current") === "step").map(r => r.textContent)).toEqual(["3bq1ε"]);
    expect(document.querySelector(".learning-automaton-meaning")!.textContent).toContain("معنى q1: عدد a فردي");
  });
  it("an NFA's paths: how many, which one accepts, and why the others do not", () => {
    render(ui(NFA, ["ab", "ba"]));
    const paths = () => [...document.querySelectorAll(".learning-automaton-paths li")].map(l => l.textContent);
    expect(paths()).toEqual(["q0 —a→ q0 —b→ q1✓ مسار مقبول", "q0 —a→ q0 —b→ q0✗ انتهت الكلمة في حالة ليست حالة قبول"]);
    expect(document.body.textContent).toContain("لأنّ مسارًا واحدًا مقبولًا يكفي");
    fireEvent.click(screen.getByRole("button", { name: "ba" }));
    expect(paths()[1]).toBe("q0 —b→ q1✗ توقّف قبل نهاية الكلمة");
    expect(document.body.textContent).toContain("لا يوجد أي مسار مقبول");
  });
  it("a Turing machine that never stops is said so at the end only, with its reason; a long record is a window", () => {
    render(ui(TM, ["a"]));
    expect(document.body.textContent).not.toContain("لا تتوقّف أبدًا");
    press("النهاية");
    expect(document.body.textContent).toContain("لا تتوقّف أبدًا على هذه الكلمة: هي في q0 على الجزء الفارغ من الشريط، وتتحرّك يمينًا");
    expect(document.querySelectorAll(".is-history tbody tr")).toHaveLength(50);
    expect(document.querySelectorAll('.is-history tr[aria-current="step"]')).toHaveLength(1);
  });
  it("the shared player alone (the lab, an exam's tool bar) has none of it", () => {
    const c = readAutomatonConfig({ automaton: NFA, words: ["ab"] })!;
    render(<AutomatonPlayer machine={c.machine} scene={buildScene(c.machine, gridLayout(c.machine))} words={c.words} initialWord="ab" />);
    expect(screen.queryByRole("button", { name: "تشغيل تلقائي" })).toBeNull();
    expect(document.querySelector(".learning-automaton-record, .learning-automaton-paths")).toBeNull();
  });
});
