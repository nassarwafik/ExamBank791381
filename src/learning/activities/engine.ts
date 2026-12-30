// Learning Materials — Phase 3A: Interactive Learning ENGINE FOUNDATION (runtime contract).
//
// This module defines the trusted activity registry + the no-op event sink + the props every activity renderer
// receives. It contains NO React components — every renderer lives behind a code-split import thunk registered
// here. Security invariants encoded here:
//   - Content supplies only a registry KEY (a plain string) + opaque `config` DATA — never a component name,
//     function, module path, or executable code. There is no eval, no new Function, and no dynamic import of a
//     string taken from content. A renderer is reached ONLY through a statically-authored `load` thunk.
//   - The registry is TRUSTED code in this repo. The production registry is an EXACT allowlist — every entry is
//     enumerated in `productionActivityRegistry` below and pinned by engine.test.ts / activities.guards.test.ts
//     (the enumerated, test-pinned production activity allowlist — the tests, not this comment, carry the count); any descriptor without a trusted renderer for its exact identity
//     renders its faithful static fallback, and an activity chunk is loaded only when a matching descriptor renders. Generic built-in presenters (builtins.ts)
//     resolve with the same {kind, key, version} discipline — never by block type alone.
//   - The engine performs ZERO persistence and ZERO network: the only sink shipped is a no-op (no progress, no
//     grades, no rank, no /api). Progress is a separate later domain. The ONE exception is not the engine's: a
//     server-judged NETWORK LAB (791381s Phase 8B) receives the HOST's optional `check` seam (the Reader's study host
//     → the practice route); the engine and the renderer never fetch anything themselves.
//
// Registry indexing uses NESTED MAPS (kind -> key -> entries): there is NO delimiter/separator character at all,
// so a free-form registry key can never collide with an index separator (and the source carries no control bytes).

import type { ComponentType } from "react";
import {
  activityKey, type ActivityBlock, type ActivityBlockType, type ActivityCapabilities,
} from "../content/types";

// ── Event sink (no-op only) ───────────────────────────────────────────────────────────────────────────────────
/**
 * Events an activity/shell may emit. In Phase 3A they go NOWHERE by default (see `noopActivityEventSink`): they
 * are the injection seam a later Progress phase can attach to WITHOUT changing the engine. No event is persisted,
 * sent to a backend, or turned into a grade/rank/medal here.
 */
export type LearningActivityEvent =
  | { type: "ready"; activityId: string; kind: ActivityBlockType; key: string }
  | { type: "interaction"; activityId: string; name: string; detail?: Record<string, unknown> }
  | { type: "fullscreen"; activityId: string; open: boolean }
  | { type: "reset"; activityId: string }
  | { type: "replayed"; activityId: string }
  | { type: "error"; activityId: string; message: string };

export type LearningActivityEventSink = (event: LearningActivityEvent) => void;

/** The ONLY sink shipped in Phase 3A: it discards every event (no persistence, no network, no progress). */
export const noopActivityEventSink: LearningActivityEventSink = () => {};

// ── Renderer contract ─────────────────────────────────────────────────────────────────────────────────────────
/**
 * Monotonic command signals the shell passes down. Each counter increments when the shell issues the matching
 * command (0 = never issued); the renderer reacts to a CHANGE. The shell only ever issues a command the renderer's
 * capabilities declare, so a renderer never receives a command it cannot honor.
 */
export interface ActivityCommandSignals {
  reset: number;
  replay: number;
}

