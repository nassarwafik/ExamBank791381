// CLI-R1 — Tab completion and context help («?») for the switch CLI (grammar 2). VIEW ONLY: nothing here runs a command, records an
// action or reaches the server. Tab only rewrites the line being typed; «?» only shows what may come next. Both read the switch CLI's
// own command table (SWITCH2_COMMANDS), so they offer exactly what the engine accepts in the current mode.
import { SWITCH2_COMMANDS, SWITCH2_RANGE_MODE, SWITCH_GRAMMAR_LATEST, switch2SyntaxFor, type SwitchMode2 } from "../net2SwitchCli";

type Spec = (typeof SWITCH2_COMMANDS)[number];
const CONFIG: readonly string[] = ["global", "interface", "vlan", "line"];
/** Literal values a command takes, by position after its keywords (completion and «?»). */
const ARG_WORDS: Readonly<Partial<Record<Spec["id"], readonly (readonly string[])[]>>> = Object.freeze({
  "interface": [["fastEthernet", "gigabitEthernet", "vlan"]],
  "interface-range": [["fastEthernet", "gigabitEthernet"]],
  "switchport-mode": [["access", "trunk"]],
  "allowed": [["add", "remove", "all", "none"]],
  "ps-violation": [["shutdown", "restrict", "protect"]],
  "vtp-mode": [["server", "client"]],
  "vtp-version": [["1", "2"]],
  "line": [["console", "vty"]]
});

const engineMode = (mode: string): SwitchMode2 => (mode === SWITCH2_RANGE_MODE ? "interface" : (mode as SwitchMode2));
/** The commands that run in `mode` (IOS: a global command typed in a configuration sub-mode runs too); after `do`, the show commands. */
function specsFor(mode: SwitchMode2, viaDo: boolean): Spec[] {
  return SWITCH2_COMMANDS.filter(s => (s.grammar ?? 1) <= SWITCH_GRAMMAR_LATEST && s.id !== "help" &&
    (viaDo ? s.id === "show" : s.modes.includes(mode) || (CONFIG.includes(mode) && mode !== "global" && s.modes.includes("global"))));
}
type Split = { prefix: string; words: string[]; partial: string; specs: Spec[] };
function split(line: string, mode: string): Split {
  const m = engineMode(mode);
  const all = line.trim() ? line.trim().split(/\s+/) : [];
  const open = line.length > 0 && !/\s$/.test(line);
  let words = open ? all.slice(0, -1) : all;
  const partial = open ? all[all.length - 1] : "";
  let prefix = "";
  const viaDo = CONFIG.includes(m) && (words[0]?.toLowerCase() === "do");
  if (viaDo) { prefix = words[0] + " "; words = words.slice(1); }
  return { prefix, words, partial, specs: specsFor(m, viaDo) };
}
type Path = { spec: Spec; seq: readonly string[] };
/**
 * Keyword paths still possible after `words`: each command's canonical (first) spelling, every typed word an abbreviation of the path's
 * word (int → interface, sh → show), and an exactly typed keyword winning over longer ones. Aliases are not paths of their own: the
 * completion writes full keywords, which the engine always accepts.
 */
function paths(specs: Spec[], words: string[]): Path[] {
  let out: Path[] = specs.map(spec => ({ spec, seq: spec.kw[0] }));
  words.forEach((w, i) => {
    const lw = w.toLowerCase();
    out = out.filter(p => i >= p.seq.length || p.seq[i].startsWith(lw));
    if (out.some(p => i < p.seq.length && p.seq[i] === lw)) out = out.filter(p => i >= p.seq.length || p.seq[i] === lw);
  });
  return out;
}
/** The word that may come at position `i` of a path (a keyword, or a literal value of the command). */
const wordAt = (p: Path, i: number): string | undefined => (i < p.seq.length ? p.seq[i] : undefined);
const argWordsAt = (p: Path, i: number): readonly string[] => (i >= p.seq.length ? ARG_WORDS[p.spec.id]?.[i - p.seq.length] ?? [] : []);
const unique = (xs: readonly string[]) => [...new Set(xs)];
const commonPrefix = (xs: readonly string[]) => xs.reduce((a, b) => { let i = 0; while (i < a.length && i < b.length && a[i].toLowerCase() === b[i].toLowerCase()) i++; return a.slice(0, i); });

/** The words that may come next (keywords first, then literal values), filtered by the partial word. */
function nextWords(ps: Path[], i: number, partial: string): string[] {
  const lp = partial.toLowerCase();
  const keywords = unique(ps.map(p => wordAt(p, i)).filter((w): w is string => !!w));
  const values = unique(ps.flatMap(p => argWordsAt(p, i)));
  return [...keywords, ...values].filter(w => w.toLowerCase().startsWith(lp));
}
/** Typed keywords rewritten to their full form where every remaining path agrees (sh → show), so a completed line always parses. */
function fullWords(ps: Path[], words: string[]): string[] {
  return words.map((w, i) => {
    const forms = unique(ps.map(p => wordAt(p, i)).filter((x): x is string => !!x));
    return forms.length === 1 && forms[0].startsWith(w.toLowerCase()) ? forms[0] : w;
  });
}

export type TabResult = { line: string; options: string[] };
/** Tab: complete the word being typed (or the next one after a space) and expand abbreviations; `options` when several words fit. */
export function completeSwitchLine(line: string, mode: string): TabResult {
  const { prefix, words, partial, specs } = split(line, mode);
  const ps = paths(specs, words);
  const opts = nextWords(ps, words.length, partial);
  const head = fullWords(ps, words);
  const join = (ws: string[]) => prefix + ws.map(w => w + " ").join("");
  if (opts.length === 1) return { line: join([...head, opts[0]]), options: [] };
  if (opts.length > 1) { const cp = commonPrefix(opts); return { line: join(head) + (cp.length > partial.length ? cp : partial), options: opts }; }
  const rewritten = join(head) + partial;
  return { line: rewritten.length < line.length ? line : rewritten, options: [] };
}

/** «?»: what may come next on this line, as IOS lists it (a word list, or the command's syntax once its keywords are complete). */
export function switchContextHelp(line: string, mode: string): string[] {
  if (!line.trim()) return switch2SyntaxFor(engineMode(mode), SWITCH_GRAMMAR_LATEST).map(l => "  " + l);
  const { words, partial, specs } = split(line, mode);
  const ps = paths(specs, words);
  const opts = nextWords(ps, words.length, partial);
  const done = unique(ps.filter(p => words.length >= p.seq.length).map(p => p.spec.syntax));
  const out = [...opts.map(w => "  " + w), ...(partial ? [] : done.map(s => "  " + s))];
  return out.length ? out : ["% Unrecognized command"];
}
