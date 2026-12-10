import { normalizeExecutionResult, type CodeExecutionResult } from "../codingContract";
import { bookCSharpRunner, CSharpToolRunError, type CSharpToolRunner, type InputUse, type LabDownload, type ToolRunResult } from "./csharpToolRun";
import { readLabTrace, type LabTraceOptions, type LabTraceResult } from "./labTrace";
import { readLabColumns, type LabColumnsResult } from "./traceTableSpec";
import { readAt } from "./csharpConsole";
import { COMPLETION_KINDS, type CompletionEntry, type CompletionKind } from "../coding/editor/completion";

// On-device C# lab (docs/enterprise-teacher-csharp-lab-spike.md; AGENTS.md §1 «On-device C# lab») — PRACTICE runs of C# on the user's
// own computer, on a DESKTOP only (isDesktopViewport): Roslyn on .NET WebAssembly, served at /csharp-lab/. Owner decisions, the only
// places it is used:
//   • the C# editor of the tool bar in a COURSE BOOK, for the teacher and for students (bookDeviceRunner);
//   • the «تشغيل» of a C# CODING QUESTION in an exam — practice on the question's visible examples only (deviceLabs.ts withDeviceLabs);
//   • the TEACHER's «صحّح على جهازي» (src/coding/deviceGrading.ts, docs/enterprise-teacher-device-grading.md): it only EXECUTES the
//     official cases and reports raw evidence; the server compares, weights and decides the mark.
// Never the tool bar's editor in an exam (write only); never a mark decided here.
//
// Isolation: the lab page lives in a hidden iframe with sandbox="allow-scripts" — an OPAQUE origin, so the code it runs cannot reach
// this app's storage, cookies or session; its runtime runs in a Web Worker the lab terminates after 10 s (an endless program never
// freezes this page). Messages are accepted only from that iframe's window and only from the opaque origin ("null").
// One lab per page; it is created on the first RUN (opening the editor downloads nothing).
// Caching: an opaque-origin frame's HTTP cache lives and dies with that frame, so the lab asks THIS page for the runtime's heavy files
// (/csharp-lab/_framework/<name>, the public .NET runtime and assemblies, ~11 MB): this page's normal HTTP cache keeps them between
// visits (ETag revalidation). Only a plain file name is accepted, only from the lab's window, and only under /csharp-lab/_framework/.
// The book's classes (Node, Stack, Queue, BinNode … — course content) come from the API with the teacher's session
// (GET /api/student-tools/csharp-run?library=<courseId>) and travel in the run message: they are never a public file.

export const LAB_URL = "/csharp-lab/index.html";

/** DESKTOP ONLY (owner decision 2026-11-23, docs/enterprise-csharp-visual-lab-plan.md): a wide screen with a precise pointer. On a
 *  phone or tablet the book editor and the exam question's practice stay exactly as they were (the Runner path). Presentation only,
 *  read when the dock / the question mounts. */
export const DESKTOP_QUERY = "(min-width: 1024px) and (hover: hover) and (pointer: fine)";
export function isDesktopViewport(): boolean {
  try { return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(DESKTOP_QUERY).matches; } catch { return false; }
}
const LOAD_TIMEOUT_MS = 30000;          // the lab PAGE (small); the runtime is fetched on the first run
const RUN_TIMEOUT_MS = 180000;          // the first run also downloads the compiler (~12 MB, once)
const OUTPUT_BYTES = 16 * 1024;
export const LAB_FILES = "/csharp-lab/_framework/";
const FILE_NAME = /^[A-Za-z0-9._-]{1,128}$/;

/**
 * Visual lab V14 (docs/enterprise-csharp-visual-lab-plan.md §24) — the offline lab page (/lab.html) writes the lab's frame FROM TEXT
 * (`srcdoc`: tools/csharp-lab/wwwroot/main.js, byte for byte, which that page's policy allows by its hash): a frame loaded from a URL
 * never reaches the service worker, so it could not start offline. Same sandbox (allow-scripts only: an opaque origin). In that mode
 * the frame also asks for the lab's worker.js (its other modules are runtime files). Never used by the app's own pages.
 */
