// AUTO-B2 (docs/enterprise-automata-lab-a4.md §36; owner decision 2026-12-11) — the DATA of «ابنِها في مختبر الآلات»
// (simulation / automaton-lab-start / v1): a page whose task asks to BUILD a machine and shows none carries the task's kind and input
// alphabet, and the block opens the book's automata lab on an empty machine of them. Pure: no React, no lab code. Nothing here is a
// key, a reference or an answer: the block checks nothing and the server judges nothing.
import { AUTOMATON_KINDS, EPSILON_SYMBOLS, LIMITS, type AutomatonKind } from "./automaton";

export const LAB_START_KEY = "automaton-lab-start";
export type LabStartConfig = { machine: AutomatonKind; alphabet: string[] };

const CONFIG_KEYS = ["machine", "alphabet"];
/** One input symbol as the course writes them (a letter, a digit, or one of # $ * + @): one code point. */
const SYMBOL = /^[\p{L}\p{N}#$*+@]$/u;

/** The block's config, or null on anything unexpected (the activity then says it is unavailable — it never guesses). */
export function readLabStartConfig(config: unknown): LabStartConfig | null {
  if (!config || typeof config !== "object" || Array.isArray(config)) return null;
  const c = config as Record<string, unknown>;
  if (Object.keys(c).some(k => !CONFIG_KEYS.includes(k))) return null;
  const { machine, alphabet } = c;
  if (typeof machine !== "string" || !(AUTOMATON_KINDS as readonly string[]).includes(machine)) return null;
  if (!Array.isArray(alphabet) || alphabet.length < 1 || alphabet.length > LIMITS.symbols) return null;
  if (!alphabet.every(s => typeof s === "string" && SYMBOL.test(s) && !EPSILON_SYMBOLS.includes(s))) return null;
  if (new Set(alphabet).size !== alphabet.length) return null;
  return { machine: machine as AutomatonKind, alphabet: [...(alphabet as string[])] };
}
