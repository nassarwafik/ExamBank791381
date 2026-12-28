// @vitest-environment happy-dom
//
// H2-5 (docs/enterprise-h2-5-page-components.md) — the builder page is a chunk of its own behind TeacherBuilderPageGate. It is loaded with the teacher's
// shell, so it opens in the first render, as when App imported it; without that preload the gate shows the status line, then the page. Each test
// starts from a fresh module registry (a fresh page), with the page's module stubbed at its import boundary.
import { describe, it, expect, afterEach, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import type { TeacherBuilderPageProps } from "./builderPagePreload";

const LOADING = "جارٍ التحميل...";
const stub = { failures: 0, imports: 0, hold: Promise.resolve() };
function StubPage({ actionNotice }: { actionNotice: string }) {
  const [mountedWith] = useState(actionNotice);
  return <section className="builder-content">{mountedWith + "/" + actionNotice}</section>;
}
async function fresh() {
  vi.resetModules();
  vi.doMock("./TeacherBuilderPage", async () => {
    stub.imports += 1;
    await stub.hold;
    if (stub.failures > 0) { stub.failures -= 1; throw new TypeError("Failed to fetch dynamically imported module"); }
    return { default: StubPage };
  });
  const [{ default: Gate }, preload, shell] = [await import("./TeacherBuilderPageGate"), await import("./builderPagePreload"), await import("../shell/teacherAppShellPreload")];
  return { page: (text: string) => <Gate {...({ actionNotice: text } as unknown as TeacherBuilderPageProps)} />, preload, shell };
}
const shown = () => document.querySelector(".builder-content")?.textContent ?? null;
afterEach(() => { cleanup(); vi.doUnmock("./TeacherBuilderPage"); vi.resetModules(); stub.failures = 0; stub.imports = 0; stub.hold = Promise.resolve(); sessionStorage.clear(); vi.restoreAllMocks(); });

describe("H2-5 — the builder page behind its gate", () => {
  it("opens in the first render once the teacher's shell is preloaded: one preload brings both", async () => {
    const { page, preload, shell } = await fresh();
    expect(preload.loadedBuilderPage()).toBeNull();
    await shell.preloadTeacherAppShell();
    expect(shell.isTeacherAppShellReady()).toBe(true);
    render(page("أ"));
    expect(shown()).toBe("أ/أ");                       // synchronous: nothing suspended
    expect(screen.queryByText(LOADING)).toBeNull();
    expect(stub.imports).toBe(1);
  });

  it("without the preload shows the status line, then the page; a preload that lands later never remounts it", async () => {
    const { page, preload } = await fresh();
    const view = render(page("أ"));
    expect(screen.getByRole("status").textContent).toBe(LOADING);
    expect(shown()).toBeNull();
    await vi.waitFor(() => expect(shown()).toBe("أ/أ"), { timeout: 5000 });
    await act(async () => { await preload.preloadBuilderPage(); });
    view.rerender(page("ب"));
    expect(shown()).toBe("أ/ب");                       // the first render's state is still there
  });

  it("a failed preload of the page costs the shell nothing, never rejects, and can be tried again", async () => {
    const { preload, shell } = await fresh();
    stub.failures = 1;
    await expect(shell.preloadTeacherAppShell()).resolves.toBeUndefined();
    expect(shell.teacherAppShellPreloadState()).toBe("ready");
    expect(preload.loadedBuilderPage()).toBeNull();
    await expect(preload.preloadBuilderPage(() => Promise.reject(new TypeError("Failed to fetch dynamically imported module")))).resolves.toBeUndefined();
    const again = vi.fn(async () => ({ default: StubPage as never }));
    await preload.preloadBuilderPage(again);
    expect(preload.loadedBuilderPage()).toBe(StubPage);
    await preload.preloadBuilderPage(again);
    expect(again).toHaveBeenCalledTimes(1);
  });

  it("a page that is slow to arrive holds the shell for a moment only", async () => {
    stub.hold = new Promise<void>(() => {});
    const { preload, shell } = await fresh();
    await import("../shell/TeacherAppShell");           // the shell's own chunk is at hand
    await Promise.race([shell.preloadTeacherAppShell(), new Promise(resolve => setTimeout(resolve, 1500))]);
    expect(shell.teacherAppShellPreloadState()).toBe("ready");
    expect(preload.loadedBuilderPage()).toBeNull();
  });
});

const answer = (status: number, body: unknown) => Promise.resolve({ status, ok: status < 300, json: async () => body } as Response);
const CHECKING = "جارٍ التحقق من الجلسة…", RETRY = "إعادة المحاولة";
/** The app of a stored teacher session, whose check is answered by `check`. */
async function app(check: () => Promise<Response>) {
  sessionStorage.setItem("examBankBuilderToken", "t"); sessionStorage.setItem("examBankSessionRole", "teacher");
  let probes = 0;
  globalThis.fetch = vi.fn((url: RequestInfo | URL) => {
    if (!String(url).includes("/api/platform-session")) return answer(200, { ok: true, projects: [] });
    probes += 1;
    return check();
  }) as unknown as typeof fetch;
  await fresh();
  const [{ default: App }, preload] = [await import("../App"), await import("./builderPagePreload")];
  return { App, preload, probes: () => probes };
}

describe("H2-5 — the app around the pages", () => {
  it("the session card stays the same card from «checking» to «retry» and back, and «إعادة المحاولة» asks again", async () => {
    let release: (r: Response) => void = () => {};
    const { App, probes } = await app(() => new Promise<Response>(resolve => { release = resolve; }));
    const unavailable = await answer(503, {});
    render(<App />);
    const card = document.querySelector(".auth-card");
    expect(card?.textContent).toContain(CHECKING);
    await vi.waitFor(() => expect(probes()).toBe(1));
    for (const round of [1, 2]) {
      await vi.waitFor(() => { release(unavailable); expect(screen.queryByRole("button", { name: RETRY })).not.toBeNull(); }, { timeout: 4000, interval: 50 });
      expect(document.querySelector(".auth-card"), "round " + round).toBe(card);   // not remounted: its entrance animation is not replayed
      const before = probes();
      fireEvent.click(screen.getByRole("button", { name: RETRY }));
      expect(document.querySelector(".auth-card")).toBe(card);
      expect(screen.queryByRole("button", { name: RETRY })).toBeNull();
      await act(async () => {});
      expect(probes()).toBeGreaterThan(before);
    }
  }, 15000);

  it("a page whose first load failed is loaded again, before the teacher opens it", async () => {
    stub.failures = 1;
    const { App, preload } = await app(() => answer(200, { ok: true, role: "teacher", displayName: "المعلم" }));
    render(<App />);
    await vi.waitFor(() => expect(document.querySelector(".app-sidebar-logout")).not.toBeNull(), { timeout: 5000 });
    expect(shown()).toBeNull();
    await vi.waitFor(() => expect(preload.loadedBuilderPage()).not.toBeNull(), { timeout: 4000 });
  }, 15000);

  it("one that failed again is asked for on the next move between pages too", async () => {
    stub.failures = 2;
    const { App, preload } = await app(() => answer(200, { ok: true, role: "teacher", displayName: "المعلم" }));
    render(<App />);
    await vi.waitFor(() => expect(document.querySelector(".app-sidebar-logout")).not.toBeNull(), { timeout: 5000 });
    await vi.waitFor(() => expect(stub.failures).toBe(0), { timeout: 4000 });   // with the shell, then once the session is ready: both failed
    await act(async () => {});
    expect(preload.loadedBuilderPage()).toBeNull();
    fireEvent.click(within(screen.getByRole("complementary", { name: "التنقل الرئيسي" })).getByRole("button", { name: "التقارير" }));
    await vi.waitFor(() => expect(preload.loadedBuilderPage()).not.toBeNull(), { timeout: 4000 });
  }, 15000);
});
