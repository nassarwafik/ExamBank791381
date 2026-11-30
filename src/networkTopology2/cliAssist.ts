// CLI-R1 / CLI-R2 — Tab completion and context help («?») for the device CLIs of networkTopology@2 (grammar 2). VIEW ONLY: nothing here
// runs a command, records an action or reaches the server. Tab only rewrites the line being typed; «?» only shows what may come next.
// Each instance reads its CLI's own command table (SWITCH2_COMMANDS, ROUTER2_COMMANDS — and in the network lab, the lab's router
// commands next to them), so it offers what the engine accepts in the current mode.
import { SWITCH2_COMMANDS, SWITCH2_RANGE_MODE, SWITCH_GRAMMAR_LATEST } from "../net2SwitchCli";
import { ROUTER2_COMMANDS, ROUTER2_RANGE_MODE, ROUTER_GRAMMAR_LATEST } from "../net2RouterCli";

/** The part of a command table the help reads: id, keyword sequences (the first is the canonical spelling), modes and syntax. */
export type AssistSpec = { id: string; kw: readonly (readonly string[])[]; modes: readonly string[]; syntax: string; grammar?: number };
export type CliAssistDef = {
  specs: readonly AssistSpec[];
  grammar: number;
  /** Configuration modes: a global command runs in them too, and `do` is accepted there. */
  configModes: readonly string[];
  /** Mode names the terminal reports that run as another mode (the range mode runs as "interface"). */
  aliases: Readonly<Record<string, string>>;
  /** Literal values a command takes, by position after its keywords (completion and «?»). */
  argWords: Readonly<Record<string, readonly (readonly string[])[]>>;
};
export type TabResult = { line: string; options: string[] };
export type CliAssistFns = { complete: (line: string, mode: string) => TabResult; help: (line: string, mode: string) => string[] };

type Path = { spec: AssistSpec; seq: readonly string[] };
const unique = (xs: readonly string[]) => [...new Set(xs)];
const commonPrefix = (xs: readonly string[]) => xs.reduce((a, b) => { let i = 0; while (i < a.length && i < b.length && a[i].toLowerCase() === b[i].toLowerCase()) i++; return a.slice(0, i); });

