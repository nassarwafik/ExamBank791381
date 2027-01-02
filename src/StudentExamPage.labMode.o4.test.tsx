// @vitest-environment happy-dom
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, fireEvent, waitFor, screen } from "@testing-library/react";
import StudentExamPage from "./StudentExamPage";
import { readJournal } from "./student/exam/answerJournal";

// O4 (docs/enterprise-school-lab-mode-o4.md) — the REAL StudentExamPage with an assignment whose class is in «وضع مختبر المدرسة»
// (`labMode: true` from student-assignment): the copy of unsent answers is kept in this tab only, restored and sent from there on the
// next open in the same tab, gone with the tab — never before the tab warns; without lab mode the copy is kept on the device exactly as
// before (D1 harness, mocked fetch, synthetic data).

const START = "2026-01-01T10:00:00.000Z";
const SERVER_NOW = "2026-01-01T10:30:00.000Z";
const legacyState = {
  attemptsUsed: 0, allowedAttempts: 1, canAttempt: true, dueClosed: false, availability: "open", openAt: "", effectiveDueAt: "",
  durationMinutes: 0, timed: false, attemptModelVersion: 0, requiresStart: false, serverNow: SERVER_NOW,
  activeAttempt: { attemptNumber: 1, startedAt: START, endsAt: "", status: "started" }, effectiveAttemptEndsAt: "", attemptExpired: false,
  canStartAttempt: false, canWrite: true, draftAnswers: {}, draftSavedAt: "", draftRevision: 0, latestResult: null, attempts: []
};
const exam = { title: "امتحان", metadata: {}, presentationTheme: "classic",
  sections: [{ id: "s1", title: "القسم", gradingPolicy: "all", questions: [
    { examQuestionId: "q1", presentationType: "shortAnswer", text: "السؤال الأول", marks: 50 },
    { examQuestionId: "q2", presentationType: "shortAnswer", text: "السؤال الثاني", marks: 50 }] }] };
const assignment = { assignmentId: "asg1", title: "واجب", instructions: "", openAt: "", dueAt: "", effectiveDueAt: "", maxAttempts: 1, durationMinutes: 0, requiresStart: false, timed: false, questionCount: 2, totalMarks: 100, exam };
const labAssignment = { ...assignment, labMode: true };
const tokenFor = (sub: string) => btoa(JSON.stringify({ ver: 2, role: "student", sub, sv: 1 })).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") + ".sig";
const S1 = tokenFor("stu-1");
const answerValue = (a: unknown) => (a as { value?: string } | undefined)?.value;

const json = (status: number, body: unknown) => Promise.resolve({ ok: status >= 200 && status < 300, status, json: async () => body } as Response);
let saves: Array<Record<string, unknown>> = [];
let serverState: Record<string, unknown> = legacyState, startState: Record<string, unknown> = legacyState;
let saveHandler: (n: number) => Promise<Response>;
function installFetch() {
  saves = [];
  (globalThis as { fetch?: unknown }).fetch = vi.fn((url: string, init?: RequestInit) => {
    const method = (init && init.method) || "GET";
    if (url.includes("/api/student-submission/")) {
      if (method === "GET") return json(200, { ok: true, state: serverState });
      const b = init && init.body ? JSON.parse(String(init.body)) : {};
      if (b.action === "saveDraft") { saves.push(b); return saveHandler(saves.length); }
      if (b.action === "startAttempt") return json(200, { ok: true, state: startState });
      if (b.action === "submit") { return json(200, { ok: true, result: { attemptNumber: 1, submittedAt: SERVER_NOW, score: 1, totalMarks: 100, percentage: 1, manualReviewMarks: 0, finalized: true }, state: { ...serverState, activeAttempt: null, attemptsUsed: 1, canWrite: false, canAttempt: false } }); }
      return json(200, { ok: true, state: serverState });
    }
    if (url.includes("/api/student-assignment/")) return json(200, { ok: true, assignment: { ...assignment, requiresStart: false } });
    return json(404, { ok: false, error: "not found" });
  }) as unknown as typeof fetch;
}
const setOnline = (value: boolean) => Object.defineProperty(navigator, "onLine", { configurable: true, value });
function mount(token = S1, asg: unknown = labAssignment) {
  return render(<StudentExamPage token={token} assignment={asg as never} studentName="أحمد" className="ص" onBack={() => {}} onLogout={() => {}} />);
}
async function typeFirst(r: ReturnType<typeof mount>, value: string) {
  const ta = (await r.findAllByPlaceholderText("اكتب إجابتك هنا..."))[0] as HTMLTextAreaElement;
  fireEvent.change(ta, { target: { value } });
}
// Offline: the edit cannot reach the server; the page is then closed (unmounted) with the answer unsent.
// FU2 — the 900 ms wait runs on a faked clock that still advances on its own: the same window (the 800 ms autosave debounce fires
// inside it and is skipped offline), without waiting for it in real time. The real clock is back before the caller goes on.
async function typeOfflineAndClose(value: string, token = S1, asg: unknown = labAssignment) {
  vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "performance"] });
  try {
    setOnline(false);
    const r = mount(token, asg);
    await typeFirst(r, value);
    await vi.advanceTimersByTimeAsync(900);                           // past the autosave debounce: skipped offline
    expect(saves.length).toBe(0);
    cleanup();
    setOnline(true);
  } finally { vi.useRealTimers(); }
}
const journalOf = (sub = "stu-1") => readJournal<unknown>(sub, "asg1");

