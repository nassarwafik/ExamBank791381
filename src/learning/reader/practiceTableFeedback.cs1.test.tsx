// @vitest-environment happy-dom
// CS1 — a trace table to fill says why: hints beside a wrong cell, the explanation once the table is all right. Both stay on the server until then.
import { describe, it, expect, afterEach } from "vitest";
import { createRequire } from "node:module";
import { render, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import PracticeTableView from "./PracticeTableView";
import { checkActivityOf, servedBlock } from "../study/checkIndex";
import { validateLearningCourseContent } from "../content/validation";
import { cloneCourse } from "../content/content.fixtures";
import type { PracticeTableBlock } from "../content/types";
import type { StudyHost } from "../study/types";

afterEach(cleanup);
const { checkResponse } = createRequire(import.meta.url)("../../../api/src/lib/learning-check.js") as { checkResponse: (a: unknown, r: unknown) => { correct: boolean; feedback: { hints?: string[]; explanation?: string }; cells: Record<string, boolean> } };
const table: PracticeTableBlock = {
  id: "t1", type: "practice-table", origin: "teacher-enrichment", studyEligible: false, headers: ["i", "sum"], rows: [["1", { kind: "select", options: ["1", "2"], key: "1" }]],
  feedback: { hints: ["التلميح الأوّل", "التلميح الثاني"], explanation: "الشرح السرّيّ" },
};
describe("CS1 — the feedback of a trace table", () => {
  it("the served block holds no hint, no explanation and no key; the server's index holds them", () => {
    const served = JSON.stringify(servedBlock(table));
    for (const secret of ["التلميح", "الشرح", "feedback", "key"]) expect(served).not.toContain(secret);
    expect(checkActivityOf(table)!.feedback).toEqual({ hints: table.feedback!.hints, explanation: "الشرح السرّيّ" });
  });
  it("a wrong answer earns the hints only, a right one the explanation only", () => {
    const activity = checkActivityOf(table), say = (v: string) => checkResponse(activity, { kind: "practice-table", choices: { "0:1": v } });
    expect(say("2").feedback).toEqual({ hints: table.feedback!.hints });
    expect(say("1").feedback).toEqual({ explanation: "الشرح السرّيّ" });
  });
  it("the learner reads the hints, then the explanation", async () => {
    const activity = checkActivityOf(table);
    const host = { report: async (_p: string, _b: string, r: unknown) => ({ ok: true, ...checkResponse(activity, r) }) } as unknown as StudyHost;
    render(<PracticeTableView block={servedBlock(table) as PracticeTableBlock} pageId="p" study={host} />);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "2" } });
    await waitFor(() => expect(screen.getByText("التلميح الأوّل")).toBeTruthy());
    expect(screen.queryByText("الشرح السرّيّ")).toBeNull();
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "1" } });
    await waitFor(() => expect(screen.getByText("الشرح السرّيّ")).toBeTruthy());
    expect(screen.queryByText("التلميح الأوّل")).toBeNull();
  });
  it("feedback that is not text is refused", () => {
    const codes = (feedback: unknown) => {
      const course = cloneCourse();
      course.modules[0].lessons[0].pages[0].blocks = [{ ...table, feedback } as PracticeTableBlock];
      return validateLearningCourseContent(course).map(x => x.code);
    };
    expect(codes({ hints: [""] })).toContain("invalid-practice-table");
    expect(codes(table.feedback)).not.toContain("invalid-practice-table");
  });
});
