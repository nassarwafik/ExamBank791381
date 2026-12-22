// @vitest-environment happy-dom
//
// Phase 9G — the end of the evaluation queue on the REAL App (harness shared with the 9F suite): a «تقييم المشاريع» row starts a session at the clicked row over the
// hub's server-ordered rows; «الطالب التالي» / «الطالب السابق» move through the same 9D drill path (classes validated
// before any student read, cross-class and cross-project through App's existing project navigation) and re-run the 9E
// focus with a fresh seq; a student the server reports fully graded shows the CTA and is skipped by later moves; nothing
// ever navigates automatically; a manual student open or ordinary Projects navigation ends the session.
import { describe, it, expect, afterEach, beforeAll, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, within, act, configure, getConfig } from "@testing-library/react";
import App from "./App";
// A step ends with the test that started it (docs/development/validation-matrix.md §12). Vitest aborts the running test's signal
// when the test runs out of time, but it cannot stop the test's code: without this, a timed-out test ran on into the next tests.
// Inside `settle` it held React's act scope open, and an act scope that is still open does not commit the next test's
// `render(<App />)`, so the next seven tests failed at once («Unable to fire a "change" event»). Waiting in `waitFor` / `findBy*`,
// it could find the next test's page and press on it. Now the step in flight rejects as soon as its test's signal aborts: its act
// scope closes and its test's code stops there. A step of a test that has not timed out is unchanged.
let testSignal: AbortSignal = new AbortController().signal;
beforeEach(({ signal }) => { testSignal = signal; });
function ownStep<T>(step: () => Promise<T>, signal: AbortSignal = testSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise<T>((resolve, reject) => {
    const stop = () => reject(signal.reason);
    signal.addEventListener("abort", stop, { once: true });
    step().then(v => { signal.removeEventListener("abort", stop); resolve(v); }, e => { signal.removeEventListener("abort", stop); reject(e); });
  });
}
const libraryWrapper = getConfig().asyncWrapper;
configure({ asyncUtilTimeout: 5000, asyncWrapper: cb => libraryWrapper(() => ownStep(cb)) });
// The first test used to load the App's lazy pages inside its own 5 s: the teacher's home (`TeacherHome`), the platform and its
// dashboard, the shared confirm dialog and the project tracker — about 1.2 s of its 2.4 s on a quiet host, far more on a loaded one
// (validation-matrix.md §12). They are loaded once here; the lazy boundaries still load through `React.lazy`.
beforeAll(async () => {
  await Promise.all([import("./teacher/TeacherHome"), import("./TeacherPlatform"), import("./TeacherDashboard"), import("./ui/ConfirmDialog"), import("./projects/ProjectTracker")]);
});
// Phase P8 — these tests pin the switch-OFF contract of «اعتماد المرحلة عند حفظ العلامة» (a score save never changes the
// status: the save carries the score only); the default-ON behaviour is pinned by src/projects/ProjectApproveOnSave.p8.test.tsx.
beforeEach(() => { try { window.localStorage.setItem("eb.projects.approveOnSave", "0"); } catch { /* no storage: tests below fail loudly */ } });