let inlineScript: string | null = null;
export function inlineLabFrame(script: string): void {
  if (/<\/script/i.test(script)) throw new Error("the lab frame's script cannot be written inline");
  inlineScript = script;
}

// CE6 (docs/enterprise-csharp-editor-review-ce.md §15) — what this page has fetched of the lab's runtime, counted as it streams in, for
// the editor's progress (the first run downloads the compiler, ~10 MB). Presentation only: it changes nothing that is fetched.
let download: LabDownload = { bytes: 0, files: 0, active: 0 };
const downloadListeners = new Set<(d: LabDownload) => void>();
const tellDownload = (next: LabDownload) => { download = next; for (const l of downloadListeners) l(download); };
export function onLabDownload(listener: (d: LabDownload) => void): () => void {
  downloadListeners.add(listener);
  listener(download);
  return () => { downloadListeners.delete(listener); };
}
/** The body of `res`, counted chunk by chunk as it arrives (one count at the end where a body cannot be streamed). */
async function counted(res: Response): Promise<ArrayBuffer> {
  const reader = res.body && typeof res.body.getReader === "function" ? res.body.getReader() : null;
  if (!reader) { const whole = await res.arrayBuffer(); tellDownload({ ...download, bytes: download.bytes + whole.byteLength }); return whole; }
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    length += value.byteLength;
    tellDownload({ ...download, bytes: download.bytes + value.byteLength });
  }
  const whole = new Uint8Array(length);
  let at = 0;
  for (const c of chunks) { whole.set(c, at); at += c.byteLength; }
  return whole.buffer;
}

/** A runtime file the lab asked for, from this page's cache; anything else (or any failure) is a refusal the lab falls back from. */
async function answerFetch(frame: HTMLIFrameElement, id: string, name: unknown): Promise<void> {
  const reply = (msg: Record<string, unknown>, transfer?: Transferable[]) => frame.contentWindow?.postMessage(msg, "*", transfer);
  if (typeof name !== "string" || !FILE_NAME.test(name) || name.startsWith(".")) { reply({ type: "fetched", id, error: true }); return; }
  tellDownload({ ...download, active: download.active + 1 });
  try {
    const res = await fetch(inlineScript !== null && name === "worker.js" ? "/csharp-lab/worker.js" : LAB_FILES + name);
    if (!res.ok) throw new Error(String(res.status));
    const buffer = await counted(res);
    reply({ type: "fetched", id, buffer }, [buffer]);
  } catch {
    reply({ type: "fetched", id, error: true });
  } finally {
    tellDownload({ ...download, active: download.active - 1, files: download.files + 1 });
  }
}

/** `resolve` gets the lab's raw result: a run normalises it (deviceCSharpRun), a trace reads it (deviceCSharpTrace). */
type Pending = { resolve: (raw: unknown) => void; timer: ReturnType<typeof setTimeout> };
type Lab = { frame: HTMLIFrameElement; ready: Promise<void>; pending: Map<string, Pending> };
let lab: Lab | null = null;
let seq = 0;

const unavailable = () => new CSharpToolRunError("LAB_UNAVAILABLE", "تعذّر تحميل المترجم على هذا الجهاز. تحقّق من الاتصال وحاول مرة أخرى.");

