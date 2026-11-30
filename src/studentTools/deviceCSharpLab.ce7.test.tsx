// @vitest-environment happy-dom
// @vitest-environment-options {"settings":{"disableIframePageLoading":true}}
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, waitFor } from "@testing-library/react";
import { deviceCSharpTrace, DESKTOP_QUERY, resetDeviceLabForTests } from "./deviceCSharpLab";

// CE7 / CE8a (§17, §18) — the page asks the lab's recorder for the indexes «j+1» / «i-1» (`offsets`) and «i+j» (`exprs`),
// because it reads them; the lab writes them only when asked, so an older page (which would refuse them) never gets one. And what
// the lab answers reaches the trace.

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
const SOURCE = "static void Main()\n{\n    x();\n}";

describe("CE7 — the visual run asks for offsets", () => {
  it("the trace message carries rich and offsets (inside only when asked); the lab's «j+1» reaches the trace", async () => {
    for (const inside of [false, true]) {
      resetDeviceLabForTests();
      const pending = deviceCSharpTrace(SOURCE, "", "", undefined, inside ? { inside: true } : {});
      await waitFor(() => expect(labFrame()).toBeTruthy());
      fromLab({ type: "lab-ready" });
      await waitFor(() => expect(labWindow().postMessage).toHaveBeenCalled());
      const sent = labWindow().postMessage.mock.calls[0][0] as { id: string; type: string; options: string };
      expect(sent.type).toBe("trace");
      expect(JSON.parse(sent.options)).toEqual({ rich: true, offsets: true, exprs: true, ...(inside ? { inside: true } : {}) });
      fromLab({ type: "result", id: sent.id, result: { status: "success", stdout: "", stderr: "", pointers: [["a", "j"], ["a", "j+1"]],
        steps: [{ line: 1, note: "", frames: [{ name: "Main", vars: [] }], objs: [], out: "" }] } });
      expect((await pending).trace!.pointers).toEqual([["a", "j"], ["a", "j+1"]]);
    }
  });
});
