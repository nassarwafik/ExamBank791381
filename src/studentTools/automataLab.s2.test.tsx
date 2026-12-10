// @vitest-environment happy-dom
// AUTO-S2 (docs/enterprise-automata-lab-a4.md §28) — in the studio a word runs step by step ON the drawing being edited:
//   • pure: `playOf` — the run of a word at a step (clamped), null for a word that is not the machine's;
//   • one drawing: no tabs, no second player; the run's controls appear with a run, the state(s) and the arrow used are lit on the
//     editor's own drawing, the verdict in words at the end; «إنهاء التشغيل» gives the drawing back to the chosen state;
//   • a word that is not the machine's is refused where it is typed; an EDIT of the machine ends the run (a result belongs to the
//     machine it ran on), moving a state does not;
//   • the stack beside the drawing (push-down), the tape with the controls (Turing);
//   • «حفظ صورة» saves a clean copy (no link handles); the stacked layout and its player are untouched.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import AutomataLabTool from "./AutomataLabTool";
import { playOf } from "./AutomataLabRun";
import { checkDraft } from "./automataLab";
import { LAB_EXAMPLES } from "./automataLabExamples";
import { resetLabStudioPrefsForTests } from "./automataLabStudioPrefs";

beforeEach(() => resetLabStudioPrefsForTests());
afterEach(() => { cleanup(); vi.unstubAllGlobals(); resetLabStudioPrefsForTests(); });
const pointer = (fine: boolean) => vi.stubGlobal("matchMedia", vi.fn((q: string) => ({ matches: fine && q === "(pointer: fine)", media: q, addEventListener() {}, removeEventListener() {} })));
const ALL = { id: "automataLab" as const, kinds: ["DFA" as const, "NFA" as const, "PDA" as const, "TM" as const] };
const studio = (kind?: string) => {
  pointer(true); render(<AutomataLabTool config={ALL} full />);
  if (kind) fireEvent.change(screen.getByLabelText("نوع الآلة"), { target: { value: kind } });
  fireEvent.click(screen.getByRole("button", { name: /^افتح مثالًا/ }));
};
const canvas = () => screen.getByTestId("alab-canvas");
const lit = () => [...canvas().querySelectorAll(".learning-automaton-state.is-active")].map(g => g.textContent);
const usedArrows = () => canvas().querySelectorAll(".learning-automaton-arrow.is-used").length;
const runWord = (w: string) => { fireEvent.change(screen.getByLabelText("جرّب كلمة"), { target: { value: w } }); fireEvent.click(screen.getByRole("button", { name: /شغّل خطوة خطوة/ })); };
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const counter = () => screen.getByTestId("alab-run-now").querySelector(".learning-automaton-counter")!.textContent;

describe("S2 — the run of a word at a step (pure)", () => {
  const dfa = checkDraft(LAB_EXAMPLES.DFA.draft).machine!;
  it("the step asked for, kept inside the run; the last step knows it is the last", () => {
    const first = playOf(dfa, { word: "aa", at: 0 })!, far = playOf(dfa, { word: "aa", at: 99 })!, before = playOf(dfa, { word: "aa", at: -3 })!;
    expect([first.total, first.at, first.last, first.symbols]).toEqual([4, 0, false, ["a", "a"]]);   // the start, a step per symbol, the end
    expect([far.at, far.last, far.result.verdict, before.at]).toEqual([3, true, "accept", 0]);
    expect(playOf(dfa, { word: "", at: 0 })!.total).toBe(2);
  });
  it("a word with a symbol outside the alphabet is not a run", () => {
    expect(playOf(dfa, { word: "ac", at: 0 })).toBeNull();
  });
});

