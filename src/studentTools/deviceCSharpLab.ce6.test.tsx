// @vitest-environment happy-dom
// @vitest-environment-options {"settings":{"disableIframePageLoading":true}}
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, waitFor } from "@testing-library/react";
import { deviceCSharpRun, DESKTOP_QUERY, onLabDownload, plainDeviceRunner, resetDeviceLabForTests } from "./deviceCSharpLab";
import type { LabDownload } from "./csharpToolRun";

// CE6 (docs/enterprise-csharp-editor-review-ce.md §15) — what this page fetches of the lab's runtime, counted for the editor's progress:
// bytes as each file streams in (one count where a body cannot be streamed), files in flight and done; the file itself handed to the
// lab exactly as fetched; a failed fetch still ends its count; the device runners offer it (`progress`).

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
const streamOf = (chunks: number[]) => new ReadableStream<Uint8Array>({ start(c) { chunks.forEach((n, i) => c.enqueue(new Uint8Array(n).fill(i + 1))); c.close(); } });
async function startLab() {
  void deviceCSharpRun("x", "", "").catch(() => {});
  await waitFor(() => expect(labFrame()).toBeTruthy());
  fromLab({ type: "lab-ready" });
}
const fetched = () => labWindow().postMessage.mock.calls.map(c => c[0] as { type: string; id: string; buffer?: ArrayBuffer; error?: boolean }).filter(m => m.type === "fetched");

describe("CE6 — the lab's download, counted", () => {
  it("bytes as the file streams in; in flight, then done; the file handed to the lab exactly as fetched", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(streamOf([1000, 2000, 500]), { status: 200 })));
    const seen: LabDownload[] = [];
    onLabDownload(d => seen.push(d));
    await startLab();
    fromLab({ type: "fetch", id: "f1", name: "dotnet.native.wasm" });
    await waitFor(() => expect(fetched()).toHaveLength(1));
    expect(seen[0]).toEqual({ bytes: 0, files: 0, active: 0 });                              // told at once
    expect(seen.map(d => d.bytes).filter((b, i, a) => a.indexOf(b) === i)).toEqual([0, 1000, 3000, 3500]);
    expect(seen.some(d => d.active === 1)).toBe(true);
    expect(seen.at(-1)).toEqual({ bytes: 3500, files: 1, active: 0 });
    const buffer = new Uint8Array(fetched()[0].buffer!);
    expect([buffer.length, buffer[0], buffer[1000], buffer[3499]]).toEqual([3500, 1, 2, 3]);
  });
  it("a body that cannot be streamed is counted once; a failed fetch still ends its count", async () => {
    let n = 0;
    vi.stubGlobal("fetch", vi.fn(async () => (++n === 1
      ? ({ ok: true, body: null, arrayBuffer: async () => new ArrayBuffer(4096) }) as unknown as Response
      : new Response("no", { status: 404 }))));
    const seen: LabDownload[] = [];
    onLabDownload(d => seen.push(d));
    await startLab();
    fromLab({ type: "fetch", id: "a", name: "one.dll" });
    await waitFor(() => expect(fetched()).toHaveLength(1));
    fromLab({ type: "fetch", id: "b", name: "two.dll" });
    await waitFor(() => expect(fetched()).toHaveLength(2));
    expect(fetched()[1].error).toBe(true);
    expect(seen.at(-1)).toEqual({ bytes: 4096, files: 2, active: 0 });
  });
  it("the device runners offer it; stopping listening stops the telling", () => {
    const r = plainDeviceRunner(), seen: number[] = [];
    const stop = r.progress!(d => seen.push(d.bytes));
    expect(seen).toEqual([0]);
    stop();
    onLabDownload(() => {})();
    expect(seen).toEqual([0]);
  });
});