/** Props every registered/built-in activity component receives. `config` on the block is opaque DATA, never executed. */
export interface LearningActivityProps {
  block: ActivityBlock;
  /** Session viewing context (a course id only — no student identity, no PII). */
  courseId: string;
  /** Reduced-motion contract: true means render a still, non-animated presentation. */
  reducedMotion: boolean;
  /** True while shown inside the fullscreen shell (same instance — never a second copy). */
  fullscreen: boolean;
  /** Reset/replay command signals (see `ActivityCommandSignals`). */
  commands: ActivityCommandSignals;
  /** Emit a no-op-safe event (the default sink discards it). */
  emit: LearningActivityEventSink;
  /** CS-B4 — the id of the BOOK PAGE the block is on, only inside a book's reader (absent in an exam and wherever an activity is shown
   *  outside a page). With the block's id it is the place «افتح في محرر C#» hands to the editor, where a class's teacher keeps the
   *  trace-table columns of that program (V27b); the server decides whether the place is one (learning-content.js opensInEditor). */
  pageId?: string;
  /** 791381s Phase 8B / AUTO-A3 — ONLY for a served server-judged simulation (`serverCheck`: a network lab or «صمّم الآلة») inside a study host: send the learner's answer to the
   *  server and get its verdict. Absent → the activity offers no check (explore only). The renderer never fetches itself. */
  check?: ActivityCheck;
  /** B6 (docs/enterprise-student-book-drafts-b6.md) — a STUDENT's book reader: the student's opaque owner, under which an activity keeps
   *  its draft on this device ("" = no readable student: none kept or read). Absent (a teacher's book) = the device-wide drafts, as
   *  before. An exam's host passes "" (no draft). No student identity: a digest only. */
  bookDraftOwner?: string;
}

/** The server's verdict on a lab answer, as the host relays it (booleans per goal; feedback by verdict). */
export type ActivityCheckResult = {
  correct: boolean;
  /** BGB3 RF3 — an exercise that follows its page's question, checked before that question was answered: NOT judged (no verdict,
   *  no goals, no feedback). The Reader asks the learner to answer the page's question first. */
  waitForQuestions?: boolean;
  /** BGB3 RF4 — with `waitForQuestions`: how many questions before the exercise are still open. */
  openQuestions?: number;
  parts?: Record<string, boolean>;
  feedback?: { message?: string; hints?: string[]; explanation?: string };
  /** False for a checked-only lab (never recorded). */
  study?: boolean;
  persisted?: boolean;
  alreadyCompleted?: boolean;
  /** AUTO-A3 — «صمّم الآلة»: the public rule a wrong machine broke. */
  issue?: { code: string; state?: string; symbol?: string; max?: number };
  /** AUTO-A3 — «صمّم الآلة»: the shortest word on which a wrong machine and the reference disagree. AUTO-A10 — for a Turing machine
   *  that computes a function, the word with the expected answer and the machine's (null: no answer between two $). */
  counterexample?: { word: string; shouldAccept?: boolean; expected?: string | null; got?: string | null };
  /** AUTO-A10 — a Turing machine that did not halt (within the step limit) on a word where the reference did. */
  nohalt?: { word: string; steps?: number };
  /** AUTO-A10 — a push-down / Turing machine that agreed with the reference on every word up to `length` (`words` tried). Not a proof. */
  agreesUpTo?: { length: number; words: number; skipped?: number; longer?: number };
  /** BGB-A1 — a «صمّم الآلة» exercise in REVEAL mode: the reference machine (automaton-trace shape), sent after the server judged one. */
  reveal?: { kind: string; machine?: Record<string, unknown> };
  /** BGB-A1 — a right machine after the right one was shown: judged, never recorded. */
  revealedBefore?: boolean;
};
/** What a server-judged simulation sends: a network lab's action list, or a «صمّم الآلة» machine (AUTO-A3). */
export type ActivityCheckResponse =
  | { kind: "network-lab"; actions: unknown[] }
  | { kind: "automaton-design"; machine: { states: string[]; start: string; accept: string[]; transitions: [string, string, string][] } }
  | { kind: "machine-design"; machine: Record<string, unknown> }
  | { kind: "network-build"; config: Record<string, unknown>; actions: unknown[] };
/** Rejects on a transport failure or a retryable server error (a judge that could not run): never a "wrong". */
export type ActivityCheck = (response: ActivityCheckResponse) => Promise<ActivityCheckResult>;

export type ActivityComponent = ComponentType<LearningActivityProps>;
/** A statically-analyzable code-split loader for a trusted repo component. NEVER a path taken from content. */
export type ActivityComponentLoader = () => Promise<{ default: ActivityComponent }>;