export function makeCliAssist(def: CliAssistDef): CliAssistFns {
  const engineMode = (mode: string) => def.aliases[mode] ?? mode;
  /** The commands that run in `mode` (IOS: a global command typed in a configuration sub-mode runs too); after `do`, the show commands. */
  const specsFor = (mode: string, viaDo: boolean) => def.specs.filter(s => (s.grammar ?? 1) <= def.grammar && s.id !== "help" &&
    (viaDo ? s.id === "show" : s.modes.includes(mode) || (def.configModes.includes(mode) && mode !== "global" && s.modes.includes("global"))));
  const split = (line: string, mode: string) => {
    const m = engineMode(mode);
    const all = line.trim() ? line.trim().split(/\s+/) : [];
    const open = line.length > 0 && !/\s$/.test(line);
    let words = open ? all.slice(0, -1) : all;
    const partial = open ? all[all.length - 1] : "";
    let prefix = "";
    const viaDo = def.configModes.includes(m) && words[0]?.toLowerCase() === "do";
    if (viaDo) { prefix = words[0] + " "; words = words.slice(1); }
    return { prefix, words, partial, specs: specsFor(m, viaDo), mode: m };
  };
  /**
   * Keyword paths still possible after `words`: each command's canonical (first) spelling, every typed word an abbreviation of the path's
   * word (int → interface, sh → show), and an exactly typed keyword winning over longer ones. Aliases are not paths of their own: the
   * completion writes full keywords, which the engine always accepts.
   */
  const paths = (specs: readonly AssistSpec[], words: string[]): Path[] => {
    let out: Path[] = specs.map(spec => ({ spec, seq: spec.kw[0] }));
    words.forEach((w, i) => {
      const lw = w.toLowerCase();
      out = out.filter(p => i >= p.seq.length || p.seq[i].startsWith(lw));
      if (out.some(p => i < p.seq.length && p.seq[i] === lw)) out = out.filter(p => i >= p.seq.length || p.seq[i] === lw);
    });
    return out;
  };
  const wordAt = (p: Path, i: number): string | undefined => (i < p.seq.length ? p.seq[i] : undefined);
  const argWordsAt = (p: Path, i: number): readonly string[] => (i >= p.seq.length ? def.argWords[p.spec.id]?.[i - p.seq.length] ?? [] : []);
  /** The words that may come next (keywords first, then literal values), filtered by the partial word. */
  const nextWords = (ps: Path[], i: number, partial: string): string[] => {
    const lp = partial.toLowerCase();
    const keywords = unique(ps.map(p => wordAt(p, i)).filter((w): w is string => !!w));
    const values = unique(ps.flatMap(p => argWordsAt(p, i)));
    return unique([...keywords, ...values]).filter(w => w.toLowerCase().startsWith(lp));
  };
  /** Typed keywords rewritten to their full form where every remaining path agrees (sh → show), so a completed line always parses. */
  const fullWords = (ps: Path[], words: string[]): string[] => words.map((w, i) => {
    const forms = unique(ps.map(p => wordAt(p, i)).filter((x): x is string => !!x));
    return forms.length === 1 && forms[0].startsWith(w.toLowerCase()) ? forms[0] : w;
  });
  const syntaxFor = (mode: string) => unique(def.specs.filter(s => (s.grammar ?? 1) <= def.grammar && s.id !== "help" && s.modes.includes(mode)).map(s => s.syntax));
  return {
    /** Tab: complete the word being typed (or the next one after a space) and expand abbreviations; `options` when several words fit. */
    complete(line, mode) {
      const { prefix, words, partial, specs } = split(line, mode);
      const ps = paths(specs, words);
      const opts = nextWords(ps, words.length, partial);
      const head = fullWords(ps, words);
      const join = (ws: string[]) => prefix + ws.map(w => w + " ").join("");
      if (opts.length === 1) return { line: join([...head, opts[0]]), options: [] };
      if (opts.length > 1) { const cp = commonPrefix(opts); return { line: join(head) + (cp.length > partial.length ? cp : partial), options: opts }; }
      const rewritten = join(head) + partial;
      return { line: rewritten.length < line.length ? line : rewritten, options: [] };
    },
    /** «?»: what may come next on this line, as IOS lists it (a word list, or the command's syntax once its keywords are complete). */
    help(line, mode) {
      if (!line.trim()) return syntaxFor(engineMode(mode)).map(l => "  " + l);
      const { words, partial, specs } = split(line, mode);
      const ps = paths(specs, words);
      const opts = nextWords(ps, words.length, partial);
      const done = unique(ps.filter(p => words.length >= p.seq.length).map(p => p.spec.syntax));
      const out = [...opts.map(w => "  " + w), ...(partial ? [] : done.map(s => "  " + s))];
      return out.length ? out : ["% Unrecognized command"];
    }
  };
}

// ── the switch (CLI-R1) ──────────────────────────────────────────────────────────────────────────────────────────────────────────
export const switchAssist = makeCliAssist({
  specs: SWITCH2_COMMANDS, grammar: SWITCH_GRAMMAR_LATEST, configModes: ["global", "interface", "vlan", "line"], aliases: { [SWITCH2_RANGE_MODE]: "interface" },
  argWords: {
    "interface": [["fastEthernet", "gigabitEthernet", "vlan"]], "interface-range": [["fastEthernet", "gigabitEthernet"]], "switchport-mode": [["access", "trunk"]],
    "allowed": [["add", "remove", "all", "none"]], "ps-violation": [["shutdown", "restrict", "protect"]], "vtp-mode": [["server", "client"]], "vtp-version": [["1", "2"]], "line": [["console", "vty"]]
  }
});

// ── the router (CLI-R2) ──────────────────────────────────────────────────────────────────────────────────────────────────────────
const ROUTER_CONFIG = ["global", "interface", "subif", "dhcp", "line"];
const ROUTER_ARGS = { "interface": [["gigabitEthernet"]], "interface-range": [["gigabitEthernet"]], "encapsulation": [["dot1Q"]], "line": [["console", "vty"]] };
export const routerAssist = makeCliAssist({ specs: ROUTER2_COMMANDS, grammar: ROUTER_GRAMMAR_LATEST, configModes: ROUTER_CONFIG, aliases: { [ROUTER2_RANGE_MODE]: "interface" }, argWords: ROUTER_ARGS });