const TRACKS = [{ trackId: "book", title: "الكتاب", icon: "📘" }];
const PROJECTS = [{ projectCode: "899373", title: "مشروع 899373", tracks: TRACKS }, { projectCode: "883589", title: "مشروع 883589", tracks: TRACKS }];
const CLASSES: Record<string, { classId: string; name: string; grade: string; schoolYear: string; status: string; studentCount: number }[]> = {
  "899373": [{ classId: "c1", name: "الحادي عشر", grade: "11", schoolYear: "2025-2026", status: "active", studentCount: 2 }],
  "883589": [{ classId: "c2", name: "الثاني عشر", grade: "12", schoolYear: "2025-2026", status: "active", studentCount: 1 }, { classId: "c9", name: "التاسع", grade: "9", schoolYear: "2025-2026", status: "active", studentCount: 1 }]
};
const STAGES = [{ stageId: "B01", track: "book", groupId: "g1", title: "مقدمة", order: 1, weight: 1, required: true, active: true }, { stageId: "B02", track: "book", groupId: "g1", title: "الفصل", order: 2, weight: 1, required: true, active: true }];
const GROUPS = [{ groupId: "g1", track: "book", title: "الوحدة الأولى", order: 1 }];
const NAMES: Record<string, string> = { s1: "زيد صالح", s2: "خالد عمر", s3: "نور علي", s4: "ليان سعيد" };
/** Which students the SERVER currently reports as fully graded (mutable: a score save can complete a student). */
let fullyGraded = new Set<string>();
const card = (id: string) => ({ studentId: id, displayName: NAMES[id], code: "P" + id, overallProgress: 20, trackProgress: { book: 20 }, counts: { not_started: 1, in_progress: 0, ready_for_review: 0, approved: 0 }, readyForReviewCount: 0, complete: false, updatedAt: "2026-03-01T10:00:00.000Z", stale: false });
const evaluation = (sid: string) => {
  const done = fullyGraded.has(sid);
  const st = (id: string, graded: boolean) => ({ stageId: id, track: "book", groupId: "g1", title: id, order: 1, required: true, status: "in_progress", score: graded ? 70 : null, graded, scoredAt: graded ? "2026-03-01T10:00:00.000Z" : "", scoredBy: graded ? "t" : "" });
  return { totalStages: 2, gradedStages: done ? 2 : 1, ungradedStages: done ? 0 : 1, evaluationProgress: done ? 100 : 50, projectScore: 70, projectScorePrecise: 70, stages: [st("B01", done), st("B02", true)], orphanStageIds: [], updatedAt: "2026-03-01T10:00:00.000Z" };
};
const progressOf = (sid: string) => ({ B02: { status: "in_progress", score: 70 }, ...(fullyGraded.has(sid) ? { B01: { status: "in_progress", score: 70 } } : {}) });
const detail = (code: string, cid: string, sid: string) => ({ ok: true, readOnly: false, projectCode: code, student: { studentId: sid, displayName: NAMES[sid], code: "P" + sid }, tracks: TRACKS, summary: card(sid), stages: STAGES, groups: GROUPS, trackWeights: { book: 1 }, config: { staleDays: 7, lateThreshold: 40, balanceWarningThreshold: 30 }, progress: progressOf(sid), history: [], nextStages: { book: STAGES[0] }, balance: null, evaluation: evaluation(sid), classId: cid });
const row = (studentId: string, classId: string, projectCode: string, projectTitle: string) => ({ studentId, displayName: NAMES[studentId], classId, className: "صف", projectCode, projectTitle, gradedStages: 1, totalStages: 2, ungradedStages: 1, evaluationProgress: 50 });
// Server order (the queue): s1 (899373/c1) → s2 (899373/c1, ALREADY fully graded on the server) → s3 (883589/c2) → s4 (883589/c9).
const TODAY = {
  ok: true, generatedAt: "2026-03-10T10:00:00.000Z", scope: { activeClasses: 3, students: 4, publishedAssignments: 0 },
  attention: { activeAttempts: { count: 0, items: [] }, notStarted: { count: 0, assignments: 0, items: [] }, pendingReview: { count: 0, assignments: 0, items: [] }, unreadMessages: { total: 0, capped: false } },
  recent: [], partial: [],
  projectEvaluation: { studentsWithUngradedStages: 4, totalUngradedStages: 4, projects: [], attentionTotal: 4, capped: false,
    attention: [row("s1", "c1", "899373", "مشروع 899373"), row("s2", "c1", "899373", "مشروع 899373"), row("s3", "c2", "883589", "مشروع 883589"), row("s4", "c9", "883589", "مشروع 883589")] }
};
const GENERIC = { ok: true, classes: [], students: [], assignments: [], exams: [], posts: [], events: [], items: [], materials: [], courses: [], modules: [], challenges: [], sessions: [], projects: PROJECTS, schoolYears: [], years: [], totalUnread: 0, capped: false, byStudent: {} };

