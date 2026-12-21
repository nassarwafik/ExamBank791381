// @vitest-environment happy-dom
//
// Assignment creation through the REAL AssignmentsPanel: one request key per wizard submission (the class-creation pattern, D3).
// The same key goes with every class's create and is kept for a retry while the wizard stays open — a retry after a lost response
// names the copy the server already made (api/tests/assignment-create-idempotent.test.js) — and a new submission gets a new key.
// A REQUEST_KEY_CONFLICT answer reads the list again. (A second click while a run is in flight already started nothing before this
// change — the `busy` guard; that test is a pin, and a second request that did reach the server is answered by the key.)
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";
import AssignmentsPanel from "./AssignmentsPanel";

const KEY = /^[A-Za-z0-9][A-Za-z0-9_-]{7,63}$/;
const CLASSES = [
  { classId: "c1", name: "الحادي عشر", grade: "11", active: true, status: "active" },
  { classId: "c2", name: "العاشر", grade: "10", active: true, status: "active" }
];
const SAVED = [{ blobName: "exams/e3.json", examId: "e3", title: "امتحان الكسور", savedAt: "", questionCount: 4, totalMarks: 40 }];
const EXAM = { examId: "e3", title: "امتحان الكسور", totalMarks: 40, questions: ["س١", "س٢", "س٣", "س٤"].map((text, i) => ({ examQuestionId: "q" + i, text, marks: 10, presentationType: "open" })) };
type Call = { url: string; method: string; body: Record<string, unknown> };
let calls: Call[] = [], lose = new Set<string>(), conflict = new Set<string>(), hold: Promise<void> | null = null;
const json = (body: unknown, status = 200) => Promise.resolve({ ok: status < 400, status, headers: new Headers(), json: async () => body } as unknown as Response);
async function routed(input: RequestInfo | URL, init?: RequestInit) {
  const url = String(input), method = (init?.method || "GET").toUpperCase(), body = init?.body ? JSON.parse(String(init.body)) : {};
  calls.push({ url, method, body });
  if (url === "/api/assignment-progress") return json({ ok: true, progress: [] });
  if (url.startsWith("/api/assignments") && method === "GET") return json({ ok: true, assignments: [] });
  if (url === "/api/assignments" && body.action === "create") {
    if (hold) await hold;
    if (lose.has(String(body.classId))) throw new TypeError("Failed to fetch");                // the response was lost on the way back
    if (conflict.has(String(body.classId))) return json({ ok: false, code: "REQUEST_KEY_CONFLICT", error: "أُنشئ هذا الواجب في هذا الصف من قبل بقيم مختلفة، ولم يُنشأ مرة ثانية. راجع قائمة الواجبات." }, 409);
    const c = CLASSES.find(x => x.classId === body.classId)!;
    return json({ ok: true, assignment: { assignmentId: "A-" + body.classId, classId: body.classId, className: c.name, title: body.title, instructions: "", status: "draft", openAt: body.openAt, dueAt: body.dueAt, questionCount: 4, totalMarks: 40, maxAttempts: 1 } });
  }
  if (url.startsWith("/api/saved-exams") && method === "GET") return json({ ok: true, exams: SAVED });
  if (url.startsWith("/api/saved-exams")) return json({ ok: true, exam: EXAM });
  return json({ ok: true });
}
beforeEach(() => { calls = []; lose = new Set(); conflict = new Set(); hold = null; (window as unknown as { scrollTo: () => void }).scrollTo = () => {}; globalThis.fetch = vi.fn(routed) as unknown as typeof fetch; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const creates = () => calls.filter(c => c.method === "POST" && c.body.action === "create").map(c => ({ classId: c.body.classId, requestKey: c.body.requestKey }));
const listReads = () => calls.filter(c => c.method === "GET" && c.url.startsWith("/api/assignments")).length;
async function openWizard() {
  fireEvent.click((await screen.findAllByRole("button", { name: "إنشاء واجب" }))[0]);
  const w = await screen.findByRole("region", { name: "إنشاء واجب جديد" });
  await waitFor(() => expect(within(w).getAllByRole("option").length).toBeGreaterThan(1));
  fireEvent.change(within(w).getByLabelText("اختيار الامتحان"), { target: { value: "exams/e3.json" } });
  await within(w).findByText("4 سؤال · 40 علامة");
  fireEvent.click(within(w).getByRole("button", { name: "التالي" }));
  return w;
}
const toReview = (w: HTMLElement) => fireEvent.click(within(w).getByRole("button", { name: /المراجعة/ }));
const closed = () => waitFor(() => expect(screen.queryByRole("region", { name: "إنشاء واجب جديد" })).toBeNull());

describe("assignment create — one request key per submission", () => {
  it("sends one key for every class; a retry after a lost response sends the SAME key; the next submission a new one", async () => {
    render(<AssignmentsPanel token="t" classes={CLASSES as never} currentExam={null} />);
    const w = await openWizard();
    fireEvent.click(within(w).getByRole("checkbox", { name: "كل الصفوف" }));
    toReview(w);
    lose = new Set(["c2"]);
    fireEvent.click(within(w).getByRole("button", { name: "إنشاء الواجب (نسختان)" }));
    await waitFor(() => expect(creates()).toHaveLength(2));
    await screen.findByText(/تعذر إنشاء الواجب لـ العاشر/);
    const [c1, c2] = creates();
    expect(c1.requestKey).toMatch(KEY);
    expect(c2.requestKey).toBe(c1.requestKey);                                                       // one submission, one key
    lose = new Set();
    fireEvent.click(within(screen.getByRole("region", { name: "إنشاء واجب جديد" })).getByRole("button", { name: "إنشاء الواجب" }));
    await waitFor(() => expect(creates()).toHaveLength(3));
    expect(creates()[2]).toEqual({ classId: "c2", requestKey: c1.requestKey });                     // the retry names the same request
    await closed();
    const again = await openWizard();
    toReview(again);
    fireEvent.click(within(again).getByRole("button", { name: "إنشاء الواجب" }));
    await waitFor(() => expect(creates()).toHaveLength(4));
    expect(creates()[3].requestKey).toMatch(KEY);
    expect(creates()[3].requestKey).not.toBe(c1.requestKey);                                        // a new submission, a new key
  });

  it("a wizard left after a failure and opened again starts a new submission (a new key)", async () => {
    render(<AssignmentsPanel token="t" classes={CLASSES as never} currentExam={null} />);
    const w = await openWizard();
    toReview(w);
    lose = new Set(["c1"]);
    fireEvent.click(within(w).getByRole("button", { name: "إنشاء الواجب" }));
    await screen.findByText(/تعذر إنشاء الواجب لـ الحادي عشر/);
    const first = creates()[0].requestKey;
    fireEvent.click(within(screen.getByRole("region", { name: "إنشاء واجب جديد" })).getByRole("button", { name: "إغلاق الإنشاء" }));
    await closed();
    lose = new Set();
    const again = await openWizard();
    toReview(again);
    fireEvent.click(within(again).getByRole("button", { name: "إنشاء الواجب" }));
    await waitFor(() => expect(creates()).toHaveLength(2));
    expect(creates()[1].requestKey).toMatch(KEY);
    expect(creates()[1].requestKey).not.toBe(first);
  });

  it("a second click while the create is in flight starts nothing (pin)", async () => {
    render(<AssignmentsPanel token="t" classes={CLASSES as never} currentExam={null} />);
    const w = await openWizard();
    toReview(w);
    let release = () => {};
    hold = new Promise<void>(r => { release = r; });
    const button = within(w).getByRole("button", { name: "إنشاء الواجب" });
    fireEvent.click(button); fireEvent.click(button);
    await waitFor(() => expect(creates()).toHaveLength(1));
    release(); hold = null;
    await closed();
    expect(creates()).toHaveLength(1);
  });

  it("a REQUEST_KEY_CONFLICT answer is shown and the list is read again (the copy already made appears)", async () => {
    render(<AssignmentsPanel token="t" classes={CLASSES as never} currentExam={null} />);
    const w = await openWizard();
    toReview(w);
    const before = listReads();
    conflict = new Set(["c1"]);
    fireEvent.click(within(w).getByRole("button", { name: "إنشاء الواجب" }));
    expect(await screen.findByText(/أُنشئ هذا الواجب في هذا الصف من قبل بقيم مختلفة/)).toBeTruthy();
    await waitFor(() => expect(listReads()).toBe(before + 1));
  });
});
