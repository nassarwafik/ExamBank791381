// @vitest-environment happy-dom
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// L1 (docs/enterprise-csharp-lab-live-plan.md §2) — the lab's bridge (tools/csharp-lab/wwwroot/main.js, the REAL file) passes a «check»
// to the runtime as it is (the program and the library; the worker gives Lab.Check no input) and answers it like a run; a kind it does not know is never passed on.
// The .NET runtime cannot run here: the Worker is a stand-in that records what it is given and answers at once (as CE1's test does).

type Posted = { type: string; id?: string; source?: string; library?: string; stdin?: string; result?: { status?: string; stderr?: string } };
const workers: FakeWorker[] = [];
class FakeWorker {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  received: Posted[] = [];
  constructor() { workers.push(this); setTimeout(() => this.onmessage?.({ data: { type: "ready" } }), 0); }
  postMessage(m: Posted) {
    this.received.push(m);
    setTimeout(() => this.onmessage?.({ data: { type: "result", result: { status: "compile-error", stdout: "", stderr: "checked " + m.type + " " + m.source } } }), 1);
  }
  terminate() {}
}
const answers: Posted[] = [];
const send = (m: Record<string, unknown>) => window.dispatchEvent(new MessageEvent("message", { data: m, source: window }));
const answered = (id: string) => answers.find(a => a.type === "result" && a.id === id);
const until = async (ok: () => boolean, ms = 3000) => { const end = Date.now() + ms; while (!ok()) { if (Date.now() > end) throw new Error("timed out"); await new Promise(r => setTimeout(r, 5)); } };

beforeAll(async () => {
  vi.stubGlobal("Worker", FakeWorker);
  if (typeof URL.createObjectURL !== "function") (URL as unknown as { createObjectURL: () => string }).createObjectURL = () => "blob:lab";
  if (typeof URL.revokeObjectURL !== "function") (URL as unknown as { revokeObjectURL: () => void }).revokeObjectURL = () => {};
  vi.spyOn(window, "postMessage").mockImplementation(((m: Posted) => { answers.push(m); }) as typeof window.postMessage);
  const bridge = "../../tools/csharp-lab/wwwroot/main.js";
  await import(/* @vite-ignore */ bridge);
  await until(() => answers.some(a => a.type === "lab-ready"));
});
afterAll(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("L1 — the lab's bridge passes a «check» on", () => {
  it("the program and the library go to the runtime as a «check»; its answer comes back like a run's", async () => {
    send({ type: "check", id: "k1", source: "class P {", library: "class Lib {}", stdin: "ignored" });
    await until(() => !!answered("k1"));
    const given = workers.at(-1)!.received.find(m => m.type === "check")!;
    expect(given).toMatchObject({ type: "check", source: "class P {", library: "class Lib {}" });
    expect(answered("k1")!.result).toMatchObject({ status: "compile-error", stderr: "checked check class P {" });
  });

  it("a kind the bridge does not know is never given to the runtime, nor answered", async () => {
    const before = workers.at(-1)!.received.length;
    send({ type: "emit", id: "k2", source: "class P {}" });
    await new Promise(r => setTimeout(r, 30));
    expect(workers.at(-1)!.received.length).toBe(before);
    expect(answered("k2")).toBeUndefined();
  });
});
