// @vitest-environment happy-dom
//
// P2 (initial bundle headroom) — the REAL App with the teacher's app shell as its own chunk:
//  - a teacher's sign-in waits for the shell's chunk (requested together with the sign-in), so the workspace appears without a loading
//    step (PIN: unchanged behaviour);
//  - a stored teacher session starts loading the shell (and the home page's chunk) while the server validates it (before the
//    validation answer arrives);
//  - the sign-in screen preloads it once the browser is idle;
//  - a student never sees the teacher's shell, and a stored student session never loads it.
// Each test starts from a fresh module registry (a fresh page: nothing preloaded).
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, configure } from "@testing-library/react";

configure({ asyncUtilTimeout: 5000 });   // the first lazy import in a cold worker transforms whole module trees (see AppShell.test.tsx)

const LOADING = "جارٍ تحميل مساحة المعلم...";
/** The preload's wait cap (2000 ms where the module predates it — the fail-first run of these tests on 282c190b). */
const capOf = (m: { TEACHER_SHELL_WAIT_MS?: number }) => m.TEACHER_SHELL_WAIT_MS ?? 2000;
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
/** A fresh page whose shell module answers only when `gate` resolves (never, for a hung chunk). */
async function freshAppWithShellGate(gate: Promise<void>) {
  vi.resetModules();
  vi.doMock("./TeacherAppShell", async (importOriginal: () => Promise<unknown>) => { await gate; return importOriginal(); });
  return freshApp();
}
function login() {
  fireEvent.change(document.querySelector('input[autocomplete="username"]') as HTMLInputElement, { target: { value: "U" } });
  fireEvent.change(document.querySelector('input[type="password"]') as HTMLInputElement, { target: { value: "pw" } });
  fireEvent.submit(document.querySelector("form.auth-form") as HTMLFormElement);
}
/** Records whether the shell's loading line / the session-check screen was EVER in the document (a MutationObserver sees every
 *  committed DOM change). */
function watchLoading() {
  const seen = { loading: false, checking: false };
  const check = () => {
    const text = document.body.textContent || "";
    if (text.includes(LOADING)) seen.loading = true;
    if (text.includes("جارٍ التحقق من الجلسة…")) seen.checking = true;
  };
  const mo = new MutationObserver(check);
  mo.observe(document.body, { childList: true, subtree: true, characterData: true });
  return { seen, stop: () => { check(); mo.disconnect(); } };
}

