import { recText, type DsTrace, type DsVal } from "../learning/activities/ds";
import { fillValues } from "./traceInsights";

// Visual lab V8 (docs/enterprise-csharp-visual-lab-plan.md §17) — «شجرة الاستدعاءات»: every call of the recorded run, as a tree, at
// the step the player shows. Built ONLY from the recorder's own data (rich mode): each frame's `call` (the same call keeps its number
// from step to step) and the returning step's `ret`. Pure; nothing is guessed:
//   • a call appears from the first step that shows its frame, as a child of the frame just below it at that step;
//   • its arguments are its variables on that first step (the recorder starts a call with its parameters);
//   • at the step shown it is RUNNING (the top frame), WAITING (a frame under it) or DONE (no longer on the stack) — and a done call
//     shows the value it returned, when the recorder saw one (a void method returns none);
//   • a trace without call numbers (a course trace, or one recorded without rich) has no tree (null).
// V25 (docs/enterprise-csharp-trace-table-columns.md §9), read from the same data:
//   • R2 «ينتظر»: a WAITING call says the call it waits for (the frame just above it: `Fact(2)`) and, when the line it called from
//     holds exactly one call of that method (the recorder's call table agrees: V12's rule, never a guess between two), that line's
//     expression with the waiting call's values and the awaited call in place: `return n * Fact(n - 1);` → «3 * Fact(2)»;
//   • R3 «×N»: a call whose arguments are all plain values, made more than once with the same arguments (Fib(1) in Fib(4)), says how
//     many times so far.
export type CallState = "running" | "waiting" | "done";
export type CallNode = { call: number; name: string; args: string[]; parent: number | null; children: number[]; ret?: string; state: CallState;
  /** V25 R2: a waiting call — the call it waits for, and (when certain) its line's expression with values. */
  waits?: { on: string; expr: string | null };
  /** V25 R3: how many calls so far have this one's name and the same plain arguments (only when more than one). */
  same?: number;
  plain?: boolean };
export type CallTree = { nodes: Map<number, CallNode>; roots: number[]; total: number; clipped: boolean };
export const CALL_TREE_MAX = 150;

const text = (v: DsVal): string => (v.t === "v" ? v.s : v.t === "null" ? "null" : v.t === "arr" ? "{" + v.items.join(", ") + "}" : v.t === "rec" ? recText(v, text) : "#" + v.id);

/** How an argument that refers to an object is named; the visual run names it by its number, a course by what the page shows (DS2) —
 *  and a course trace opens inside the first call, so what its Main holds then are variables, not arguments. */
export type RefName = (id: number, objs: DsTrace["steps"][number]["objs"]) => string;

/** The call tree as it stands at step `at` (calls not started yet are absent). null when the trace has no call numbers. */
export function callTreeOf(trace: DsTrace, at: number, refName?: RefName): CallTree | null {
  if (!trace.steps.some(s => s.frames.some(f => f.call !== undefined))) return null;
  const nodes = new Map<number, CallNode>();
  const roots: number[] = [];
  let total = 0;
  const last = Math.max(0, Math.min(at, trace.steps.length - 1));
  for (let i = 0; i <= last; i++) {
    const step = trace.steps[i];
    step.frames.forEach((f, d) => {
      if (f.call === undefined || nodes.has(f.call)) return;
      total++;
      if (nodes.size >= CALL_TREE_MAX) return;
      const below = d > 0 ? step.frames[d - 1].call : undefined;
      const parent = below !== undefined && nodes.has(below) ? below : null;
      nodes.set(f.call, { call: f.call, name: f.name, args: (refName && f.name === "Main" ? [] : f.vars).map(([, v]) => (refName && v.t === "ref" ? refName(v.id, step.objs) : text(v))), parent, children: [], state: "done", plain: f.vars.every(([, v]) => v.t === "v" || v.t === "null") });
      if (parent === null) roots.push(f.call); else nodes.get(parent)!.children.push(f.call);
    });
    const top = step.frames[step.frames.length - 1]?.call;
    if (step.ret !== undefined && top !== undefined && nodes.has(top)) nodes.get(top)!.ret = step.ret;
  }
  const step = trace.steps[last];
  const shown = step.frames;
  shown.forEach((f, d) => {
    const n = f.call !== undefined ? nodes.get(f.call) : undefined;
    if (!n) return;
    n.state = d === shown.length - 1 ? "running" : "waiting";
    const above = shown[d + 1], awaited = above?.call !== undefined ? nodes.get(above.call) : undefined;
    if (n.state === "waiting" && awaited) n.waits = { on: callLabel(awaited), expr: waitingExpr(trace, step.objs, f, above.name, above.from, callLabel(awaited)) };
  });
  const counts = new Map<string, number>();
  for (const n of nodes.values()) if (n.plain) counts.set(callLabel(n), (counts.get(callLabel(n)) ?? 0) + 1);
  for (const n of nodes.values()) { const k = n.plain ? counts.get(callLabel(n)) ?? 0 : 0; if (k > 1) n.same = k; }
  return { nodes, roots, total, clipped: total > nodes.size };
}

