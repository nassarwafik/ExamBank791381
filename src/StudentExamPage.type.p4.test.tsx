// @vitest-environment happy-dom
// P4 — the assignment type on the student's start screens, through the REAL StudentExamPage: the structured cover (the start gate
// and the legacy untimed cover) shows «النوع» first in its info panel, the compact start card names it in its eyebrow, and an
// untyped assignment shows neither. The teacher's cover preview never shows it.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";
import StudentExamPage from "./StudentExamPage";
import StructuredExamCover from "./StructuredExamCover";

const END = "2026-01-01T11:00:00.000Z";
const preStartState = {
  attemptsUsed: 0, allowedAttempts: 1, canAttempt: true, dueClosed: false, availability: "open", openAt: "", effectiveDueAt: "",
  durationMinutes: 90, timed: true, serverNow: "2026-01-01T10:30:00.000Z", activeAttempt: null, effectiveAttemptEndsAt: "", attemptExpired: false,
  canStartAttempt: true, canWrite: false, draftAnswers: {}, draftSavedAt: "", latestResult: null, attempts: []
};
const cover = { enabled: true, showDuration: true, showMarksDistribution: true };
const timedCover = {
  assignmentId: "asg1", title: "امتحان مؤقت", instructions: "تعليمات", openAt: "", dueAt: END, effectiveDueAt: "", maxAttempts: 1, durationMinutes: 90,
  requiresStart: true, timed: true, marksDistribution: { rows: [{ title: "القسم الأول", marks: 100 }], total: 100 },
  exam: { title: "امتحان مؤقت", metadata: {}, presentationTheme: "classic", coverPage: cover }
};
const startCard = { ...timedCover, exam: { ...timedCover.exam, coverPage: { enabled: false } } };
// A legacy untimed assignment (no server start) whose structured exam has a cover: revealed locally on press.
const legacyCover = {
  ...timedCover, requiresStart: false, timed: false, durationMinutes: 0,
  exam: { ...timedCover.exam, sections: [{ id: "s1", title: "القسم الأول", gradingPolicy: "all", questions: [{ examQuestionId: "q1", presentationType: "shortAnswer", text: "سؤال", marks: 100 }] }] }
};
const json = (status: number, body: unknown) => Promise.resolve({ ok: status >= 200 && status < 300, status, json: async () => body } as Response);
beforeEach(() => {
  (window as unknown as { scrollTo: () => void }).scrollTo = () => {};
  globalThis.fetch = vi.fn((url: string) => {
    if (String(url).includes("/api/student-submission/")) return json(200, { ok: true, state: { ...preStartState, timed: false, durationMinutes: 0 } });
    return json(404, { ok: false });
  }) as unknown as typeof fetch;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
function mount(assignment: unknown) {
  return render(<StudentExamPage token="t" assignment={assignment as never} studentName="أحمد" className="الحادي عشر" onBack={() => {}} onLogout={() => {}} />);
}
const coverRows = (root: HTMLElement) => [...root.querySelectorAll(".iex-cover-info-row")].map(r => [r.querySelector(".iex-cover-info-label")!.textContent, r.querySelector(".iex-cover-info-value")!.textContent]);

describe("P4 assignment type — the student's start screens", () => {
  it("the structured cover (start gate) shows «النوع» first in its info panel", async () => {
    globalThis.fetch = vi.fn(() => json(200, { ok: true, state: preStartState })) as unknown as typeof fetch;
    const r = mount({ ...timedCover, assignmentType: "exam" });
    await screen.findByText("امتحان مؤقت", { selector: ".iex-cover-title" });
    expect(coverRows(r.container)[0]).toEqual(["النوع", "اختبار"]);
  });

  it("the legacy untimed structured cover shows it too", async () => {
    const r = mount({ ...legacyCover, assignmentType: "practice" });
    await screen.findByText("امتحان مؤقت", { selector: ".iex-cover-title" });
    expect(coverRows(r.container)[0]).toEqual(["النوع", "تدريب"]);
  });

  it("the compact start card names it in its eyebrow", async () => {
    globalThis.fetch = vi.fn(() => json(200, { ok: true, state: preStartState })) as unknown as typeof fetch;
    const r = mount({ ...startCard, assignmentType: "quiz" });
    await screen.findByText("امتحان مؤقت", { selector: "h1" });
    expect(r.container.querySelector(".iex-eyebrow")!.textContent).toBe("اختبار قصير · محاولة مؤقتة");
  });

  it("an untyped assignment shows no type row and a plain eyebrow", async () => {
    globalThis.fetch = vi.fn(() => json(200, { ok: true, state: preStartState })) as unknown as typeof fetch;
    let r = mount(timedCover);
    await screen.findByText("امتحان مؤقت", { selector: ".iex-cover-title" });
    expect(coverRows(r.container).some(([label]) => label === "النوع")).toBe(false);
    cleanup();
    r = mount(startCard);
    await screen.findByText("امتحان مؤقت", { selector: "h1" });
    expect(r.container.querySelector(".iex-eyebrow")!.textContent).toBe("محاولة مؤقتة");
  });

  it("the teacher's cover preview never shows a type, even if one is passed", () => {
    const r = render(<StructuredExamCover cover={cover as never} title="امتحان" distribution={{ rows: [], total: 10 }} preview runtime={{ typeLabel: "اختبار" }} onStart={() => {}} />);
    expect(coverRows(r.container).some(([label]) => label === "النوع")).toBe(false);
  });
});