/**
 * How a registered renderer's component is obtained: a LAZY `load` thunk (its own code-split chunk — the normal
 * case for real simulations/animations) or an EAGER `component` (a generic built-in presenter that ships inside the
 * engine chunk, e.g. the guided "reveal" walkthrough). Exactly one of the two.
 */
export type ActivityComponentSource =
  | { load: ActivityComponentLoader; component?: undefined }
  | { component: ActivityComponent; load?: undefined };

/** One trusted, registered renderer. Authored in this repo and registered by data — never named by content. */
export type RegisteredActivity = ActivityComponentSource & {
  /** The activity family this renderer serves (e.g. "simulation"). */
  kind: ActivityBlockType;
  /** The registry key it answers to (e.g. "vlan"), matched against `activityKey(block)`. */
  key: string;
  /** Content `version`s this renderer understands; a block with an unsupported version falls back gracefully. */
  versions: readonly number[];
  /** Capabilities the renderer declares — the AUTHORITY for which shell controls appear (content cannot add any). */
  capabilities?: ActivityCapabilities;
};

// ── Registry ──────────────────────────────────────────────────────────────────────────────────────────────────
export interface LearningActivityRegistry {
  /** Resolve a block to its registered renderer, or undefined when none supports its {kind, key, version}. */
  resolve(block: ActivityBlock): RegisteredActivity | undefined;
  /** Whether ANY renderer is registered for {kind, key} (ignoring version). Pure; triggers no import. */
  has(kind: ActivityBlockType, key: string): boolean;
  /** All registered {kind, key, versions} for diagnostics/tests. Pure; triggers no component import. */
  list(): { kind: ActivityBlockType; key: string; versions: readonly number[] }[];
  /** Number of registered entries (the production allowlist is pinned by tests; 0 for an empty test registry). */
  readonly size: number;
}

/** Thrown at registry CONSTRUCTION when two trusted entries claim the same {kind, key, version} (fail fast). */
export class ActivityRegistryError extends Error {
  readonly kind: ActivityBlockType;
  readonly key: string;
  readonly version: number;
  constructor(kind: ActivityBlockType, key: string, version: number) {
    super(`activity registry: {${kind}, ${JSON.stringify(key)}, v${version}} is owned by more than one renderer`);
    this.name = "ActivityRegistryError";
    this.kind = kind;
    this.key = key;
    this.version = version;
  }
}

/**
 * Build an immutable activity registry from a fixed list of trusted entries. Indexed by NESTED MAPS
 * (kind -> key -> entries) — no delimiter, so a free-form key can never collide with a separator. Resolution is by
 * exact {kind, key} then a `version` match. Ownership of every {kind, key, version} must be UNIQUE: overlapping
 * version sets for the same kind+key (which would let one registration silently shadow another) throw an
 * `ActivityRegistryError` during construction; disjoint version sets (v1/v2 renderer + v3 renderer) are fine.
 * Pure data structure — constructing it imports NO lazily-loaded activity component.
 */
export function createActivityRegistry(entries: readonly RegisteredActivity[]): LearningActivityRegistry {
  const byKind = new Map<ActivityBlockType, Map<string, RegisteredActivity[]>>();
  for (const e of entries) {
    let byKey = byKind.get(e.kind);
    if (!byKey) { byKey = new Map(); byKind.set(e.kind, byKey); }
    const arr = byKey.get(e.key);
    if (arr) {
      for (const v of e.versions) if (arr.some(other => other.versions.includes(v))) throw new ActivityRegistryError(e.kind, e.key, v);
      arr.push(e);
    } else {
      byKey.set(e.key, [e]);
    }
  }
  return {
    resolve(block) {
      const arr = byKind.get(block.type)?.get(activityKey(block));
      return arr?.find(e => e.versions.includes(block.version));
    },
    has(kind, key) { return Boolean(byKind.get(kind)?.has(key)); },
    list() { return entries.map(e => ({ kind: e.kind, key: e.key, versions: e.versions })); },
    get size() { return entries.length; },
  };
}

