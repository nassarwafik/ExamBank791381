// EDU-05 (docs/enterprise-edu05-aa-lesson.md) — the DATA of «نبني الآلة معًا» (simulation / automaton-build / v1): one finite automaton
// and the steps that build it, each step naming the states, arrows and accepting states it adds. Pure: no React, no network, no timers.
// `readBuildConfig` fails closed: a step that adds what the machine does not have, a part no step adds, or an arrow drawn between
// states not yet on the drawing makes the whole activity unavailable — a half-built machine is never shown as a finished one.
import type { RichText } from "../content/types";
import { edgeKey, readAutomatonConfig, type AutomatonConfig, type FaMachine, type FaTransition } from "./automaton";

export type BuildStep = {
  title: string;
  /** What the step adds and what it means; shown with the step (after the prediction, when the step asks one). */
  text: RichText;
  /** The longer reason, opened by the learner («اشرح لي أكثر»). */
  more?: RichText;
  states: string[];
  accept: string[];
  transitions: FaTransition[];
  /** «توقّع»: where does this arrow go? Asked before the step is drawn. The target is the machine's own arrow. */
  ask?: { from: string; symbol: string; to: string };
};
export type BuildCompare = { machine: FaMachine; text: RichText; words: string[] };
export type BuildConfig = AutomatonConfig & { machine: FaMachine; steps: BuildStep[]; compare?: BuildCompare };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const isText = (v: unknown, max: number): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= max;
function readSpans(v: unknown): RichText | null {
  if (!Array.isArray(v) || v.length < 1 || v.length > 40) return null;
  return v.every(s => isObj(s) && typeof s.text === "string") ? (v as RichText) : null;
}
const strings = (v: unknown): string[] | null => (v === undefined ? [] : Array.isArray(v) && v.every(s => typeof s === "string") ? (v as string[]) : null);
const arrow = (from: string, symbol: string) => JSON.stringify([from, symbol]);

/** The block's config, or null on anything unexpected (the activity then says it is unavailable — it never guesses). */
export function readBuildConfig(config: unknown): BuildConfig | null {
  const base = readAutomatonConfig(config);
  if (!base || base.machine.kind !== "DFA" || !isObj(config)) return null;
  const m = base.machine;
  if (!Array.isArray(config.steps) || config.steps.length < 2 || config.steps.length > 30) return null;
  const target = new Map(m.transitions.map(t => [arrow(t.from, t.symbol), t.to]));
  const states = new Set<string>(), accept = new Set<string>(), drawn = new Set<string>(), edges = new Set<string>();
  const steps: BuildStep[] = [];
  for (const raw of config.steps) {
    if (!isObj(raw) || !isText(raw.title, 80)) return null;
    const text = readSpans(raw.text), more = raw.more === undefined ? undefined : readSpans(raw.more);
    const newStates = strings(raw.states), newAccept = strings(raw.accept);
    if (!text || more === null || !newStates || !newAccept) return null;
    for (const s of newStates) { if (!m.states.includes(s) || states.has(s)) return null; states.add(s); }
    for (const s of newAccept) { if (!m.accept.includes(s) || !states.has(s) || accept.has(s)) return null; accept.add(s); }
    const list = raw.transitions === undefined ? [] : raw.transitions;
    if (!Array.isArray(list)) return null;
    const transitions: FaTransition[] = [], here = new Set<string>();
    for (const t of list) {
      if (!Array.isArray(t) || t.length !== 2 || !t.every(x => typeof x === "string")) return null;
      const [from, symbol] = t as [string, string], key = arrow(from, symbol), to = target.get(key);
      if (to === undefined || drawn.has(key) || !states.has(from) || !states.has(to)) return null;
      // one drawn arrow carries every symbol between its two states, so they are added together
      if (edges.has(edgeKey(from, to))) return null;
      drawn.add(key); here.add(edgeKey(from, to));
      transitions.push({ from, symbol, to });
    }
    here.forEach(e => edges.add(e));
    let ask: BuildStep["ask"];
    if (raw.ask !== undefined) {
      if (!Array.isArray(raw.ask) || raw.ask.length !== 2) return null;
      const t = transitions.find(x => x.from === (raw.ask as unknown[])[0] && x.symbol === (raw.ask as unknown[])[1]);
      if (!t) return null;
      ask = { ...t };
    }
    steps.push({ title: raw.title, text, ...(more ? { more } : {}), states: newStates, accept: newAccept, transitions, ...(ask ? { ask } : {}) });
  }
  if (!steps[0].states.includes(m.start) || steps[0].ask) return null;
  if (states.size !== m.states.length || accept.size !== m.accept.length || drawn.size !== m.transitions.length) return null;
  let compare: BuildCompare | undefined;
  if (config.compare !== undefined) {
    const c = config.compare;
    if (!isObj(c)) return null;
    const other = readAutomatonConfig({ automaton: c.automaton, words: c.words }), text = readSpans(c.text);
    if (!other || other.machine.kind !== "DFA" || !text || !other.words.length) return null;
    if (other.machine.alphabet.join() !== m.alphabet.join()) return null;
    compare = { machine: other.machine, text, words: other.words };
  }
  return { ...base, machine: m, steps, ...(compare ? { compare } : {}) };
}

/** The machine as drawn after the first `n` steps. */
export function partialMachine(cfg: BuildConfig, n: number): FaMachine {
  const done = cfg.steps.slice(0, n);
  const states = new Set(done.flatMap(s => s.states)), accept = new Set(done.flatMap(s => s.accept));
  const arrows = new Set(done.flatMap(s => s.transitions.map(t => arrow(t.from, t.symbol))));
  return {
    ...cfg.machine, states: cfg.machine.states.filter(s => states.has(s)), accept: cfg.machine.accept.filter(s => accept.has(s)),
    transitions: cfg.machine.transitions.filter(t => arrows.has(arrow(t.from, t.symbol))),
  };
}
