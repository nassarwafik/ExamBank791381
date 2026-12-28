// H2-0 (docs/enterprise-h2-code-architecture.md §6) — the shared harness of the App.tsx CHARACTERIZATION PINS (src/App.*.h20.test.tsx).
// The pins describe what the REAL App does today, so that the H2 extraction phases can move its code without changing it. They are pins,
// not fail-first tests: they pass on the baseline by construction. Everything is observed from outside the component — the requests it
// sends, what is on the page, what is in the browser's storage — and never by reading its source, so a move keeps them valid.
import type { ComponentType } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterAll, expect, vi } from "vitest";
import type { ExamDraft, ExamPlan, ExamQuestion } from "../App";
import { SAVE_LABELS } from "../teacher/saveLabels";

// The page scrolls to the exam 40 or 80 ms after it opens or changes its view. A file whose last test ends sooner loses its document under
// that timer («document is not defined», an unhandled error that fails the whole run), so the document stays until the last one has fired.
afterAll(() => new Promise<void>(done => { setTimeout(done, 150); }));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;
export type Sent = { url: string; method: string; headers: Headers; body: Json };
type Handler = (sent: Sent) => Response | Promise<Response>;

export const json = (status: number, body: unknown, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });
export const ok = (body: Record<string, unknown> = {}) => json(200, { ok: true, ...body });
/** A gateway's HTML page: a body that is not JSON. */
export const html = (status: number) => new Response("<html>gateway</html>", { status });

export const PROFILE = { teacherId: "t1", displayName: "أ. أحمد", hasCustomName: false, avatarId: "", profilePhoto: null, updatedAt: "" };

/** Every request of the page, in order, and the answers a test chose. Keys are «METHOD /api/path» (the query string is ignored). */
export function installApi(routes: Record<string, Handler> = {}) {
  const sent: Sent[] = [];
  const table: Record<string, Handler> = {
    "GET /api/platform-session": () => ok({ role: "teacher", displayName: "أ. أحمد" }),
    "GET /api/teacher-profile": () => ok({ profile: PROFILE }),
    "GET /api/project-tracker": () => ok({ projects: [], totalReadyForReview: 0, byProject: {} }),
    "GET /api/messages": () => ok({ totalUnread: 0, capped: false }),
    ...routes
  };
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method || "GET").toUpperCase();
    const item: Sent = { url, method, headers: new Headers(init?.headers || {}), body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined };
    sent.push(item);
    const handler = table[method + " " + url.split("?")[0]];
    return handler ? handler(item) : ok();
  }) as unknown as typeof fetch;
  return {
    sent,
    routes: table,
    /** The requests to one route, oldest first. */
    to: (key: string) => sent.filter(s => s.method + " " + s.url.split("?")[0] === key),
    bodies: (key: string) => sent.filter(s => s.method + " " + s.url.split("?")[0] === key).map(s => s.body)
  };
}
export type Api = ReturnType<typeof installApi>;

/** A promise a test settles itself (to look at the page while a request is in flight). */
export function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(r => { resolve = r; });
  return { promise, resolve };
}

export const TOKEN = "teacher-token";
export function storeTeacherSession() {
  sessionStorage.setItem("examBankBuilderToken", TOKEN);
  sessionStorage.setItem("examBankSessionRole", "teacher");
  sessionStorage.setItem("examBankSessionDisplayName", "أ. أحمد");
}

/** A clean browser: empty storage, the CLASSIC builder layout (the flat exam's own page), and the DOM functions happy-dom lacks. */
export function resetBrowser() {
  sessionStorage.clear();
  localStorage.clear();
  localStorage.setItem("tadris.studio.layout", "classic");
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, onchange: null, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
  (window as unknown as { scrollTo: () => void }).scrollTo = () => {};
}

/** The first render of a file also loads the page's lazy chunks: give the queries that wait for them room, never a fixed sleep. */
export const LOAD = { timeout: 15000 };
export const click = async (el: Element | null | undefined) => {
  expect(el, "the control to click").toBeTruthy();
  await act(async () => { fireEvent.click(el as Element); });
};
export const change = async (el: Element | null | undefined, value: string) => {
  expect(el, "the field to change").toBeTruthy();
  await act(async () => { fireEvent.change(el as Element, { target: { value } }); });
};
export const button = (name: string | RegExp, inside: HTMLElement = document.body) => within(inside).getByRole<HTMLButtonElement>("button", { name });
export const notice = () => document.querySelector(".bottom-action-notice")?.textContent ?? null;
export const builderError = () => document.querySelector(".builder-error")?.textContent ?? null;
export const untilNotice = (text: string) => waitFor(() => expect(notice()).toBe(text), LOAD);
export const untilError = (text: string) => waitFor(() => expect(builderError()).toBe(text), LOAD);

export async function openBuilder(App: ComponentType) {
  storeTeacherSession();
  render(<App />);
  await click(await screen.findByRole("button", { name: "باني الامتحان" }, LOAD));
  await screen.findByRole("button", { name: /الامتحانات المحفوظة/ }, LOAD);
}