beforeEach(() => {
  (window as unknown as { scrollTo: () => void }).scrollTo = () => {};
  try { localStorage.clear(); sessionStorage.clear(); } catch { /* ignore */ }
  setOnline(true);
  serverState = legacyState; startState = legacyState;
  installFetch();
  saveHandler = n => json(200, { ok: true, savedAt: SERVER_NOW, draftRevision: n, serverNow: SERVER_NOW });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

const journalKeys = (s: Storage) => Object.keys(s).filter(k => k.startsWith("examBankAnswerJournal"));
const unload = () => { const e = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; };

beforeEach(() => {
  (window as unknown as { scrollTo: () => void }).scrollTo = () => {};
  try { localStorage.clear(); sessionStorage.clear(); } catch { /* ignore */ }
  setOnline(true);
  serverState = legacyState; startState = legacyState;
  installFetch();
  saveHandler = n => json(200, { ok: true, savedAt: SERVER_NOW, draftRevision: n, serverNow: SERVER_NOW });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

describe("O4 — the exam page in lab mode", () => {
  it("offline edit → page closed: the copy is in this tab only (nothing on the device); reopened in the same tab: restored, saved, removed once confirmed", async () => {
    await typeOfflineAndClose("إجابة في مختبر المدرسة");
    expect(journalKeys(localStorage)).toEqual([]);
    expect(journalKeys(sessionStorage)).toHaveLength(1);
    expect(answerValue(journalOf()!.answers.q1)).toBe("إجابة في مختبر المدرسة");
    mount();
    await waitFor(() => expect(saves.length).toBe(1), { timeout: 4000 });
    expect(answerValue((saves[0].answers as Record<string, unknown>).q1)).toBe("إجابة في مختبر المدرسة");
    await waitFor(() => expect(journalOf()).toBeNull());
    expect(journalKeys(sessionStorage)).toEqual([]);
  });

  it("the tab asks before closing while the answer is unsent — on the exam page and after leaving it — and no longer once the server has it", async () => {
    setOnline(false);
    const r = mount();
    await typeFirst(r, "لم تصل بعد");
    expect(unload()).toBe(true);                       // the exam page (and the tab guard)
    cleanup();                                          // the page is left with the answer unsent
    expect(unload()).toBe(true);                       // the tab guard alone (portal, Reader, sign-in page)
    setOnline(true);
    mount();
    await waitFor(() => expect(saves.length).toBe(1), { timeout: 4000 });
    await waitFor(() => expect(journalOf()).toBeNull());
    cleanup();
    expect(unload()).toBe(false);
  });

  it("the tab closed (its storage gone): nothing is restored on the device — the owner's «gone with the tab» — and another student never sees it", async () => {
    await typeOfflineAndClose("في التبويب فقط");
    expect(readJournal("stu-2", "asg1")).toBeNull();
    sessionStorage.clear();                             // a new tab / the browser closed
    mount();
    await new Promise(res => setTimeout(res, 400));
    expect(saves.length).toBe(0);
    expect(screen.queryByTestId("journal-restored")).toBeNull();
  });

  it("PIN — without lab mode (absent / false / not a boolean) the copy is kept on the device as before, and the tab holds none", async () => {
    for (const asg of [assignment, { ...assignment, labMode: false }, { ...assignment, labMode: "true" }]) {
      localStorage.clear(); sessionStorage.clear();
      await typeOfflineAndClose("على الجهاز", S1, asg);
      expect(journalKeys(sessionStorage), JSON.stringify((asg as { labMode?: unknown }).labMode)).toEqual([]);
      expect(journalKeys(localStorage)).toHaveLength(1);
      expect(answerValue(journalOf()!.answers.q1)).toBe("على الجهاز");
    }
  });

  // Review Fix 1 (R28) — the page stays mounted while the assignment it was given changes its labMode (StudentPortal passes the payload it
  // fetched again, the same assignment): the next copy follows the new setting.
  it("the assignment's labMode changes while the page stays mounted: the next copy follows it", async () => {
    setOnline(false);
    const r = mount(S1, assignment);
    await typeFirst(r, "على الجهاز أولًا");
    await waitFor(() => expect(journalKeys(localStorage)).toHaveLength(1));
    expect(journalKeys(sessionStorage)).toEqual([]);
    r.rerender(<StudentExamPage token={S1} assignment={labAssignment as never} studentName="أحمد" className="ص" onBack={() => {}} onLogout={() => {}} />);
    await typeFirst(r, "في التبويب الآن");
    await waitFor(() => expect(journalKeys(sessionStorage)).toHaveLength(1));
    expect(journalKeys(localStorage)).toEqual([]);
    expect(answerValue(journalOf()!.answers.q1)).toBe("في التبويب الآن");
  });

  it("lab mode turned on by the teacher while a device copy waits: it is restored, then kept in the tab and removed from the device", async () => {
    await typeOfflineAndClose("من قبل", S1, assignment);
    expect(journalKeys(localStorage)).toHaveLength(1);
    setOnline(false);
    const r = mount();                                   // the class is in lab mode now
    await waitFor(async () => expect(((await r.findAllByPlaceholderText("اكتب إجابتك هنا..."))[0] as HTMLTextAreaElement).value).toBe("من قبل"));
    await typeFirst(r, "من قبل وبعد");
    await waitFor(() => expect(journalKeys(sessionStorage)).toHaveLength(1));
    expect(journalKeys(localStorage)).toEqual([]);
    expect(answerValue(journalOf()!.answers.q1)).toBe("من قبل وبعد");
  });
});