/**
 * The PRODUCTION activity registry for REGISTRY-BACKED renderers (real simulations / animations / interactive
 * diagrams). It is an EXACT allowlist of the entries below (pinned by engine.test.ts / activities.guards.test.ts):
 * interactive-diagram network-scope/v1 (Phase 3B), ipv4-octets/v1 (Phase 3E), cidr-network-host/v1 and
 * network-topologies/v1 (Units 4–6), cable-comparison/v1, mac-address-anatomy/v1 and broadcast-address/v1 (Units 7–8),
 * osi-layers/v1 (Batch 3), network-domains/v1 (Batch 4), tcp-handshake/v1 (Batch 5); animation gateway-flow/v1 (Units 4–6); simulation hub-switch-router-flow/v1 (Units 4–6),
 * message-delivery/v1 (Units 7–8), cli-terminal/v1 (Batch 8, the CLI teaching simulator), ipv6-compress/v1 and network-lab/v1
 * (791381s Phase 8B, the curriculum network simulator judged by the server) — each behind a
 * code-split `load` thunk, so a chunk is imported only when a matching descriptor renders. Any other descriptor
 * renders its faithful static fallback. The generic BUILT-IN presenters (see builtins.ts — currently only
 * guided/reveal/v1) are resolved separately with the same identity discipline. New renderers are registered here;
 * the Reader never changes.
 */