function ensureLab(): Lab {
  if (lab) return lab;
  const frame = document.createElement("iframe");
  if (inlineScript !== null) frame.srcdoc = '<!doctype html><meta charset="utf-8"><title>C# lab</title><script type="module">' + inlineScript + "</script>";
  else frame.src = LAB_URL;
  frame.setAttribute("sandbox", "allow-scripts");
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.title = "مختبر C#";
  frame.hidden = true;
  frame.dataset.testid = "teacher-csharp-lab";
  const pending = new Map<string, Pending>();
  let resolveReady: () => void = () => {};
  let rejectReady: (e: Error) => void = () => {};
  const ready = new Promise<void>((res, rej) => { resolveReady = res; rejectReady = rej; });
  const loadTimer = setTimeout(() => rejectReady(new Error("lab load timeout")), LOAD_TIMEOUT_MS);
  const onMessage = (e: MessageEvent) => {
    if (e.source !== frame.contentWindow || e.origin !== "null") return;
    const m = (e.data ?? {}) as { type?: unknown; id?: unknown; result?: unknown; name?: unknown };
    if (m.type === "lab-ready") { clearTimeout(loadTimer); resolveReady(); return; }
    if (m.type === "fetch" && typeof m.id === "string") { void answerFetch(frame, m.id, m.name); return; }
    if (m.type === "result" && typeof m.id === "string") {
      const p = pending.get(m.id);
      if (!p) return;
      clearTimeout(p.timer);
      pending.delete(m.id);
      p.resolve(m.result);
    }
  };
  window.addEventListener("message", onMessage);
  const created: Lab = { frame, ready, pending };
  ready.catch(() => { window.removeEventListener("message", onMessage); frame.remove(); if (lab === created) lab = null; });
  document.body.appendChild(frame);
  lab = created;
  return created;
}

/** The book's classes for the lab, read once per runner with the teacher's session; a book without classes → "". */
function libraryLoader(courseId: string, headers: Record<string, string>): () => Promise<string> {
  let loaded: Promise<string> | null = null;
  return () => {
    if (!loaded) {
      loaded = (async () => {
        const res = await fetch("/api/student-tools/csharp-run?library=" + encodeURIComponent(courseId), { headers });
        const body = (await res.json().catch(() => ({}))) as { ok?: unknown; library?: unknown };
        if (res.status === 404) return "";
        if (!res.ok || body.ok !== true || typeof body.library !== "string") throw new Error("library " + res.status);
        return body.library;
      })();
      loaded.catch(() => { loaded = null; });                 // a failure is not remembered: the next run asks again
    }
    return loaded;
  };
}

/** ONE run on this device (the lab is created on the first call). `library`: the book's classes, or "". `fresh`: start a new runtime
 *  for this run (teacher-device grading: each student's answer in its own runtime). The shared result only — exactly as before CE6d:
 *  exam practice and teacher-device grading use this, and never see how the input was used. */
export async function deviceCSharpRun(source: string, stdin: string, library: string, signal?: AbortSignal, opts: { fresh?: boolean } = {}): Promise<CodeExecutionResult> {
  return (await deviceCSharpRunWithInput(source, stdin, library, signal, opts)).result;
}

/** CE6d — the same run, with how the program used its input (the lab's `input`, read strictly; anything else → none). For the tool
 *  bar's editor only (bookDeviceRunner / plainDeviceRunner). */
export async function deviceCSharpRunWithInput(source: string, stdin: string, library: string, signal?: AbortSignal, opts: { fresh?: boolean } = {}): Promise<{ result: CodeExecutionResult; input?: InputUse; compileMs?: number }> {
  const l = ensureLab();
  try { await l.ready; } catch { throw unavailable(); }
  if (signal?.aborted) throw new CSharpToolRunError("ABORTED", "");
  const answer = await post(l, { type: "run", source, stdin, library, ...(opts.fresh ? { fresh: true } : {}) }, signal);
  // the lab reports the program's own run time as runMs (compile excluded): it is the case's duration
  const raw = answer && typeof answer === "object" && !Array.isArray(answer) ? (answer as Record<string, unknown>) : null;
  const result = normalizeExecutionResult(raw && typeof raw.runMs === "number" && raw.durationMs === undefined ? { ...raw, durationMs: raw.runMs } : answer, OUTPUT_BYTES);
  const input = readInputUse(raw?.input), compileMs = readMs(raw?.compileMs);
  return { result, ...(input ? { input } : {}), ...(compileMs !== undefined ? { compileMs } : {}) };
}

