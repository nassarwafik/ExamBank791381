import { AUTOMATON_KINDS, edgeKey, LIMITS, type DrawnEdge, type Machine } from "./automaton";

// EDU-12 — the reader of `interactive-diagram / machine-figure / v1` (MachineFigureActivity.tsx draws it). Pure and strict.

export type Figure = { machine: Machine; edges: DrawnEdge[]; layout: Record<string, [number, number]>; bends?: Record<string, number>; acceptKnown: boolean };
/** What the drawing writes on an arrow the exam leaves without writing. */
export const MISSING = "؟";
const isText = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 40;

/** The figure of a block, or null for anything that is not one (then the shell's text stands). */
export function readFigure(config: unknown): Figure | null {
  const f = (config as { figure?: Record<string, unknown> } | null)?.figure;
  if (!f || typeof f !== "object") return null;
  const { kind, states, start, accept, edges, layout, bends } = f as { kind: Machine["kind"]; states: string[]; start: string; accept?: string[]; edges: string[][]; layout: Record<string, [number, number]>; bends?: Record<string, number> };
  if (!AUTOMATON_KINDS.includes(kind) || !Array.isArray(states) || !states.length || states.length > LIMITS.states || !states.every(isText) || new Set(states).size !== states.length || !states.includes(start)) return null;
  if (accept !== undefined && (!Array.isArray(accept) || !accept.every(q => states.includes(q)))) return null;
  if (!Array.isArray(edges) || edges.length > LIMITS.transitions || !edges.every(e => Array.isArray(e) && e.every(isText) && states.includes(e[0]) && states.includes(e[1]))) return null;
  if (!layout || !states.every(q => Array.isArray(layout[q]) && layout[q].length === 2 && layout[q].every(n => Number.isInteger(n) && n >= 0 && n <= 20))) return null;
  const drawn = edges.map(([from, to, ...labels]) => ({ key: edgeKey(from, to), from, to, labels: labels.length ? labels : [MISSING] }));
  if (new Set(drawn.map(e => e.key)).size !== drawn.length) return null;
  // the drawing reads the kind, the states and the arrows given beside it; there is nothing to run
  const machine = { kind, states, alphabet: [], start, accept: accept ?? [], stateLabels: {}, transitions: [] } as unknown as Machine;
  return { machine, edges: drawn, layout, ...(bends ? { bends } : {}), acceptKnown: accept !== undefined };
}
