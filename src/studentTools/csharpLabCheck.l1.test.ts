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
    // a program named «slow» takes a while (the runtime is busy with it when a cancel can arrive)
    setTimeout(() => this.onmessage?.({ data: { type: "result", result: { status: "compile-error", stdout: "", stderr: "checked " + m.type + " " + m.source } } }), m.source?.startsWith("slow") ? 60 : 1);
  }
  terminated = false;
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

// Review fix (after #877): the editor gives up a check on every keystroke and on «تشغيل». A cancelled CHECK must never cost the
// warm runtime (a new one means loading the .NET runtime and a cold compiler again, seconds): it is left to finish and its answer
// is dropped. A cancelled RUN still ends its runtime at once (CE1: it may be a program that never ends).
describe("L1 review fix — a cancelled check keeps the runtime", () => {
  it("a check cancelled while in the runtime: the runtime is kept, the check is never answered, the next run uses the same runtime", async () => {
    send({ type: "run", id: "w1", source: "class W {}" });
    await until(() => !!answered("w1"));
    const warm = workers.at(-1)!, count = workers.length;
    send({ type: "check", id: "c1", source: "slow c1" });
    await until(() => warm.received.some(m => m.source === "slow c1"));
    send({ type: "cancel", id: "c1" });                       // the learner typed again
    send({ type: "run", id: "r1", source: "class R {}" });    // … or pressed «تشغيل»
    await until(() => !!answered("r1"));
    expect(warm.terminated).toBe(false);
    expect(workers.length).toBe(count);
    expect(warm.received.at(-1)).toMatchObject({ type: "run", source: "class R {}" });
    await new Promise(r => setTimeout(r, 80));
    expect(answered("c1")).toBeUndefined();
  });

  it("a check cancelled while queued never reaches the runtime", async () => {
    const warm = workers.at(-1)!;
    send({ type: "check", id: "c2", source: "slow c2" });
    send({ type: "check", id: "c3", source: "queued c3" });
    send({ type: "cancel", id: "c3" });
    await until(() => !!answered("c2"));
    await new Promise(r => setTimeout(r, 30));
    expect(warm.received.some(m => m.source === "queued c3")).toBe(false);
    expect(answered("c3")).toBeUndefined();
  });

  it("a RUN cancelled while in the runtime still ends that runtime (CE1)", async () => {
    const warm = workers.at(-1)!;
    send({ type: "run", id: "r2", source: "slow r2" });
    await until(() => warm.received.some(m => m.source === "slow r2"));
    send({ type: "cancel", id: "r2" });
    await new Promise(r => setTimeout(r, 10));
    expect(warm.terminated).toBe(true);
    send({ type: "run", id: "r3", source: "class T {}" });
    await until(() => !!answered("r3"));
    expect(workers.at(-1)).not.toBe(warm);
    expect(answered("r2")).toBeUndefined();
  });
});