/** CE8c: a time the lab reports (compileMs, runMs): a whole number of milliseconds up to 10 minutes, or undefined. */
export function readMs(v: unknown): number | undefined {
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 600_000 ? v : undefined;
}

const count = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 1_000_000;
/** CE6d: the lab's `input` report, or undefined when it is not exactly { lines, read, missed, chars } with sane counts. */
export function readInputUse(v: unknown): InputUse | undefined {
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const o = v as Record<string, unknown>;
  return count(o.lines) && count(o.read) && count(o.missed) && typeof o.chars === "boolean" && o.read <= o.lines
    ? { lines: o.lines, read: o.read, missed: o.missed, chars: o.chars } : undefined;
}
/** A device run's result for the editor: the shared result, and the input report when the lab itself answered. */
async function toolRun(source: string, stdin: string, library: string, signal: AbortSignal | undefined, server?: () => Promise<CodeExecutionResult>): Promise<ToolRunResult> {
  const { result, input, compileMs } = await deviceCSharpRunWithInput(source, stdin, library, signal);
  const final = server ? await viaRunner(result, server, signal) : result;
  // the Runner (LAB0001) neither counts input nor says how long compiling took
  return final === result ? { ...result, ...(input ? { input } : {}), ...(compileMs !== undefined ? { compileMs } : {}) } : final;
}

/** L3 (docs/enterprise-csharp-lab-live-plan.md §4; owner decisions 2026-12-10) — ONE replay of the interactive console on this device:
 *  the program from its start with `stdin`, stopped where it asks for a line past the last one (the lab's «awaiting-input»: then
 *  `waiting`, and the result says "success" with what it printed up to then). Read strictly, like a run; `at` only when exact.
 *  Same lab, isolation and time limit as a run. Practice only: the book's tool bar editor and the offline lab page. */
export async function deviceCSharpInteractive(source: string, stdin: string, library: string, signal?: AbortSignal): Promise<{ result: ToolRunResult; waiting: boolean; at: number[] }> {
  const l = ensureLab();
  try { await l.ready; } catch { throw unavailable(); }
  if (signal?.aborted) throw new CSharpToolRunError("ABORTED", "");
  return readLabInteractive(await post(l, { type: "interactive", source, stdin, library }, signal));
}
/** L3: an interactive replay's answer — «awaiting-input» is read as a finished run that waits; anything else as a run's answer. */
export function readLabInteractive(answer: unknown): { result: ToolRunResult; waiting: boolean; at: number[] } {
  const raw = answer && typeof answer === "object" && !Array.isArray(answer) ? (answer as Record<string, unknown>) : null;
  const waiting = raw?.status === "awaiting-input";
  const shaped = raw ? { ...raw, ...(waiting ? { status: "success" } : {}), ...(typeof raw.runMs === "number" && raw.durationMs === undefined ? { durationMs: raw.runMs } : {}) } : answer;
  const result = normalizeExecutionResult(shaped, OUTPUT_BYTES);
  const input = readInputUse(raw?.input), compileMs = readMs(raw?.compileMs);
  const at = input && raw?.input && typeof raw.input === "object" ? readAt((raw.input as Record<string, unknown>).at, result.stdout.length, input.read) : [];
  return { result: { ...result, ...(input ? { input } : {}), ...(compileMs !== undefined ? { compileMs } : {}) }, waiting: waiting && result.status === "success", at };
}

/** L4 (docs/enterprise-csharp-lab-live-plan.md §3; owner decisions 2026-12-10) — COMPLETION in the C# studio: the names the compiler
 *  sees at a place of the program (tools/csharp-lab/Lab.cs Complete; compiled and read, never run). Read strictly; null for anything
 *  else. Same lab, isolation and time limit as a run. Practice only: never an exam, never grading. */