type Call = { method: string; url: string; body?: Record<string, unknown> };
let calls: Call[] = [];
/** Hold the NEXT `student` read of this studentId until release() — a deferred promise, never a timer. */
const hold: { studentId: string; release: () => void; pending: boolean } = { studentId: "", release: () => {}, pending: false };
const res = (status: number, body: unknown) => Promise.resolve({ status, ok: status >= 200 && status < 300, json: async () => body } as Response);
function installFetch() {
  calls = [];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input).replace(/^https?:\/\/[^/]+/, ""), method = init?.method || "GET";
    const body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : undefined;
    calls.push({ method, url, body });
    if (url.includes("/api/platform-login")) return res(200, { ok: true, role: "teacher", token: "teacher-token", displayName: "المعلم" });
    if (url.includes("/api/teacher-today")) return res(200, TODAY);
    if (url.includes("/api/project-tracker")) {
      const u = new URL(url, "http://x"), resource = u.searchParams.get("resource"), code = u.searchParams.get("projectCode") || "";
      if (method === "POST") {
        if (body?.action === "changes.bulk") {                                                          // Phase G2 / PF2: the table's save bar
          const items = (body.items as { studentId: string; stageId: string; score?: number | null; status?: string }[]) || [];
          for (const it of items) fullyGraded.add(String(it.studentId));
          return res(200, { ok: true, results: items.map(it => ({ studentId: it.studentId, stageId: it.stageId, ok: true, parts: { ...("score" in it ? { score: { ok: true, changed: true, score: it.score } } : {}), ...("status" in it ? { status: { ok: true, changed: true, status: it.status } } : {}) } })) });
        }
        return res(400, { ok: false, error: "x" });
      }
      if (resource === "projects-summary") return res(200, { ok: true, totalReadyForReview: 0, byProject: {} });
      if (resource === "projects") return res(200, { ok: true, projects: PROJECTS });
      if (resource === "classes") return res(200, { ok: true, projectCode: code, title: "مشروع " + code, tracks: TRACKS, classes: CLASSES[code] || [] });
      if (resource === "summary") return res(200, { ok: true, summary: { studentCount: 2, avgOverall: 20, trackAverages: { book: 20 }, completedCount: 0, studentsReadyForReview: 0, totalReadyStages: 0, staleCount: 0, trackWeights: { book: 1 }, staleDays: 7 } });
      if (resource === "students") { const cid = u.searchParams.get("classId"); const ids = cid === "c1" ? ["s1", "s2"] : cid === "c2" ? ["s3"] : ["s4"]; return res(200, { ok: true, students: ids.map(card), tracks: TRACKS, config: { lateThreshold: 40 } }); }
      if (resource === "student") {
        const sid = String(u.searchParams.get("studentId"));
        if (hold.studentId === sid) { hold.studentId = ""; hold.pending = true; await new Promise<void>(r => { hold.release = () => { hold.pending = false; r(); }; }); }
        return res(200, detail(code, String(u.searchParams.get("classId")), sid));
      }
      return res(200, { ok: true });
    }
    if (url.includes("/api/teacher-analytics")) return res(500, { ok: false, error: "x" });
    return res(200, GENERIC);
  }) as unknown as typeof fetch;
}
const HOME: Record<string, string> = { s1: "899373/c1", s2: "899373/c1", s3: "883589/c2", s4: "883589/c9" };
const allStudentReads = () => calls.filter(c => c.method === "GET" && c.url.includes("resource=student&")).map(c => { const u = new URL(c.url, "http://x"); return [u.searchParams.get("projectCode"), u.searchParams.get("classId"), u.searchParams.get("studentId")].join("/"); });
// The profiles actually opened. A cross-project move while a profile is open still issues the pre-existing transient
// read for the OLD student under the NEW project (documented in 9D; discarded by the detail's own guard) — it never
// names a valid (project, class, student) of this school, so it is excluded here.
const studentReads = () => allStudentReads().filter(k => { const sid = k.split("/")[2]; return k === HOME[sid] + "/" + sid; });
const settle = (signal?: AbortSignal) => act(() => ownStep(() => new Promise<void>(r => { setTimeout(r, 120); }), signal));
const sidebar = () => screen.getByRole("complementary", { name: "التنقل الرئيسي" });
const navButton = (label: string) => within(sidebar()).getByRole("button", { name: new RegExp("^" + label) });
const banner = () => document.querySelector(".eb-eval-focus") as HTMLElement | null;
const profileOf = (sid: string) => screen.findByRole("heading", { level: 2, name: "ملف المشروع: " + NAMES[sid] });
const scoreInput = (stageId: string) => within(document.querySelector('[data-stage-id="' + stageId + '"]') as HTMLElement).getByRole("textbox") as HTMLInputElement;
const saveScores = () => fireEvent.click(within(screen.getByRole("region", { name: "حفظ تغييرات الطالب" })).getByRole("button", { name: /^حفظ التغييرات/ }));
const nextBtn = () => within(banner()!).getByRole("button", { name: /^(الطالب التالي في قائمة التقييم|الطالب التالي:)/ });
const prevBtn = () => within(banner()!).getByRole("button", { name: /^الطالب السابق في قائمة التقييم/ });
async function login() {
  fireEvent.change(document.querySelector('input[autocomplete="username"]') as HTMLInputElement, { target: { value: "T" } });
  fireEvent.change(document.querySelector('input[type="password"]') as HTMLInputElement, { target: { value: "pw" } });
  fireEvent.submit(document.querySelector("form.auth-form") as HTMLFormElement);
  await waitFor(() => expect(document.querySelector(".app-sidebar-logout")).toBeTruthy());
  await settle();
  fireEvent.click(navButton("لوحة المتابعة")); await settle();
}
async function startAt(sid: string) {
  const c = within(await screen.findByRole("article", { name: /تقييم المشاريع/ }));
  fireEvent.click(c.getByRole("button", { name: new RegExp("لتقييم " + NAMES[sid]) }));
  return await profileOf(sid);
}

