// @vitest-environment happy-dom
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// CE1 (docs/enterprise-csharp-editor-review-ce.md §11) — the lab's bridge (tools/csharp-lab/wwwroot/main.js, the REAL file) gives up a
// run when its asker cancels it. The .NET runtime cannot run here, so the bridge's Worker is a stand-in that answers at once — or, for
// the program "LOOP", never (like `while (true) {}`), until it is terminated. What is proven:
//   • a running program that is cancelled is stopped AT ONCE (its runtime terminated): the next run answers without waiting for the
//     lab's 10-second limit; the cancelled run is never answered;
//   • a cancelled run still in the queue leaves it (never run, never answered); a cancel for an unknown id changes nothing;
//   • cancelled while the runtime is still starting: the program is never given to it, and that runtime is kept for the next run.
// Messages reach the bridge as they do from the app (from its parent window — here the same window, as the test DOM has no frames).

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
  send({ type: "run", id: "warm", source: "W", stdin: "" });                   // the first runtime starts
  await until(() => !!answered("warm"));
});
afterAll(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("CE1 — the lab gives up a cancelled run", () => {
  it("a running endless program is stopped at once: its runtime terminated, the next run answered, the cancelled one never", async () => {
    const running = workers.at(-1)!;
    send({ type: "run", id: "loop", source: "LOOP", stdin: "" });
    await until(() => running.received.some(m => m.source === "LOOP"));
    const t0 = Date.now();
    send({ type: "cancel", id: "loop" });
    expect(running.terminated).toBe(true);
    send({ type: "run", id: "quick", source: "Q", stdin: "" });
    await until(() => !!answered("quick"), 2000);                              // never the lab's 10 s limit
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(answered("quick")!.result!.stdout).toBe("ran Q");
    expect(workers.at(-1)).not.toBe(running);                                  // a fresh runtime
    await new Promise(r => setTimeout(r, 30));
    expect(answered("loop")).toBeUndefined();
  });

  it("a cancelled queued run leaves the queue: never run, never answered; an unknown id changes nothing", async () => {
    const running = workers.at(-1)!;
    send({ type: "run", id: "loop2", source: "LOOP", stdin: "" });
    send({ type: "run", id: "queued", source: "QUEUED", stdin: "" });
    await until(() => running.received.some(m => m.source === "LOOP"));
    send({ type: "cancel", id: "queued" });
    send({ type: "cancel", id: "nobody" });
    expect(running.terminated).toBe(false);                                    // the unknown id and the queued one leave it running
    send({ type: "cancel", id: "loop2" });
    send({ type: "run", id: "after", source: "A", stdin: "" });
    await until(() => !!answered("after"));
    await new Promise(r => setTimeout(r, 30));
    expect(answered("queued")).toBeUndefined();
    expect(workers.some(w => w.received.some(m => m.source === "QUEUED"))).toBe(false);
  });

  it("cancelled while its runtime is starting: the program is never given to it, and that runtime serves the next run", async () => {
    FakeWorker.nextBoot = 40;
    send({ type: "run", id: "fresh", source: "F", stdin: "", fresh: true });   // a fresh runtime, slow to start
    const booting = workers.at(-1)!;
    send({ type: "cancel", id: "fresh" });
    expect(booting.terminated).toBe(false);
    send({ type: "run", id: "next", source: "N", stdin: "" });
    await until(() => !!answered("next"));
    FakeWorker.nextBoot = 0;
    expect(booting.received.map(m => m.source)).toEqual(["N"]);
    expect(answered("fresh")).toBeUndefined();
  });
});
