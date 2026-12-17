// @vitest-environment happy-dom
/// <reference types="node" />
// Phase 9B — Project Performance Foundation (frontend). The evaluation presentation helpers, the teacher's summary card
// over the REAL project-tracker handler (Phase G2 / PF2: the table's save bar writes changes.bulk through the in-memory container and
// re-reads the profile once: 0 is a grade, clear keeps the other stages, a failed save keeps the drafts and shows the error,
// every cell rides one write),
// the student's read-only evaluation block («لم تُقيّم بعد», 0 displayed as «0 / 100», no controls, project isolation,
// the ungraded list), and the Today Hub chip (student — the only hub integration shipped in 9B).
import { createRequire } from "node:module";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, within, act } from "@testing-library/react";
import ProjectStudentDetail from "./ProjectStudentDetail";
import StudentProjectPanel from "./StudentProjectPanel";
import ProjectEvaluationCard from "./ProjectEvaluationCard";
import StudentTodayHub from "../student/today/StudentTodayHub";
import { evaluationBriefs, evaluationSummaryText, fmtProjectScore, mutationBody, normalizeProjectEvaluation, projectEvaluationText, ungradedStagesOf } from "./projectEvaluation";
import { NOT_GRADED_LABEL } from "./projectPerformance";
import type { ProjectEvaluation, TrackMeta } from "./types";
// Phase P8 — these tests pin the switch-OFF contract of «اعتماد المرحلة عند حفظ العلامة» (a score save never changes the
// status: the save carries the score only); the default-ON behaviour is pinned by src/projects/ProjectApproveOnSave.p8.test.tsx.
beforeEach(() => { try { window.localStorage.setItem("eb.projects.approveOnSave", "0"); } catch { /* no storage: tests below fail loudly */ } });

const nodeRequire = createRequire(import.meta.url);
const { handler: tracker } = nodeRequire("../../api/src/functions/project-tracker.js");
const { getProjectDefinition } = nodeRequire("../../api/src/lib/project-tracker/registry.js");
const { createMemoryContainer } = nodeRequire("../../api/tests/fixtures/memory-container.js");

type Body = Record<string, unknown>;
const NOW = "2026-03-01T00:00:00.000Z";
const user = (id: string, cid: string) => ({ userId: id, role: "student", active: true, archived: false, authVersion: 1, classId: cid, displayName: "طالب " + id, code: "C" + id });
const room = (id: string, codes: string[], over: Body = {}) => ({ classId: id, name: "صف " + id, active: true, status: "active", studentIds: [], programCodes: codes, schoolYear: "2026", updatedAt: NOW, createdAt: NOW, ...over });
const ACTIVE = (code: string) => (getProjectDefinition(code).stages as { active?: boolean }[]).filter(s => s.active === true).length;

