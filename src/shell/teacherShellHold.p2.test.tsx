// @vitest-environment happy-dom
//
// P2 (initial bundle headroom) — a validated teacher session keeps the session-check screen while the teacher's app shell chunk is
// still loading, so the shell then renders directly (never the gate's loading line and its Suspense throttle); a FAILED preload does not
// hold it: the gate's lazy path takes over. The hold is capped (TEACHER_SHELL_WAIT_MS): a slow or hung chunk then goes on exactly as without
// the preload, and a later attempt after a failure never brings the screen back over the workspace (review fix 1, M2 / M6). The shell
// module is slowed down / failed / hung at its import boundary (an async module factory, registered per test).
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, configure, act } from "@testing-library/react";

configure({ asyncUtilTimeout: 5000 });

const control = { gate: Promise.resolve(), failures: 0, imports: 0 };

const CHECKING = "جارٍ التحقق من الجلسة…";
const LOADING = "جارٍ تحميل مساحة المعلم...";
/** The preload's wait cap (2000 ms where the module predates it — the fail-first run of these tests on 282c190b). */
const capOf = (m: { TEACHER_SHELL_WAIT_MS?: number }) => m.TEACHER_SHELL_WAIT_MS ?? 2000;
const res = (body: unknown) => Promise.resolve({ status: 200, ok: true, json: async () => body } as Response);

async function freshApp() {
  vi.resetModules();
  // a fresh registration per test (a fresh page): the shell module waits for `control.gate`, and fails `control.failures` times
  vi.doMock("./TeacherAppShell", async (importOriginal: () => Promise<unknown>) => {
    control.imports += 1;
    await control.gate;
    if (control.failures > 0) { control.failures -= 1; throw new TypeError("Failed to fetch dynamically imported module"); }
    return importOriginal();
  });
  const { default: App } = await import("../App");
  const preload = await import("./teacherAppShellPreload");
  return { App, preload };
}
function watchLoading() {
  const seen = { loading: false };
  const check = () => { if ((document.body.textContent || "").includes(LOADING)) seen.loading = true; };
  const mo = new MutationObserver(check);
  mo.observe(document.body, { childList: true, subtree: true, characterData: true });
  return { seen, stop: () => { check(); mo.disconnect(); } };
}

beforeEach(() => {
  try { sessionStorage.clear(); } catch { /* ignore */ }
  sessionStorage.setItem("examBankBuilderToken", "teacher-token");
  sessionStorage.setItem("examBankSessionRole", "teacher");
  globalThis.fetch = vi.fn((input: RequestInfo | URL) => String(input).includes("/api/platform-session")
    ? res({ ok: true, role: "teacher", displayName: "اسم" })
    : res({ ok: true })) as unknown as typeof fetch;
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => true })) as unknown as typeof window.matchMedia;
  (window as unknown as { scrollTo: unknown }).scrollTo = () => {};
  control.failures = 0; control.imports = 0;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.doUnmock("./TeacherAppShell"); });

