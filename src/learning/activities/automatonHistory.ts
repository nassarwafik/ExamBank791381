import { type FaMachine, type FaTransition, type Machine, type RunResult, type TmMachine } from "./automaton";

// EDU-06 (docs/enterprise-edu06-simulators.md) — what a run can tell beside its current step: its whole record, the separate paths of a
// non-deterministic automaton, and why a Turing machine never stops when that can be proven. Pure functions over automaton.ts; no judging.

export type HistoryRow = {
  /** The state(s) after this step, and how they were reached (the symbol read, or the move's label). */
  states: string; move: string;
  /** What is still to read (finite and push-down automata). */
  rest?: string;
  /** The stack, top first (push-down automaton). */
  stack?: string;
  /** The tape with the head's cell in brackets (Turing machine). */
  tape?: string;
};
/** One row a step, as many rows as the player's steps, so row i IS step i. */
export function runHistory(m: Machine, symbols: readonly string[], run: RunResult): HistoryRow[] {
  return run.steps.map(s => ({
    states: m.kind === "NFA" ? "{" + s.active.join(", ") + "}" : s.active[0], move: s.move ?? "—",
    ...(m.kind === "TM" ? {} : { rest: symbols.slice(s.read).join("") || "ε" }),
    ...(s.stack ? { stack: [...s.stack].reverse().join(" ") } : {}),
    ...(s.tape ? { tape: s.tape.cells.map((c, i) => (i === s.tape!.head ? "[" + c + "]" : c)).join(" ") } : {}),
  }));
}

export type NfaPath = { states: string[]; read: string[]; end: "accept" | "reject" | "stuck"; /** Symbols of the word this path read. */ at: number };
/** More paths than a learner can compare are not listed; the caller says how many there are at least. */
export const PATHS_SHOWN = 12;
const PATHS_WALKED = 2000;

/**
 * Every path of a non-deterministic automaton on the word, one choice at a time: accepted ones first, then those that read the whole word,
 * then those that stopped early. An ε-arrow never returns to a state already met without reading (such a circle adds nothing).
 */
export function nfaPaths(m: FaMachine, symbols: readonly string[]): { paths: NfaPath[]; more: boolean } {
  const out: NfaPath[] = [];
  let more = false;
  const walk = (states: string[], read: string[], at: number, since: string[]) => {
    if (out.length >= PATHS_WALKED) { more = true; return; }
    const here = states[states.length - 1];
    const next = m.transitions.filter((t: FaTransition) => t.from === here && ((at < symbols.length && t.symbol === symbols[at]) || (t.symbol === "ε" && !since.includes(t.to))));
    if (at === symbols.length) out.push({ states, read, at, end: m.accept.includes(here) ? "accept" : "reject" });
    else if (!next.length) out.push({ states, read, at, end: "stuck" });
    for (const t of next) walk([...states, t.to], [...read, t.symbol], t.symbol === "ε" ? at : at + 1, t.symbol === "ε" ? [...since, t.to] : [t.to]);
  };
  walk([m.start], [], 0, [m.start]);
  const rank = { accept: 0, reject: 1, stuck: 2 };
  return { paths: out.map((p, i) => ({ p, i })).sort((x, y) => rank[x.p.end] - rank[y.p.end] || y.p.at - x.p.at || x.i - y.i).map(x => x.p), more };
}

export type Endless = { why: "repeat"; first: number; again: number } | { why: "runaway"; state: string; move: "R" | "L" };
/**
 * A PROOF that a Turing machine never stops on this word, or null when the run stops or nothing is proven (the player then says only that it
 * did not stop within its limit). Two proofs: the same state, tape and head come back — so the same steps follow for ever; or the machine is on
 * the empty part of the tape and its arrow keeps the state, writes the blank and moves on in the same direction.
 */
export function provenEndless(m: TmMachine, symbols: readonly string[], limit: number): Endless | null {
  const tape = new Map<number, string>();
  symbols.forEach((s, i) => tape.set(i, s));
  if (m.leftEnd !== undefined) tape.set(-1, m.leftEnd);
  const seen = new Map<string, number>();
  let state = m.start, head = 0;
  for (let n = 0; n <= limit; n++) {
    const cells = [...tape].filter(([, s]) => s !== m.blank).sort((a, b) => a[0] - b[0]);
    const key = JSON.stringify([state, head, cells]);
    const before = seen.get(key);
    if (before !== undefined) return { why: "repeat", first: before, again: n };
    seen.set(key, n);
    const under = tape.get(head) ?? m.blank;
    const t = m.transitions.find(x => x.from === state && x.read === under);
    if (!t) return null;
    const ahead = t.move === "R" ? cells.every(([p]) => p < head) : t.move === "L" && cells.every(([p]) => p > head);
    if (under === m.blank && t.to === state && t.write === m.blank && ahead) return { why: "runaway", state, move: t.move as "R" | "L" };
    tape.set(head, t.write);
    head += t.move === "R" ? 1 : t.move === "L" ? -1 : 0;
    state = t.to;
  }
  return null;
}