export async function deviceCSharpComplete(source: string, library: string, line: number, column: number, signal?: AbortSignal): Promise<CompletionEntry[] | null> {
  const l = ensureLab();
  try { await l.ready; } catch { throw unavailable(); }
  if (signal?.aborted) throw new CSharpToolRunError("ABORTED", "");
  return readLabComplete(await post(l, { type: "complete", source, library, options: JSON.stringify({ line, column }) }, signal));
}
const COMPLETE_MAX = 300;
const KINDS: ReadonlySet<string> = new Set(COMPLETION_KINDS);
/** L4: a completion answer — { status: "success", items: [{ label, kind, detail }] } — or null. A label is a C# name (letters, digits,
 *  `_`, at most 128); an item that is not exactly that is left out; at most 300. */
export function readLabComplete(answer: unknown): CompletionEntry[] | null {
  if (!answer || typeof answer !== "object" || Array.isArray(answer)) return null;
  const o = answer as Record<string, unknown>;
  if (o.status !== "success" || !Array.isArray(o.items)) return null;
  const out: CompletionEntry[] = [];
  for (const i of o.items.slice(0, COMPLETE_MAX)) {
    if (!i || typeof i !== "object" || Array.isArray(i)) continue;
    const { label, kind, detail } = i as Record<string, unknown>;
    if (typeof label !== "string" || !/^@?[\p{L}_][\p{L}\p{N}_]{0,127}$/u.test(label) || typeof kind !== "string" || !KINDS.has(kind)) continue;
    out.push({ label, kind: kind as CompletionKind, detail: typeof detail === "string" ? detail.slice(0, 200) : "" });
  }
  return out;
}

/** One message to the lab and its raw answer (time-out → unavailable; abort → ABORTED).
 *  CE1 (docs/enterprise-csharp-editor-review-ce.md §11): an abort also TELLS the lab ({ type: "cancel", id }) — a running program is
 *  stopped there at once and a queued one never runs, so the next run does not wait behind it (before CE1 the lab kept running it
 *  up to its 10-second limit). Once the run is answered (or given up) the abort is no longer listened to: an old controller aborted
 *  later sends nothing. */
function post(l: Lab, message: Record<string, unknown>, signal?: AbortSignal): Promise<unknown> {
  const id = "run-" + (++seq);
  return new Promise<unknown>((resolve, reject) => {
    const done = () => { clearTimeout(timer); l.pending.delete(id); signal?.removeEventListener("abort", onAbort); };
    const onAbort = () => {
      done();
      l.frame.contentWindow?.postMessage({ type: "cancel", id }, "*");
      reject(new CSharpToolRunError("ABORTED", ""));
    };
    const timer = setTimeout(() => { done(); reject(unavailable()); }, RUN_TIMEOUT_MS);
    l.pending.set(id, { resolve: raw => { done(); resolve(raw); }, timer });
    signal?.addEventListener("abort", onAbort, { once: true });
    l.frame.contentWindow?.postMessage({ ...message, id }, "*");
  });
}

/** Visual lab V3 — ONE program RECORDED step by step on this device (the lab's trace recorder, tools/csharp-lab/Tracer.cs), read
 *  strictly into the course's trace shape (labTrace.ts). Same lab, same isolation and time limit as a run. */
export async function deviceCSharpTrace(source: string, stdin: string, library: string, signal?: AbortSignal, options: LabTraceOptions = {}): Promise<LabTraceResult> {
  const l = ensureLab();
  try { await l.ready; } catch { throw unavailable(); }
  if (signal?.aborted) throw new CSharpToolRunError("ABORTED", "");
  // CE7 / CE8a: `offsets` and `exprs` — this page reads an index «j+1» and a wider one «i+j», «n-i-1»; the lab writes them only when
  // asked (an older page would refuse them)
  const result = await post(l, { type: "trace", source, stdin, library, options: JSON.stringify({ rich: true, offsets: true, exprs: true, ...(options.inside ? { inside: true } : {}),
    ...(options.watch?.length ? { watch: options.watch.slice(0, 12) } : {}) }) }, signal);   // V24: the expression columns, evaluated in C#
  // CE8c / CE8d: how long compiling and the recorded run took, and how the program used its input — read strictly, or left out
  const raw = result && typeof result === "object" && !Array.isArray(result) ? (result as Record<string, unknown>) : {};
  const input = readInputUse(raw.input), compileMs = readMs(raw.compileMs), runMs = readMs(raw.runMs);
  return { ...readLabTrace(result, source, stdin), ...(input ? { input } : {}), ...(compileMs !== undefined ? { compileMs } : {}), ...(runMs !== undefined ? { runMs } : {}) };
}

