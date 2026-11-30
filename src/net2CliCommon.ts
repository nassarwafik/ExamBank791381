// CLI-R2 — the pieces the switch and the router CLI (networkTopology@2) share for their SECOND grammar (pure; compiled into the shared
// server build): IOS `interface range` parsing / display, and the checked «هل تقصد…؟» repair. Each CLI keeps its own command table,
// port inventory and mode rules; this module only knows words, port names and the candidate check it is given. Moved unchanged from the
// switch CLI of CLI-R1 (docs/enterprise-switch-cli-range-assist.md), so the switch's behaviour is the same.

export const INTERFACE_RANGE_LIMITS = Object.freeze({ parts: 5 });
/** How one CLI names its ports: the canonical name of one PHYSICAL port (or null), and the inventory order. */
export type PortNaming = { normalize: (raw: string) => string | null; isPort: (name: string) => boolean; sort: (names: readonly string[]) => string[] };

/**
 * The ports of an `interface range` argument (the tokens after `range`), in inventory order without repeats: up to five comma-separated
 * parts, each a physical port ("f0/1", "GigabitEthernet 0/0") optionally followed by `-<last port number>` on the same slot ("f0/1-4",
 * "gi0/0 - 3"). Null for anything else: an SVI or sub-interface, a port outside the inventory, a reversed range, an empty part, leading
 * zeros.
 */
export function parsePortRange(rest: readonly string[], naming: PortNaming): string[] | null {
  const text = rest.join(" ");
  if (!text.trim()) return null;
  const parts = text.split(",");
  if (parts.length > INTERFACE_RANGE_LIMITS.parts) return null;
  const out = new Set<string>();
  for (const raw of parts) {
    const part = raw.replace(/\s+/g, "");
    const m = /^(.*\/)(\d{1,3})(?:-(\d{1,3}))?$/.exec(part);
    if (!m) return null;
    const first = naming.normalize(m[1] + m[2]);
    if (!first || !naming.isPort(first)) return null;
    const from = Number(m[2]), to = m[3] === undefined ? from : Number(m[3]);
    if ((m[3] !== undefined && /^0\d/.test(m[3])) || to < from) return null;
    const slot = first.slice(0, first.lastIndexOf("/") + 1);
    for (let n = from; n <= to; n++) { const name = slot + n; if (!naming.isPort(name)) return null; out.add(name); }
  }
  return naming.sort([...out]);
}
/** "f0/1-2, f0/5, g0/1" — the short display of a range (consecutive ports of one slot joined with `-`). */
export function formatPortRange(names: readonly string[]): string {
  const parts: string[] = [];
  let i = 0;
  while (i < names.length) {
    const slot = names[i].slice(0, names[i].lastIndexOf("/") + 1);
    let j = i;
    while (j + 1 < names.length && names[j + 1] === slot + (Number(names[j].slice(slot.length)) + 1)) j++;
    parts.push(j > i ? names[i] + "-" + names[j].slice(slot.length) : names[i]);
    i = j + 1;
  }
  return parts.join(", ");
}

// ── «هل تقصد…؟» ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
// A failed line is repaired word by word (a unique abbreviation, or a typo one or two letters away from a keyword of the grammar) and its
// interface argument is repaired (a duplicated type word, a range written without `range`); the repair is offered only when the CLI's own
// check says it PARSES and would RUN in the session's mode. Values (numbers, names, passwords, addresses) are never touched.
export const IF_TYPE_WORDS: ReadonlySet<string> = new Set(["fastethernet", "fast", "fa", "f", "gigabitethernet", "gigabit", "gig", "gi", "g", "ethernet", "eth"]);
/** The keyword vocabulary of a command table: every lower-case word of its keyword sequences and of its syntax lines, plus `do`. */
export function commandVocabulary(specs: readonly { kw: readonly (readonly string[])[]; syntax: string }[]): readonly string[] {
  const words = new Set<string>(["do"]);
  for (const spec of specs) {
    for (const seq of spec.kw) for (const w of seq) if (/^[a-z][a-z-]*$/.test(w)) words.add(w);
    for (const w of spec.syntax.split(/[\s|[\]]+/)) if (/^[a-z][a-z-]*$/.test(w)) words.add(w);
  }
  return [...words];
}
export function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
function repairWord(token: string, words: readonly string[]): string {
  const t = token.toLowerCase();
  if (t.length < 2 || /[^a-z-]/.test(t) || IF_TYPE_WORDS.has(t) || words.includes(t)) return token;
  const prefixed = words.filter(w => w.startsWith(t));
  if (prefixed.length === 1) return prefixed[0];
  const limit = t.length >= 6 ? 2 : 1;
  let best: string[] = [], bestD = limit + 1;
  for (const w of words) { const dist = editDistance(t, w); if (dist < bestD) { best = [w]; bestD = dist; } else if (dist === bestD) best.push(w); }
  return best.length === 1 ? best[0] : token;
}
function repairInterface(tokens: string[], naming: PortNaming): string | undefined {
  const head = tokens[0]?.toLowerCase();
  if (head !== "interface" && head !== "int") return undefined;
  const isRange = tokens[1]?.toLowerCase() === "range";
  let rest = tokens.slice(isRange ? 2 : 1);
  if (rest.length >= 2 && IF_TYPE_WORDS.has(rest[0].toLowerCase()) && /^[a-z]+\s*\d/i.test(rest[1])) rest = rest.slice(1);
  if (!rest.length) return undefined;
  const range = parsePortRange(rest, naming);
  if (range && (isRange || /[-,]/.test(rest.join("")))) return range.length === 1 && !isRange ? "interface " + range[0] : "interface range " + formatPortRange(range);
  const one = isRange ? null : naming.normalize(rest.join(""));
  return one ? "interface " + one : undefined;
}
const tokenize = (raw: string) => raw.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
/**
 * The corrected command for a failed line, or undefined. `runs(candidate)` is the CLI's own check (parses in its current grammar and
 * would run in the session's mode); `naming` repairs the interface argument (physical ports and sub-interfaces / SVIs alike: the
 * single-port repair uses `naming.normalize`).
 */
export function suggestCommand(raw: string, opts: { words: readonly string[]; naming: PortNaming; runs: (candidate: string) => boolean; limits: { tokens: number; inputChars: number } }): string | undefined {
  const tokens = tokenize(raw);
  if (!tokens.length || tokens.length > opts.limits.tokens) return undefined;
  const words = tokens.map(t => repairWord(t, opts.words));
  const candidates = [repairInterface(words, opts.naming), words.join(" ")];
  const same = (a: string) => tokenize(a).join(" ").toLowerCase() === tokens.join(" ").toLowerCase();
  for (const c of candidates) {
    if (!c || c.length > opts.limits.inputChars || same(c)) continue;
    if (opts.runs(c)) return c;
  }
  return undefined;
}
