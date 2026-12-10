// @vitest-environment happy-dom
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// L3 (docs/enterprise-csharp-lab-live-plan.md §4) — the lab's bridge (tools/csharp-lab/wwwroot/main.js, the REAL file) passes an
// «interactive» replay to the runtime as it is (the program, the lines given, the library) and answers it like a run; and it REPLACES
// the runtime after its fixed number of replays, so the programs the replays load never pile up in one runtime's memory.
// The .NET runtime cannot run here: the Worker is a stand-in that records what it is given and answers at once.

type Posted = { type: string; id?: string; source?: string; library?: string; stdin?: string; result?: { status?: string; stdout?: string } };
const workers: FakeWorker[] = [];
class FakeWorker {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  received: Posted[] = [];
  terminated = false;
  constructor() { workers.push(this); setTimeout(() => this.onmessage?.({ data: { type: "ready" } }), 0); }
  postMessage(m: Posted) {
    this.received.push(m);
    setTimeout(() => this.onmessage?.({ data: { type: "result", result: { status: "awaiting-input", stdout: "Name? ", stderr: "" } } }), 1);
  }
  terminate() { this.terminated = true; }
}
const answers: Posted[] = [];
const send = (m: Record<string, unknown>) => window.dispatchEvent(new MessageEvent("message", { data: m, source: window }));
const answered = (id: string) => answers.find(a => a.type === "result" && a.id === id);
const until = async (ok: () => boolean, ms = 5000) => { const end = Date.now() + ms; while (!ok()) { if (Date.now() > end) throw new Error("timed out"); await new Promise(r => setTimeout(r, 2)); } };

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

describe("L3 — the lab's bridge and the interactive console", () => {
  it("the program, the lines given and the library go to the runtime as «interactive»; its answer comes back like a run's", async () => {
    send({ type: "interactive", id: "i1", source: "class P {}", stdin: "Ali\n", library: "class Lib {}" });
    await until(() => !!answered("i1"));
    expect(workers.at(-1)!.received.at(-1)).toMatchObject({ type: "interactive", source: "class P {}", stdin: "Ali\n", library: "class Lib {}" });
    expect(answered("i1")!.result).toMatchObject({ status: "awaiting-input", stdout: "Name? " });
  });

  it("a runtime does 40 replays, then a fresh one takes the next (memory stays bounded); a plain run never counts", async () => {
    const first = workers.length;
    for (let i = 2; i <= 40; i++) {
      send({ type: "interactive", id: "i" + i, source: "class P {}", stdin: "" });
      await until(() => !!answered("i" + i));
      if (i === 20) { send({ type: "run", id: "r1", source: "class P {}", stdin: "" }); await until(() => !!answered("r1")); }   // a plain run on the way
    }
    expect(workers.length).toBe(first);                                          // 40 replays and a run: the same runtime
    const old = workers.at(-1)!;
    send({ type: "interactive", id: "i41", source: "class P {}", stdin: "" });
    await until(() => !!answered("i41"));
    expect(old.terminated).toBe(true);                                           // the 41st: that runtime is gone …
    expect(workers.length).toBe(first + 1);                                      // … and a new one answered it
    expect(workers.at(-1)!.received.map(m => m.type)).toEqual(["interactive"]);
  });
});
