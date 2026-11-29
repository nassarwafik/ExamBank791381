import type { CodeExecutionResult } from "../codingContract";
import type { LabTraceResult } from "./labTrace";

// CE1 (docs/enterprise-csharp-editor-review-ce.md §11) — the state of the tool bar's C# editor runs (CSharpEditorTool.tsx), as ONE pure
// machine instead of several pieces of React state kept in step by hand:
//   idle → running (a run or a visual run, numbered) → done / traced / error;  running → stopped («إيقاف»);  anything → idle (clear);
//   running → idle when the runner says it is down (the editor then offers «التحقق مرة أخرى»).
// Every answer carries the number of the run it belongs to, and is taken ONLY while that very run is the one running: an answer of a
// run that was stopped, cleared or replaced by a newer one can never show — by the machine itself, not by the care of each caller.
// No React, no timers: the component dispatches, the tests drive it directly.

export type RunWhat = "run" | "trace";
export type RunState =
  | { kind: "idle"; lastEpoch: number }
  | { kind: "running"; id: number; what: RunWhat; lastEpoch: number }
  /** CE6: `ms` — the time from «تشغيل» to the answer, as the editor measured it (compiling and transport included). */
  | { kind: "done"; result: CodeExecutionResult; lastEpoch: number; ms?: number }
  | { kind: "error"; message: string; lastEpoch: number }
  | { kind: "stopped"; what: RunWhat; lastEpoch: number }
  /** `epoch`: a new number for every recorded run (the trace view starts again from its first step). */
  | { kind: "traced"; result: LabTraceResult; epoch: number; source: string; stdin: string; lastEpoch: number; ms?: number };

export type RunEvent =
  | { type: "start"; id: number; what: RunWhat }
  | { type: "done"; id: number; result: CodeExecutionResult; ms?: number }
  | { type: "traced"; id: number; result: LabTraceResult; source: string; stdin: string; ms?: number }
  | { type: "failed"; id: number; message: string }
  | { type: "down"; id: number }
  | { type: "stop" }
  | { type: "clear" };

export const RUN_IDLE: RunState = { kind: "idle", lastEpoch: 0 };

const mine = (s: RunState, id: number): s is Extract<RunState, { kind: "running" }> => s.kind === "running" && s.id === id;

export function runReducer(s: RunState, e: RunEvent): RunState {
  const lastEpoch = s.kind === "traced" ? s.epoch : s.lastEpoch;
  switch (e.type) {
    case "start": return { kind: "running", id: e.id, what: e.what, lastEpoch };
    case "done": return mine(s, e.id) ? { kind: "done", result: e.result, lastEpoch, ...(e.ms !== undefined ? { ms: e.ms } : {}) } : s;
    case "traced": return mine(s, e.id) ? { kind: "traced", result: e.result, epoch: lastEpoch + 1, source: e.source, stdin: e.stdin, lastEpoch: lastEpoch + 1, ...(e.ms !== undefined ? { ms: e.ms } : {}) } : s;
    case "failed": return mine(s, e.id) ? { kind: "error", message: e.message, lastEpoch } : s;
    case "down": return mine(s, e.id) ? { kind: "idle", lastEpoch } : s;
    case "stop": return s.kind === "running" ? { kind: "stopped", what: s.what, lastEpoch } : s;
    case "clear": return { kind: "idle", lastEpoch };
  }
}
