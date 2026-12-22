// @vitest-environment happy-dom
//
// P2 (initial bundle headroom) — a validated teacher session keeps the session-check screen while the teacher's app shell chunk is
// still loading, so the shell then renders directly (never the gate's loading line and its Suspense throttle); a FAILED preload does not
// hold it: the gate's lazy path takes over. The shell module is slowed down / failed at its import boundary (an async module factory, registered per test).
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, configure } from "@testing-library/react";

configure({ asyncUtilTimeout: 5000 });

const control = { gate: Promise.resolve(), failures: 0, imports: 0 };

const CHECKING = "جارٍ التحقق من الجلسة…";
const LOADING = "جارٍ تحميل مساحة المعلم...";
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
    control.gate = Promise.resolve();
    control.failures = 1;
    const { App, preload } = await freshApp();
    const watch = watchLoading();
    render(<App />);
    expect(await screen.findByRole("complementary", { name: "التنقل الرئيسي" })).toBeTruthy();
    watch.stop();
    expect(control.imports).toBe(2);                                  // the failed preload, then the gate's own lazy import
    expect(watch.seen.loading).toBe(true);                            // the lazy path's status line was shown meanwhile
    expect(preload.teacherAppShellPreloadState()).toBe("failed");     // the preload itself is not retried by the gate
  }, 15000);
});
