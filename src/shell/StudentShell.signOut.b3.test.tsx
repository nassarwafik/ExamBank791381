// @vitest-environment happy-dom
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";
import StudentShell from "./StudentShell";
import { writeJournal, readJournal } from "../student/exam/answerJournal";
import { rememberStrictExit, pendingStrictExit } from "../student/exam/strictExitMarker";

// B3 (docs/enterprise-shared-device-protection-b3.md §3.3) — the student's own «تسجيل الخروج» on a shared device. Only APIs that
// existed before B3 are used, so the file also runs against the baseline shell (fail-first). Synthetic ids and answers only.
const DAY = 24 * 3600 * 1000;
const tokenFor = (sub: string) => btoa(JSON.stringify({ ver: 2, role: "student", sub, sv: 1 })).replace(/=+$/, "") + ".sig";
const TOKEN_B = tokenFor("student-b");
const text = (value: string) => ({ kind: "text", value });
// endsInMs: the time left before the attempt's known end when the copy is written (none: no known end).
const copy = (studentId: string, assignmentId: string, value: string, endsInMs?: number) =>
  writeJournal({ studentId, assignmentId, attempt: { attemptNumber: 1, startedAt: "2026-01-01T10:00:00.000Z" }, generation: 0, base: {}, answers: { q1: text(value) }, ...(endsInMs !== undefined ? { endsInMs } : {}) } as never);
// A copy written `daysAgo` days ago for an attempt that ended `endedDaysAgo` days ago.
function oldCopy(studentId: string, assignmentId: string, value: string, daysAgo: number, endedDaysAgo: number) {
  const now = Date.now(), clock = vi.spyOn(Date, "now").mockReturnValue(now - daysAgo * DAY);
  copy(studentId, assignmentId, value, (daysAgo - endedDaysAgo) * DAY);
  clock.mockRestore();
}
const value = (sid: string, aid: string) => ((readJournal(sid, aid)?.answers.q1 as { value?: string } | undefined)?.value) ?? null;
function signedInAs(token: string, onLogout = vi.fn()) {
  sessionStorage.setItem("examBankBuilderToken", token);
  render(<StudentShell studentName="طالب تجريبي" sessionToken={token} onLogout={onLogout}><p>x</p></StudentShell>);
  return onLogout;
}
const logoutButton = () => screen.getAllByRole("button", { name: /تسجيل الخروج/ }).find(b => b.className.includes("student-logout"))!;

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); globalThis.fetch = vi.fn(() => Promise.resolve(new Response("{}"))) as never; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); sessionStorage.clear(); });

describe("B3 — the student's own sign-out on a shared device", () => {
  it("B signs out: A's copy that may still be sent stays for A; A's copy of an attempt over for days leaves; B signs out at once (nothing of B's unsent)", () => {
    copy("student-a", "asg1", "إجابة أ ما زالت تنتظر");                 // A's attempt has no known end: A may come back to send it
    oldCopy("student-a", "asg2", "إجابة أ القديمة", 6, 5);               // that attempt ended 5 days ago: nothing can send it any more
    const onLogout = signedInAs(TOKEN_B);
    fireEvent.click(logoutButton());
    expect(onLogout).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(value("student-a", "asg1")).toBe("إجابة أ ما زالت تنتظر");
    expect(value("student-a", "asg2")).toBeNull();
    expect(Object.keys(localStorage).filter(k => k.startsWith("examBankAnswerJournal"))).toHaveLength(1);
  });

  it("B has an unsent copy: the sign-out asks first; «البقاء» keeps everything and B stays signed in; «الخروج وحذفها» removes B's copy only", async () => {
    copy("student-a", "asg1", "إجابة أ");
    copy("student-b", "asg1", "إجابة ب لم تُرسل");
    const onLogout = signedInAs(TOKEN_B);
    fireEvent.click(logoutButton());
    expect(await screen.findByText(/إجابات لك لم تصل إلى الخادم بعد/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "البقاء" }));
    await waitFor(() => expect(screen.queryByText(/إجابات لك لم تصل إلى الخادم بعد/)).toBeNull());
    expect(onLogout).not.toHaveBeenCalled();
    expect(value("student-b", "asg1")).toBe("إجابة ب لم تُرسل");
    expect(sessionStorage.getItem("examBankBuilderToken")).toBe(TOKEN_B);
    fireEvent.click(logoutButton());
    fireEvent.click(await screen.findByRole("button", { name: "الخروج وحذفها" }));
    await waitFor(() => expect(onLogout).toHaveBeenCalledTimes(1));
    expect(value("student-b", "asg1")).toBeNull();
    expect(value("student-a", "asg1")).toBe("إجابة أ");
  });

  it("a student's pages opening (a sign-in) remove every copy no longer needed, and only those", () => {
    oldCopy("student-a", "asg2", "انتهت محاولتها", 6, 5);
    copy("student-a", "asg1", "ما زالت تنتظر", DAY);
    signedInAs(TOKEN_B);
    expect(Object.keys(localStorage).filter(k => k.startsWith("examBankAnswerJournal"))).toHaveLength(1);   // before any read of them
    expect(value("student-a", "asg2")).toBeNull();
    expect(value("student-a", "asg1")).toBe("ما زالت تنتظر");
  });

  it("PIN: the sign-out keeps the strict-exit markers (B2: an exited strict attempt is never continued after signing in again)", () => {
    rememberStrictExit("asg1", { attemptNumber: 1, startedAt: "2026-01-01T10:00:00.000Z", attemptEpoch: 1 }, "student-b");
    const onLogout = signedInAs(TOKEN_B);
    fireEvent.click(logoutButton());
    expect(onLogout).toHaveBeenCalledTimes(1);
    sessionStorage.clear();
    expect(pendingStrictExit("asg1", "student-b")).not.toBeNull();
  });
});