function server() {
  const ctx = createMemoryContainer({ "platform/classes/c1.json": room("c1", ["899373", "883589"]), "platform/users/s1.json": user("s1", "c1"), "platform/users/s2.json": user("s2", "c1") });
  const deps = { requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-1" } }), container: ctx.container, getContainer: () => ctx.container, recordAuditEvent: async () => {}, recordProjectMilestones: async () => {} };
  const posts: Body[] = [];
  const control = { failNext: "", hold: false, release: () => {} };
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input), method = init?.method || "GET";
    const body = init?.body ? JSON.parse(String(init.body)) as Body : undefined;
    if (method === "POST") {
      posts.push(body!);
      if (control.failNext) { const msg = control.failNext; control.failNext = ""; return { ok: false, status: 503, json: async () => ({ ok: false, error: msg }) } as Response; }
      if (control.hold) { control.hold = false; await new Promise<void>(r => { control.release = r; }); }
    }
    const r = await tracker({ method, url: "https://x" + url, json: async () => body ?? {} }, deps);
    return { ok: r.status < 400, status: r.status, json: async () => r.jsonBody } as Response;
  }) as unknown as typeof fetch;
  return { posts, control, ctx };
}
const tracks = (code: string): TrackMeta[] => getProjectDefinition(code).tracks;
async function mountTeacher(code = "899373", studentId = "s1") {
  render(<ProjectStudentDetail token="t" projectCode={code} classId="c1" studentId={studentId} tracks={tracks(code)} onBack={() => {}} />);
  await screen.findByRole("heading", { level: 2, name: "ملف المشروع: طالب " + studentId });
}
const row = (stageId: string) => document.querySelector('[data-stage-id="' + stageId + '"]') as HTMLElement;
const scoreInput = (stageId: string) => within(row(stageId)).getByRole("textbox") as HTMLInputElement;
const saveBtn = () => within(screen.getByRole("region", { name: "حفظ تغييرات الطالب" })).getByRole("button", { name: /^(حفظ التغييرات|جارٍ الحفظ)/ }) as HTMLButtonElement;
const bulk = (items: Body[]) => ({ projectCode: "899373", action: "changes.bulk", classId: "c1", items });
async function menu(stageId: string, label: string) {
  fireEvent.click(within(row(stageId)).getByRole("button", { name: "إجراءات المرحلة " + stageId }));
  const panel = await screen.findByRole("group", { name: "إجراءات المرحلة " + stageId });
  fireEvent.click(within(panel).getByRole("button", { name: label }));
}
const openDetails = (stageId: string) => menu(stageId, "التفاصيل والملاحظة");
const closeDetails = async () => { fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "إغلاق" })); await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull()); };
const type = (stageId: string, v: string) => fireEvent.change(scoreInput(stageId), { target: { value: v } });
const card = () => document.querySelector(".eb-eval-card") as HTMLElement;
const evalLine = () => card().querySelector(".eb-eval-summary")?.textContent;
const fact = (label: string) => { const dt = Array.from(card().querySelectorAll("dt")).find(d => d.textContent === label); return dt?.nextElementSibling?.textContent; };
const flush = () => act(async () => { await new Promise(r => setTimeout(r, 0)); });

