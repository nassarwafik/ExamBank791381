// @vitest-environment happy-dom
//
// P2 (initial bundle headroom) — the teacher's app shell is its own lazy chunk behind TeacherAppShellGate. The gate renders the shell
// DIRECTLY once it is preloaded (the same tree as the former static import: no loading step), and through React.lazy under a local
// Suspense with a status line otherwise. The choice is made once per mount, so a preload that lands while the lazy shell is shown never
// remounts the teacher workspace. Each test starts from a fresh module registry (a fresh page: nothing preloaded).
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, act } from "@testing-library/react";
import type { ComponentType } from "react";
import type { TeacherNavState } from "./teacherNav";

const nav: TeacherNavState = { teacherView: "home", workspaceTab: "dashboard", projectCode: "", projectList: [] };
const LOADING = "جارٍ تحميل مساحة المعلم...";
type Gate = typeof import("./TeacherAppShellGate") & typeof import("./teacherAppShellPreload");

async function freshGate(): Promise<Gate> {
  vi.resetModules();
  return { ...(await import("./TeacherAppShellGate")), ...(await import("./teacherAppShellPreload")) };
}
function shell(gate: Gate, text = "محتوى المعلم") {
  const Shell = gate.default;
  return <Shell nav={nav} projectReadyTotal={0} displayName="المعلم" onNavigate={() => {}} onLogout={() => {}}><p>{text}</p></Shell>;
}

beforeEach(() => {
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => true })) as unknown as typeof window.matchMedia;
  (window as unknown as { scrollTo: unknown }).scrollTo = () => {};
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("P2 — TeacherAppShellGate", () => {
  it("renders the shell directly, in the first render, once it is preloaded (no loading step)", async () => {
    const gate = await freshGate();
    expect(gate.isTeacherAppShellReady()).toBe(false);
    await gate.preloadTeacherAppShell();
    expect(gate.isTeacherAppShellReady()).toBe(true);
    render(shell(gate));
    // synchronous queries: nothing suspended
    expect(screen.getByRole("complementary", { name: "التنقل الرئيسي" })).toBeTruthy();
    expect(screen.getByText("محتوى المعلم")).toBeTruthy();
    expect(screen.queryByText(LOADING)).toBeNull();
  });

  it("without a preload, shows the status line, then the lazily loaded shell with its content", async () => {
    const gate = await freshGate();
    render(shell(gate));
    const status = screen.getByRole("status");
    expect(status.textContent).toBe(LOADING);
    expect(status.getAttribute("dir")).toBe("rtl");
    expect(await screen.findByRole("complementary", { name: "التنقل الرئيسي" }, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByText("محتوى المعلم")).toBeTruthy();
    expect(screen.queryByText(LOADING)).toBeNull();
  });

  it("keeps the mounted workspace when a preload lands after the lazy shell was chosen (never a remount)", async () => {
    const gate = await freshGate();
    const view = render(shell(gate, "أ"));
    const sidebar = await screen.findByRole("complementary", { name: "التنقل الرئيسي" }, { timeout: 5000 });
    const content = screen.getByText("أ");
    await act(async () => { await gate.preloadTeacherAppShell(); });
    view.rerender(shell(gate, "ب"));
    expect(screen.getByRole("complementary", { name: "التنقل الرئيسي" })).toBe(sidebar);   // the same DOM node: not remounted
    expect(content.textContent).toBe("ب");
  });

  it("loads once however often it is asked, never rejects, and a failed preload can be tried again", async () => {
    const gate = await freshGate();
    const Fake: ComponentType<unknown> = () => <p>fake</p>;
    const failing = vi.fn(() => Promise.reject(new TypeError("Failed to fetch dynamically imported module")));
    await expect(gate.preloadTeacherAppShell(failing)).resolves.toBeUndefined();
    expect(gate.isTeacherAppShellReady()).toBe(false);
    const ok = vi.fn(() => Promise.resolve({ default: Fake }));
    await Promise.all([gate.preloadTeacherAppShell(ok), gate.preloadTeacherAppShell(ok)]);
    expect(ok).toHaveBeenCalledTimes(1);
    expect(gate.isTeacherAppShellReady()).toBe(true);
    await gate.preloadTeacherAppShell(ok);
    expect(ok).toHaveBeenCalledTimes(1);
    expect(failing).toHaveBeenCalledTimes(1);
  });
});
