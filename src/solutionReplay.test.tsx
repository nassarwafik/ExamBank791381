// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, within, fireEvent } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { solutionReplayIssues, projectSolutionReplay, practiceFingerprint, practiceSameAsSolution, SOLUTION_REPLAY_MAX_BYTES } from "./solutionReplay";
import { validateStructuredExam } from "./examQuality";
import SolutionReplayList from "./SolutionReplayList";
import type { StructuredExam } from "./examTypes";

// Phase SIM-2 (docs/enterprise-learn-then-solve-simulations-sim.md §4) — the private moving solution: shape, strict reading,
// projection, the «practice is not the solution» fingerprint, finalization and the student list.
afterEach(cleanup);
const FX = JSON.parse(readFileSync("api/tests/fixtures/solution-replay-sim2.json", "utf8")) as { code: string; practice: Record<string, unknown>; solution: Record<string, unknown> };
const SOL = FX.solution, PRACTICE = FX.practice;
const codes = (xs: { code: string }[]) => xs.map(x => x.code);

describe("SIM-2 — the stored moving solution", () => {
  it("R1 — a recorded approved replay is valid; anything else names its reason", () => {
    expect(solutionReplayIssues(SOL)).toEqual([]);
    expect(codes(solutionReplayIssues(null))).toEqual(["SOLUTION_REPLAY_INVALID"]);
    expect(codes(solutionReplayIssues([SOL]))).toEqual(["SOLUTION_REPLAY_INVALID"]);
    expect(codes(solutionReplayIssues({ ...SOL, answer: "x" }))).toContain("SOLUTION_REPLAY_INVALID");
    expect(codes(solutionReplayIssues({ ...SOL, id: "x", placement: "before" }))).toContain("SOLUTION_REPLAY_INVALID");
    expect(codes(solutionReplayIssues({ ...SOL, title: 5 }))).toContain("SOLUTION_REPLAY_INVALID");
    expect(codes(solutionReplayIssues({ ...SOL, description: "x".repeat(301) }))).toContain("SOLUTION_REPLAY_INVALID");
    // only a "replay" identity with a strict pure reader: an explainer, a sandbox, a flow without a pure reader, a solution window,
    // an unknown key or version are refused
    for (const bad of [
      { kind: "interactive-diagram", key: "osi-layers", version: 1, config: {} },
      { kind: "simulation", key: "automaton-trace", version: 1, config: {} },
      { kind: "simulation", key: "message-delivery", version: 1, config: {} },
      { kind: "guided", key: "ds-solution", version: 1, config: {} },
      { ...SOL, version: 2 }, { ...SOL, key: "ds-lab" }, { ...SOL, kind: "interactive-diagram" }
    ]) expect(codes(solutionReplayIssues(bad)), JSON.stringify(bad).slice(0, 60)).toContain("SOLUTION_REPLAY_NOT_ALLOWED");
    expect(codes(solutionReplayIssues({ ...SOL, config: { ...(SOL.config as object), steps: [] } }))).toEqual(["SOLUTION_REPLAY_UNREADABLE"]);
    expect(codes(solutionReplayIssues({ ...SOL, config: "x" }))).toEqual(["SOLUTION_REPLAY_UNREADABLE"]);
    const big = { ...SOL, description: "و", config: { ...(SOL.config as object), given: "x".repeat(SOLUTION_REPLAY_MAX_BYTES) } };
    expect(codes(solutionReplayIssues(big))).toEqual(["SOLUTION_REPLAY_TOO_LARGE"]);
  });

  it("R2 — the projection is exact (a fresh copy, a review placement, a default title) or nothing", () => {
    const p = projectSolutionReplay(SOL, "a1a")!;
    expect(Object.keys(p).sort()).toEqual(["config", "description", "id", "key", "kind", "placement", "title", "version"]);
    expect(p).toMatchObject({ id: "solution-a1a", kind: "simulation", key: "ds-trace", version: 1, placement: "after", title: SOL.title });
    expect(p.config).toEqual(SOL.config);
    expect(p.config).not.toBe(SOL.config);
    expect(projectSolutionReplay({ ...SOL, title: undefined, description: undefined }, "q")!.title).toBe("شاهد الحل يتحرك");
    expect(projectSolutionReplay({ ...SOL, title: "  " }, "q")!.title).toBe("شاهد الحل يتحرك");
    for (const bad of [null, { ...SOL, extra: 1 }, { ...SOL, version: 2 }, { ...SOL, config: {} }]) expect(projectSolutionReplay(bad, "q")).toBeNull();
  });

  it("R3 — the fingerprint: the same program from the same first state is the same run; other data is another run", () => {
    expect(practiceFingerprint(SOL)).toBeTypeOf("string");
    expect(practiceFingerprint(PRACTICE)).toBeTypeOf("string");
    expect(practiceFingerprint(PRACTICE)).not.toBe(practiceFingerprint(SOL));             // same code (Crush), other stack
    expect(practiceSameAsSolution(PRACTICE, SOL)).toBe(false);
    expect(practiceSameAsSolution({ ...SOL, title: "تدرّب أولًا", description: "x" }, SOL)).toBe(true);   // texts do not hide it
    expect(practiceSameAsSolution({ ...SOL, id: "a", placement: "before" }, SOL)).toBe(true);
    // a different program from the same structure is not the same run
    const other = JSON.parse(JSON.stringify(SOL)); other.config.code = other.config.code.replace("count++", "count += 1");
    expect(practiceSameAsSolution(other, SOL)).toBe(false);
    for (const none of [undefined, null, { kind: "interactive-diagram", key: "osi-layers", version: 1, config: {} }, { ...SOL, config: {} }]) {
      expect(practiceFingerprint(none)).toBeUndefined();
      expect(practiceSameAsSolution(none, SOL)).toBe(false);
    }
    const fig = { kind: "interactive-diagram", key: "ds-figure", version: 1, config: { panels: [{ kind: "stack", items: ["1", "2"] }] } };
    expect(practiceSameAsSolution(fig, JSON.parse(JSON.stringify(fig)))).toBe(true);
    expect(practiceSameAsSolution(fig, { ...fig, config: { panels: [{ kind: "stack", items: ["2", "1"] }] } })).toBe(false);
  });
});