beforeEach(() => {
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, onchange: null, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const EVAL: ProjectEvaluation = {
  totalStages: 7, gradedStages: 5, ungradedStages: 2, evaluationProgress: 71, projectScore: 84, projectScorePrecise: 84.2,
  stages: [
    { stageId: "S01", track: "book", groupId: "g", title: "المقدمة", order: 1, required: true, status: "approved", score: 85, graded: true, scoredAt: "2026-03-02T10:00:00.000Z", scoredBy: "t" },
    { stageId: "S02", track: "book", groupId: "g", title: "الفصل الأول", order: 2, required: true, status: "in_progress", score: 0, graded: true, scoredAt: "2026-03-03T10:00:00.000Z", scoredBy: "t" },
    { stageId: "S03", track: "book", groupId: "g", title: "الفصل الثاني", order: 3, required: true, status: "not_started", score: null, graded: false, scoredAt: "", scoredBy: "" },
    { stageId: "S04", track: "book", groupId: "g", title: "الفصل الثالث", order: 4, required: true, status: "not_started", score: null, graded: false, scoredAt: "", scoredBy: "" },
    { stageId: "L01", track: "lab", groupId: "h", title: "مختبر 1", order: 1, required: true, status: "approved", score: 100, graded: true, scoredAt: "2026-03-01T10:00:00.000Z", scoredBy: "t" },
    { stageId: "L02", track: "lab", groupId: "h", title: "مختبر 2", order: 2, required: true, status: "approved", score: 90, graded: true, scoredAt: "2026-03-01T10:00:00.000Z", scoredBy: "t" },
    { stageId: "L03", track: "lab", groupId: "h", title: "مختبر 3", order: 3, required: true, status: "approved", score: 46, graded: true, scoredAt: "2026-03-01T10:00:00.000Z", scoredBy: "t" }
  ],
  orphanStageIds: [], updatedAt: "2026-03-03T10:00:00.000Z"
};

describe("9B helpers — presentation only", () => {
  it("formats the project score (0 → «0 / 100», null → «لم تُقيّم بعد») and the one-line summary exactly", () => {
    expect(fmtProjectScore(84)).toBe("84 / 100"); expect(fmtProjectScore(0)).toBe("0 / 100"); expect(fmtProjectScore(null)).toBe(NOT_GRADED_LABEL); expect(fmtProjectScore(84.25)).toBe("84.3 / 100");
    expect(evaluationSummaryText(EVAL)).toBe("التقييم العام: 84 / 100 · المراحل المقيّمة: 5 / 7 · نسبة التقييم: 71%");
    expect(evaluationSummaryText({ ...EVAL, gradedStages: 0, ungradedStages: 7, evaluationProgress: 0, projectScore: null, projectScorePrecise: null })).toBe("التقييم العام: لم تُقيّم بعد · المراحل المقيّمة: 0 / 7 · نسبة التقييم: 0%");
    expect(ungradedStagesOf(EVAL).map(s => s.stageId)).toEqual(["S03", "S04"]);
  });
  it("normalizes the server payload; absent / malformed → null (older API shows no block); junk scores are 'not graded'", () => {
    expect(normalizeProjectEvaluation(EVAL)).toEqual(EVAL);
    expect(normalizeProjectEvaluation(undefined)).toBeNull(); expect(normalizeProjectEvaluation({})).toBeNull(); expect(normalizeProjectEvaluation({ totalStages: "7" })).toBeNull();
    const n = normalizeProjectEvaluation({ totalStages: 2, gradedStages: 1, stages: [{ stageId: "A", score: 101 }, { stageId: "B", score: 0 }, null, { title: "no id" }], projectScore: 250 })!;
    expect(n.projectScore).toBeNull(); expect(n.stages.map(s => [s.stageId, s.score, s.graded])).toEqual([["A", null, false], ["B", 0, true]]);
    expect(n).toMatchObject({ ungradedStages: 1, evaluationProgress: 50, orphanStageIds: [], updatedAt: "" });
  });
  it("the mutation body: a score → score.set / score.clear with ONLY the identifiers; status and note stay progress.update", () => {
    expect(mutationBody("c1", "s1", "BK01", { score: "85" })).toEqual({ action: "score.set", classId: "c1", studentId: "s1", stageId: "BK01", score: "85" });
    expect(mutationBody("c1", "s1", "BK01", { score: null })).toEqual({ action: "score.clear", classId: "c1", studentId: "s1", stageId: "BK01" });
    expect(mutationBody("c1", "s1", "BK01", { status: "approved" })).toEqual({ action: "progress.update", classId: "c1", studentId: "s1", stageId: "BK01", status: "approved" });
    expect(mutationBody("c1", "s1", "BK01", { note: "x" })).toEqual({ action: "progress.update", classId: "c1", studentId: "s1", stageId: "BK01", note: "x" });
  });
  it("the Today Hub line: one project → «مشروعك», several → «مشاريعك» with summed counts, nothing → ''", () => {
    expect(projectEvaluationText([{ gradedStages: 5, totalStages: 7 }])).toBe("مشروعك: 5/7 مراحل مقيّمة");
    expect(projectEvaluationText([{ gradedStages: 5, totalStages: 7 }, { gradedStages: 4, totalStages: 7 }])).toBe("مشاريعك: 9/14 مراحل مقيّمة");
    expect(projectEvaluationText([{ gradedStages: 0, totalStages: 0 }])).toBe(""); expect(projectEvaluationText(null)).toBe(""); expect(projectEvaluationText([])).toBe("");
    expect(evaluationBriefs([{ projectCode: "A", title: "أ", evaluation: EVAL } as never, { projectCode: "B", title: "ب" } as never])).toEqual([{ projectCode: "A", title: "أ", gradedStages: 5, totalStages: 7 }]);
  });
});

describe("9B card — RTL-safe read-only summary", () => {
  it("teacher variant: heading, the four facts, a named progressbar, the last update; no controls", () => {
    render(<ProjectEvaluationCard id="x" variant="teacher" evaluation={EVAL} />);
    expect(screen.getByRole("region", { name: "تقييم المراحل" })).toBeTruthy();
    expect(fact("التقييم العام")).toBe("84 / 100"); expect(fact("المراحل المقيّمة")).toBe("5 / 7"); expect(fact("نسبة التقييم")).toBe("71%"); expect(fact("غير مقيّمة")).toBe("2");
    expect(screen.getByRole("progressbar", { name: "نسبة التقييم" }).getAttribute("aria-valuenow")).toBe("71");
    expect(card().textContent).toContain("آخر تحديث للتقييم:");
    expect(card().querySelectorAll("button, input, textarea, select").length).toBe(0);
    expect(card().textContent).not.toContain("مراحل لم تُقيّم بعد:");                                 // the ungraded list is the student's
  });
  // UX-S4 (docs/enterprise-ux-student-s4.md §2.2) — the student's card is ONE summary line over the bar: no four facts and no
  // list of ungraded stages (every stage row says «لم تُقيّم بعد» itself). The teacher's card above keeps both.
  it("student variant: one line «قيّم المعلم X من N … · التقييم العام: …», the bar; no facts, no ungraded list; zero stages is explicit", () => {
    render(<ProjectEvaluationCard id="y" variant="student" evaluation={EVAL} />);
    const region = screen.getByRole("region", { name: "تقييم مشروعك" });
    expect(region.querySelector(".eb-eval-summary")!.textContent).toBe("قيّم المعلم 5 من 7 مراحل · التقييم العام: 84 / 100");
    expect(region.querySelector("dl")).toBeNull();
    expect(region.textContent).not.toContain("مراحل لم تُقيّم بعد"); expect(region.textContent).not.toContain("S03");
    expect(screen.getByRole("progressbar", { name: "نسبة التقييم" }).getAttribute("aria-valuenow")).toBe("71");
    cleanup();
    render(<ProjectEvaluationCard id="w" variant="student" evaluation={{ ...EVAL, totalStages: 0, gradedStages: 0, ungradedStages: 0, evaluationProgress: 0, projectScore: null, projectScorePrecise: null, stages: [], updatedAt: "" }} />);
    expect(card().textContent).toContain("لا توجد مراحل فعّالة في هذا المشروع بعد."); expect(card().querySelector(".eb-eval-summary")!.textContent).toBe("قيّم المعلم 0 من 0 مرحلة · التقييم العام: " + NOT_GRADED_LABEL); expect(card().textContent).toContain("لم يُسجَّل أي تقييم بعد.");
  });
});

describe("9B teacher editor — the summary card over the real handler", () => {
  it("G1 empty student → «لم تُقيّم بعد» and 0 / N; saving 85 then 0 updates the card from the server's evaluation (0 is graded), one re-read per save", async () => {
    const srv = server();
    await mountTeacher();
    const total = ACTIVE("899373");
    expect(fact("التقييم العام")).toBe(NOT_GRADED_LABEL); expect(fact("المراحل المقيّمة")).toBe("0 / " + total); expect(fact("نسبة التقييم")).toBe("0%");
    const gets = () => (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(c => !(c[1] as RequestInit | undefined)?.method || (c[1] as RequestInit).method === "GET").length;
    const before = gets();
    type("BK01", "85"); fireEvent.click(saveBtn());
    await screen.findByText("حُفظت 1 علامة.");
    expect(srv.posts).toEqual([bulk([{ studentId: "s1", stageId: "BK01", score: 85, expected: null }])]);
    await waitFor(() => expect(gets()).toBe(before + 1));
    expect(fact("التقييم العام")).toBe("85 / 100"); expect(fact("المراحل المقيّمة")).toBe("1 / " + total); expect(fact("نسبة التقييم")).toBe(Math.round(100 / total) + "%");
    type("BK02", "0"); fireEvent.click(saveBtn());
    await waitFor(() => expect(fact("المراحل المقيّمة")).toBe("2 / " + total));
    expect(fact("التقييم العام")).toBe("43 / 100");                                                    // round((85 + 0) / 2) — 0 counts; the server rounds projectScore for display
    expect(scoreInput("BK02").value).toBe("0");                                                          // the canonical saved 0 shows in the field
    await openDetails("BK02");
    expect(within(document.getElementById("eb-stage-BK02") as HTMLElement).getByText(/^العلامة:/).textContent).toBe("العلامة: 0 / 100");
    expect(gets()).toBe(before + 2);                                                                   // exactly one re-read per save
    expect(card().getAttribute("data-graded")).toBe("2");
  });
  it("G2 clear removes one stage's score and keeps the other; the card follows; the exact narrow body is sent", async () => {
    const srv = server();
    await mountTeacher();
    type("BK01", "60"); type("BK02", "80"); fireEvent.click(saveBtn()); await waitFor(() => expect(fact("المراحل المقيّمة")).toContain("2 /"));
    expect(fact("التقييم العام")).toBe("70 / 100");
    await menu("BK01", "مسح العلامة");
    expect(scoreInput("BK01").value).toBe("");
    expect(fact("المراحل المقيّمة")).toContain("2 /");                                                  // nothing written yet
    fireEvent.click(saveBtn());
    await waitFor(() => expect(fact("المراحل المقيّمة")).toContain("1 /"));
    expect(srv.posts.at(-1)).toEqual(bulk([{ studentId: "s1", stageId: "BK01", score: null, expected: 60 }]));
    expect(fact("التقييم العام")).toBe("80 / 100");
    expect(scoreInput("BK01").value).toBe(""); expect(scoreInput("BK02").value).toBe("80");
  });
  it("G3 a failed save shows a visible error, keeps the typed draft and leaves the card unchanged; retry succeeds", async () => {
    const srv = server();
    await mountTeacher();
    srv.control.failNext = "تعذر الحفظ الآن.";
    type("BK01", "77"); fireEvent.click(saveBtn());
    await screen.findByRole("alert");
    expect(screen.getByRole("alert").textContent).toContain("تعذر الحفظ الآن.");
    expect(scoreInput("BK01").value).toBe("77"); expect(fact("التقييم العام")).toBe(NOT_GRADED_LABEL);
    fireEvent.click(saveBtn());
    await screen.findByText("حُفظت 1 علامة.");
    expect(fact("التقييم العام")).toBe("77 / 100"); expect(screen.queryByRole("alert")).toBeNull();
  });
  it("G4 stages A and B ride ONE write; while it is in flight every field is disabled and a second click is guarded", async () => {
    const srv = server();
    await mountTeacher();
    srv.control.hold = true;
    type("BK01", "50"); type("BK02", "90"); fireEvent.click(saveBtn());
    await flush();
    expect(saveBtn().disabled).toBe(true); expect(saveBtn().textContent).toBe("جارٍ الحفظ…");
    fireEvent.click(saveBtn());                                                                         // second click: guarded
    expect(scoreInput("BK02").disabled).toBe(true);
    srv.control.release();
    await waitFor(() => expect(fact("المراحل المقيّمة")).toContain("2 /"));
    expect(srv.posts).toEqual([bulk([{ studentId: "s1", stageId: "BK01", score: 50, expected: null }, { studentId: "s1", stageId: "BK02", score: 90, expected: null }])]);
    expect(fact("التقييم العام")).toBe("70 / 100");
  });
  it("G6 (review fix) clearing the only grade: the card returns to «لم تُقيّم بعد» / 0 graded but keeps «آخر تحديث للتقييم» — never «لم يُسجَّل أي تقييم بعد.»", async () => {
    const srv = server();
    await mountTeacher();
    expect(card().textContent).toContain("لم يُسجَّل أي تقييم بعد.");                                     // truly nothing recorded yet
    type("BK01", "64"); fireEvent.click(saveBtn()); await screen.findByText("حُفظت 1 علامة.");
    expect(card().textContent).toContain("آخر تحديث للتقييم:");
    await menu("BK01", "مسح العلامة");
    fireEvent.click(saveBtn());
    await waitFor(() => expect(fact("المراحل المقيّمة")).toContain("0 /"));
    expect(srv.posts.at(-1)).toMatchObject({ action: "changes.bulk", items: [{ stageId: "BK01", score: null, expected: 64 }] });
    expect(fact("التقييم العام")).toBe(NOT_GRADED_LABEL);
    expect(card().textContent).toContain("آخر تحديث للتقييم:");
    expect(card().textContent).not.toContain("لم يُسجَّل أي تقييم بعد.");
    expect(card().getAttribute("data-graded")).toBe("0");
  });
  it("G5 the wording for an unscored stage is the shared «لم تُقيّم بعد» in the stage details; the card carries no reload button or prompt", async () => {
    server();
    await mountTeacher();
    await openDetails("BK01");
    expect(within(document.getElementById("eb-stage-BK01") as HTMLElement).getByText(/^العلامة:/).textContent).toBe("العلامة: " + NOT_GRADED_LABEL);
    await closeDetails();
    expect(card().querySelector("button")).toBeNull();
  });
});

const TRACKS = [{ trackId: "book", title: "الكتاب" }, { trackId: "lab", title: "المختبر" }];
const STAGES = [
  { stageId: "S01", track: "book", groupId: "g1", title: "المقدمة", order: 1, weight: 1, required: true, active: true },
  { stageId: "S02", track: "book", groupId: "g1", title: "الفصل الأول", order: 2, weight: 1, required: true, active: true },
  { stageId: "S03", track: "book", groupId: "g1", title: "الفصل الثاني", order: 3, weight: 1, required: true, active: true }
];
const GROUPS = [{ groupId: "g1", track: "book", title: "الكتاب", order: 1 }];
const summary = () => ({ studentId: "s1", displayName: "ليان", code: "P1", overallProgress: 33, trackProgress: { book: 33, lab: 0 }, counts: { not_started: 2, in_progress: 0, ready_for_review: 0, approved: 1 }, readyForReviewCount: 0, complete: false, updatedAt: NOW, stale: false });
const perf = { overallProgress: 33, grade: 28, gradePrecise: 28.3, projectStrength: 184, maxStrength: 600, tier: "bronze", level: 2, nextTier: "silver", complete: false, stageValues: {} };
const evalA: ProjectEvaluation = { totalStages: 3, gradedStages: 2, ungradedStages: 1, evaluationProgress: 67, projectScore: 43, projectScorePrecise: 42.5,
  stages: [{ stageId: "S01", track: "book", groupId: "g1", title: "المقدمة", order: 1, required: true, status: "approved", score: 85, graded: true, scoredAt: NOW, scoredBy: "t" }, { stageId: "S02", track: "book", groupId: "g1", title: "الفصل الأول", order: 2, required: true, status: "in_progress", score: 0, graded: true, scoredAt: NOW, scoredBy: "t" }, { stageId: "S03", track: "book", groupId: "g1", title: "الفصل الثاني", order: 3, required: true, status: "not_started", score: null, graded: false, scoredAt: "", scoredBy: "" }],
  orphanStageIds: [], updatedAt: NOW };
const evalB: ProjectEvaluation = { ...evalA, gradedStages: 0, ungradedStages: 3, evaluationProgress: 0, projectScore: null, projectScorePrecise: null, stages: evalA.stages.map(s => ({ ...s, score: null, graded: false, scoredAt: "", scoredBy: "" })), updatedAt: "" };
const project = (code: string, title: string, evaluation: ProjectEvaluation | undefined, progress: Record<string, unknown>) => ({ projectCode: code, title, tracks: TRACKS, summary: summary(), performance: perf, evaluation, stages: STAGES, groups: GROUPS, progress, nextStages: { book: STAGES[2], lab: null } });
const mockStudent = (body: unknown) => { globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => body })) as unknown as typeof fetch; };

