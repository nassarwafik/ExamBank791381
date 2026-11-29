import { describe, expect, it } from "vitest";
import { RUN_IDLE, runReducer, type RunEvent, type RunState } from "./csharpRunState";
import type { CodeExecutionResult } from "../codingContract";
import type { LabTraceResult } from "./labTrace";

// CE1 (docs/enterprise-csharp-editor-review-ce.md §11) — the C# editor's runs as one pure machine: only the run going now can answer;
// «إيقاف» stops it (and nothing after it shows); each recorded run gets a new epoch; «مسح الناتج» returns to idle.

const ok: CodeExecutionResult = { status: "success", stdout: "1\n", stderr: "" };
const rec: LabTraceResult = { status: "success", stdout: "", stderr: "", trace: null, clipped: false };
const play = (events: RunEvent[], from: RunState = RUN_IDLE) => events.reduce(runReducer, from);

describe("CE1 — the C# editor's runs", () => {
  it("a run answers; a stale answer (an older run, or after «إيقاف» / «مسح الناتج») never shows", () => {
    expect(play([{ type: "start", id: 1, what: "run" }, { type: "done", id: 1, result: ok }])).toMatchObject({ kind: "done", result: ok });
    expect(play([{ type: "start", id: 1, what: "run" }, { type: "start", id: 2, what: "run" }, { type: "done", id: 1, result: ok }])).toMatchObject({ kind: "running", id: 2 });
    expect(play([{ type: "start", id: 1, what: "run" }, { type: "stop" }, { type: "done", id: 1, result: ok }])).toMatchObject({ kind: "stopped", what: "run" });
    expect(play([{ type: "start", id: 1, what: "trace" }, { type: "clear" }, { type: "failed", id: 1, message: "x" }])).toMatchObject({ kind: "idle" });
    expect(play([{ type: "start", id: 1, what: "run" }, { type: "down", id: 1 }])).toMatchObject({ kind: "idle" });
  });
  it("«إيقاف» stops only a run that is going, and says which kind it was", () => {
    expect(play([{ type: "start", id: 3, what: "trace" }, { type: "stop" }])).toMatchObject({ kind: "stopped", what: "trace" });
    const done = play([{ type: "start", id: 1, what: "run" }, { type: "done", id: 1, result: ok }]);
    expect(runReducer(done, { type: "stop" })).toBe(done);
  });
  it("every recorded run gets a new epoch, through runs, stops and clears in between", () => {
    const t1 = play([{ type: "start", id: 1, what: "trace" }, { type: "traced", id: 1, result: rec, source: "a", stdin: "" }]);
    expect(t1).toMatchObject({ kind: "traced", epoch: 1, source: "a" });
    const t2 = play([{ type: "start", id: 2, what: "run" }, { type: "stop" }, { type: "clear" }, { type: "start", id: 3, what: "trace" }, { type: "traced", id: 3, result: rec, source: "b", stdin: "x" }], t1);
    expect(t2).toMatchObject({ kind: "traced", epoch: 2, source: "b", stdin: "x" });
  });
});