export const productionActivityRegistry: LearningActivityRegistry = createActivityRegistry([
  // Phase 3B — the FIRST real registry-backed production activity (the PAN/LAN/WAN scope diagram for PDF 11).
  // Loaded lazily as its own chunk only when a matching descriptor renders. An interactive DIAGRAM (the first
  // simulation / animation renderers arrived later, in the Units 4–6 phase).
  {
    kind: "interactive-diagram",
    key: "network-scope",
    versions: [1],
    load: () => import("./NetworkScopeDiagram"),
    capabilities: { fullscreen: true, reset: true, interactive: true },
  },
  // Phase 3E — the SECOND registry-backed production activity: the four-octet IPv4 structure diagram for PDF 27.
  // Also an interactive DIAGRAM (select one of four parts; no validity rules, no CIDR/subnet/class, no input, no
  // scoring). Its own lazy chunk. (The CLI teaching simulator arrived in Batch 8 — see cli-terminal below.)
  {
    kind: "interactive-diagram",
    key: "ipv4-octets",
    versions: [1],
    load: () => import("./IPv4OctetsDiagram"),
    capabilities: { fullscreen: true, reset: true, interactive: true },
  },
  // Units 4–6 phase — Unit 4 (PDF 40): the CIDR network-part / host-part visualizer (/8, /16, /24 at the book's
  // whole-octet level, with a small "another device in the same network" task). Its own lazy chunk.
  {
    kind: "interactive-diagram",
    key: "cidr-network-host",
    versions: [1],
    load: () => import("./CidrNetworkHostDiagram"),
    capabilities: { fullscreen: true, reset: true, interactive: true },
  },
  // Units 4–6 phase — Unit 4 (PDF 45): the FIRST animation renderer — local traffic via the switch versus traffic
  // that leaves through the default gateway. Stepped, text-mirrored, reduced-motion aware. Its own lazy chunk.
  {
    kind: "animation",
    key: "gateway-flow",
    versions: [1],
    load: () => import("./GatewayFlowAnimation"),
    capabilities: { fullscreen: true, reset: true, replay: true, animated: true, interactive: true },
  },
  // Units 4–6 phase — Unit 5 (PDF 49): the FIRST simulation renderer — Hub broadcasts to every attached device,
  // Switch delivers to the intended device only, Router carries traffic between two networks (and out). Stepped,
  // text-mirrored, reduced-motion aware, conceptual only. Its own lazy chunk.
  {
    kind: "simulation",
    key: "hub-switch-router-flow",
    versions: [1],
    load: () => import("./HubSwitchRouterFlow"),
    capabilities: { fullscreen: true, reset: true, replay: true, animated: true, interactive: true },
  },
  // Units 4–6 phase — Unit 6 (PDF 58–60): the topology explorer — P2P / Bus / Ring / Star / Tree / Hybrid redrawn
  // on selection, «أرسل» path highlight with a text mirror, the book's conceptual Bus collision. Its own lazy chunk.
  {
    kind: "interactive-diagram",
    key: "network-topologies",
    versions: [1],
    load: () => import("./NetworkTopologiesExplorer"),
    capabilities: { fullscreen: true, reset: true, animated: true, interactive: true },
  },
  // Units 7–8 phase — Unit 7 (PDF 62–63): the cable comparison / chooser — UTP, STP, Fiber Optic, Coaxial with the
  // book's traits, then teacher-enrichment scenarios with immediate feedback. No timers. Its own lazy chunk.
  {
    kind: "interactive-diagram",
    key: "cable-comparison",
    versions: [1],
    load: () => import("./CableComparisonDiagram"),
    capabilities: { fullscreen: true, reset: true, interactive: true },
  },
  // Units 7–8 phase — Unit 7 (PDF 64): the MAC address anatomy — six two-digit groups (12 hex digits), the
  // broadcast MAC toggle, the "which string has the MAC shape?" task. No timers. Its own lazy chunk.
  {
    kind: "interactive-diagram",
    key: "mac-address-anatomy",
    versions: [1],
    load: () => import("./MacAddressAnatomy"),
    capabilities: { fullscreen: true, reset: true, interactive: true },
  },
  // Units 7–8 phase — Unit 8 (PDF 67–69): the SECOND simulation renderer — Unicast (one receiver), Multicast (the
  // selected group), Broadcast (every local device; the Router boundary «يتوقّف هنا»). Stepped, prose-mirrored,
  // reduced-motion aware, conceptual only. Its own lazy chunk.
  {
    kind: "simulation",
    key: "message-delivery",
    versions: [1],
    load: () => import("./MessageDeliverySimulation"),
    capabilities: { fullscreen: true, reset: true, replay: true, animated: true, interactive: true },
  },
  // Units 7–8 phase — Unit 8 (PDF 70): the broadcast-address builder at the book's whole-octet level (/8, /16, /24
  // only): inspect the book's rows, then build the address by making host octets 255. No timers. Its own lazy chunk.
  {
    kind: "interactive-diagram",
    key: "broadcast-address",
    versions: [1],
    load: () => import("./BroadcastAddressBuilder"),
    capabilities: { fullscreen: true, reset: true, interactive: true },
  },
  // Batch 3 — «نماذج الاتصال» (PDF 80): the OSI seven-layer explorer — tap a layer for its book function, send
  // (7 → 1) / receive (1 → 7) order toggle. No timers, no protocol functions. Its own lazy chunk.
  {
    kind: "interactive-diagram",
    key: "osi-layers",
    versions: [1],
    load: () => import("./OsiLayersExplorer"),
    capabilities: { fullscreen: true, reset: true, interactive: true },
  },
  {
    // Batch 4 — the collision / broadcast domains explorer for PDF 101 («المجالات والمفاهيم»).
    kind: "interactive-diagram",
    key: "network-domains",
    versions: [1],
    load: () => import("./NetworkDomainsExplorer"),
    capabilities: { fullscreen: true, reset: true, interactive: true },
  },
  {
    // Batch 5 — the TCP three-way handshake step-through for PDF 118 («تجزئة البيانات»).
    kind: "interactive-diagram",
    key: "tcp-handshake",
    versions: [1],
    load: () => import("./TcpHandshakeStepper"),
    capabilities: { fullscreen: true, reset: true, interactive: true },
  },
  {
    // Batch 8 — the interactive CLI TEACHING simulator (src/learning/cli/): a deterministic terminal-like box that
    // matches input ONLY against a closed command grammar (no IOS emulation, no evaluation, no shell, no network).
    // The exercise (guided / challenge / task) is declarative block `config` read defensively by the renderer.
    // First used on the DHCP router pages (PDF 172–174); reusable by any CLI section. Its own lazy chunk.
    kind: "simulation",
    key: "cli-terminal",
    versions: [1],
    load: () => import("../cli/CliTerminalActivity"),
    capabilities: { fullscreen: true, reset: true, interactive: true },
  },
  {
    // Reader follow-up — the IPv6 long→short compression practice (PDF 167): show a full address, the student types
    // the shortened form, and an offline canonicalizer verifies it (no grading / persistence / network). Uses only
    // the three exact book examples. Its own lazy chunk.
    kind: "simulation",
    key: "ipv6-compress",
    versions: [1],
    load: () => import("./Ipv6CompressSimulator"),
    capabilities: { fullscreen: true, reset: true, interactive: true },
  },
  {
    // 791381s Phase 8B — the NETWORK LAB: the platform's curriculum network simulator (networkTopology@2 — router / switch
    // CLI, PC Command Prompt, access points) on a booklet task. The learner configures real devices; «تحقّق من الإعداد» sends
    // the action list through the host's `check` seam and the SERVER replays and judges it (no key in the browser). Its own
    // lazy chunk, which imports the simulator workspace directly (never the whole trusted-sim plugin set).
    kind: "simulation",
    key: "network-lab",
    versions: [1],
    load: () => import("../lab/NetworkLabActivity"),
    capabilities: { fullscreen: true, reset: true, interactive: true },
  },
  {
    // 899371 P6 (plan §19) — the C# TRACER: a program step by step (the line that ran, memory boxes, arrays, a matrix, strings as
    // letters, the call stack, objects, the output so far), every step recorded by running that program. Data only; its own lazy
    // chunk; no timers, no network, no persistence.
    kind: "simulation",
    key: "csharp-trace",
    versions: [1],
    load: () => import("./CSharpTraceActivity"),
    capabilities: { fullscreen: true, reset: true, interactive: true },
  },
  {
    // 899371 P11 (enrichment plan §3.1, §8) — the ANIMATED SCENE engine: one renderer for every animated panel of the course; a
    // scene is data (items + steps, csharpScene.ts) checked by a strict validator. Never starts by itself, no infinite loop, reduced
    // motion honoured; its own lazy chunk; no network, no persistence.
    kind: "animation",
    key: "csharp-scene",
    versions: [1],
    load: () => import("./CSharpSceneActivity"),
    capabilities: { fullscreen: true, reset: true, animated: true, interactive: true },
  },
  {
    // AUTO-A1 (docs/enterprise-automata-simulator-a1.md) — «تتبّع الآلة خطوة بخطوة»: a DFA / NFA / push-down automaton / Turing
    // machine run on the learner's word, one step at a time. The machine is data checked by a strict reader (automaton.ts) and run
    // by table lookup; nothing is executed. Its own lazy chunk; no timers, no network, no persistence.
    kind: "simulation",
    key: "automaton-trace",
    versions: [1],
    load: () => import("./AutomatonTraceActivity"),
    capabilities: { fullscreen: true, reset: true, interactive: true },
  },
  {
    // AUTO-A3 — «صمّم الآلة»: the learner builds a DFA / NFA; «تحقّق من الآلة» sends it through the host's `check` seam and the
    // SERVER compares its language with the reference (the reference never reaches the browser).
    kind: "simulation",
    key: "automaton-design",
    versions: [1],
    load: () => import("./AutomatonDesignActivity"),
    capabilities: { fullscreen: true, reset: true, interactive: true },
  },
  {
    // AUTO-A10 — «صمّم الآلة» for a push-down automaton or a Turing machine: the learner builds it with the lab's own editors; the SERVER
    // runs it and the reference on every word up to a length (agreement up to that length, or the shortest word that tells them apart).
    kind: "simulation",
    key: "machine-design",
    versions: [1],
    load: () => import("./MachineDesignActivity"),
    capabilities: { fullscreen: true, reset: true, interactive: true },
  },
  {
    // AUTO-B2 (docs/enterprise-automata-lab-a4.md §36) — «ابنِها في مختبر الآلات»: a page whose task asks to build a machine and shows
    // none opens the book's automata lab on an empty machine of the task's kind and alphabet. One button; nothing checked, stored or sent.
    kind: "simulation",
    key: "automaton-lab-start",
    versions: [1],
    load: () => import("./AutomatonLabStartActivity"),
    capabilities: { interactive: true },
  },
  {
    // EDU-05 — «نبني الآلة معًا»: a DFA built step by step (predict the next arrow, compare with a common mistake). Nothing marked or sent.
    kind: "simulation",
    key: "automaton-build",
    versions: [1],
    load: () => import("./AutomatonBuildActivity"),
    capabilities: { fullscreen: true, reset: true, interactive: true },
  },
  {
    // EDU-12 — an exam's machine drawing, drawn again as data (zoom, a state's arrows, every arrow in words). Never run, nothing judged.
    kind: "interactive-diagram",
    key: "machine-figure",
    versions: [1],
    load: () => import("./MachineFigureActivity"),
    capabilities: { fullscreen: true, reset: true, interactive: true },
  },
  {
    // «ابنِ الشبكة» (docs/enterprise-network-build-exercises.md) — the learner BUILDS the network from nothing in the book's network lab
    // (devices, cables, configuration); the SERVER judges the network built (build checks + the simulator's checks), goal by goal.
    kind: "simulation",
    key: "network-build",
    versions: [1],
    load: () => import("../lab/NetworkBuildActivity"),
    capabilities: { fullscreen: true, reset: true, interactive: true },
  },
  {
    // DS-A1 (docs/enterprise-data-structures-course.md) — «تتبّع البرنامج على مبنى المعطيات»: a program of the data-structures
    // course step by step, the stack / queue / chain of cells / binary tree drawn at every step. The steps are data recorded by the
    // authoring tool and checked against the real C# compiler; nothing is interpreted here. Its own lazy chunk; no timers.
    kind: "simulation",
    key: "ds-trace",
    versions: [1],
    load: () => import("./DsTraceActivity"),
    capabilities: { fullscreen: true, reset: true, interactive: true },
  },
  {
    // DS-A1 — «مختبر مبنى المعطيات»: the learner pushes / pops, inserts / removes, links and unlinks cells, inserts into and
    // deletes from a binary search tree, and sees the structure and the C# statement of every operation. Data only; its own chunk.
    kind: "simulation",
    key: "ds-lab",
    versions: [1],
    load: () => import("./DsLabActivity"),
    capabilities: { fullscreen: true, reset: true, interactive: true },
  },
  {
    // DS2 (docs/enterprise-ds2-visualizers.md) — «منحنيات النموّ»: the operations several programs really performed for growing n, as
    // curves and a table. The counts are data printed by the programs shown (proven with real C#). Its own lazy chunk; no timers.
    kind: "simulation",
    key: "ds-growth",
    versions: [1],
    load: () => import("./DsGrowthActivity"),
    capabilities: { fullscreen: true, reset: true, interactive: true },
  },
  {
    // DS-A1 — a drawing of the course's structures written as data (stack, queue, chain, binary tree), drawn by the same code as
    // the trace and the lab. Static; its own lazy chunk.
    kind: "interactive-diagram",
    key: "ds-figure",
    versions: [1],
    load: () => import("./DsFigureActivity"),
    capabilities: { fullscreen: true },
  },
  {
    // DS-A3 — the solution of a homework question: one «الحل» button that opens a window (the shared Dialog) with the answer, the
    // reasoning, the solution's code, a checklist and the recorded trace of the solution. A guided renderer in its own lazy
    // chunk (the built-in guided/reveal presenter is unchanged). Data only.
    kind: "guided",
    key: "ds-solution",
    versions: [1],
    load: () => import("./DsSolutionActivity"),
    capabilities: { interactive: true },
  },
  {
    // EDU-10 — «اكتب تعليلك أولًا»: the learner writes a justification or a proof before the solution, then reviews it by a list. The text is
    // never judged, stored or sent.
    kind: "guided",
    key: "write-reasoning",
    versions: [1],
    load: () => import("./WriteReasoningActivity"),
    capabilities: { reset: true, interactive: true },
  },
  {
    // EDU-11 — «مساعدة على مراحل»: three stages of help before the answer, one at a time; the solution stays the server's.
    kind: "guided",
    key: "staged-help",
    versions: [1],
    load: () => import("./StagedHelpActivity"),
    capabilities: { reset: true, interactive: true },
  },
  {
    // SNET4 — «بطاقات التذكّر»: say the answer, turn the card, and the cards not known come back. A self-check: nothing judged, kept or sent.
    kind: "guided",
    key: "flashcards",
    versions: [1],
    load: () => import("./FlashcardsActivity"),
    capabilities: { reset: true, interactive: true },
  },
  {
    // HW-A1 (docs/enterprise-791283-course.md) — a computer PART as a 3D model (the platform's own Interactive3DSceneSpecV1 and SVG
    // renderer): the learner turns and zooms it and chooses a piece to read its name and job. Data only; the choice is never an
    // answer, never stored or sent. Its own lazy chunk; no timers, no network.
    kind: "interactive-diagram",
    key: "hw-part-3d",
    versions: [1],
    load: () => import("./HwPart3DActivity"),
    capabilities: { fullscreen: true, reset: true, interactive: true },
  },
  {
    // WL (docs/enterprise-883589-web-languages-plan.md) — the three learning editors of the course «883589W». The learner WRITES code
    // and sees its result at once, on this device: SQL on the training database «ChequeDB» in the teaching engine, an XML document
    // as a tree / a table, an HTML + CSS page in a sandboxed frame that runs no script. What is typed is read by closed grammars
    // only (no eval), never sent, stored or marked. Each editor is its own lazy chunk.
    kind: "simulation",
    key: "sql-editor",
    versions: [1],
    load: () => import("../webLab/SqlEditorActivity"),
    capabilities: { fullscreen: true, reset: true, interactive: true },
  },
  {
    kind: "simulation",
    key: "xml-editor",
    versions: [1],
    load: () => import("../webLab/XmlEditorActivity"),
    capabilities: { fullscreen: true, reset: true, interactive: true },
  },
  {
    kind: "simulation",
    key: "web-editor",
    versions: [1],
    load: () => import("../webLab/WebEditorActivity"),
    capabilities: { fullscreen: true, reset: true, interactive: true },
  },
  {
    // WL-V (docs/enterprise-883589-web-languages-plan.md §17) — «محاكي Regex» of the course «883589W»: the learner writes a regular
    // expression and sees at once which values it accepts. The pattern is read by the simulator's own closed grammar and matched with
    // a step budget (never `new RegExp` on what was typed: no pattern can freeze the page). Never sent, stored or marked.
    kind: "simulation",
    key: "regex-tester",
    versions: [1],
    load: () => import("../webLab/RegexTesterActivity"),
    capabilities: { fullscreen: true, reset: true, interactive: true },
  },
  {
    // NET4 (docs/enterprise-net4-simulators.md) — «تتبّع الرزمة»: one message followed through a drawn network, step by step, with the
    // reason of each step, a prediction before it and the repair of a fault. The flow is data written by the author; nothing is run,
    // sent, stored or marked. Its own lazy chunk.
    kind: "simulation",
    key: "net-flow",
    versions: [1],
    load: () => import("./NetFlowActivity"),
    capabilities: { fullscreen: true, reset: true, animated: true, pause: true, speed: true, interactive: true },
  },
  {
    // NET4 — «مختبر الشبكات الفرعية»: an address and its mask solved one reasoned step at a time, then new numbers to solve alone. Local.
    kind: "simulation",
    key: "subnet-lab",
    versions: [1],
    load: () => import("./SubnetLabActivity"),
    capabilities: { fullscreen: true, reset: true, interactive: true },
  },
]);