/** Visual lab V23 (docs/enterprise-csharp-trace-table-columns.md §3.3) — the trace table's columns PROPOSED BEFORE THE RUN: the lab
 *  compiles the program and reads it (tools/csharp-lab/TraceColumns.cs) — it never runs it. Same lab, same isolation, read strictly. */
export async function deviceCSharpColumns(source: string, library: string, signal?: AbortSignal, checks?: { method: string; text: string }[]): Promise<LabColumnsResult> {
  const l = ensureLab();
  try { await l.ready; } catch { throw unavailable(); }
  if (signal?.aborted) throw new CSharpToolRunError("ABORTED", "");
  // V24: `checks` — the expression columns written, checked by the compiler as the recorder will plant them
  return readLabColumns(await post(l, { type: "columns", source, stdin: "", library, options: JSON.stringify(checks?.length ? { checks: checks.slice(0, 12) } : {}) }, signal));
}

/** L1 (docs/enterprise-csharp-lab-live-plan.md §2; owner decision 2026-12-10) — the program's compile errors WHILE IT IS WRITTEN:
 *  the lab compiles it exactly as a run would (tools/csharp-lab/Lab.cs, Check) and never emits, loads or runs it. Read strictly: the
 *  errors in the compiler's own text (empty: none), or `null` for anything else (an older lab, a malformed answer). Same lab, same
 *  isolation and time limit as a run; presentation only. */
export async function deviceCSharpCheck(source: string, library: string, signal?: AbortSignal): Promise<{ errors: string } | null> {
  const l = ensureLab();
  try { await l.ready; } catch { throw unavailable(); }
  if (signal?.aborted) throw new CSharpToolRunError("ABORTED", "");
  return readLabCheck(await post(l, { type: "check", source, library }, signal));
}
/** L1: a check's answer — { status: "success" } (no error) or { status: "compile-error", stderr } — or null. */
export function readLabCheck(answer: unknown): { errors: string } | null {
  if (!answer || typeof answer !== "object" || Array.isArray(answer)) return null;
  const o = answer as Record<string, unknown>;
  if (o.status === "success") return { errors: "" };
  if (o.status === "compile-error" && typeof o.stderr === "string") return { errors: o.stderr.slice(0, OUTPUT_BYTES) };
  return null;
}

/** The book editor's on-device runner (teacher and students): `headers` are the reader's session headers, used ONLY to read the
 *  book's classes from the API, which checks the reader (a teacher entitled to the course; a student whose class offers the book
 *  with running allowed). */