/** The position of the one call `name(…)` in `line` (strings and characters left aside), with its balanced end; null when there is
 *  not exactly one. */
function oneCall(line: string, name: string): { from: number; to: number } | null {
  const bare = line.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, m => " ".repeat(m.length));
  const found = [...bare.matchAll(new RegExp("(?<![\\w.])" + name + "\\s*\\(", "g"))];
  if (found.length !== 1) return null;
  let depth = 0;
  for (let i = found[0].index! + found[0][0].length - 1; i < bare.length; i++) {
    if (bare[i] === "(") depth++;
    else if (bare[i] === ")" && --depth === 0) return { from: found[0].index!, to: i + 1 };
  }
  return null;
}

/**
 * V25 R2: the expression a waiting call is computing, with its values and the call it waits for in place — or null when not certain:
 * the caller's line (`from`, the recorder's) must be one statement on one line holding exactly one call of the awaited method, and
 * the recorder's call table must show exactly one call of it there; the rest of the line must read with certainty (fillValues).
 * `return n * Fact(n - 1);` with n = 3, awaiting Fact(2) → «3 * Fact(2)».
 */
export function waitingExpr(trace: DsTrace, objs: DsTrace["steps"][number]["objs"], frame: DsTrace["steps"][number]["frames"][number], awaited: string, from: number | undefined, label: string): string | null {
  if (!from || !/^[A-Za-z_]\w*$/.test(awaited)) return null;
  const sites = (trace.calls ?? []).filter(c => c.line === from && c.name === awaited);
  if (sites.length !== 1 || sites[0].stmt !== from) return null;
  const line = (trace.lines[from - 1] ?? "").trim();
  if (!line.endsWith(";") || line.length > 160) return null;
  const at = oneCall(line, awaited);
  if (!at) return null;
  const marker = "__labAwaited__";
  const filled = fillValues(line.slice(0, at.from) + marker + line.slice(at.to), frame, objs);
  if (filled === null) return null;
  const expr = filled.replace(marker, label).replace(/;\s*$/, "").replace(/^return\s+/, "").replace(/^(?:[A-Za-z_][\w<>[\],\s]*\s+)?[A-Za-z_]\w*\s*=\s*(?!=)/, "").trim();
  return expr && expr !== label ? expr : null;
}

/** The label of a call as C# writes it: Fib(3) · Sum(5, 2). */
export const callLabel = (n: CallNode) => n.name + "(" + n.args.join(", ") + ")";

/** Columns and rows for drawing: leaves in the order the calls started, each parent centred over its children. Pure. */
export function layoutCalls(tree: CallTree): Map<number, { x: number; depth: number }> {
  const at = new Map<number, { x: number; depth: number }>();
  let next = 0;
  const walk = (id: number, depth: number): number => {
    const n = tree.nodes.get(id)!;
    if (depth > 60) { at.set(id, { x: next, depth }); return next++; }
    if (!n.children.length) { at.set(id, { x: next, depth }); return next++; }
    const xs = n.children.map(c => walk(c, depth + 1));
    const x = (xs[0] + xs[xs.length - 1]) / 2;
    at.set(id, { x, depth });
    return x;
  };
  for (const r of tree.roots) walk(r, 0);
  return at;
}
