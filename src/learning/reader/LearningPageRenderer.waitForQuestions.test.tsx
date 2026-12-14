// @vitest-environment happy-dom
// BGB3 Review Fix 3 (docs/enterprise-bagrut-exam-books.md §12.7) — the reader's server-check seam of a network-build exercise carries the
// server's «waitForQuestions» to the exercise: a check sent before the page's questions are settled shows the request to answer first,
// never a verdict, marks or hints.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, screen, act, within } from "@testing-library/react";
import LearningPageRenderer, { type ReaderPageHeader } from "./LearningPageRenderer";
import type { ContentPage } from "../content/types";
import type { StudyAttemptResponse, StudyHost } from "../study/types";

afterEach(() => { cleanup(); localStorage.clear(); });
const tick = (ms = 10) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const header: ReaderPageHeader = { courseId: "x", pageTitle: "صفحة", moduleTitle: "الوحدة", lessonTitle: "الدرس", position: { index: 1, total: 1 } };
const page = {
  id: "x-m01-l01-p01", moduleId: "x-m01", lessonId: "x-m01-l01", order: 1, title: "صفحة", layout: "standard",
  blocks: [{
    id: "nb-wait", type: "simulation", origin: "book", simulationType: "network-build", version: 1, title: "جرّب في المختبر", serverCheck: true,
    studyEligible: false, afterQuestions: true,
    config: { task: { intro: "ابنِ سويتشًا.", goals: [{ id: "sw", label: "في الشبكة سويتش SW1" }], kinds: ["switch", "pc"] } },
  }],
} as unknown as ContentPage;
const reply = (over: Partial<StudyAttemptResponse>): StudyAttemptResponse => ({ ok: true, actor: "student", correct: false, persisted: false, alreadyCompleted: false, gained: 0, study: false, page: { pageId: page.id, moduleId: "x-m01", completed: [], eligible: 1 }, module: { completed: 0, eligible: 1, points: 0, max: 20 }, totalPoints: 0, ...over });

describe("the reader passes «waitForQuestions» to a network-build exercise", () => {
  it("a check before the page's questions: «أجب أوّلًا», no marks", async () => {
    const report = vi.fn(async () => reply({ waitForQuestions: true, openQuestions: 2 }));
    const study = { pageStatus: () => ({ kind: "ready", completed: new Set<string>(), eligible: 1, module: null }), report } as unknown as StudyHost;
    render(<LearningPageRenderer header={header} body={{ kind: "ready", page }} study={study} />);
    const ui = await screen.findByTestId("network-build", {}, { timeout: 4000 });
    fireEvent.click(within(ui).getByRole("button", { name: "افتح التمرين" })); await tick();
    const lab = await screen.findByTestId("network-lab", {}, { timeout: 4000 });
    fireEvent.click(within(lab).getByRole("button", { name: "+ سويتش" })); await tick();
    fireEvent.click(within(ui).getByRole("button", { name: "تحقّق من شبكتي" })); await tick(30);
    expect(report).toHaveBeenCalledTimes(1);
    expect(ui.textContent).toMatch(/أجب أوّلًا عن أسئلة هذا الجزء من الامتحان حتى هذه الصفحة \(بقي منها 2 بلا إجابة\)/);
    expect(ui.querySelectorAll(".learning-lab-goal.is-right, .learning-lab-goal.is-wrong").length).toBe(0);
  });
});
