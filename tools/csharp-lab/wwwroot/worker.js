// Teacher C# lab — the .NET WebAssembly runtime (Roslyn) in a Web Worker. One request at a time:
//   ← { type: "run", id, source, stdin, library }   → { type: "result", id, result, fatal }   (→ { type: "ready" } once started)
//   ← { type: "trace", id, source, stdin, library, options }: the same, recorded step by step (Lab.Trace, phase V2)
//   ← { type: "check", id, source, library }: L1 — the compile errors only; the program is never emitted, loaded or run (Lab.Check)
//   ← { type: "interactive", id, source, stdin, library }: L3 — a run that stops where the program asks for a line not yet typed
//     (status «awaiting-input»; Lab.Interactive), with `memoryBytes`: the runtime's memory after it (measured by smoke.mjs)
//   ← { type: "complete", id, source, library, options: {"line","column"} }: L4 — the names the compiler sees at that place
//     (Lab.Complete); the program is compiled and read, never run
//   fatal: the runtime itself is gone (it ended itself): the lab terminates this worker and starts a fresh one for the next run.
// The runtime's binary resources (the .wasm runtime and assemblies) are asked from the lab page, which asks the teacher's page:
//   → { type: "fetch", id, name }   ← { type: "fetched", id, buffer | error }
// so the browser's normal HTTP cache keeps them between visits (an opaque-origin frame's own cache does not survive the visit).
// Any failure of that path falls back to the loader's own fetch: the lab still works, it only downloads again.
// V14 (plan §24): inline in the offline lab's frame, the lab page hands this worker its modules as blob: URLs (self.__labModules).
const MODS = self.__labModules || null;
const { dotnet } = await import(MODS ? MODS["dotnet.js"] : "./_framework/dotnet.js");

const ASK_TIMEOUT_MS = 60000;
const asks = new Map();
let askSeq = 0;
self.addEventListener("message", e => {
  const m = e.data || {};
  if (m.type !== "fetched" || !asks.has(m.id)) return;
  const { resolve, reject, timer } = asks.get(m.id);
  asks.delete(m.id);
  clearTimeout(timer);
  if (m.buffer instanceof ArrayBuffer) resolve(m.buffer); else reject(new Error("fetch refused"));
});
function viaPage(name) {
  return new Promise((resolve, reject) => {
    const id = ++askSeq;
    const timer = setTimeout(() => { asks.delete(id); reject(new Error("fetch timeout")); }, ASK_TIMEOUT_MS);
    asks.set(id, { resolve, reject, timer });
    self.postMessage({ type: "fetch", id, name });
  });
}
const typeOf = name => (name.endsWith(".wasm") ? "application/wasm" : name.endsWith(".json") ? "application/json" : "application/octet-stream");
// JavaScript modules (dotnet.js, dotnet.native.js, dotnet.runtime.js: small) keep the loader's default — or, inline, the blob: URL the
// lab page made of them; binaries go through the page.
const loader = (type, name, defaultUri) => {
  if (type === "dotnetjs" || String(type).startsWith("js-module")) {
    const file = String(defaultUri || name).split("?")[0].split("/").pop();
    return MODS && MODS[file] ? MODS[file] : undefined;
  }
  const file = String(defaultUri || name).split("?")[0].split("/").pop();
  return viaPage(file)
    .then(buffer => new Response(buffer, { headers: { "Content-Type": typeOf(file) } }))
    .catch(() => fetch(defaultUri));
};

// SEALED after boot (docs/enterprise-csharp-visual-lab-plan.md §9): once the runtime has loaded its files, every network, storage and
// sub-worker entry point of this global is replaced by a function that throws. Without it a program could START a request that leaves
// after Main returns (HttpClient, never awaited) — proven in Chrome by tools/csharp-lab/smoke.mjs («no network…»): the sandbox's opaque
// origin and the frame's policy alone did not stop it. postMessage stays (the lab's own channel).
const SEALED = ["fetch", "XMLHttpRequest", "WebSocket", "WebSocketStream", "WebTransport", "EventSource", "importScripts", "Worker", "SharedWorker",
  "BroadcastChannel", "indexedDB", "caches"];