/**
 * The network lab's router commands (src/studentTools/netLabCli.ts runs them before the exam CLI): serial interfaces, static routes,
 * RIP / OSPF / EIGRP (and their (config-router)# mode, reported here as "router"), ACLs, NAT / PAT, IPv6 and their show commands.
 * Help only — the lab layer decides what they do.
 */
export const LAB_ROUTER_SPECS: readonly AssistSpec[] = Object.freeze([
  { id: "lab-serial", kw: [["interface", "serial0/0/0"]], modes: ["global"], syntax: "interface serial0/0/0 | serial0/0/1" },
  { id: "lab-route", kw: [["ip", "route"]], modes: ["global"], syntax: "ip route <network> <mask> <next-hop | interface>" },
  { id: "lab-router", kw: [["router"]], modes: ["global"], syntax: "router rip | router ospf <process-id> | router eigrp <as-number>" },
  { id: "lab-acl", kw: [["access-list"]], modes: ["global"], syntax: "access-list <1-99> permit|deny <source> | access-list <100-199> permit|deny <protocol> <source> <destination> [eq <port>]" },
  { id: "lab-nat", kw: [["ip", "nat", "inside", "source"]], modes: ["global"], syntax: "ip nat inside source static <local> <global> | ip nat inside source list <acl> interface <interface> overload" },
  { id: "lab-v6routing", kw: [["ipv6", "unicast-routing"]], modes: ["global"], syntax: "ipv6 unicast-routing" },
  { id: "lab-v6route", kw: [["ipv6", "route"]], modes: ["global"], syntax: "ipv6 route <prefix>/<length> <next-hop>" },
  { id: "lab-acl-if", kw: [["ip", "access-group"]], modes: ["interface", "subif"], syntax: "ip access-group <1-199> in | out" },
  { id: "lab-nat-if", kw: [["ip", "nat"]], modes: ["interface", "subif"], syntax: "ip nat inside | outside" },
  { id: "lab-v6addr", kw: [["ipv6", "address"]], modes: ["interface", "subif"], syntax: "ipv6 address <ipv6-address>/<prefix-length>" },
  { id: "lab-encap", kw: [["encapsulation"]], modes: ["interface"], syntax: "encapsulation ppp | hdlc   (serial interface)" },
  { id: "lab-clock", kw: [["clock", "rate"]], modes: ["interface"], syntax: "clock rate <bits-per-second>   (serial interface)" },
  { id: "lab-network", kw: [["network"]], modes: ["router"], syntax: "network <network> [<wildcard>] [area <id>]" },
  { id: "lab-version", kw: [["version"]], modes: ["router"], syntax: "version 2" },
  { id: "lab-autosum", kw: [["no", "auto-summary"]], modes: ["router"], syntax: "no auto-summary" },
  { id: "lab-originate", kw: [["default-information", "originate"]], modes: ["router"], syntax: "default-information originate" },
  { id: "lab-rid", kw: [["router-id"]], modes: ["router"], syntax: "router-id <a.b.c.d>" },
  { id: "lab-passive", kw: [["passive-interface"]], modes: ["router"], syntax: "passive-interface <interface>" },
  { id: "exit", kw: [["exit"]], modes: ["router"], syntax: "exit" },
  { id: "end", kw: [["end"]], modes: ["router"], syntax: "end" },
  ...["access-lists", "ip nat translations", "ip protocols", "ip ospf neighbor", "ip eigrp neighbors", "ipv6 interface brief", "ipv6 route"].map(w => ({
    id: "show", kw: [["show", ...w.split(" ")]], modes: ["user", "privileged", ...ROUTER_CONFIG], syntax: "show " + w
  }))
]);
export const labRouterAssist = makeCliAssist({
  specs: [...ROUTER2_COMMANDS, ...LAB_ROUTER_SPECS], grammar: ROUTER_GRAMMAR_LATEST, configModes: [...ROUTER_CONFIG, "router"], aliases: { [ROUTER2_RANGE_MODE]: "interface" },
  argWords: { ...ROUTER_ARGS, "lab-router": [["rip", "ospf", "eigrp"]], "lab-acl-if": [[], ["in", "out"]], "lab-nat-if": [["inside", "outside"]], "lab-encap": [["ppp", "hdlc"]], "interface": [["gigabitEthernet", "serial"]] }
});