describe("P2 — the session-check screen waits for the teacher's shell", () => {
  it("a validated teacher session whose shell is still loading keeps the session-check screen, then shows the shell directly", async () => {
    let release: () => void = () => {};
    control.gate = new Promise<void>(r => { release = r; });
    const { App, preload } = await freshApp();
    const watch = watchLoading();
    render(<App />);
    await vi.waitFor(() => expect(preload.teacherAppShellPreloadState()).toBe("loading"));
    await vi.waitFor(() => expect(vi.mocked(fetch).mock.calls.some(c => String(c[0]).includes("/api/platform-session"))).toBe(true));
    await new Promise(r => setTimeout(r, 50));                       // the validation has answered; the shell has not loaded
    expect(screen.getByText(CHECKING)).toBeTruthy();
    expect(screen.queryByRole("complementary", { name: "التنقل الرئيسي" })).toBeNull();
    release();
    expect(await screen.findByRole("complementary", { name: "التنقل الرئيسي" })).toBeTruthy();
    watch.stop();
    expect(watch.seen.loading).toBe(false);
    expect(screen.queryByText(CHECKING)).toBeNull();
  }, 15000);

  it("a failed preload does not hold the screen: the gate's lazy path loads the shell (status line, then the shell)", async () => {
    let release: () => void = () => {};
    control.gate = new Promise<void>(r => { release = r; });          // the chunk fails only after the session is validated
    control.failures = 1;                                             // one attempt in flight (App's module start; the effect finds it)
    const { App, preload } = await freshApp();
    const watch = watchLoading();
    render(<App />);
    await vi.waitFor(() => expect(vi.mocked(fetch).mock.calls.some(c => String(c[0]).includes("/api/platform-session"))).toBe(true));
    await new Promise(r => setTimeout(r, 50));
    expect(screen.getByText(CHECKING)).toBeTruthy();                  // held while the chunk is on its way
    const t0 = Date.now();
    release();
    await vi.waitFor(() => expect(screen.queryByText(CHECKING)).toBeNull());
    expect(Date.now() - t0).toBeLessThan(capOf(preload) / 2);        // released by the failure itself, not by the cap
    expect(await screen.findByRole("complementary", { name: "التنقل الرئيسي" })).toBeTruthy();
    watch.stop();
    expect(control.imports).toBe(2);                                  // the failed preload, then the gate's own lazy import
    expect(watch.seen.loading).toBe(true);                            // the lazy path's status line was shown meanwhile
    expect(preload.teacherAppShellPreloadState()).toBe("failed");     // the preload itself is not retried by the gate
  }, 15000);

  it("a hung shell chunk holds the session-check screen no longer than the cap: then the gate's lazy path (its status line) takes over", async () => {
    control.gate = new Promise<void>(() => {});                       // never answers
    const { App, preload } = await freshApp();
    render(<App />);
    await vi.waitFor(() => expect(vi.mocked(fetch).mock.calls.some(c => String(c[0]).includes("/api/platform-session"))).toBe(true));
    await vi.waitFor(() => expect(screen.getByText(CHECKING)).toBeTruthy());
    const t0 = Date.now();
    await vi.waitFor(() => expect(screen.queryByText(CHECKING)).toBeNull(), { timeout: capOf(preload) + 2500 });
    const held = Date.now() - t0;
    expect(held).toBeLessThan(capOf(preload) + 1500);
    expect(screen.getByText(LOADING)).toBeTruthy();                   // exactly as without a preload: the gate's status line
    expect(preload.teacherAppShellPreloadState()).toBe("loading");
  }, 15000);

  it("a slow shell chunk (answering after the cap): the status line after the cap, then the shell", async () => {
    let release: () => void = () => {};
    control.gate = new Promise<void>(r => { release = r; });
    const { App, preload } = await freshApp();
    render(<App />);
    await vi.waitFor(() => expect(screen.queryByText(CHECKING)).toBeNull(), { timeout: capOf(preload) + 2500 });
    expect(screen.getByText(LOADING)).toBeTruthy();
    release();
    expect(await screen.findByRole("complementary", { name: "التنقل الرئيسي" })).toBeTruthy();
    expect(screen.queryByText(LOADING)).toBeNull();
  }, 15000);

  it("a preload started again after a failure never brings the session-check screen back over the workspace (no unmount)", async () => {
    control.gate = Promise.resolve();
    control.failures = 2;                                             // the preload at App's module start, then the effect's (a stale chunk)
    const { App, preload } = await freshApp();
    render(<App />);
    const aside = await screen.findByRole("complementary", { name: "التنقل الرئيسي" });
    expect(preload.teacherAppShellPreloadState()).toBe("failed");
    let pending: Promise<void> = Promise.resolve();
    await act(async () => { pending = preload.preloadTeacherAppShell(); });
    expect(preload.teacherAppShellPreloadState()).not.toBe("failed");    // a new attempt
    expect(screen.queryByText(CHECKING)).toBeNull();
    expect(screen.getByRole("complementary", { name: "التنقل الرئيسي" })).toBe(aside);
    await act(async () => { await pending; });
    expect(screen.getByRole("complementary", { name: "التنقل الرئيسي" })).toBe(aside);   // the same mounted workspace
  }, 15000);
});
