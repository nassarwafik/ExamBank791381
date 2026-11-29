// @vitest-environment happy-dom
// @vitest-environment-options {"settings":{"disableIframePageLoading":true}}
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, waitFor } from "@testing-library/react";
import { bookDeviceRunner, deviceCSharpRun, DESKTOP_QUERY, plainDeviceRunner, readInputUse, resetDeviceLabForTests } from "./deviceCSharpLab";

// CE6d (docs/enterprise-csharp-editor-review-ce.md §16) — the lab's report of how the program used its input reaches the TOOL BAR's
// editor only: read strictly; never on deviceCSharpRun's result (exam practice, teacher-device grading — the shared contract).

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
const INPUT = { lines: 3, read: 2, missed: 0, chars: false };
async function answer<T>(pending: Promise<T>, result: Record<string, unknown>) {
  await waitFor(() => expect(labFrame()).toBeTruthy());
  fromLab({ type: "lab-ready" });
  await waitFor(() => expect(labWindow().postMessage).toHaveBeenCalled());
  fromLab({ type: "result", id: (labWindow().postMessage.mock.calls[0][0] as { id: string }).id, result });
  return pending;
}

describe("CE6d — the input report", () => {
  it("is read only when exactly { lines, read, missed, chars } with sane counts", () => {
    expect(readInputUse(INPUT)).toEqual(INPUT);
    for (const bad of [null, [], "x", { ...INPUT, read: 4 }, { ...INPUT, lines: -1 }, { ...INPUT, missed: 1.5 }, { ...INPUT, chars: "no" }, { lines: 1, read: 1, missed: 0 }, { ...INPUT, lines: 2_000_000 }])
      expect(readInputUse(bad)).toBeUndefined();
    expect(readInputUse({ ...INPUT, extra: 1 })).toEqual(INPUT);                             // only the four fields are taken
  });
  it("PIN: deviceCSharpRun (exam practice, teacher-device grading) never carries it, even when the lab sends it", async () => {
    const r = await answer(deviceCSharpRun("x", "5\n7\n9\n", ""), { status: "success", stdout: "57\n", stderr: "", runMs: 1, input: INPUT });
    expect(r).toEqual({ status: "success", stdout: "57\n", stderr: "", durationMs: 1 });
  });
  it("the tool bar's device runner carries it; a malformed one is left out", async () => {
    expect(await answer(plainDeviceRunner().run("x", "5\n7\n9\n"), { status: "success", stdout: "57\n", stderr: "", runMs: 1, input: INPUT }))
      .toEqual({ status: "success", stdout: "57\n", stderr: "", durationMs: 1, input: INPUT });
    resetDeviceLabForTests();
    const r = await answer(plainDeviceRunner().run("x", ""), { status: "success", stdout: "", stderr: "", runMs: 1, input: { lines: "3" } });
    expect("input" in r).toBe(false);
  });
  it("a program the lab leaves to the server's Runner (LAB0001): the Runner's answer carries no count", async () => {
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => (init?.method === "POST"
      ? new Response(JSON.stringify({ ok: true, result: { status: "success", stdout: "from the Runner", stderr: "" } }), { status: 200 })
      : new Response("{}", { status: 404 }))));                                              // no book classes
    const r = await answer(bookDeviceRunner("c1", { Authorization: "Bearer T" }).run("x", "1\n"),
      { status: "compile-error", stdout: "", stderr: "Program.cs: error LAB0001: 'System.Net.Http.HttpClient' is not part of the C# lab", runMs: 0, input: INPUT });
    expect(r).toEqual({ status: "success", stdout: "from the Runner", stderr: "" });
  });
});