beforeEach(() => {
  fullyGraded = new Set(["s2"]); hold.studentId = ""; hold.pending = false;
  try { sessionStorage.clear(); } catch { /* ignore */ }
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, onchange: null, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
  Element.prototype.scrollIntoView = vi.fn();
  installFetch();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("9G App — final-session panel and «العودة إلى لوحة اليوم»", () => {
  const finish = () => document.querySelector(".eb-eval-finish") as HTMLElement | null;
  const todayHub = () => screen.findByRole("region", { name: "ما الذي يحتاج انتباهي الآن؟" });
  const todayReads = () => calls.filter(c => c.method === "GET" && c.url.includes("/api/teacher-today")).length;
  it("G3/G5 the last student (s4) becomes complete after its last save → the panel with the session's counts (2 من 4: s2 seen complete + s4), no navigation", async () => {
    render(<App />); await login();
    await startAt("s2");                                                                                 // s2 is complete on the server → recorded
    await waitFor(() => expect(banner()!.textContent).toContain("انتقل إلى الطالب التالي"));
    fireEvent.click(nextBtn()); await profileOf("s3");
    await waitFor(() => expect(document.activeElement).toBe(scoreInput("B01")));
    fireEvent.click(nextBtn()); await profileOf("s4");
    await waitFor(() => expect(document.activeElement).toBe(scoreInput("B01")));
    expect(finish()).toBeNull();                                                                         // last item but still ungraded → no finish
    fireEvent.change(scoreInput("B01"), { target: { value: "90" } });
    saveScores();
    const seen: string[] = []; const mo = new MutationObserver(() => { const f = finish(); if (f && !seen.includes(f.textContent!)) seen.push(f.textContent!); });
    mo.observe(document.body, { subtree: true, childList: true, characterData: true });
    await screen.findByText("حُفظت 1 علامة.");
    await waitFor(() => expect(finish()).toBeTruthy());
    mo.disconnect();
    expect(seen.every(t => t.includes("تم تقييم 2 من 4 طلاب"))).toBe(true);                             // never rendered with the pre-record «1 من 4»
    expect(finish()!.textContent).toContain("تم تقييم 2 من 4 طلاب في هذه الجلسة.");                    // s2 + s4 (s1, s3 never recorded complete)
    expect(finish()!.textContent).toContain("بقي طالبان في القائمة لم يُسجَّل اكتمال تقييمهم خلال هذه الجلسة.");
    await settle();
    expect(screen.getByRole("heading", { level: 2, name: "ملف المشروع: " + NAMES.s4 })).toBeTruthy();  // still here: nothing navigated
    expect(studentReads()).toEqual(["899373/c1/s2", "883589/c2/s3", "883589/c9/s4", "883589/c9/s4"]);   // G2: the save re-reads s4 itself — no move
  });
  it("G6 (review) queue s1→s2→s3→s4, s4 complete: open s4 → panel; previous → s3 → panel gone; complete s3 → STILL no panel (s3 is not terminal); «العودة إلى آخر طالب في الجلسة» → s4 reopens → panel only there, counts 2 من 4 with no stale flash", async () => {
    fullyGraded.add("s4");
    // every text the final panel ever shows, recorded synchronously by a MutationObserver → a stale count would be caught here
    const seen: string[] = []; const record = () => { const f = finish(); if (f && !seen.includes(f.textContent!)) seen.push(f.textContent!); };
    const mo = new MutationObserver(record); mo.observe(document.body, { subtree: true, childList: true, characterData: true });
    try {
      render(<App />); await login();
      await startAt("s4");                                                                               // the hub row for the LAST student
      await waitFor(() => expect(finish()).toBeTruthy());
      expect(finish()!.textContent).toContain("تم تقييم 1 من 4 طلاب في هذه الجلسة.");                  // s4 only
      expect(banner()!.getAttribute("data-queue-position")).toBe("4");
      fireEvent.click(prevBtn()); await profileOf("s3");
      await waitFor(() => expect(document.activeElement).toBe(scoreInput("B01")));
      expect(finish()).toBeNull();                                                                       // s3 ungraded → nothing
      expect(banner()!.textContent).toContain("الطالب 3 من 4");                                        // session still active
      expect(within(banner()!).queryByRole("button", { name: /^(الطالب التالي في قائمة التقييم|الطالب التالي:)/ })).toBeNull();   // s4 completed → skipped (9F)
      expect(within(banner()!).queryByRole("button", { name: /^العودة إلى آخر طالب في الجلسة/ })).toBeTruthy();   // …but reachable
      fireEvent.change(scoreInput("B01"), { target: { value: "85" } });
      saveScores();
      await screen.findByText("حُفظت 1 علامة.");
      await waitFor(() => expect(banner()!.textContent).toContain("اكتمل تقييم هذا الطالب — لا يوجد طالب آخر في قائمة التقييم."));
      await settle();
      expect(finish()).toBeNull();                                                                       // s3 complete, next === null, but NOT the terminal item → no panel
      expect(screen.queryByRole("button", { name: /العودة إلى لوحة اليوم/ })).toBeNull();
      expect(within(banner()!).queryByRole("button", { name: /^(الطالب التالي في قائمة التقييم|الطالب التالي:)/ })).toBeNull();   // queueNeighbour unchanged
      const back = within(banner()!).getByRole("button", { name: "العودة إلى آخر طالب في الجلسة: " + NAMES.s4 });
      expect(back.className).toContain("is-primary");
      fireEvent.click(back); await profileOf("s4");
      await waitFor(() => expect(finish()).toBeTruthy());
      expect(finish()!.textContent).toContain("تم تقييم 2 من 4 طلاب في هذه الجلسة.");                  // s4 + s3
      expect(finish()!.textContent).toContain("بقي طالبان في القائمة");
      expect(banner()!.getAttribute("data-queue-position")).toBe("4");
      expect(within(banner()!).queryByRole("button", { name: /^العودة إلى آخر طالب في الجلسة/ })).toBeNull();   // on the terminal item itself: no affordance
      expect(prevBtn()).toBeTruthy();                                                                    // 9F previous still there
      await settle();
      record();
      expect(seen.filter(t => t.includes("1 من 4")).length).toBe(1);                                     // the first visit's honest count…
      expect(seen.filter(t => t.includes("2 من 4")).length).toBe(1);                                     // …then the updated one, nothing else
      expect(seen.some(t => t.includes("0 من 4") || t.includes("3 من 4"))).toBe(false);                  // never a stale or predicted count
      expect(studentReads()).toEqual(["883589/c9/s4", "883589/c2/s3", "883589/c2/s3", "883589/c9/s4"]);   // G2: s3 re-read by its save; s4 opened again through the drill path
    } finally { mo.disconnect(); }
  });
  it("G7 «العودة إلى لوحة اليوم» ends the session and shows the Today Hub through the existing dashboard navigation (its normal mount read, no extra fetch); a manual project/student open afterwards shows no queue UI", async () => {
    fullyGraded.add("s4");
    render(<App />); await login();
    const readsBefore = todayReads();
    await startAt("s4");
    await waitFor(() => expect(finish()).toBeTruthy());
    fireEvent.click(within(finish()!).getByRole("button", { name: "إنهاء جلسة التقييم والعودة إلى لوحة اليوم" }));
    await todayHub();
    await waitFor(() => expect(todayReads()).toBe(readsBefore + 1));                                    // exactly the hub's own mount read
    await settle();
    expect(todayReads()).toBe(readsBefore + 1);
    expect(screen.queryByRole("heading", { level: 2, name: /ملف المشروع/ })).toBeNull();
    // manual path: Projects → open project → students → open s3 by hand → normal profile, no queue UI, no banner
    fireEvent.click(navButton("المشاريع"));
    const open = await screen.findAllByRole("button", { name: "فتح المشروع" });
    fireEvent.click(open[1]);                                                                            // 883589
    await screen.findByRole("region", { name: "مساحة عمل المشروع" });
    fireEvent.click(await screen.findByRole("button", { name: "تقدّم الطلاب" }));
    await screen.findByText(NAMES.s3);
    fireEvent.click(within(screen.getByText(NAMES.s3).closest(".eb-student-card") as HTMLElement).getByRole("button", { name: "فتح ملف الطالب" }));
    await profileOf("s3"); await settle();
    expect(banner()).toBeNull(); expect(finish()).toBeNull(); expect(document.querySelector(".eb-eval-queue-nav")).toBeNull();
  });
});

// Phase 11A hotfix — the profile reports «fully graded» to App from a PASSIVE EFFECT, so App's record of that completion
// is a queued functional update that lands one scheduler task after the CTA is already on screen. A queue move made in
// that gap must not overwrite the queued completion with its render-time copy of the queue (the post-merge CI failure
// of G3/G5: s2 was dropped and the final panel read «1 من 4»). Each case presses the button at a different scheduler
// point right after the CTA commits; setImmediate is the React scheduler's own task source in this environment, so the
// first case lands exactly between the effect and App's re-render.
describe("9G App — a queue move right after the CTA keeps the completion the profile just reported", () => {
  const finish = () => document.querySelector(".eb-eval-finish") as HTMLElement | null;
  const TIMINGS: Record<string, (fn: () => void) => void> = {
    "one scheduler task later": fn => { setImmediate(fn); },
    "two scheduler tasks later": fn => { setImmediate(() => setImmediate(fn)); },
    "a timer later": fn => { setTimeout(fn, 0); },
    "two timers later": fn => { setTimeout(() => setTimeout(fn, 0), 0); }
  };
  /** Press `button()` once, at `when`, after the first commit whose banner contains `ctaText`. */
  function pressAfterCta(ctaText: string, button: () => HTMLElement, when: (fn: () => void) => void) {
    let armed = true;
    const mo = new MutationObserver(() => {
      const b = banner();
      if (!armed || !b || !b.textContent!.includes(ctaText)) return;
      armed = false; mo.disconnect();
      when(() => fireEvent.click(button()));
    });
    mo.observe(document.body, { subtree: true, childList: true, characterData: true });
    return () => mo.disconnect();
  }
  for (const [label, when] of Object.entries(TIMINGS)) {
    it("«الطالب التالي» " + label + " → s2 stays recorded; the final panel reads 2 من 4", async () => {
      render(<App />); await login();
      const stop = pressAfterCta("انتقل إلى الطالب التالي", nextBtn, when);
      try {
        await startAt("s2");
        await profileOf("s3");
      } finally { stop(); }
      await waitFor(() => expect(document.activeElement).toBe(scoreInput("B01")));
      fireEvent.click(nextBtn()); await profileOf("s4");
      await waitFor(() => expect(document.activeElement).toBe(scoreInput("B01")));
      fireEvent.change(scoreInput("B01"), { target: { value: "90" } });
      saveScores();
      await waitFor(() => expect(finish()).toBeTruthy());
      expect(finish()!.getAttribute("data-completed")).toBe("2");
      expect(finish()!.textContent).toContain("تم تقييم 2 من 4 طلاب في هذه الجلسة.");
    });
  }
  it("«العودة إلى آخر طالب في الجلسة» one scheduler task after s3's CTA → s3 stays recorded; the panel reads 2 من 4", async () => {
    fullyGraded.add("s4");
    render(<App />); await login();
    await startAt("s4");
    await waitFor(() => expect(finish()).toBeTruthy());
    fireEvent.click(prevBtn()); await profileOf("s3");
    await waitFor(() => expect(document.activeElement).toBe(scoreInput("B01")));
    const stop = pressAfterCta("لا يوجد طالب آخر في قائمة التقييم", () => within(banner()!).getByRole("button", { name: "العودة إلى آخر طالب في الجلسة: " + NAMES.s4 }), TIMINGS["one scheduler task later"]);
    try {
      fireEvent.change(scoreInput("B01"), { target: { value: "85" } });
      saveScores();
      await profileOf("s4");
    } finally { stop(); }
    await waitFor(() => expect(finish()).toBeTruthy());
    expect(finish()!.getAttribute("data-completed")).toBe("2");
    expect(finish()!.textContent).toContain("تم تقييم 2 من 4 طلاب في هذه الجلسة.");
  });
});

// The containment above, pinned without timing anything out: the test's own controller stands in for the signal Vitest aborts on a
// timeout. Once it aborts, a `settle` in flight rejects and its act scope is closed (the next render commits at once), and a
// `findBy*` in flight rejects even though the text it waits for appears right after.
describe("9G — a step ends with the test that started it", () => {
  it("a settle and a wait in flight both reject once their test's signal aborts; nothing after them runs", async ({ signal }) => {
    expect(testSignal).toBe(signal);                                                                     // each test's own signal
    const timedOut = new AbortController();
    testSignal = timedOut.signal;
    const outcome = (p: PromiseLike<unknown>) => Promise.resolve(p).then(() => "resolved", () => "rejected");   // act returns a thenable
    const late = () => new Promise(r => { setTimeout(() => r("still waiting"), 50); });
    const waiting = outcome(screen.findByText("بعد انتهاء المهلة"));
    const settling = outcome(settle(timedOut.signal));
    testSignal = signal;
    timedOut.abort(new Error("timed out"));
    await new Promise(r => { setTimeout(r, 0); });                                                       // as Vitest moves on to the hooks: far less than settle's 120 ms
    render(<p>بعد انتهاء المهلة</p>);
    expect(document.body.textContent).toContain("بعد انتهاء المهلة");                                    // committed: no act scope left open
    expect(await Promise.race([settling, late()])).toBe("rejected");
    expect(await Promise.race([waiting, late()])).toBe("rejected");
    expect(await Promise.race([outcome(settle(timedOut.signal)), late()])).toBe("rejected");             // and a step its test starts afterwards never runs
  });
});