beforeEach(() => {
  try { sessionStorage.clear(); } catch { /* ignore */ }
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => true })) as unknown as typeof window.matchMedia;
  (window as unknown as { scrollTo: unknown }).scrollTo = () => {};
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.doUnmock("../teacher/TeacherHome"); vi.doUnmock("./TeacherAppShell"); });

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
    expect(watch.seen.checking).toBe(false);   // the sign-in button waits («جارٍ الدخول...»): never the session-check screen
  });

  it("a stored teacher session loads the shell while the server is still validating it", async () => {
    sessionStorage.setItem("examBankBuilderToken", "teacher-token");
    sessionStorage.setItem("examBankSessionRole", "teacher");
    let answer: (r: Response) => void = () => {};
    installFetch("teacher", new Promise<Response>(resolve => { answer = resolve; }));
    const { App, gate } = await freshApp();
    let homeImported = false;                                          // the home page's chunk is warmed with it (home is the landing view)
    vi.doMock("../teacher/TeacherHome", async (importOriginal: () => Promise<unknown>) => { homeImported = true; return importOriginal(); });
    render(<App />);
    expect(screen.getByText("جارٍ التحقق من الجلسة…")).toBeTruthy();
    await vi.waitFor(() => expect(gate.isTeacherAppShellReady()).toBe(true), { timeout: 5000 });
    await vi.waitFor(() => expect(homeImported).toBe(true), { timeout: 5000 });
    expect(screen.getByText("جارٍ التحقق من الجلسة…")).toBeTruthy();   // the validation has not answered yet
    const watch = watchLoading();
    answer({ status: 200, ok: true, json: async () => ({ ok: true, role: "teacher", displayName: "اسم" }) } as Response);
    expect(await screen.findByRole("complementary", { name: "التنقل الرئيسي" })).toBeTruthy();
    watch.stop();
    expect(watch.seen.loading).toBe(false);
  }, 15000);   // above the 5 s wait for the preload: a missing preload fails that assertion, never the test's own time limit

  it("a stored teacher session starts the shell's chunk as soon as App's module runs, before its first render (review fix 1, M5)", async () => {
    sessionStorage.setItem("examBankBuilderToken", "teacher-token");
    sessionStorage.setItem("examBankSessionRole", "teacher");
    installFetch("teacher");
    const { gate } = await freshApp();                                 // imported, never rendered
    expect(gate.teacherAppShellPreloadState()).not.toBe("idle");
  });

  it("a stored session whose stored role the server corrects to teacher starts the shell's chunk then (App's effect)", async () => {
    sessionStorage.setItem("examBankBuilderToken", "teacher-token");
    sessionStorage.setItem("examBankSessionRole", "student");          // stale stored role: the module start does not preload
    installFetch("teacher", res(200, { ok: true, role: "teacher", displayName: "اسم" }));
    const { App, gate } = await freshApp();
    expect(gate.teacherAppShellPreloadState()).toBe("idle");
    render(<App />);
    expect(await screen.findByRole("complementary", { name: "التنقل الرئيسي" }, { timeout: 8000 })).toBeTruthy();
    expect(gate.isTeacherAppShellReady()).toBe(true);                 // the effect's preload (the gate renders it directly)
  }, 15000);

  it("the sign-in screen preloads the shell once the browser is idle (never before, and only there)", async () => {
    installFetch("teacher");
    const idle: Array<() => void> = [];
    const w = window as unknown as { requestIdleCallback?: unknown; cancelIdleCallback?: unknown };
    const saved = { ric: w.requestIdleCallback, cic: w.cancelIdleCallback };
    w.requestIdleCallback = (cb: () => void) => idle.push(cb);
    w.cancelIdleCallback = () => {};
    try {
      const { App, gate } = await freshApp();
      render(<App />);
      expect(document.querySelector("form.auth-form")).toBeTruthy();
      expect(idle.length).toBe(1);
      expect(gate.teacherAppShellPreloadState()).toBe("idle");          // nothing before the browser is idle
      idle[0]();
      await vi.waitFor(() => expect(gate.isTeacherAppShellReady()).toBe(true));
      expect(screen.queryByRole("complementary", { name: "التنقل الرئيسي" })).toBeNull();   // loaded, never rendered without a session
    } finally { w.requestIdleCallback = saved.ric; w.cancelIdleCallback = saved.cic; }
  });

  it("a hung shell chunk never holds a teacher's sign-in past the cap; the session is stored at once (review fix 1, M2)", async () => {
    installFetch("teacher");
    const { App, gate } = await freshAppWithShellGate(new Promise<void>(() => {}));
    render(<App />);
    login();
    await vi.waitFor(() => expect(sessionStorage.getItem("examBankBuilderToken")).toBe("teacher-token"));   // before any wait
    const t0 = Date.now();
    await vi.waitFor(() => expect(screen.getByText(LOADING)).toBeTruthy(), { timeout: capOf(gate) + 2500 });
    expect(Date.now() - t0).toBeLessThan(capOf(gate) + 1500);
    expect(document.querySelector("form.auth-form")).toBeNull();      // signed in: the gate's lazy path, exactly as without a preload
    expect(screen.queryByText("جارٍ التحقق من الجلسة…")).toBeNull();
  }, 15000);

  it("a slow shell chunk at sign-in (answering after the cap): the status line after the cap, then the workspace", async () => {
    installFetch("teacher");
    let release: () => void = () => {};
    const { App, gate } = await freshAppWithShellGate(new Promise<void>(r => { release = r; }));
    render(<App />);
    login();
    await vi.waitFor(() => expect(screen.getByText(LOADING)).toBeTruthy(), { timeout: capOf(gate) + 2500 });
    release();
    expect(await screen.findByRole("complementary", { name: "التنقل الرئيسي" })).toBeTruthy();
    expect(screen.queryByText(LOADING)).toBeNull();
  }, 15000);

  it("a student's sign-in shows the portal, never the teacher's shell (the shell's code may load meanwhile, it is never rendered)", async () => {
    installFetch("student");
    const { App } = await freshApp();
    render(<App />);
    login();
    await vi.waitFor(() => expect(document.querySelector("main.student-portal header.student-topbar")).toBeTruthy(), { timeout: 5000 });
    expect(screen.queryByRole("complementary", { name: "التنقل الرئيسي" })).toBeNull();
  });

  it("a stored student session never loads the teacher's shell", async () => {
    sessionStorage.setItem("examBankBuilderToken", "student-token");
    sessionStorage.setItem("examBankSessionRole", "student");
    installFetch("student", res(200, { ok: true, role: "student", displayName: "اسم" }));
    const { App, gate } = await freshApp();
    render(<App />);
    await vi.waitFor(() => expect(document.querySelector("main.student-portal header.student-topbar")).toBeTruthy(), { timeout: 5000 });
    expect(screen.queryByRole("complementary", { name: "التنقل الرئيسي" })).toBeNull();
    expect(gate.teacherAppShellPreloadState()).toBe("idle");
  });
});
