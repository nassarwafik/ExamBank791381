// @vitest-environment happy-dom
// @vitest-environment-options {"settings":{"disableIframePageLoading":true}}
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, waitFor } from "@testing-library/react";
import { deviceCSharpRun, deviceCSharpTrace, DESKTOP_QUERY, plainDeviceRunner, readMs, resetDeviceLabForTests } from "./deviceCSharpLab";

// CE8c / CE8d (docs/enterprise-csharp-editor-review-ce.md §18) — the lab's compile time (a run and a visual run), the recorded run's
// time and the recorded run's input report reach the TOOL BAR's editor only, read strictly; never deviceCSharpRun's result (exam
// practice, teacher-device grading — the shared contract).

afterEach(() => { cleanup(); resetDeviceLabForTests(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
beforeEach(() => vi.stubGlobal("matchMedia", vi.fn((q: string) => ({ matches: q === DESKTOP_QUERY, media: q, addEventListener() {}, removeEventListener() {} }))));
const labFrame = () => document.querySelector<HTMLIFrameElement>('iframe[data-testid="teacher-csharp-lab"]');
const labWindow = () => {
  const f = labFrame()!;
  if (!(f as unknown as { __win?: unknown }).__win) {
    const win = { postMessage: vi.fn() };
    Object.defineProperty(f, "contentWindow", { value: win, configurable: true });
    (f as unknown as { __win?: unknown }).__win = win;
  }
  return f.contentWindow as unknown as { postMessage: ReturnType<typeof vi.fn> };
};
const fromLab = (data: unknown) => window.dispatchEvent(new MessageEvent("message", { data, origin: "null", source: labWindow() as unknown as MessageEventSource }));
async function answer<T>(pending: Promise<T>, result: Record<string, unknown>) {
  await waitFor(() => expect(labFrame()).toBeTruthy());
  fromLab({ type: "lab-ready" });
  await waitFor(() => expect(labWindow().postMessage).toHaveBeenCalled());
  fromLab({ type: "result", id: (labWindow().postMessage.mock.calls[0][0] as { id: string }).id, result });
  return pending;
}

const SOURCE = "static void Main()\n{\n    x();\n}";
const STEPS = [{ line: 1, note: "", frames: [{ name: "Main", vars: [] }], objs: [], out: "" }];

describe("CE8c / CE8d — times and the recorded input", () => {
  it("a time is a whole number of milliseconds up to 10 minutes, or nothing", () => {
    expect(readMs(0)).toBe(0);
    expect(readMs(812)).toBe(812);
    for (const bad of [-1, 1.5, "812", null, undefined, 600_001, NaN]) expect(readMs(bad)).toBeUndefined();
  });
  it("the tool bar's run carries the compile time; PIN: deviceCSharpRun (grading) never does", async () => {
    expect(await answer(plainDeviceRunner().run("x", ""), { status: "success", stdout: "1", stderr: "", compileMs: 300, runMs: 12 }))
      .toEqual({ status: "success", stdout: "1", stderr: "", durationMs: 12, compileMs: 300 });
    resetDeviceLabForTests();
    expect(await answer(deviceCSharpRun("x", "", ""), { status: "success", stdout: "1", stderr: "", compileMs: 300, runMs: 12 }))
      .toEqual({ status: "success", stdout: "1", stderr: "", durationMs: 12 });
  });
  it("a visual run carries its compile time, its recorded run's time and its input report; a malformed one is left out", async () => {
    const t = await answer(deviceCSharpTrace(SOURCE, "5\n7\n9\n", ""), { status: "success", stdout: "", stderr: "", steps: STEPS,
      compileMs: 900, runMs: 40, input: { lines: 3, read: 2, missed: 0, chars: false } });
    expect([t.compileMs, t.runMs, t.input]).toEqual([900, 40, { lines: 3, read: 2, missed: 0, chars: false }]);
    expect(t.trace).not.toBeNull();
    resetDeviceLabForTests();
    const u = await answer(deviceCSharpTrace(SOURCE, "", ""), { status: "success", stdout: "", stderr: "", steps: STEPS, compileMs: "900", runMs: -1, input: { lines: 1 } });
    expect(["compileMs" in u, "runMs" in u, "input" in u]).toEqual([false, false, false]);
  });
});