describe("SIM-2 — finalization", () => {
  const exam = (q: Record<string, unknown>) => ({ examId: "e", title: "t", sections: [{ id: "s1", title: "ق", questions: [{ examQuestionId: "q1", presentationType: "shortAnswer", text: "س", marks: 1, answer: { correct: "1" }, ...q }] }] }) as unknown as StructuredExam;
  const run = (q: Record<string, unknown>) => validateStructuredExam(exam(q));
  const of = (q: Record<string, unknown>, code: string) => run(q).filter(i => i.code === code);

  it("R4 — a moving solution that cannot be delivered BLOCKS; a valid one is accepted silently", () => {
    expect(run({ solutionReplay: SOL }).filter(i => i.code.startsWith("SOLUTION_REPLAY") || i.code.startsWith("PRACTICE"))).toEqual([]);
    for (const [bad, code] of [[{ ...SOL, version: 2 }, "SOLUTION_REPLAY_NOT_ALLOWED"], [{ ...SOL, config: {} }, "SOLUTION_REPLAY_UNREADABLE"], ["x", "SOLUTION_REPLAY_INVALID"]] as const) {
      const issues = of({ solutionReplay: bad }, code);
      expect(issues, code).toHaveLength(1);
      expect(issues[0].severity).toBe("error");
    }
  });

  it("R5 — PRACTICE_SAME_AS_SOLUTION blocks; practice on other data passes; a replay practice without a solution is a reminder only", () => {
    const same = of({ activity: { id: "p", ...SOL, title: "تدرّب أولًا", placement: "before" }, solutionReplay: SOL }, "PRACTICE_SAME_AS_SOLUTION");
    expect(same).toHaveLength(1);
    expect(same[0].severity).toBe("error");
    expect(of({ activity: { id: "p", ...PRACTICE, placement: "before" }, solutionReplay: SOL }, "PRACTICE_SAME_AS_SOLUTION")).toEqual([]);
    expect(of({ activity: { id: "p", ...PRACTICE, placement: "before" }, solutionReplay: SOL }, "PRACTICE_DATA_UNCHECKED")).toEqual([]);
    const reminder = of({ activity: { id: "p", ...PRACTICE, placement: "before" } }, "PRACTICE_DATA_UNCHECKED");
    expect(reminder).toHaveLength(1);
    expect(reminder[0].severity).toBe("warning");
    // an explainer or a sandbox is not a replay practice: no reminder
    expect(of({ activity: { id: "p", kind: "interactive-diagram", key: "osi-layers", version: 1, title: "t" } }, "PRACTICE_DATA_UNCHECKED")).toEqual([]);
    expect(of({ activity: { id: "p", kind: "simulation", key: "automaton-trace", version: 1, title: "t" } }, "PRACTICE_DATA_UNCHECKED")).toEqual([]);
  });
});

describe("SIM-2 — the student list «شاهد الحل يتحرك»", () => {
  it("R6 — draws each delivered replay with its question number; nothing when there is none", async () => {
    const replay = projectSolutionReplay(SOL, "a1a");
    const { container } = render(<SolutionReplayList items={[{ questionId: "a1a", displayNumber: 1, replay }]} />);
    expect(within(container).getByRole("heading", { name: "شاهد الحل يتحرك" })).toBeTruthy();
    expect(within(container).getByText("السؤال 1")).toBeTruthy();
    expect(await within(container).findByText("الخطوة التالية", {}, { timeout: 15000 })).toBeTruthy();
    cleanup();
    for (const empty of [undefined, [], [{ questionId: "x", replay: null }]]) {
      const r = render(<SolutionReplayList items={empty as never} />);
      expect(r.container.innerHTML).toBe("");
      r.unmount();
    }
  }, 30000);
});

describe("SIM-2 — the teacher's switch «إظهار الحل المتحرك»", () => {
  it("R7 — offered only when the assignment has moving solutions; it calls the handler with the new value", async () => {
    const { default: AssignmentOverview } = await import("./assignments/AssignmentOverview");
    const item = { assignmentId: "a1", classId: "c", className: "ص", title: "و", instructions: "", status: "published", openAt: "", dueAt: "2026-01-01T00:00:00.000Z", questionCount: 3, totalMarks: 10, maxAttempts: 1, resultsRelease: "immediate", solutionReplayCount: 2, showSolutionReplays: false } as never;
    const on = vi.fn();
    const props = { results: [], fmt: (v: string) => v, onEditDetails: vi.fn(), onEditTiming: vi.fn(), onEditAttempts: vi.fn(), onResultsRelease: vi.fn(), onSolutionReplays: on, now: 0 };
    const r = render(<AssignmentOverview item={item} {...props} />);
    const box = within(r.container).getByRole("checkbox", { name: /إظهار الحل المتحرك/ }) as HTMLInputElement;
    expect(box.checked).toBe(false);
    fireEvent.click(box);
    expect(on).toHaveBeenCalledWith(item, true);
    r.unmount();
    const none = render(<AssignmentOverview item={{ ...(item as object), solutionReplayCount: 0 } as never} {...props} />);
    expect(within(none.container).queryByRole("checkbox", { name: /إظهار الحل المتحرك/ })).toBeNull();
  });
});