describe("S2 — the run on the drawing being edited", () => {
  it("one drawing: no tabs and no second player; the word's field is above the drawing, the steps' controls come with a run", () => {
    studio();
    expect(screen.queryByRole("tab", { name: "التشغيل خطوة خطوة" })).toBeNull();
    expect(screen.queryByRole("tab", { name: "الرسم والتعديل" })).toBeNull();
    expect(screen.getAllByTestId("alab-canvas").length).toBe(1);
    expect(screen.getByLabelText("جرّب كلمة")).toBeTruthy();
    expect(screen.queryByTestId("alab-run-now")).toBeNull();
    expect(screen.queryByRole("button", { name: "الخطوة التالية" })).toBeNull();
    expect(lit()).toEqual(["q0"]);                                     // the chosen state, as the editor shows it
  });
  it("«aa» on the even-a example: each step lights its state and the arrow used on the editor's drawing; the verdict at the end", () => {
    studio(); runWord("aa");
    expect([counter(), lit(), usedArrows()]).toEqual(["الخطوة 1 / 4", ["q0"], 0]);
    press("الخطوة التالية");
    expect([counter(), lit(), usedArrows()]).toEqual(["الخطوة 2 / 4", ["q1"], 1]);
    expect(screen.queryByText(/الكلمة مقبولة/)).toBeNull();
    press("النهاية");
    expect([counter(), lit(), usedArrows()]).toEqual(["الخطوة 4 / 4", ["q0"], 0]);
    expect(screen.getByText("✓ الكلمة مقبولة")).toBeTruthy();
    press("البداية");
    expect(counter()).toBe("الخطوة 1 / 4");
    runWord("a");
    press("النهاية");
    expect(screen.getByText("✗ الكلمة مرفوضة")).toBeTruthy();
    expect(canvas().querySelectorAll("circle[data-handle=link]").length).toBe(4);   // still an editor: the chosen state's handles
  });
  it("the alphabet's keys write the word; the empty word runs (ε)", () => {
    studio();
    press("أضف a"); press("أضف b"); press("أضف a"); press("احذف آخر رمز");
    expect((screen.getByLabelText("جرّب كلمة") as HTMLInputElement).value).toBe("ab");
    fireEvent.change(screen.getByLabelText("جرّب كلمة"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: /شغّل خطوة خطوة/ }));
    expect(counter()).toBe("الخطوة 1 / 2");
    press("الخطوة التالية");
    expect(screen.getByText("✓ الكلمة مقبولة")).toBeTruthy();
  });
  it("a word that is not the machine's is refused where it is typed: no run", () => {
    studio(); runWord("abc");
    expect(screen.getByRole("alert").textContent).toBe("الرمز c ليس من الأبجدية {a, b}.");
    expect(screen.queryByTestId("alab-run-now")).toBeNull();
    runWord("a".repeat(41));
    expect(screen.getByRole("alert").textContent).toMatch(/^الكلمة طويلة: 40 رمزًا/);
    expect(screen.queryByTestId("alab-run-now")).toBeNull();
  });
  it("an edit of the machine ends the run; moving a state does not; «إنهاء التشغيل» ends it too", () => {
    studio(); runWord("aa"); press("الخطوة التالية");
    press("يمينًا");                                                   // the chosen state one cell over: the drawing's layout only
    expect([counter(), lit()]).toEqual(["الخطوة 2 / 4", ["q1"]]);
    fireEvent.change(screen.getByLabelText("من q1 بالرمز a إلى"), { target: { value: "q1" } });   // the machine changed
    expect(screen.queryByTestId("alab-run-now")).toBeNull();
    expect(lit()).toEqual(["q0"]);
    expect((screen.getByLabelText("جرّب كلمة") as HTMLInputElement).value).toBe("aa");     // the word typed is kept for the next run
    runWord("aa"); press("الخطوة التالية");
    expect(lit()).toEqual(["q1"]);
    fireEvent.click(screen.getByTestId("alab-run-end"));
    expect([screen.queryByTestId("alab-run-now"), lit()]).toEqual([null, ["q0"]]);
  });
  it("a push-down automaton: the stack beside the drawing, from its top", () => {
    studio("PDA"); runWord("ab");
    const row = canvas().closest(".alab-stage-row")!;
    expect(row.querySelector(".learning-automaton-stack")).not.toBeNull();
    press("الخطوة التالية");
    expect(within(row as HTMLElement).getByRole("region", { name: /^المكدّس من القمة: S/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "إضافة حالة" }));   // the machine changed: its run's stack goes with the run
    expect(row.querySelector(".learning-automaton-stack")).toBeNull();
    runWord("ab");
    expect(row.querySelector(".learning-automaton-stack")).not.toBeNull();
    fireEvent.click(screen.getByTestId("alab-run-end"));
    expect(row.querySelector(".learning-automaton-stack")).toBeNull();
  });
  it("the studio is marked while a word runs (its styles give the steps the how-to line's room)", () => {
    studio();
    const root = screen.getByTestId("tool-automataLab");
    expect(root.classList.contains("is-running")).toBe(false);
    runWord("aa");
    expect(root.classList.contains("is-running")).toBe(true);
    fireEvent.click(screen.getByTestId("alab-run-end"));
    expect(root.classList.contains("is-running")).toBe(false);
  });
  it("a Turing machine: the tape with the steps' controls", () => {
    studio("TM"); runWord("aa");
    expect(within(screen.getByTestId("alab-run-now")).getByRole("region", { name: /^الشريط: / })).toBeTruthy();
    expect(screen.getByTestId("alab-run-now").querySelector(".learning-automaton-word")).toBeNull();
  });
  it("«حفظ صورة» saves a clean copy of the drawing: no link handles in it, the run's step on it", () => {
    studio();
    const save = screen.getByTestId("save-drawing").closest(".lab-drawing")!;
    const copy = save.querySelector("svg")!;
    expect(copy.closest("[aria-hidden=true]")).not.toBeNull();
    expect([copy.querySelectorAll("[data-handle]").length, copy.querySelectorAll(".learning-automaton-state.is-active").length]).toEqual([0, 0]);
    runWord("aa"); press("الخطوة التالية");
    expect([...save.querySelectorAll(".learning-automaton-state.is-active")].map(g => g.textContent)).toEqual(["q1"]);
  });
});

describe("S2 — elsewhere nothing changed", () => {
  it("the stacked layout: the book's player runs the word under the drawing, the editor's drawing shows the chosen state only", () => {
    pointer(true); render(<AutomataLabTool config={ALL} />);
    fireEvent.click(screen.getByRole("button", { name: /^افتح مثالًا/ }));
    expect(screen.queryByTestId("alab-run")).toBeNull();
    expect(screen.getByRole("heading", { name: "٥. الرسم والتشغيل خطوة خطوة" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "الخطوة التالية", hidden: true }).closest("div")!.parentElement!.querySelector("button.learning-automaton-btn.is-primary")!);
    expect(lit()).toEqual(["q0"]);
  });
  it("a teacher's «runOnly» level: the run is there (running is what the level is for)", () => {
    pointer(true); render(<AutomataLabTool config={{ ...ALL, level: "runOnly" }} full />);
    expect(screen.getByLabelText("جرّب كلمة")).toBeTruthy();
  });
});
