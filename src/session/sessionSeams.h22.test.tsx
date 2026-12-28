// @vitest-environment happy-dom
//
// H2-2 — PINS (not fail-first) of the seams between useTeacherSession and the page: what the session tells App to start, and the two retries
// App only passes on. Short waits, so a broken seam fails on its assertion and not on a time limit.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "../App";
import { TEACHER_SESSION_EXPIRED_EVENT } from "../teacherFetch";

const SOON = { timeout: 1500 };
const res = (status: number, body: unknown) => Promise.resolve({ status, ok: status < 300, json: async () => body } as Response);
const teacher = (access: unknown) => ({ ok: true, role: "teacher", displayName: "المعلم", access });
const OPEN = { status: "ok", enforced: false, capabilities: [] };

function install(session: () => Promise<Response>) {
  const urls: string[] = [];
  globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
    urls.push(String(input));
    if (String(input).includes("/api/teacher-profile")) return res(200, { ok: true, profile: { teacherId: "t1", displayName: "المعلم" } });
    return String(input).includes("/api/platform-session") ? session() : res(200, { ok: true, projects: [], byProject: {} });
  }) as unknown as typeof fetch;
  return urls;
}
const probes = (urls: string[]) => urls.filter(u => u.includes("/api/platform-session")).length;

beforeEach(() => {
  sessionStorage.clear(); localStorage.clear();
  sessionStorage.setItem("examBankBuilderToken", "teacher-token");
  sessionStorage.setItem("examBankSessionRole", "teacher");
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("H2-2 pin — the session's seams", () => {
  it("before the server confirms a stored teacher session, the session check is the only request; the unread messages follow it", async () => {
    let answer: (r: Response) => void = () => undefined;
    const urls = install(() => new Promise(done => { answer = done; }));
    render(<App />);
    await new Promise(done => setTimeout(done, 100));
    expect(urls).toEqual(["/api/platform-session"]);
    answer(await res(200, teacher(OPEN)));
    await waitFor(() => expect(urls.some(u => u.includes("kind=unread-summary"))).toBe(true), SOON);
  }, 20000);

  it("«إعادة المحاولة» of the session check asks the server again", async () => {
    const urls = install(() => res(503, {}));
    render(<App />);
    const retry = await screen.findByRole("button", { name: "إعادة المحاولة" }, SOON);
    expect(probes(urls)).toBe(1);
    fireEvent.click(retry);
    await waitFor(() => expect(probes(urls)).toBe(2), SOON);
  }, 20000);

  it("«إعادة المحاولة» of an unavailable access asks the server again", async () => {
    const urls = install(() => res(200, teacher({ status: "unavailable", capabilities: [] })));
    render(<App />);
    const retry = await screen.findByRole("button", { name: "إعادة المحاولة" }, { timeout: 15000 });
    expect(probes(urls)).toBe(1);
    fireEvent.click(retry);
    await waitFor(() => expect(probes(urls)).toBe(2), SOON);
  }, 20000);

  it("an ended session takes the teacher's recovery draft off the computer", async () => {
    const DRAFT = "ExamBank791381-Recovery-V2:t1";
    localStorage.setItem(DRAFT, "{}");
    install(() => res(200, teacher({ status: "unavailable", capabilities: [] })));
    render(<App />);
    await screen.findByRole("button", { name: "إعادة المحاولة" }, { timeout: 15000 });
    await new Promise(done => setTimeout(done, 100));                       // the profile (whose draft it is) has arrived
    expect(localStorage.getItem(DRAFT)).toBe("{}");
    window.dispatchEvent(new CustomEvent(TEACHER_SESSION_EXPIRED_EVENT));
    await waitFor(() => expect(document.querySelector("form.auth-form")).toBeTruthy(), SOON);
    expect(localStorage.getItem(DRAFT)).toBeNull();
  }, 20000);
});
