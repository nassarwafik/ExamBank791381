// @vitest-environment happy-dom
// Review fix 4 (#963, RF4-963-1) — the teacher review hands the review route's facts (type, stored version, grid flag) to the read-only
// text view, so each question tells truly whether the student saw the table written in its text. Fail-first on a483cd4c: every
// question below drew the table with no note. All data is synthetic.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";
import AssignmentReview from "./AssignmentReview";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const TEXT = "اقرأ الجدول\n| جهاز | منفذ |\n| R77 | G0/1 |";
const HIDDEN = "لا يرى الطالب هذا الجدول: نوع هذا السؤال لا يعرض الجدول المكتوب في نصه";
const attempt = { attemptNumber: 1, submittedAt: "2026-10-13T10:00:00.000Z", score: 0, totalMarks: 8, percentage: 0, manualReviewMarks: 0, finalized: false, gradingStatus: "pendingReview", startedAt: "", endedAt: "", endReason: "submitted", teacherFeedback: "" };
const q = (id: string, n: number, over: Record<string, unknown>) => ({ questionId: id, questionNumber: n, text: TEXT, marks: 2, type: "shortAnswer", studentAnswer: null, expectedAnswer: null, autoGrade: { questionId: id, score: 0, maxMarks: 2, countedMaxMarks: 2, correct: false, manualReview: false }, manualScore: null, teacherComment: "", ...over });

describe("RF4-963-1 — the teacher review says whether the student saw each text table", () => {
  it("cliFill, a structured tableFill and an unsupported version carry the note; a plain tableFill and a short answer do not", async () => {
    const questions = [
      q("sa", 1, {}),
      q("cf", 2, { type: "cliFill" }),
      q("tg", 3, { type: "tableFill", structuredTable: true }),
      q("tp", 4, { type: "tableFill" }),
      q("uv", 5, { type: "shortAnswer", questionTypeVersion: 9 }),
    ];
    globalThis.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const ok = String(input).includes("/api/assignment-review") && ((init && init.method) || "GET") === "GET";
      return Promise.resolve({ status: ok ? 200 : 404, ok, json: async () => ok ? { ok: true, assignment: { assignmentId: "a1", title: "واجب", totalMarks: 10 }, student: { studentId: "s1", studentName: "طالب", studentCode: "S1" }, attempt, attempts: [attempt], questions } : { ok: false } } as Response);
    }) as unknown as typeof fetch;
    render(<AssignmentReview token="t" assignmentId="a1" studentId="s1" initialAttempt={1} onClose={() => {}} onSaved={() => {}} />);
    await screen.findAllByText("R77");
    const noteOf = (i: number) => {
      const text = [...document.querySelectorAll(".review-qtext")][i];
      expect(text?.textContent).toContain("R77");
      return [...(text?.querySelectorAll('[role="note"] strong') || [])].map(s => s.textContent);
    };
    expect(document.querySelectorAll(".review-qtext")).toHaveLength(5);
    expect(noteOf(0)).toEqual([]);
    expect(noteOf(1)).toEqual([HIDDEN]);
    expect(noteOf(2)).toEqual([HIDDEN]);
    expect(noteOf(3)).toEqual([]);
    expect(noteOf(4)).toEqual([HIDDEN]);
  });
});
