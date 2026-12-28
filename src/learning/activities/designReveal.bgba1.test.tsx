// @vitest-environment happy-dom
// BGB-A1 (docs/enterprise-bagrut-exam-book-899271b.md) — «صمّم الآلة» in REVEAL mode, in the learner's view:
//   • before any check nothing of the answer is on the page (the served block holds the task only — the reveal flag stays on it);
//   • a wrong machine: the separating word as before, then the solution and «الآلة الصحيحة», drawn and listed arrow by arrow;
//   • a right machine: «آلتك صحيحة» with the suggested machine beside it; a right machine after a reveal says it earns nothing;
//   • the same for a push-down automaton (its arrows in the book's notation); a reveal the book's reader refuses is not drawn;
//   • an edit clears the verdict and the machine with it; without the flag (the course 899271) the verdict is exactly as before.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";
import AutomatonDesignActivity from "./AutomatonDesignActivity";
import MachineDesignActivity from "./MachineDesignActivity";
import type { ActivityCheck, ActivityCheckResult } from "./engine";
import type { SimulationBlock } from "../content/types";
import { checkActivityOf, servedBlock } from "../study/checkIndex";

beforeEach(() => { vi.stubGlobal("matchMedia", vi.fn((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }))); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const TASK = { intro: "صمّم أوتومات حتميًا للكلمات التي تنتهي بـ 1.", machine: "DFA", alphabet: ["0", "1"], maxStates: 3 };
const REF = { states: ["q0", "q1"], start: "q0", accept: ["q1"], transitions: [["q0", "0", "q0"], ["q0", "1", "q1"], ["q1", "0", "q0"], ["q1", "1", "q1"]] };
const FA_BLOCK: SimulationBlock = {
  id: "d1", type: "simulation", origin: "teacher-enrichment", simulationType: "automaton-design", version: 1, title: "ابنِ الآلة", reveal: true,
  capabilities: { fullscreen: true, reset: true, interactive: true }, config: { task: TASK, reference: REF, feedback: { explanation: "نتذكّر الرمز الأخير: q1 بعد 1." } },
};
const REVEAL = { kind: "automaton-design", machine: { kind: "DFA", alphabet: ["0", "1"], ...REF } };
const props = (block: SimulationBlock, check?: ActivityCheck) => ({ block, courseId: "899271b", reducedMotion: true, fullscreen: false, commands: { reset: 0, replay: 0 }, emit: () => {}, check });
const checkWith = (r: ActivityCheckResult) => vi.fn<ActivityCheck>(async () => r);

describe("BGB-A1 — the right machine after a check", () => {
  it("the check index entry carries the reveal flag only when the block does", () => {
    expect(checkActivityOf(FA_BLOCK)).toMatchObject({ reveal: true, key: { kind: "automaton-design", reference: REF } });
    expect(checkActivityOf({ ...FA_BLOCK, reveal: undefined })?.reveal).toBeUndefined();
  });

  it("the served block keeps the task and the reveal flag only — nothing of the answer before a check", () => {
    const served = servedBlock(FA_BLOCK) as SimulationBlock;
    expect(served.reveal).toBe(true);
    expect(served.config).toEqual({ task: TASK });
    render(<AutomatonDesignActivity {...props(served, checkWith({ correct: false }))} />);
    expect(screen.queryByTestId("revealed-machine")).toBeNull();
    expect(screen.queryByText(/q1 بعد 1/)).toBeNull();
  });

  it("wrong: the separating word, then the solution and «الآلة الصحيحة» drawn and listed", async () => {
    const check = checkWith({ correct: false, counterexample: { word: "1", shouldAccept: true }, feedback: { explanation: "نتذكّر الرمز الأخير: q1 بعد 1." }, reveal: REVEAL });
    const { container } = render(<AutomatonDesignActivity {...props(servedBlock(FA_BLOCK) as SimulationBlock, check)} />);
    fireEvent.click(screen.getByRole("button", { name: "تحقّق من الآلة" }));
    const shown = await screen.findByTestId("revealed-machine");
    expect(container.textContent).toContain("يجب أن تُقبل");
    expect(screen.getByText("نتذكّر الرمز الأخير: q1 بعد 1.")).toBeTruthy();
    expect(shown.textContent).toContain("الآلة الصحيحة");
    expect(shown.querySelectorAll(".learning-automaton-state")).toHaveLength(2);
    expect(shown.querySelectorAll(".learning-automaton-state.is-accept")).toHaveLength(1);
    const rows = screen.getByRole("list", { name: "أسهم الآلة الصحيحة" });
    expect(rows.querySelectorAll("li")).toHaveLength(4);   // q0→q0, q0→q1, q1→q0, q1→q1
    expect(rows.textContent).toContain("q0 → q1");
    // an edit clears the verdict, and the machine with it
    fireEvent.click(screen.getByRole("button", { name: /إضافة حالة/ }));
    expect(screen.queryByTestId("revealed-machine")).toBeNull();
  });

  it("right: «آلتك صحيحة» with the suggested machine; after a reveal, the right machine earns nothing", async () => {
    const check = checkWith({ correct: true, revealedBefore: true, feedback: { explanation: "شرح" }, reveal: REVEAL });
    render(<AutomatonDesignActivity {...props(servedBlock(FA_BLOCK) as SimulationBlock, check)} />);
    fireEvent.click(screen.getByRole("button", { name: "تحقّق من الآلة" }));
    const shown = await screen.findByTestId("revealed-machine");
    expect(shown.textContent).toContain("آلتك صحيحة حتى لو كانت مختلفة عنها");
    expect(screen.getByText(/لا تُحسب له نقاط قوة/)).toBeTruthy();
  });

  it("a push-down automaton: the arrows in the book's notation; a reveal the reader refuses is not drawn", async () => {
    const pda = { states: ["q0", "q1", "q2"], start: "q0", accept: ["q0", "q2"], transitions: [
      { from: "q0", read: "a", top: "⏊", op: "push", write: "S", to: "q1" }, { from: "q1", read: "b", top: "S", op: "pop", write: "S", to: "q2" }] };
    const block: SimulationBlock = { id: "m1", type: "simulation", origin: "teacher-enrichment", simulationType: "machine-design", version: 1, title: "ابنِ الآلة",
      capabilities: { interactive: true }, config: { task: { intro: "ab", machine: "PDA", alphabet: ["a", "b"], maxStates: 4 } } };
    const reveal = { kind: "machine-design", machine: { kind: "PDA", alphabet: ["a", "b"], bottom: "⏊", ...pda } };
    const check = checkWith({ correct: false, counterexample: { word: "ab", shouldAccept: true }, feedback: { explanation: "ندفع S ثم نسحبه." }, reveal });
    render(<MachineDesignActivity {...props(block, check)} />);
    fireEvent.click(screen.getByRole("button", { name: "تحقّق من الآلة" }));
    const rows = await screen.findByRole("list", { name: "أسهم الآلة الصحيحة" });
    expect(rows.textContent).toContain("ادفع a,⏊/S");
    expect(rows.textContent).toContain("اسحب b,S/S");
    // the symbols stay left-to-right in their own isolate, after the Arabic word (a trailing «/» is never moved)
    const iso = [...rows.querySelectorAll("bdi")].map(b => [b.getAttribute("dir"), b.textContent]);
    expect(iso).toEqual([["ltr", "a,⏊/S"], ["ltr", "b,S/S"]]);
    // and each accepting state in its own left-to-right isolate (the Arabic comma between them stays in the right-to-left line)
    const help = rows.parentElement!.querySelector(".learning-autodesign-help")!;
    expect([...help.querySelectorAll("bdi")].map(b => b.textContent)).toEqual(["q0", "q2"]);
    expect(help.textContent).toContain("q0، q2");
    cleanup();
    // a right push-down machine passed a bounded check, never a proof: no «آلتك صحيحة»
    const right = checkWith({ correct: true, feedback: { explanation: "ندفع S ثم نسحبه." }, reveal });
    render(<MachineDesignActivity {...props(block, right)} />);
    fireEvent.click(screen.getByRole("button", { name: "تحقّق من الآلة" }));
    const head = await screen.findByTestId("revealed-machine");
    expect(head.textContent).toContain("آلتك اجتازت الفحص على الكلمات المجرَّبة");
    expect(head.textContent).not.toContain("آلتك صحيحة");
    cleanup();
    const broken = checkWith({ correct: false, feedback: { explanation: "x" }, reveal: { kind: "machine-design", machine: { kind: "PDA", states: "q0" } } });
    render(<MachineDesignActivity {...props(block, broken)} />);
    fireEvent.click(screen.getByRole("button", { name: "تحقّق من الآلة" }));
    await waitFor(() => expect(broken).toHaveBeenCalled());
    await screen.findByTestId("machine-design-verdict");
    expect(screen.queryByTestId("revealed-machine")).toBeNull();
  });

  it("without the flag the verdict is exactly as before: no solution, no machine", async () => {
    const check = checkWith({ correct: false, counterexample: { word: "1", shouldAccept: true }, feedback: { hints: ["تلميح"] } });
    render(<AutomatonDesignActivity {...props(servedBlock({ ...FA_BLOCK, reveal: undefined }) as SimulationBlock, check)} />);
    fireEvent.click(screen.getByRole("button", { name: "تحقّق من الآلة" }));
    await screen.findByText("تلميح");
    expect(screen.queryByTestId("revealed-machine")).toBeNull();
  });
});