describe("9B student block — read-only, isolated per project", () => {
  it("H1 one project: the evaluation card shows 43 / 100 · 2 / 3 · 67%, S02's 0 as «0 / 100», S03 as «لم تُقيّم بعد», the ungraded list; no inputs", async () => {
    mockStudent({ ok: true, enrolled: true, projects: [project("A", "AquaSense", evalA, { S01: { status: "approved", score: 85 }, S02: { status: "in_progress", score: 0 } })] });
    render(<StudentProjectPanel token="t" />);
    const region = within(await screen.findByRole("region", { name: /مشاريعي/ }));
    expect(region.getByRole("region", { name: "تقييم مشروعك" })).toBeTruthy();
    expect(evalLine()).toBe("قيّم المعلم 2 من 3 مراحل · التقييم العام: 43 / 100");        // UX-S4: one line
    expect(screen.getByRole("progressbar", { name: "نسبة التقييم" }).getAttribute("aria-valuenow")).toBe("67");
    expect(card().textContent).not.toContain("مراحل لم تُقيّم بعد");
    // P3 opens the stage list on «المتبقية»; «الكل» shows every stage row this case reads (updated deliberately).
    fireEvent.click(region.getByRole("button", { name: /^الكل/ }));
    const rows = region.getAllByRole("listitem").filter(li => li.className.includes("eb-sp-stage"));
    expect(rows[1].textContent).toContain("العلامة: 0 / 100");
    expect(rows[2].textContent).toContain("العلامة: " + NOT_GRADED_LABEL);
    expect(document.querySelectorAll("input, textarea, select").length).toBe(0);
    expect(region.queryByRole("button", { name: /حفظ|مسح/ })).toBeNull();
  });
  it("H2 two projects: cards show each project's own evaluation fact; opening B shows B's «لم تُقيّم بعد» card, never A's numbers", async () => {
    mockStudent({ ok: true, enrolled: true, projects: [project("A", "AquaSense", evalA, {}), project("B", "SecureBank", evalB, {})] });
    render(<StudentProjectPanel token="t" />);
    const region = within(await screen.findByRole("region", { name: /مشاريعي/ }));
    const cards = region.getAllByRole("article");
    expect(cards[0].textContent).toContain("التقييم43 / 100 · 2/3"); expect(cards[1].textContent).toContain("التقييم" + NOT_GRADED_LABEL + " · 0/3");
    fireEvent.click(within(cards[1]).getByRole("button", { name: "فتح المشروع" }));
    expect(evalLine()).toBe("قيّم المعلم 0 من 3 مراحل · التقييم العام: " + NOT_GRADED_LABEL);
    expect(card().textContent).not.toContain("43");
    fireEvent.click(region.getByRole("button", { name: "العودة إلى المشاريع" }));
    fireEvent.click(within(region.getAllByRole("article")[0]).getByRole("button", { name: "فتح المشروع" }));
    expect(evalLine()).toBe("قيّم المعلم 2 من 3 مراحل · التقييم العام: 43 / 100");
  });
  it("H3 an older payload without `evaluation` renders the project exactly as before (no card, no invented numbers)", async () => {
    mockStudent({ ok: true, enrolled: true, projects: [project("A", "AquaSense", undefined, {})] });
    render(<StudentProjectPanel token="t" />);
    await screen.findByRole("region", { name: /مشاريعي/ });
    expect(document.querySelector(".eb-eval-card")).toBeNull();
    expect(screen.queryByText(/التقييم العام/)).toBeNull();
  });
  it("I1 the panel reports the evaluation brief once per read; the Today Hub renders the chip from it (and nothing without it)", async () => {
    mockStudent({ ok: true, enrolled: true, projects: [project("A", "AquaSense", evalA, {}), project("B", "SecureBank", evalB, {})] });
    const onEvaluationChange = vi.fn();
    render(<StudentProjectPanel token="t" onEvaluationChange={onEvaluationChange} />);
    await screen.findByRole("region", { name: /مشاريعي/ });
    expect(onEvaluationChange).toHaveBeenCalledTimes(1);
    expect(onEvaluationChange.mock.calls[0][0]).toEqual([{ projectCode: "A", title: "AquaSense", gradedStages: 2, totalStages: 3 }, { projectCode: "B", title: "SecureBank", gradedStages: 0, totalStages: 3 }]);
    cleanup();
    const base = { continueItem: null, busy: false, onContinue: () => {}, messagesUnread: { total: 0, capped: false }, onOpenMessages: () => {}, progress: { stageNumber: null, stageCount: 25, medals: 0, finalized: 0, latest: null }, onOpenProgress: () => {}, onOpenTasks: () => {} };
    const onOpenProjects = vi.fn();
    render(<StudentTodayHub {...base} projectEvaluation={onEvaluationChange.mock.calls[0][0]} onOpenProjects={onOpenProjects} />);
    const strip = within(screen.getByRole("list", { name: "رسائلك وتقدمك" }));
    expect(strip.getByText("مشاريعك: 2/6 مراحل مقيّمة")).toBeTruthy();
    fireEvent.click(strip.getByRole("button", { name: "مشاريعي" }));
    expect(onOpenProjects).toHaveBeenCalledTimes(1);
    cleanup();
    render(<StudentTodayHub {...base} />);
    expect(within(screen.getByRole("list", { name: "رسائلك وتقدمك" })).getAllByRole("listitem").length).toBe(2);   // 9A strip unchanged without projects
  });
});
