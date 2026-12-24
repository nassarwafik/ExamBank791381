// @vitest-environment happy-dom
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";
import StudentShell from "./StudentShell";
import { writeJournal, readJournal } from "../student/exam/answerJournal";
import { SIGN_OUT_LAB_LINE } from "../student/exam/sharedDevice";

// O4 (docs/enterprise-school-lab-mode-o4.md) — the student's own «تسجيل الخروج» when some of their unsent answers are kept in this tab only
// («وضع مختبر المدرسة»): never a silent loss — the question is asked (with one more line: they leave with the tab too), «البقاء» keeps them
// and the student stays signed in (open the assignment to send them), «الخروج وحذفها» removes the student's own copies, in the tab and on
// the device. Synthetic ids and answers only.
const tokenFor = (sub: string) => btoa(JSON.stringify({ ver: 2, role: "student", sub, sv: 1 })).replace(/=+$/, "") + ".sig";
const TOKEN_B = tokenFor("student-b");
const copy = (studentId: string, assignmentId: string, value: string, perTab?: boolean) =>
  writeJournal({ studentId, assignmentId, attempt: { attemptNumber: 1, startedAt: "2026-01-01T10:00:00.000Z" }, generation: 0, base: {}, answers: { q1: { kind: "text", value } }, ...(perTab ? { perTab } : {}) } as never);
const value = (sid: string, aid: string) => ((readJournal(sid, aid)?.answers.q1 as { value?: string } | undefined)?.value) ?? null;
const journalKeys = (s: Storage) => Object.keys(s).filter(k => k.startsWith("examBankAnswerJournal"));
function signedInAs(token: string, onLogout = vi.fn()) {
  sessionStorage.setItem("examBankBuilderToken", token);
  render(<StudentShell studentName="طالب تجريبي" sessionToken={token} onLogout={onLogout}><p>x</p></StudentShell>);
  return onLogout;
}
const logoutButton = () => screen.getAllByRole("button", { name: /تسجيل الخروج/ }).find(b => b.className.includes("student-logout"))!;

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); globalThis.fetch = vi.fn(() => Promise.resolve(new Response("{}"))) as never; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); sessionStorage.clear(); });

describe("O4 — the sign-out with unsent answers kept in this tab", () => {
  it("asks first, saying they leave with the tab; «البقاء» keeps them and B stays signed in; «الخروج وحذفها» removes B's copies only", async () => {
    copy("student-b", "asg1", "ب في التبويب", true);
    copy("student-b", "asg2", "ب على الجهاز");
    copy("student-a", "asg1", "أ في التبويب", true);
    const onLogout = signedInAs(TOKEN_B);
    fireEvent.click(logoutButton());
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("إجابات لك لم تصل إلى الخادم بعد");
    expect(dialog.textContent).toContain(SIGN_OUT_LAB_LINE);
    fireEvent.click(screen.getByRole("button", { name: "البقاء" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(onLogout).not.toHaveBeenCalled();
    expect(value("student-b", "asg1")).toBe("ب في التبويب");
    expect(sessionStorage.getItem("examBankBuilderToken")).toBe(TOKEN_B);
    fireEvent.click(logoutButton());
    fireEvent.click(await screen.findByRole("button", { name: "الخروج وحذفها" }));
    await waitFor(() => expect(onLogout).toHaveBeenCalledTimes(1));
    expect(value("student-b", "asg1")).toBeNull();
    expect(value("student-b", "asg2")).toBeNull();
    expect(value("student-a", "asg1")).toBe("أ في التبويب");
    expect(journalKeys(sessionStorage)).toHaveLength(1);
  });

  it("nothing of B's unsent (only A's tab copy): B signs out at once, without a question, and A's copy stays", () => {
    copy("student-a", "asg1", "أ", true);
    const onLogout = signedInAs(TOKEN_B);
    fireEvent.click(logoutButton());
    expect(onLogout).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(value("student-a", "asg1")).toBe("أ");
  });

  it("PIN — B's unsent answers on the device only: the question has no lab line", async () => {
    copy("student-b", "asg1", "ب على الجهاز");
    signedInAs(TOKEN_B);
    fireEvent.click(logoutButton());
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("إجابات لك لم تصل إلى الخادم بعد");
    expect(dialog.textContent).not.toContain("مختبر المدرسة");
  });
});