export const SAVED = { blobName: "exams/e1.json", examId: "E1", title: "امتحان الشبكات", savedAt: "2026-10-01T10:00:00Z", questionCount: 3, totalMarks: 30 };
export const savedExamRoutes = (exam: unknown, item: Record<string, unknown> = SAVED): Record<string, Handler> => ({
  "GET /api/saved-exams": () => ok({ exams: [item] }),
  "POST /api/saved-exams": sent => (sent.body.action === "load" ? ok({ exam, savedAt: item.savedAt }) : ok({ deleted: true })),
  "POST /api/save-exam-artifact": sent => ok({ kind: sent.body.kind, blobName: "exams/saved.json", savedAt: "2026-10-05T10:00:00Z" })
});

/** The builder with one saved flat exam opened from «الامتحانات المحفوظة». */
export async function openFlatExam(App: ComponentType, exam: ExamDraft, routes: Record<string, Handler> = {}) {
  const api = installApi({ ...savedExamRoutes(exam), ...routes });
  await openBuilder(App);
  await click(button(/الامتحانات المحفوظة/));
  await click(await screen.findByRole("button", { name: "فتح وتعديل" }, LOAD));
  await waitFor(() => expect(document.getElementById("generated-exam")).toBeTruthy(), LOAD);
  return api;
}

/** The exam as the page holds it now: exactly what «حفظ الامتحان» sends. */
export async function currentExam(api: Api): Promise<ExamDraft> {
  const before = api.bodies("POST /api/save-exam-artifact").length;
  await click(button(SAVE_LABELS.saveExam));
  await waitFor(() => expect(api.bodies("POST /api/save-exam-artifact").length).toBe(before + 1), LOAD);
  await waitFor(() => expect(button(SAVE_LABELS.saveExam).disabled).toBe(false), LOAD);
  return api.bodies("POST /api/save-exam-artifact")[before].exam as ExamDraft;
}

export const card = (id: string) => document.getElementById("question-" + id) as HTMLElement;
export const cardOrder = () => [...document.querySelectorAll(".question-card")].map(c => c.id.replace(/^question-/, ""));

export const METADATA = { school: "المدرسة الثانوية", subject: "شبكات", grade: "العاشر", className: "2", teacherName: "أ. أحمد", date: "2026-10-01", duration: "90 دقيقة", semester: "الأول", generalInstructions: "تعليمات قائمة" };
export const DEFAULT_METADATA = { school: "", subject: "شبكات الاتصال", grade: "", className: "", teacherName: "", date: "", duration: "", semester: "", generalInstructions: "أجب عن جميع الأسئلة، واقرأ السؤال جيدًا قبل الإجابة." };

export function makePlan(over: Partial<ExamPlan> = {}): ExamPlan {
  return {
    title: "خطة الشبكات", originalRequest: "امتحان شبكات من ثلاثة أسئلة", totalQuestions: 3, requestedQuestionCount: 3, totalMarks: 30,
    sectionTargets: { BASIC: 2, INFRASTRUCTURE: 1 }, difficultyTargets: { "1": 0, "2": 2, "3": 0, "4": 1, "5": 0 },
    topicTargets: [{ topic: "IPV4", count: 2 }, { topic: "OSPF", count: 1 }], excludedTopics: [],
    typeTargets: { multipleChoice: 2, fillBlank: 0, wordBank: 0, open: 1 }, minimums: { images: 0, cli: 0, calculations: 0 },
    rules: { excludeNeedsReview: true, avoidSameFamily: true, preferOfficialSources: true, avoidPreviouslyUsed: false, recentExamCount: 0 },
    explanation: "شرح الخطة", ...over
  };
}

export function makeQuestion(id: string, over: Partial<ExamQuestion> = {}): ExamQuestion {
  return {
    examQuestionId: id, origin: "bank", bankQuestionId: "bank-" + id, sourceId: "S-" + id, section: "BASIC", topic: "IPV4", secondaryTopics: ["SUBNET"],
    difficulty: 2, difficultyLabel: "Easy-Medium", familyKey: "family-" + id, hasCLI: false, requiresCalculation: false, presentationType: "open", marks: 10,
    locked: false, text: "نص السؤال " + id, options: [], fields: [], parts: [], answer: { text: "إجابة " + id }, teacherNote: "", aiInstruction: "", wasModified: false,
    image: { exists: false, visible: false, origin: null, assets: [], prompt: null }, history: [], redoStack: [], ...over
  };
}

export function makeExam(questions: ExamQuestion[], over: Partial<ExamDraft> = {}): ExamDraft {
  return {
    schemaVersion: 1, examId: "E1", title: "امتحان الشبكات", originalRequest: "امتحان شبكات من ثلاثة أسئلة", plan: makePlan({ totalQuestions: questions.length }), totalMarks: 30, status: "draft",
    createdAt: "2026-10-01T10:00:00.000Z", updatedAt: "2026-10-01T10:00:00.000Z", metadata: { ...METADATA }, questions,
    summary: { sections: { BASIC: questions.length }, difficulty: { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 }, topics: {}, types: {}, images: 0, cli: 0, calculations: 0 },
    warnings: [], revisionHistory: [], ...over
  };
}

/** Freezes the clock's DATE only (timers keep running), so a document stamped with «now» can be compared whole. */
export const NOW = "2026-12-01T08:30:00.000Z";
export function freezeDate() { vi.useFakeTimers({ toFake: ["Date"], now: new Date(NOW) }); }
