// @vitest-environment happy-dom
//
// P2 (initial bundle headroom) — the REAL App with the teacher's app shell as its own chunk:
//  - a teacher's sign-in waits for the shell's chunk, so the workspace appears without a loading step (PIN: unchanged behaviour);
//  - a stored teacher session starts loading the shell while the server validates it (before the validation answer arrives);
//  - a student never loads the teacher's shell.
// Each test starts from a fresh module registry (a fresh page: nothing preloaded).
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, configure } from "@testing-library/react";

configure({ asyncUtilTimeout: 5000 });   // the first lazy import in a cold worker transforms whole module trees (see AppShell.test.tsx)

const LOADING = "جارٍ تحميل مساحة المعلم...";
const res = (status: number, body: unknown) => Promise.resolve({ status, ok: status >= 200 && status < 300, json: async () => body } as Response);

function installFetch(role: "teacher" | "student", session?: Promise<Response>) {
  globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/api/platform-login")) return res(200, { ok: true, role, token: role + "-token", displayName: "اسم" });
    if (url.includes("/api/platform-session") && session) return session;
    if (url.includes("/api/student-dashboard")) return res(200, { student: { userId: "s", code: "S", displayName: "اسم", classId: "c", shareAchievements: true }, classroom: { classId: "c", name: "ص", grade: "11", schoolYear: "2026" }, assignments: [], stats: { assigned: 0, completed: 0, average: null } });
    if (url.includes("/api/achievement-feed")) return res(200, { ok: true, posts: [] });
    if (url.includes("/api/student-project-tracker")) return res(200, { ok: true, enrolled: false });
    return res(200, { ok: true });
  }) as unknown as typeof fetch;
}
async function freshApp() {
  vi.resetModules();
  const { default: App } = await import("../App");
  const gate = await import("./teacherAppShellPreload");
  return { App, gate };
}
function login() {
  fireEvent.change(document.querySelector('input[autocomplete="username"]') as HTMLInputElement, { target: { value: "U" } });
  fireEvent.change(document.querySelector('input[type="password"]') as HTMLInputElement, { target: { value: "pw" } });
  fireEvent.submit(document.querySelector("form.auth-form") as HTMLFormElement);
}
/** Records whether the shell's loading line was EVER in the document (a MutationObserver sees every committed DOM change). */
function watchLoading() {
  const seen = { loading: false };
  const check = () => { if ((document.body.textContent || "").includes(LOADING)) seen.loading = true; };
  const mo = new MutationObserver(check);
  mo.observe(document.body, { childList: true, subtree: true, characterData: true });
  return { seen, stop: () => { check(); mo.disconnect(); } };
}

beforeEach(() => {
  try { sessionStorage.clear(); } catch { /* ignore */ }
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => true })) as unknown as typeof window.matchMedia;
  (window as unknown as { scrollTo: unknown }).scrollTo = () => {};
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("P2 — the teacher's app shell in the real App", () => {
  it("PIN: a teacher's sign-in shows the workspace without a loading step", async () => {
    installFetch("teacher");
    const { App, gate } = await freshApp();
    render(<App />);
    const watch = watchLoading();
    login();
    expect(await screen.findByRole("complementary", { name: "التنقل الرئيسي" })).toBeTruthy();
    watch.stop();
    expect(gate.isTeacherAppShellReady()).toBe(true);
    expect(watch.seen.loading).toBe(false);
  });

  it("a stored teacher session loads the shell while the server is still validating it", async () => {
    sessionStorage.setItem("examBankBuilderToken", "teacher-token");
    sessionStorage.setItem("examBankSessionRole", "teacher");
    let answer: (r: Response) => void = () => {};
    installFetch("teacher", new Promise<Response>(resolve => { answer = resolve; }));
    const { App, gate } = await freshApp();
    render(<App />);
    expect(screen.getByText("جارٍ التحقق من الجلسة…")).toBeTruthy();
    await vi.waitFor(() => expect(gate.isTeacherAppShellReady()).toBe(true), { timeout: 5000 });
    expect(screen.getByText("جارٍ التحقق من الجلسة…")).toBeTruthy();   // the validation has not answered yet
    const watch = watchLoading();
    answer({ status: 200, ok: true, json: async () => ({ ok: true, role: "teacher", displayName: "اسم" }) } as Response);
    expect(await screen.findByRole("complementary", { name: "التنقل الرئيسي" })).toBeTruthy();
    watch.stop();
    expect(watch.seen.loading).toBe(false);
  });

  it("a student's sign-in never loads the teacher's shell", async () => {
    installFetch("student");
    const { App, gate } = await freshApp();
    render(<App />);
    login();
    await vi.waitFor(() => expect(document.querySelector("main.student-portal header.student-topbar")).toBeTruthy(), { timeout: 5000 });
    expect(screen.queryByRole("complementary", { name: "التنقل الرئيسي" })).toBeNull();
    expect(gate.isTeacherAppShellReady()).toBe(false);
  });
});
