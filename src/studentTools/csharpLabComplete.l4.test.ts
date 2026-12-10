// @vitest-environment happy-dom
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// L4 (docs/enterprise-csharp-lab-live-plan.md §3) — the lab's bridge (tools/csharp-lab/wwwroot/main.js, the REAL file) takes a
// completion request and gives the runtime its kind, program, library and place (the stdin it passes on as for every kind is never
// read by the runtime's completion: worker.js complete(m) takes source, library and options only). The
// .NET runtime cannot run here: the Worker is a stand-in that answers at once. Lab.Complete itself is proven in Chromium (smoke.mjs).

type Posted = { type: string; id?: string; source?: string; result?: { status?: string; stdout?: string } };
const workers: FakeWorker[] = [];
class FakeWorker {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  terminated = false;
  received: Posted[] = [];
  constructor() {
    workers.push(this);
    setTimeout(() => { if (!this.terminated) this.onmessage?.({ data: { type: "ready" } }); }, FakeWorker.nextBoot);
  }
  static nextBoot = 0;
  postMessage(m: Posted) {
    this.received.push(m);
    if (m.source === "LOOP") return;                               // an endless program: no answer, ever
    setTimeout(() => { if (!this.terminated) this.onmessage?.({ data: { type: "result", result: { status: "success", stdout: "ran " + m.source, stderr: "" } } }); }, 1);
  }
  terminate() { this.terminated = true; }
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

describe("L4 — the bridge forwards a completion", () => {
  it("«complete» reaches the runtime with its options; its answer comes back under its id", async () => {
    send({ type: "complete", id: "c1", source: "class P { }", library: "LIB", options: JSON.stringify({ line: 1, column: 5 }), stdin: "never" });
    await until(() => !!answered("c1"));
    const got = workers.flatMap(w => w.received).find(m => m.source === "class P { }") as Record<string, unknown>;
    expect(got).toMatchObject({ type: "complete", source: "class P { }", library: "LIB", options: "{\"line\":1,\"column\":5}" });
  });
  it("an unknown kind is never forwarded; options that are not text are dropped", async () => {
    send({ type: "completeAll", id: "c2", source: "X1", options: "{}" });
    send({ type: "complete", id: "c3", source: "X2", options: { line: 1 } });
    await until(() => !!answered("c3"));
    const all = workers.flatMap(w => w.received) as Record<string, unknown>[];
    expect(all.some(m => m.source === "X1")).toBe(false);
    expect(all.find(m => m.source === "X2")!.options).toBe("");
  });
});
