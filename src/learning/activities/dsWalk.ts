import type { DsStep, DsTrace } from "./ds";

// DS2 (docs/enterprise-ds2-visualizers.md) — what the course's trace player reads from a recorded run. Pure; every answer comes from
// the recorded steps (nothing here interprets C#, nothing is guessed).

/**
 * A recursive walk on a binary tree at step `at`: `path` = the cells the calls on the stack hold, from the first to the running one
 * (so for a walk that starts at the root: the path to the current cell); `seen` = every cell some call held so far. null when the
 * program runs no recursion on a tree cell.
 */
export function treeWalkOf(trace: DsTrace, at: number): { path: number[]; seen: ReadonlySet<number> } | null {
  if (!trace.flow) return null;
  const held = (step: DsStep) => {
    const bins = new Set(step.objs.filter(o => o.k === "bin").map(o => o.id));
    if (!bins.size) return [];
    // the cell a call works on: its first parameter that refers to a tree cell; only calls of the running method (the recursion)
    const top = step.frames.at(-1)?.name;
    return step.frames.flatMap(f => {
      if (f.name !== top || f.name === "Main") return [];
      const v = f.vars.find(([, x]) => x.t === "ref" && bins.has(x.id))?.[1];
      return v && v.t === "ref" ? [v.id] : [];
    });
  };
  const seen = new Set<number>();
  for (let i = 0; i <= at; i++) for (const id of held(trace.steps[i])) seen.add(id);
  if (!seen.size) return null;
  const path = held(trace.steps[at]).filter((id, i, all) => i === 0 || all[i - 1] !== id);
  return { path, seen };
}

/** The trace with its call numbers in the frames, as the call tree (src/studentTools/callTree.ts) reads them; null without `flow`. */
export function withCalls(trace: DsTrace): DsTrace | null {
  const flow = trace.flow;
  if (!flow) return null;
  return { ...trace, steps: trace.steps.map((s, i) => ({ ...s, ...(flow.returns[i] !== undefined ? { ret: flow.returns[i] } : {}), frames: s.frames.map((f, d) => ({ ...f, call: flow.calls[i][d] })) })) };
}

const BRANCH = /^\s*(?:\}?\s*else\s+)?(?:if|while|for|foreach|do|return)\b|^\s*\}\s*while\b/;
/** The recorder's own sentence at the start of a call (the step stands on the method's first line; no line runs there). */
const STARTS = /تبدأ العملية (?:البنائية )?`/;
const known = new WeakMap<DsTrace, (number | string)[][]>();
/**
 * Which call each frame of each step is (the same call keeps its number from step to step): the recorder's numbers — `flow` of a
 * recursive course run, the frame's `call` of the visual run — or, for a course run without recursion, counted from the steps that
 * start a call. Two calls of one method in a row are two calls: neither has the other's variables.
 */
export function callsOf(trace: DsTrace): (number | string)[][] {
  const had = known.get(trace);
  if (had) return had;
  let n = 0, stack: (number | string)[] = [];
  const all = trace.steps.map((s, i) => {
    if (trace.flow) return trace.flow.calls[i];
    const top = s.frames.length - 1;
    stack = s.frames.map((f, d) => f.call ?? (stack[d] !== undefined && !(d === top && STARTS.test(s.note)) ? stack[d] : "c" + ++n));
    return stack;
  });
  known.set(trace, all);
  return all;
}

/** The question before the step `to`: the right line and up to three others the run really executes. `call`: the right line calls this
 *  method, and the step shown next is that call's start; `back`: the running call has just ended, so the question is where it returns. */
export type LineQuestion = { to: number; right: number; options: number[]; call?: string; back?: true };

/** The recorder has no step of its own for «this line calls a method»: the line is read from the caller's next step, which stands on the
 *  calling line when the call returns. null when the call never returns, or that line does not name the method. */
function callingLine(trace: DsTrace, to: number): number | null {
  const d = trace.steps[to].frames.length - 2;
  if (d < 0) return null;
  const calls = callsOf(trace), caller = calls[to][d], name = trace.steps[to].frames[d + 1].name;
  const back = trace.steps.findIndex((s, i) => i > to && s.frames.length === d + 1 && calls[i][d] === caller);
  const line = back < 0 ? 0 : trace.steps[back].line;
  return line > 0 && (trace.lines[line - 1] ?? "").includes(name + "(") ? line : null;
}

/**
 * Asked only where the answer is a DECISION: the step before tested a condition, or ended a call — never for a plain «next line». Where
 * the next step is the start of a call, the line that runs is the one that CALLS (never the method's first line). The other options are
 * lines this run executes (nearest first), so every option is a real line of the program. null when nothing is worth asking, or the
 * right line is not certain.
 */
export function lineQuestion(trace: DsTrace, from: number, to: number): LineQuestion | null {
  if (to !== from + 1) return null;
  const a = trace.steps[from], b = trace.steps[to];
  if (!a || !b || a.line < 1 || b.line < 1 || b.error) return null;
  const starts = new Set(trace.steps.filter((s, i) => i === 0 && /يبدأ البرنامج من العملية/.test(s.note) || STARTS.test(s.note)).map(s => s.line));   // methods' first lines: never an answer
  const calls = callsOf(trace), top = a.frames.length - 1, enters = STARTS.test(b.note);
  const back = b.frames.length <= top || calls[to][top] !== calls[from][top];
  if (!back && !BRANCH.test(trace.lines[a.line - 1] ?? "")) return null;
  const right = enters ? callingLine(trace, to) : b.line;
  // the calling line is already the line shown: nothing to ask
  if (right === null || (enters && !back && right === a.line)) return null;
  const run = [...new Set(trace.steps.map(s => s.line))].filter(l => l > 0 && l !== right && !starts.has(l));
  const others = run.sort((x, y) => Math.abs(x - a.line) - Math.abs(y - a.line) || x - y).slice(0, 3);
  if (!others.length) return null;
  return { to, right, options: [right, ...others].sort((x, y) => x - y), ...(enters ? { call: b.frames[b.frames.length - 1].name } : {}), ...(back ? { back } : {}) };
}
