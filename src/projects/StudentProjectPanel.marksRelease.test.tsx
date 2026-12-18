// @vitest-environment happy-dom
//
// Owner decision (2026-12-18) — until the student hands in the project's exam form, the server withholds every mark of the
// project (`marksWithheld: true`, no performance / evaluation / stage score). The page says why and shows no mark; once the
// form is handed in the response carries the marks again and the page shows them as before. TEST data only.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, waitFor } from "@testing-library/react";
import StudentProjectPanel from "./StudentProjectPanel";
import AchievementFeed from "../student/AchievementFeed";
import type { FeedPost } from "../achievements";

const base = (extra: Record<string, unknown> = {}) => ({
  projectCode: "P1", title: "مشروع الشبكة", tracks: [{ trackId: "book", title: "الكتاب", icon: "" }],
  summary: { studentId: "u1", displayName: "أحمد", code: "C1", overallProgress: 100, trackProgress: { book: 100 }, counts: { not_started: 0, in_progress: 0, ready_for_review: 0, approved: 1 }, readyForReviewCount: 0, complete: true },
  stages: [{ stageId: "BK01", track: "book", groupId: "g1", title: "بداية الكتاب", order: 1 }],
  groups: [{ groupId: "g1", track: "book", title: "بداية الكتاب", order: 1 }],
  nextStages: { book: null },
  examForm: { title: "استمارة امتحان المشروع", state: "open", status: "draft", started: true, answered: 13, total: 91 },
  ...extra
});
const performance = { overallProgress: 100, grade: 96, gradePrecise: 96, projectStrength: 588, maxStrength: 600, tier: "legendary", level: 6, nextTier: null, stageValues: { BK01: { stageId: "BK01", track: "book", status: "approved", score: 96, maxContribution: 3.7, contribution: 3.6, counted: true } } };
const evaluation = { totalStages: 1, gradedStages: 1, ungradedStages: 0, projectScore: 96, lastScoredAt: "2026-12-16T10:00:00.000Z", stages: [] };
function serve(project: unknown) {
  globalThis.fetch = vi.fn(async () => ({ status: 200, ok: true, json: async () => ({ ok: true, enrolled: true, className: "الصف", projects: [project] }) }) as Response) as unknown as typeof fetch;
}
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("project marks before and after the exam form is handed in", () => {
  it("withheld: the page says why (marks and the teacher's notes) and shows no mark", async () => {
    serve(base({ marksWithheld: true, performance: null, evaluation: null, progress: { BK01: { status: "approved" } } }));
    render(<StudentProjectPanel token="t1" />);
    await waitFor(() => expect(screen.getByTestId("project-marks-withheld")).toBeTruthy());
    expect(document.body.textContent).not.toMatch(/96/);
    expect(document.querySelector(".eb-sp-stage-score")).toBeNull();
    expect(screen.getByTestId("project-marks-withheld").textContent).toContain("ملاحظات معلمك");
    expect(document.querySelector(".eb-sp-stage-note")).toBeNull();
  });

  it("handed in: the marks show and the notice is gone", async () => {
    serve(base({ examForm: { title: "استمارة امتحان المشروع", state: "open", status: "submitted", started: true, answered: 91, total: 91 }, performance, evaluation, progress: { BK01: { status: "approved", score: 96 } } }));
    render(<StudentProjectPanel token="t1" />);
    await waitFor(() => expect(document.querySelector(".eb-sp-stage-score")).not.toBeNull());
    expect(screen.queryByTestId("project-marks-withheld")).toBeNull();
    expect(document.querySelector(".eb-sp-stage-score")?.textContent).toContain("96");
  });
});

// The class feed: a project completed before the form was handed in is recorded without the rank — a neutral check, never a
// rank picture; a completion with its rank keeps the rank artwork.
const post = (project: FeedPost["project"]): FeedPost => ({ postId: "pc", eventType: "project_complete", studentDisplayName: "أحمد", assignmentTitle: "", createdAt: "2026-12-18T00:00:00.000Z", isOwnPost: false, reactionCounts: { heart: 0, clap: 0, cheer: 0, fire: 0 }, myReaction: null, teacherReaction: null, teacherNote: "", project } as FeedPost);
const feedProps = { error: "", shareOn: true, shareSaving: false, now: Date.parse("2026-12-19T00:00:00.000Z"), onToggleShare: () => {}, onReact: () => {} };
describe("the class feed's project completion without a rank", () => {
  it("no rank → a neutral check and no rank artwork", () => {
    render(<AchievementFeed posts={[post({ projectCode: "P1", title: "مشروع الشبكة", tier: null, level: 0, projectStrength: 0 })]} {...feedProps} />);
    expect(screen.getByTestId("feed-complete-no-rank")).toBeTruthy();
    expect(document.querySelector(".eb-sp-feed-rank-art")).toBeNull();
  });
  it("with its rank → the rank artwork as before", () => {
    render(<AchievementFeed posts={[post({ projectCode: "P1", title: "مشروع الشبكة", tier: "legendary", level: 6, projectStrength: 600 })]} {...feedProps} />);
    expect(screen.queryByTestId("feed-complete-no-rank")).toBeNull();
    expect(document.querySelector(".eb-sp-feed-rank-art")).not.toBeNull();
  });
});
