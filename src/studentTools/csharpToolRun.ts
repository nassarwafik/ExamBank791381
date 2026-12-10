import type { CodeExecutionResult } from "../codingContract";
import type { LabTraceOptions, LabTraceResult } from "./labTrace";
import type { LabColumnsResult } from "./traceTableSpec";
import type { ConsoleRun } from "./csharpConsole";
import type { CompletionEntry } from "../coding/editor/completion";

// Phase T14 — the transport of the tool bar's «محرر C#»: ONE run of the learner's code through POST /api/student-tools/csharp-run.
// BOOKS ONLY (owner decision): the book reader creates it with its session auth; an exam page never does, so in an exam the editor is a
// writing aid only. The browser sends only the code, the input and the book. Who may run, the wrapper, the language and the limits are the server's. Nothing is stored or graded.
// Light on purpose (no React): the hosts import it in their first-load graph.

/** CE6d (docs/enterprise-csharp-editor-review-ce.md §16) — how the program used its input, as the on-device lab counted it: the lines
 *  given, the lines read, the reads past the last line, and whether it read characters (then «lines read» says nothing exact). */
export type InputUse = { lines: number; read: number; missed: number; chars: boolean };
/** A run's result as the tool bar's editor gets it: the shared result, plus — from this device's lab only — how the input was used.
 *  Never part of the shared contract (CodeExecutionResult), which grading uses. */
/** CE8c (§18): `compileMs` — how long this device's lab took to compile the program (the shared `durationMs` is the program's own run). */
export type ToolRunResult = CodeExecutionResult & { input?: InputUse; compileMs?: number; console?: ConsoleRun };

export type CSharpToolRunner = {
  run(source: string, stdin: string, signal?: AbortSignal): Promise<ToolRunResult>;
  /** Whether the runner can run C# right now (GET on the same path). Presentation only: true when the answer cannot be read, so
   *  the server — which checks every run — has the last word. */
  available(): Promise<boolean>;
  /** "device": the teacher's in-browser lab (deviceCSharpLab.ts) — runs on this computer; absent: the server's Runner. */
  where?: "device";
  /** Visual lab V3: the program RECORDED step by step on this device (the teacher's book reader only). Absent: no «تشغيل مرئي». */
  trace?(source: string, stdin: string, signal?: AbortSignal, options?: LabTraceOptions): Promise<LabTraceResult>;
  /** Visual lab V23 (docs/enterprise-csharp-trace-table-columns.md §3.3) — on this device, where `trace` is: the trace table's columns
   *  proposed by the compiler BEFORE the run (the program is compiled and read, never run). Presentation only. */
  columns?(source: string, signal?: AbortSignal, checks?: { method: string; text: string }[]): Promise<LabColumnsResult>;
  /** L1 (docs/enterprise-csharp-lab-live-plan.md §2) — on this device, where `trace` is: the program's compile errors while it is
   *  written (compiled, never run): the compiler's text (empty: none), or null when the lab cannot say. Presentation only. */
  check?(source: string, signal?: AbortSignal): Promise<{ errors: string } | null>;
  /** L3 (docs/enterprise-csharp-lab-live-plan.md §4) — on this device only: a run for the INTERACTIVE console. The program runs from
   *  its start with `stdin`; where it asks for a line past the last one it is stopped there: `waiting`, with what it printed up to
   *  then (the result's status is then "success"). `at`: how much it had printed when it read each line ([] when not known).
   *  Absent: no console (the server's Runner; the old input box only). Practice only. */
  interactive?(source: string, stdin: string, signal?: AbortSignal): Promise<{ result: ToolRunResult; waiting: boolean; at: number[] }>;
  /** L4 (docs/enterprise-csharp-lab-live-plan.md §3) — on this device only, where the visual run is: the names the compiler sees at
   *  a place of the program (1-based line and column of the program as run), for the studio's completion; null when the lab cannot
   *  say. Compiled and read, never run. Absent: no completion. Practice only, never an exam. */
  complete?(source: string, line: number, column: number, signal?: AbortSignal): Promise<CompletionEntry[] | null>;
  /** CE6 (docs/enterprise-csharp-editor-review-ce.md §15) — on this device only: how much of the lab's runtime this page has fetched
   *  (the first run downloads the compiler, ~10 MB; later runs, the browser's cache). Told at once, then on every change; returns
   *  the way to stop listening. Presentation only. */
  progress?(listener: (d: LabDownload) => void): () => void;
};
/** CE6 — the lab's runtime files fetched by this page so far: bytes received, files done, files still coming. */
export type LabDownload = { bytes: number; files: number; active: number };

/** A refused or failed run: the server's Arabic message (or a fixed one), its code, and the wait it asks for. */
export class CSharpToolRunError extends Error {
  code: string; retryAfterSeconds?: number;
  constructor(code: string, message: string, retryAfterSeconds?: number) { super(message); this.code = code; this.retryAfterSeconds = retryAfterSeconds; }
}

const PATH = "/api/student-tools/csharp-run";
type Send = (init: RequestInit) => Promise<Response>;

function runnerOf(target: Record<string, string>, send: Send): CSharpToolRunner {
  return {
    async available() {
      try {
        const res = await send({ method: "GET" });
        const body = (await res.json()) as { ok?: unknown; available?: unknown };
        return !(res.ok && body.ok === true && body.available === false);
      } catch { return true; }
    },
    async run(source, stdin, signal) {
      let res: Response;
      try { res = await send({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ context: "book", ...target, source, stdin }), signal }); }
      catch { throw new CSharpToolRunError(signal?.aborted ? "ABORTED" : "NETWORK", "تعذّر الاتصال بالخادم. تحقّق من الاتصال وحاول مرة أخرى."); }
      let body: { ok?: unknown; code?: unknown; error?: unknown; result?: unknown; retryAfterSeconds?: unknown } = {};
      try { body = await res.json(); } catch { body = {}; }
      if (res.ok && body.ok === true && body.result && typeof body.result === "object") return body.result as CodeExecutionResult;
      const retry = Number(body.retryAfterSeconds ?? res.headers.get("Retry-After"));
      throw new CSharpToolRunError(typeof body.code === "string" ? body.code : "EXECUTION_FAILED",
        typeof body.error === "string" && body.error ? body.error : "تعذّر تشغيل الكود الآن. حاول مرة أخرى.",
        Number.isFinite(retry) && retry > 0 ? Math.ceil(retry) : undefined);
    }
  };
}

/** The book reader: the session's auth headers (the Reader's `codeRun` access) and the course. */
export function bookCSharpRunner(headers: Record<string, string>, courseId: string): CSharpToolRunner {
  return runnerOf({ courseId }, init => fetch(PATH, { ...init, headers: { ...headers, ...((init.headers as Record<string, string> | undefined) || {}) } }));
}