function blocked() { throw new Error("The C# lab has no network or storage access."); }
function seal() {
  for (const name of SEALED) {
    for (let o = self; o && o !== Object.prototype; o = Object.getPrototypeOf(o)) {
      if (!Object.prototype.hasOwnProperty.call(o, name)) continue;
      try { Object.defineProperty(o, name, { value: blocked, writable: false, configurable: false, enumerable: false }); } catch { /* already fixed */ }
    }
    try { Object.defineProperty(self, name, { value: blocked, writable: false, configurable: false, enumerable: false }); } catch { /* already fixed */ }
  }
}
// The .NET runtime ENDS ITSELF on a stack overflow (a recursion without end: «Program terminated with exit(1)»), as on
// Environment.Exit. Lab.Run catches every program exception itself, so anything thrown out of it means the runtime is gone: the result
// says so («fatal») and the lab replaces this worker before the next run.
const ENDED = /terminated with exit|call stack|stack overflow|too much recursion/i;

/** L4: the place asked for, as whole numbers (anything else: no place, no names). */
function complete(m) {
  let place = {};
  try { place = JSON.parse(String(m.options ?? "")) || {}; } catch { place = {}; }
  const line = Number.isInteger(place.line) ? place.line : 0, column = Number.isInteger(place.column) ? place.column : 0;
  return exports.Lab.Complete(String(m.source ?? ""), String(m.library ?? ""), line, column);
}

const started = performance.now();
const runtime = await dotnet.withResourceLoader(loader).create();
const exports = await runtime.getAssemblyExports(runtime.getConfig().mainAssemblyName);
seal();
self.addEventListener("message", event => {
  const m = event.data || {};
  if (m.type !== "run" && m.type !== "trace" && m.type !== "columns" && m.type !== "check" && m.type !== "interactive" && m.type !== "complete") return;
  let result, fatal = false;
  try {
    result = JSON.parse(m.type === "trace"
      ? exports.Lab.Trace(String(m.source ?? ""), String(m.stdin ?? ""), String(m.library ?? ""), String(m.options ?? ""))
      // V23: the trace table's columns, proposed by the compiler — the program is compiled and read, never run
      : m.type === "columns" ? exports.Lab.TraceColumns(String(m.source ?? ""), String(m.library ?? ""), String(m.options ?? ""))
      // L1 (docs/enterprise-csharp-lab-live-plan.md §2): the errors while the program is written — compiled, never run
      : m.type === "check" ? exports.Lab.Check(String(m.source ?? ""), String(m.library ?? ""))
      // L3 (docs/enterprise-csharp-lab-live-plan.md §4): the interactive console, by replay
      : m.type === "interactive" ? exports.Lab.Interactive(String(m.source ?? ""), String(m.stdin ?? ""), String(m.library ?? ""))
      // L4 (docs/enterprise-csharp-lab-live-plan.md §3): completion — compiled and read, never run
      : m.type === "complete" ? complete(m)
      : exports.Lab.Run(String(m.source ?? ""), String(m.stdin ?? ""), String(m.library ?? "")));
  }
  catch (e) {
    const message = String(e && e.message || e);
    fatal = true;
    result = ENDED.test(message)
      ? { status: "runtime-error", stdout: "", stderr: "Stack overflow: the program stopped the C# runtime — most often a recursion without a stopping condition.\n" + message, compileMs: 0, runMs: 0 }
      : { status: "internal-error", stdout: "", stderr: message, compileMs: 0, runMs: 0 };
  }
  if (m.type === "interactive" && result && typeof result === "object") {
    const heap = runtime.Module && runtime.Module.HEAPU8;
    if (heap && typeof heap.byteLength === "number") result.memoryBytes = heap.byteLength;
  }
  self.postMessage({ type: "result", id: m.id, result, fatal });
});
self.postMessage({ type: "ready", readyMs: Math.round(performance.now() - started) });