export function bookDeviceRunner(courseId: string, headers: Record<string, string>, opts: { visual?: boolean } = {}): CSharpToolRunner {
  const library = libraryLoader(courseId, headers);
  const lib = async () => {
    try { return await library(); } catch { throw new CSharpToolRunError("LIBRARY_UNAVAILABLE", "تعذّر تحميل فئات الكتاب (Stack وQueue وNode…). تحقّق من الاتصال وحاول مرة أخرى."); }
  };
  return {
    where: "device",
    available: async () => true,
    progress: onLabDownload,
    async run(source, stdin, signal) {
      return toolRun(source, stdin, await lib(), signal, () => bookCSharpRunner(headers, courseId).run(source, stdin, signal));   // V6: LAB0001 → the Runner
    },
    // L3: the interactive console — wherever this device runs the book's programs (running is allowed there; nothing more is shown)
    async interactive(source, stdin, signal) {
      const answer = await deviceCSharpInteractive(source, stdin, await lib(), signal);
      if (answer.waiting || !leftOutOfLab(answer.result)) return answer;
      // LAB0001: a library the lab leaves out — the Runner runs it with the lines given so far (no console there)
      return { result: await viaRunner(answer.result, () => bookCSharpRunner(headers, courseId).run(source, stdin, signal), signal), waiting: false, at: [] };
    },
    // Visual lab V3: the TEACHER's reader only (`visual`, set by the dock from the reader's actor) — the plan keeps students for V7.
    ...(opts.visual ? {
      async trace(source: string, stdin: string, signal?: AbortSignal, options?: LabTraceOptions) { return deviceCSharpTrace(source, stdin, await lib(), signal, options); },
      async columns(source: string, signal?: AbortSignal, checks?: { method: string; text: string }[]) { return deviceCSharpColumns(source, await lib(), signal, checks); },   // V23, V24
      // L1: the errors while writing — where the visual run is (the teacher; a class whose teacher turned it on: owner decision 2026-12-10)
      async check(source: string, signal?: AbortSignal) { return deviceCSharpCheck(source, await lib(), signal); },
      // L4: completion — where the visual run is (the teacher; a class whose teacher turned it on: owner decisions 2026-12-10)
      async complete(source: string, line: number, column: number, signal?: AbortSignal) { return deviceCSharpComplete(source, await lib(), line, column, signal); },
    } : {}),
  };
}

/**
 * Visual lab V6 (docs/enterprise-csharp-visual-lab-plan.md §14) — the lab refused this program BEFORE running it because it needs a
 * library the lab's trimmed download leaves out (LAB0001, tools/csharp-lab/Lab.cs). The Runner has every library: practice runs then
 * go to it (the book editor here, the exam question in deviceLabs.ts). Teacher-device grading never falls back: a compile error is
 * refused by the API and stays in teacher review.
 */
export const leftOutOfLab = (r: CodeExecutionResult) => r.status === "compile-error" && /\bLAB0001\b/.test(r.stderr);

/** A practice run the lab refused (LAB0001) asked of the Runner instead; if the Runner cannot answer, the lab's own answer stands. */
export async function viaRunner(labResult: CodeExecutionResult, runner: () => Promise<CodeExecutionResult>, signal?: AbortSignal): Promise<CodeExecutionResult> {
  if (!leftOutOfLab(labResult)) return labResult;
  try { return await runner(); }
  catch (e) { if (signal?.aborted || (e instanceof CSharpToolRunError && e.code === "ABORTED")) throw e; return labResult; }
}

/** V14 — the offline lab page's runner: the learner's own program on this device, no book classes (no request at all), and the
 *  visual run. A program needing a library the lab leaves out is refused by the lab (LAB0001): offline there is no Runner to ask. */
export function plainDeviceRunner(): CSharpToolRunner {
  return {
    where: "device",
    available: async () => true,
    progress: onLabDownload,
    run: (source, stdin, signal) => toolRun(source, stdin, "", signal),
    trace: (source, stdin, signal, options) => deviceCSharpTrace(source, stdin, "", signal, options),
    columns: (source, signal, checks) => deviceCSharpColumns(source, "", signal, checks),   // V23, V24
    check: (source, signal) => deviceCSharpCheck(source, "", signal),   // L1
    interactive: (source, stdin, signal) => deviceCSharpInteractive(source, stdin, "", signal),   // L3
    complete: (source, line, column, signal) => deviceCSharpComplete(source, "", line, column, signal),   // L4
  };
}

/** Test seam: forget the page's lab (unit tests mount and unmount many readers). */
export function resetDeviceLabForTests(): void {
  lab?.frame.remove();
  lab = null;
  inlineScript = null;
  download = { bytes: 0, files: 0, active: 0 };
  downloadListeners.clear();
}
