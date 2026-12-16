// @vitest-environment happy-dom
// P4 — the assignment type (owner decision 2026-12-16): the pure rules, the create request and the suggested settings of the
// composer (driven through the controller hook), and the student card's label.
import { describe, it, expect, vi, afterEach } from "vitest";
import { createRef } from "react";
import { render, renderHook, act, waitFor, cleanup, screen } from "@testing-library/react";
import { useAssignmentsController } from "./useAssignmentsController";
import { ASSIGNMENT_TYPE_OPTIONS, TYPE_FILTER_OPTIONS, assignmentTypeLabel, matchesTypeFilter, normalizeAssignmentType } from "./assignmentType";
import StudentAssignmentCard from "../student/StudentAssignmentCard";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("P4 assignment type — the rules", () => {
  it("four types with their Arabic labels; anything unknown is no type", () => {
    expect(ASSIGNMENT_TYPE_OPTIONS.map(o => [o.value, o.label])).toEqual([["homework", "واجب بيتي"], ["quiz", "اختبار قصير"], ["exam", "اختبار"], ["practice", "تدريب"]]);
    expect(TYPE_FILTER_OPTIONS.map(o => o.label)).toEqual(["كل الأنواع", "واجب بيتي", "اختبار قصير", "اختبار", "تدريب", "بلا نوع"]);
    expect(normalizeAssignmentType("project")).toBe("");
    expect(assignmentTypeLabel(undefined)).toBe("");
    expect(assignmentTypeLabel("quiz")).toBe("اختبار قصير");
  });
  it("the filter: every type, one type, or the untyped ones (an unknown stored value counts as untyped)", () => {
    const [hw, ex, none, odd] = [{ assignmentType: "homework" }, { assignmentType: "exam" }, {}, { assignmentType: "project" }];
    expect([hw, ex, none, odd].map(x => matchesTypeFilter(x, ""))).toEqual([true, true, true, true]);
    expect([hw, ex, none, odd].map(x => matchesTypeFilter(x, "exam"))).toEqual([false, true, false, false]);
    expect([hw, ex, none, odd].map(x => matchesTypeFilter(x, "none"))).toEqual([false, false, true, true]);
  });
});

const EXAM = { examId: "e1", title: "امتحان", questions: [{ examQuestionId: "q1", text: "س", marks: 1, presentationType: "open" }] };
const CLASSES = [{ classId: "c1", name: "الحادي عشر", grade: "11", active: true, status: "active" }];
function mount() {
  const calls: { url: string; method: string; body: Record<string, unknown> }[] = [];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input), method = (init?.method || "GET").toUpperCase(), body = init?.body ? JSON.parse(String(init.body)) : {};
    calls.push({ url, method, body });
    const json = url.startsWith("/api/saved-exams") ? { ok: true, exams: [] } : body.action === "create" ? { ok: true, assignment: { assignmentId: "a9", classId: "c1", className: "", title: body.title, instructions: "", status: "draft", openAt: "", dueAt: "", questionCount: 1, totalMarks: 1, maxAttempts: 1, assignmentType: body.assignmentType || "" } } : { ok: true, assignments: [] };
    return { ok: true, status: 200, headers: new Headers(), json: async () => json } as unknown as Response;
  }) as unknown as typeof fetch;
  const refs = { toolbarRef: createRef<HTMLDivElement>(), composerHeadingRef: createRef<HTMLHeadingElement>(), detailHeadingRef: createRef<HTMLHeadingElement>() };
  const hook = renderHook(() => useAssignmentsController({ token: "t", classes: CLASSES, currentExam: EXAM }, refs));
  const creates = () => calls.filter(c => c.method === "POST" && c.body.action === "create");
  return { hook, creates };
}

describe("P4 assignment type — the composer", () => {
  it("«اختبار» suggests one attempt and results after the due date, says so, and the create carries the type", async () => {
    const { hook, creates } = mount();
    await waitFor(() => expect(hook.result.current.composer.source.sourceExam).not.toBeNull());
    const f = () => hook.result.current.composer.fields;
    act(() => { f().setTitle("اختبار الوحدة"); f().setMaxAttempts(3); });
    expect(f().resultsRelease).toBe("immediate");
    act(() => { f().setAssignmentType("exam"); });
    expect(f().maxAttempts).toBe(1);
    expect(f().resultsRelease).toBe("afterDue");
    expect(f().typeNote).toContain("محاولة واحدة");
    act(() => { f().setMaxAttempts(2); });                                   // the teacher keeps the last word
    await act(async () => { hook.result.current.composer.create(); });
    await waitFor(() => expect(creates().length).toBe(1));
    expect(creates()[0].body).toMatchObject({ action: "create", assignmentType: "exam", maxAttempts: 2, resultsRelease: "afterDue" });
  });

  it("the other types suggest nothing; no type → no field in the request (the request is as before)", async () => {
    const { hook, creates } = mount();
    await waitFor(() => expect(hook.result.current.composer.source.sourceExam).not.toBeNull());
    const f = () => hook.result.current.composer.fields;
    act(() => { f().setTitle("واجب"); f().setMaxAttempts(3); f().setAssignmentType("exam"); });
    act(() => { f().setMaxAttempts(3); f().setAssignmentType("homework"); });
    expect(f().maxAttempts).toBe(3);
    expect(f().typeNote).toBe("");
    act(() => { f().setAssignmentType(""); });
    await act(async () => { hook.result.current.composer.create(); });
    await waitFor(() => expect(creates().length).toBe(1));
    expect("assignmentType" in creates()[0].body).toBe(false);
  });
});

describe("P4 assignment type — the student card", () => {
  const card = (extra: Record<string, unknown>) => ({ assignmentId: "a1", title: "واجب", instructions: "", openAt: "", dueAt: "", questionCount: 3, totalMarks: 10, availability: "open", attemptsUsed: 0, allowedAttempts: 1, attemptModelVersion: 2, attemptStatus: "none", ...extra });
  it("shows «النوع: …» when the assignment has a type, and nothing otherwise", () => {
    render(<StudentAssignmentCard item={card({ assignmentType: "quiz" }) as never} busy={false} onOpen={() => {}} now={Date.now()} />);
    expect(screen.getByTestId("card-type").textContent).toBe("النوع: اختبار قصير");
    cleanup();
    render(<StudentAssignmentCard item={card({}) as never} busy={false} onOpen={() => {}} now={Date.now()} />);
    expect(screen.queryByTestId("card-type")).toBeNull();
  });
});
