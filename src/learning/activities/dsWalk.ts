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
/** The question «which line runs next?» before the step `to`: the right line and up to three others the run really executes. */
export type LineQuestion = { to: number; right: number; options: number[] };
/**
 * Asked only where the answer is a DECISION: the step before tested a condition, called a method, or returned from one — never for a
 * plain «next line». The other options are lines this run executes (nearest first), so every option is a real line of the program.
 * null when nothing is worth asking (or the next step is the hidden driver's closing step).
 */
export function lineQuestion(trace: DsTrace, from: number, to: number): LineQuestion | null {
  if (to !== from + 1) return null;
  const a = trace.steps[from], b = trace.steps[to];
  if (!a || !b || a.line < 1 || b.line < 1 || b.error) return null;
  const jumped = a.frames.length !== b.frames.length;
  if (!jumped && !BRANCH.test(trace.lines[a.line - 1] ?? "")) return null;
  const run = [...new Set(trace.steps.map(s => s.line))].filter(l => l > 0 && l !== b.line);
  const others = run.sort((x, y) => Math.abs(x - a.line) - Math.abs(y - a.line) || x - y).slice(0, 3);
  if (!others.length) return null;
  return { to, right: b.line, options: [b.line, ...others].sort((x, y) => x - y) };
}
