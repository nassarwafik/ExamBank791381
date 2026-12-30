// Learning Materials — Phase 2: the CANONICAL content model for interactive books.
//
// Hierarchy:  Course → Module → Lesson → Page → Blocks.
//
// This module defines TYPES ONLY (plus tiny pure helpers): no React, no network, no content bodies. It is the
// single source of truth the future Reader (Phase 3), Practice (Phase 4) and Simulations (Phase 5) will build on.
// Design rules honored here:
//   • Strongly-typed discriminated block union — never `Record<string, any>` / raw HTML as the content authority.
//   • Stable, position-independent IDs (see ID policy in docs/learning-content-architecture.md).
//   • Source traceability: every production Page records which original PDF page produced it.
//   • Mixed direction: the course is RTL, but individual blocks/fragments may opt into `dir: "ltr"` (CLI, IPv4…).
//   • Content order (reader position) is SEPARATE from source PDF page (traceability only).

/** Bump when the shape changes in a way that stored content must migrate to. */
export const LEARNING_CONTENT_SCHEMA_VERSION = 1 as const;

/** Writing direction. The course is RTL; technical blocks/spans may opt into LTR. */
export type ContentDirection = "rtl" | "ltr";

// ────────────────────────────────────────────────────────────────────────────
// Source traceability (§11) — "which original PDF page produced this page?"
// ────────────────────────────────────────────────────────────────────────────
export type ContentSource = {
  kind: "book";
  /** The owner book id — connects content back to the Phase-1 catalog course (e.g. "791381"). */
  sourceId: string;
  /** 1-based PDF page where this content starts (NOT the reader position, NOT the printed page). */
  pdfPageStart: number;
  /** 1-based PDF page where it ends, when a page spans a range. */
  pdfPageEnd?: number;
  /** The number PRINTED on the source page, which differs from the PDF page index. */
  printedPage?: number;
  /** Free-form provenance note (kept short). */
  sourceNote?: string;
  /** EDU-09 — a page that prints a question of an exam: of an official Bagrut exam, or of a mock exam (which is NOT an official one).
   *  The Reader's badge and source line then name the exam (`sourceNote`), and `pdfPageStart` counts in the exam's own file. */
  exam?: "official" | "mock";
};

// ────────────────────────────────────────────────────────────────────────────
// Safe inline text model (§13/§15) — structured spans, never raw HTML.
// ────────────────────────────────────────────────────────────────────────────
export type InlineStyle = "strong" | "em" | "term" | "code";
/** One run of inline text with an optional style and an optional inline direction (LTR term in RTL text). */
export type InlineSpan = { text: string; style?: InlineStyle; dir?: ContentDirection };
/** Ordered inline spans making up a paragraph / rich string. */
export type RichText = InlineSpan[];

// ────────────────────────────────────────────────────────────────────────────
// Provenance (OWNER §1) — faithful book-derived content vs added educational enrichment.
// This keeps the original book and any teacher-added material ALWAYS distinguishable. AI-generated provenance is
// deliberately NOT introduced here (that is Phase 8).
// ────────────────────────────────────────────────────────────────────────────
export type ContentOrigin = "book" | "teacher-enrichment";
export const CONTENT_ORIGINS: readonly ContentOrigin[] = ["book", "teacher-enrichment"];

// ────────────────────────────────────────────────────────────────────────────
// Block families (§12/§13) — discriminated union on `type`; every block has an id.
// ────────────────────────────────────────────────────────────────────────────
export interface BlockBase {
  id: string;
  /** Optional per-block direction override (defaults to the lesson/course direction). */
  dir?: ContentDirection;
  /** A study aid on a page that teaches or asks something else (a question's level card, its staged help). As `ContentPage.revision`: not a source of the assistant. */
  revision?: true;
  /**
   * Provenance (OWNER §1/§2). MANDATORY and never defaulted: every block must consciously declare "book"
   * (faithful source content) or "teacher-enrichment" (added examples / practice / hints / simulations /
   * clarifications / added visuals). There is NO silent default — a block can never accidentally masquerade as
   * the book. The validator additionally requires clarification callouts, practice and simulation to be
   * teacher-enrichment (origin-policy-violation).
   */
  origin: ContentOrigin;
  /**
   * Optional BLOCK-level source (OWNER §2). Inheritance rule:
   *   • origin "book" → may omit `source` and INHERIT the page's source (see `effectiveBlockSource`).
   *   • origin "teacher-enrichment" → `source` is optional because the block is explicitly supplementary.
   * When present, `source.sourceId` must still equal the course id (validated).
   */
  source?: ContentSource;
}

export interface TextBlock extends BlockBase { type: "text"; spans: RichText; }
export interface HeadingBlock extends BlockBase { type: "heading"; text: string; level: 2 | 3 | 4; }
export interface ImageBlock extends BlockBase {
  type: "image";
  src: string;
  /** Required unless `decorative` is true (accessibility, §13). */
  alt: string;
  caption?: string;
  decorative?: boolean;
}

// "clarification" is the OWNER-required, clearly-separate teacher note used INSTEAD of silently "correcting" an
// apparent source typo/inconsistency (OWNER Book-Fidelity rule). It is always authored as origin:"teacher-enrichment".
export type CalloutKind = "remember" | "important" | "warning" | "tip" | "summary" | "clarification";
/** Book "boxes" such as تذكّر / الخلاصة / الفكرة map here; "clarification" carries a separable teacher note. */
export interface CalloutBlock extends BlockBase { type: "callout"; kind: CalloutKind; title?: string; spans: RichText; }

/** One step of a worked example (structured, not a single blob string). */
export type ExampleStep = { text: string; note?: string };
/**
 * `mode` (OWNER §6/§7): a "solved" example (مثال محلول) shows full steps + result + optional explanation; a
 * "practice" example (مثال للحل) presents the problem for the student to attempt. Omitted ⇒ "solved". Interactive
 * answer checking + immediate feedback lives on the PracticeBlock, not here.
 */
export type ExampleMode = "solved" | "practice";
export const EXAMPLE_MODES: readonly ExampleMode[] = ["solved", "practice"];
export interface ExampleBlock extends BlockBase {
  type: "example";
  mode?: ExampleMode;
  title?: string;
  prompt?: string;
  steps: ExampleStep[];
  result?: string;
  explanation?: string;
}

export interface TableBlock extends BlockBase {
  type: "table";
  caption?: string;
  headers: string[];
  /** Row-major cells; every row should match `headers.length` (validated). */
  rows: string[][];
  /**
   * Optional per-COLUMN direction for the BODY cells (index-aligned with `headers`). A mixed table in an RTL page —
   * Arabic headers in RTL column order but LTR technical values (IP addresses, ranges, class names) — marks those
   * columns "ltr" so their digits/dots never reverse while the column order stays RTL. Generic; presentation only.
   */
  columnDirs?: ContentDirection[];
}

export type CodeLanguage = "cli" | "text" | "config" | "csharp";
/** Commands / syntax. Whitespace preserved; usually `dir:"ltr"` even inside an RTL lesson. `csharp` (899371 P1) is a C# program:
 *  shown highlighted, with line numbers and a copy control (reader/CodeBlockView.tsx), its text never altered. */
export interface CodeBlock extends BlockBase { type: "code"; language: CodeLanguage; code: string; }

/** A semantic learning diagram: a local image asset + metadata. NO simulation behavior (that is Phase 5). */
export interface DiagramBlock extends BlockBase {
  type: "diagram";
  /** Local asset reference (optional in Phase 2 — a diagram may be metadata-only until conversion). */
  src?: string;
  /** Required unless `decorative` is true (accessibility, §13). */
  alt: string;
  decorative?: boolean;
  /** BNET4 — the Reader offers «تكبير الرسم», and the drawing again under each answer of its page. */
  zoom?: true;
  diagramType?: string;
  caption?: string;
}

// Lightweight interactive PRACTICE (OWNER §7/§8/§9, §25) — أمثلة للحل / تدريب. This is educational content only:
// NOT the ExamBank exam schema, NOT graded, NOT a rank/medal input. Immediate-feedback fields are carried here so
// Phase 4 can render check-answer / correct-incorrect / hint / retry without a schema redesign.
export type PracticeFeedback = {
  /** Legacy single hint (kept for backward compatibility). Prefer the ordered `hints` ladder below. */
  hint?: string;
  /**
   * Ordered HINT LADDER (تلميح 1 → تلميح 2 → …). Phase 4 reveals these one at a time on request; Phase 3 never
   * renders them (answer-key secrecy). Backward-compatible: `hintLadder(feedback)` folds the legacy `hint` in.
   */
  hints?: string[];
  correctFeedback?: string;
  incorrectFeedback?: string;
  explanation?: string;
};
/** The ordered hint ladder for a feedback object, folding the legacy single `hint` in (BC). Pure; part of the
 *  Phase-3A foundation so Phase 4 needs no schema redesign. It is answer-key material — never rendered in Phase 3. */
export function hintLadder(feedback: PracticeFeedback | undefined): string[] {
  if (!feedback) return [];
  if (feedback.hints && feedback.hints.length > 0) return feedback.hints;
  return feedback.hint ? [feedback.hint] : [];
}
export type PracticeOption = { id: string; text: string; correct?: boolean };
/**
 * Base practice-question kinds modeled in Phase 2. EXTENSION PATH (OWNER §9): richer kinds — matching, ordering,
 * classify/categorize, binary-value entry, IP/CIDR calculation, CLI command entry — are added as NEW members of
 * this union (their interactive forms may also be expressed as `simulation` blocks); nothing here needs to change
 * and the ExamBank exam schema is never duplicated.
 */
/** A labelled item of a structured question (matching sides, ordering items, classify items / groups). */
export type PracticeItem = { id: string; text: string };
/** One piece of a word-bank passage: running text, or a blank (its id) the learner fills from the bank. */
export type WordBankSegment = string | { blank: string };
/**
 * Phase 791381s-3 — STRUCTURED kinds (owner request: مخزن كلمات، وصل، ترتيب، تصنيف). Each carries its presentation and,
 * in authored content only, its key (a served body keeps the presentation; the server holds the key):
 *   • wordBank — `segments` (text + blanks) and a `bank` of words (distractors allowed); key `answers` {blankId: word};
 *   • matching — `left` items, each matched to one of the `right` items; key `pairs` {leftId: rightId} (one-to-one);
 *   • ordering — `items` shown in the AUTHORED (scrambled) order; key `order` — the item ids in the right order;
 *   • classify — `items` sorted into `groups`; key `assign` {itemId: groupId}.
 * A response is right only when EVERY part is right (no partial credit); a per-part verdict is shown for learning.
 */
export type PracticeQuestion =
  | { kind: "multipleChoice"; prompt: string; options: PracticeOption[]; feedback?: PracticeFeedback }
  | { kind: "trueFalse"; prompt: string; answer?: boolean; feedback?: PracticeFeedback }
  | {
      kind: "shortInput"; prompt: string; answer?: string;
      /** BGB1 — other spellings that are also right («conf t» for «configure terminal»). Authored content only: compared after the
       *  same normalisation as `answer`, never served; `answer` stays the one shown in reveal mode. */
      accept?: string[];
      feedback?: PracticeFeedback;
    }
  | { kind: "fillBlank"; prompt: string; answers?: string[]; feedback?: PracticeFeedback }
  | { kind: "wordBank"; prompt: string; segments: WordBankSegment[]; bank: string[]; answers?: Record<string, string>; feedback?: PracticeFeedback }
  | { kind: "matching"; prompt: string; left: PracticeItem[]; right: PracticeItem[]; pairs?: Record<string, string>; feedback?: PracticeFeedback }
  | { kind: "ordering"; prompt: string; items: PracticeItem[]; order?: string[]; feedback?: PracticeFeedback }
  | { kind: "classify"; prompt: string; groups: PracticeItem[]; items: PracticeItem[]; assign?: Record<string, string>; feedback?: PracticeFeedback };
export type PracticeQuestionKind = PracticeQuestion["kind"];
export const PRACTICE_QUESTION_KINDS: readonly PracticeQuestionKind[] = ["multipleChoice", "trueFalse", "shortInput", "fillBlank", "wordBank", "matching", "ordering", "classify"];
/** The structured kinds (Phase 791381s-3): answered with a «تحقّق» button, judged part by part. */
export const STRUCTURED_QUESTION_KINDS = ["wordBank", "matching", "ordering", "classify"] as const;
export type StructuredQuestionKind = (typeof STRUCTURED_QUESTION_KINDS)[number];
export const isStructuredKind = (kind: string): kind is StructuredQuestionKind => (STRUCTURED_QUESTION_KINDS as readonly string[]).includes(kind);
/**
 * Opt-OUT for Study Practice Strength, shared by the practice-capable blocks. A locally-checked exercise stays fully
 * interactive in the Reader (immediate feedback, retry, reset) but is kept OUT of Study Strength — it never enters the
 * server key index, never appears in the page's study bar, and can earn no point / rank / medal. This is a generic,
 * course-agnostic flag (never a page-id special case). Default/undefined = eligible, exactly as before.
 */
export interface StudyEligibilityOptOut {
  /** Set to `false` for a local-only self-check that must not count toward Study Strength. Omit to stay eligible. */
  studyEligible?: false;
}
/**
 * Phase L.6b — set on a SERVED body (GET /api/learning-content) in place of the answer material: the block was checkable, its
 * key, feedback, hints and explanation stayed on the server, and every answer is judged there (POST /api/learning-study/{course}/
 * attempt). Never authored: the authored content carries the key itself and no marker.
 */
export interface ServerCheckMarker {
  serverCheck?: true;
}
/**
 * Phase 791381s-2 — REVEAL mode (owner decision D3, docs/enterprise-791381s-enrichment-plan.md): once the learner has answered,
 * the exercise shows the verdict on the answer AND the right answer (the chosen wrong option red, the right one green) with the
 * explanation underneath, for a right or a wrong answer alike. Nothing of the key reaches the browser before an answer: a served
 * block keeps only this flag, and the server sends the right answer back in the reply to that answer. A study activity in reveal
 * mode earns its Strength only when the learner's answers before it were not wrong: once the right answer has been shown after a
 * wrong one, a later right answer is judged but never recorded (server authority, learning-study.js `revealed`).
 * Allowed on multipleChoice / trueFalse and the structured kinds (wordBank / matching / ordering / classify) when the question
 * carries an answer key and an explanation. BGB1 (docs/enterprise-bagrut-exam-books.md) — also on shortInput: the reply then carries
 * the authored `answer` as written (the text to show), never the `accept` spellings. BGB-A1 (owner decision 2026-12-14) — also on a
 * «صمّم الآلة» exercise (automaton-design / machine-design) with an explanation: after the server judged the learner's machine, the reply
 * carries the reference machine to draw. Never on any other simulation.
 */
export interface RevealMarker {
  reveal?: true;
}
export interface PracticeBlock extends BlockBase, StudyEligibilityOptOut, ServerCheckMarker, RevealMarker {
  type: "practice"; question: PracticeQuestion;
  /** 899371 P9 — the book page that teaches what this exercise practises (a page of the same course): the Reader shows
   *  «راجع في الكتاب: <title>» and opens it. Absent → no link (every other course, unchanged). */
  reviewPageId?: string;
  /** BNET5 — that link appears only once this exercise is judged: the page it names may tell the answer. Absent → always shown (unchanged). */
  reviewAfter?: true;
}

// ────────────────────────────────────────────────────────────────────────────
// Interactive Learning Engine (Phase 3A) — activity descriptor contract.
//
// The four interactive families (simulation / animation / guided / interactive-diagram) are ENRICHMENT layers
// (never faithful book content — enforced by the validator). They are pure DATA DESCRIPTORS: content supplies a
// registry KEY (a plain string such as "vlan") and an opaque, engine-validated `config` — NEVER a component name,
// a function, a module path, or any executable code. The trusted activity registry (src/learning/activities/) maps
// {family,key,version} → a component authored in THIS repo. Phase 3A ships the registry-backed production registry
// EMPTY (no real simulation/animation) plus one generic built-in presenter (guided/reveal/v1); any descriptor with
// no trusted renderer for its exact identity renders a faithful static fallback, so a page is always usable. `version` lets a
// renderer refuse a descriptor shape it does not understand (falling back) without a schema break.
// ────────────────────────────────────────────────────────────────────────────

/**
 * Capabilities an activity RENDERER may declare. These are the authority for which shell controls appear: the
 * shell exposes a control ONLY when the registered renderer (or a built-in one) declares it — never because
 * untrusted content data asked for it, and never as a fake button the renderer cannot honor. `fullscreen`,
 * `reset` and `replay` drive generic shell controls; `pause`/`speed` are declared here so the contract is
 * future-safe (a renderer-specific control can honor them later) without an engine redesign; `animated` /
 * `interactive` are informational hints.
 */
export interface ActivityCapabilities {
  /** The activity has a meaningful expanded/fullscreen mode (the shell offers a توسيع affordance). */
  fullscreen?: boolean;
  /** The renderer can reset to its initial state (the shell offers an إعادة تعيين control → `reset` command). */
  reset?: boolean;
  /** The renderer can replay from the start (the shell offers an إعادة التشغيل control → `replay` command). */
  replay?: boolean;
  /** The renderer supports pause/resume (reserved; honored by a renderer-specific control, not a generic button). */
  pause?: boolean;
  /** The renderer supports variable speed (reserved; honored by a renderer-specific control). */
  speed?: boolean;
  /** The activity animates and must honor reduced-motion (the shell enforces the contract regardless). */
  animated?: boolean;
  /** The activity accepts keyboard/pointer interaction (informational; shells stay keyboard-accessible anyway). */
  interactive?: boolean;
}

/** The generic shell COMMANDS an activity renderer can be asked to perform (gated by `ActivityCapabilities`). */
export type ActivityCommand = "reset" | "replay";
export const ACTIVITY_COMMANDS: readonly ActivityCommand[] = ["reset", "replay"];
/** Every capability flag is a plain boolean; the validator rejects any non-boolean (see `activity-invalid-capabilities`). */
export const ACTIVITY_CAPABILITY_KEYS: readonly (keyof ActivityCapabilities)[] = [
  "fullscreen", "reset", "replay", "pause", "speed", "animated", "interactive",
];

/** A faithful STATIC fallback shown when no live renderer is available (EMPTY production registry, unsupported
 *  version, or a runtime error). It is book/enrichment-safe content only — never an answer key. */
export interface ActivityFallback {
  /** A short faithful description of what the activity would show. */
  text?: string;
  /** An optional already-vetted static image/diagram. */
  src?: string;
  /** Required (for the image) unless the fallback is text-only. */
  alt?: string;
}

/** Fields shared by every interactive-activity block. `config` is opaque data handed to the (future) renderer and
 *  engine-validated — it is NEVER executed and never carries a component/function/path. */
interface ActivityBlockBase extends BlockBase {
  /** Descriptor version — a positive integer the renderer matches against its supported versions. */
  version: number;
  title: string;
  description?: string;
  capabilities?: ActivityCapabilities;
  fallback?: ActivityFallback;
  /** Opaque, engine-validated configuration passed to the trusted renderer. Data only; never executed. */
  config?: Record<string, unknown>;
}

/** Native interactive simulation (e.g. VLAN/subnet/CLI). `simulationType` is a trusted registry KEY, not a name.
 *  `studyEligible` / `serverCheck` apply only to a server-judged simulation: a network lab (`network-lab`, see NetworkLabConfig)
 *  or a «صمّم الآلة» exercise (`automaton-design`, see AutomatonDesignConfig). */
export interface SimulationBlock extends ActivityBlockBase, StudyEligibilityOptOut, ServerCheckMarker, RevealMarker {
  type: "simulation";
  /** BGB3 Review Fix 3 (docs/enterprise-bagrut-exam-books.md §12.7) — a build-the-network exercise that follows its page's exam
   *  question: the server judges a STUDENT's check only once every study question of the page is settled (answered right, or shown
   *  after a wrong answer); before that it answers `waitForQuestions` with no verdict and no feedback. Teachers are always judged. */
  afterQuestions?: true;
  /** BGB3 Review Fix 4 — with `afterQuestions`: the EARLIER pages of the same lesson whose study questions must be settled too (the
   *  exercise's hints, explanation or judge may answer one of them). Page ids; the generator writes them. */
  afterPages?: string[];
  /** Trusted registry key (e.g. "vlan"). Resolved by the registry to a repo component — never executed as code. */
  simulationType: string;
}

/**
 * 791381s Phase 8B (docs/enterprise-791381s-enrichment-plan.md §11.3) — a NETWORK LAB: `simulation` / `network-lab` v1 on the
 * platform's curriculum network simulator (networkTopology@2). The learner configures real devices (router / switch CLI, PC
 * Command Prompt and IP settings, access point…); the SERVER replays the learner's actions from the topology and judges the
 * checks (all of them must pass). Authored config:
 *   • topology — the public Net2Config (devices + links), shown to the learner;
 *   • task     — the statement: an intro and one goal per check (same ids, same order); the goal labels are the task, so public;
 *   • checks   — the PRIVATE answer key (networkTopology@2 check objects): never served, judged on the server only;
 *   • feedback — right / wrong messages, hints (after a wrong check) and the explanation (after a right one): never served;
 *   • solution — the authored proof (an action list that passes every check): never served, used by the content proof test.
 * The served body keeps `topology` and `task` only and carries `serverCheck: true` (checkIndex.ts servedBlock).
 */
export const NETWORK_LAB_KEY = "network-lab";
export const NETWORK_LAB_VERSION = 1;
export interface NetworkLabGoal { id: string; label: string }
export interface NetworkLabConfig {
  topology: Record<string, unknown>;
  task: { intro: string; goals: NetworkLabGoal[] };
  checks?: Record<string, unknown>[];
  feedback?: { correctFeedback?: string; incorrectFeedback?: string; hints?: string[]; explanation?: string };
  solution?: Record<string, unknown>[];
}
/** A network-lab block (any version — the validator and the engine decide what a version means). */
export const isNetworkLabBlock = (block: { type: string; simulationType?: unknown }): block is SimulationBlock =>
  block.type === "simulation" && block.simulationType === NETWORK_LAB_KEY;
/**
 * AUTO-A3 (docs/enterprise-automata-design-a3.md) — «صمّم الآلة»: `simulation` / `automaton-design` v1. The learner BUILDS a finite
 * automaton for a language; the SERVER decides whether it accepts exactly the language of the authored reference machine
 * (api/src/lib/learning-automaton-design.js). Authored config:
 *   • task      — PUBLIC: the statement (`intro`), the machine type (DFA / NFA), the alphabet, the state limit, whether a complete
 *                 DFA is required, and optional example words (`examples.accept` / `examples.reject`, part of the statement);
 *   • reference — the PRIVATE reference machine (the automaton-trace format: states, start, accept, transitions [from, symbol, to]):
 *                 never served, judged on the server only;
 *   • feedback  — right / wrong messages, hints and the explanation: never served.
 * The served body keeps `task` only and carries `serverCheck: true` (checkIndex.ts servedBlock).
 */
export const AUTOMATON_DESIGN_KEY = "automaton-design";
export const AUTOMATON_DESIGN_VERSION = 1;
export interface AutomatonDesignMachine { states: string[]; start: string; accept: string[]; transitions: [string, string, string][] }
export interface AutomatonDesignTask {
  intro: string;
  machine: "DFA" | "NFA";
  alphabet: string[];
  maxStates?: number;
  complete?: boolean;
  examples?: { accept?: string[]; reject?: string[] };
}
export interface AutomatonDesignConfig {
  task: AutomatonDesignTask;
  reference?: AutomatonDesignMachine;
  feedback?: { correctFeedback?: string; incorrectFeedback?: string; hints?: string[]; explanation?: string };
}
/** An automaton-design block (any version — the validator and the engine decide what a version means). A plain boolean, not a
 *  type guard: a network lab is a SimulationBlock too, so a guard's false branch would rule every simulation out. */
export const isAutomatonDesignBlock = (block: { type: string; simulationType?: unknown }): boolean =>
  block.type === "simulation" && block.simulationType === AUTOMATON_DESIGN_KEY;
/**
 * AUTO-A10 (docs/enterprise-automata-lab-a4.md §14) — «صمّم الآلة» for a PUSH-DOWN automaton or a TURING machine: `simulation` /
 * `machine-design` v1. Their languages cannot be compared exactly, so the SERVER runs both machines on every word up to a length
 * (api/src/lib/learning-machine-design.js): agreement up to that length, or the shortest word on which they certainly disagree. A new
 * family, not a new version of automaton-design (whose verdict is a proof). Authored config:
 *   • task      — PUBLIC: the statement, the machine (PDA / TM), the input alphabet, the state limit, for a TM the mode («recognize» a
 *                 language / «compute» a function, the answer between two $) and the left-end mark, the longest word tried, examples;
 *   • reference — the PRIVATE reference machine (the automaton-trace format of its kind): never served, judged on the server only;
 *   • probes    — PRIVATE (EDU-13): words longer than the length tried, which the judge runs too, with the page's example words;
 *   • feedback  — right / wrong messages, hints and the explanation: never served.
 * The served body keeps `task` only and carries `serverCheck: true` (checkIndex.ts servedBlock).
 */
export const MACHINE_DESIGN_KEY = "machine-design";
export const MACHINE_DESIGN_VERSION = 1;
export interface MachineDesignTask {
  intro: string;
  machine: "PDA" | "TM";
  alphabet: string[];
  maxStates?: number;
  mode?: "recognize" | "compute";
  leftEnd?: boolean;
  maxLength?: number;
  examples?: { accept?: string[]; reject?: string[]; compute?: { word: string; answer: string }[] };
}
export interface MachineDesignConfig {
  task: MachineDesignTask;
  reference?: Record<string, unknown>;
  probes?: string[];
  feedback?: { correctFeedback?: string; incorrectFeedback?: string; hints?: string[]; explanation?: string };
}
/** A machine-design block (any version). A plain boolean, as isAutomatonDesignBlock. */
export const isMachineDesignBlock = (block: { type: string; simulationType?: unknown }): boolean =>
  block.type === "simulation" && block.simulationType === MACHINE_DESIGN_KEY;
/**
 * «ابنِ الشبكة» (docs/enterprise-network-build-exercises.md) — a BUILD-THE-NETWORK exercise: `simulation` / `network-build` v1. The
 * learner starts from an EMPTY network in the book's network lab (the student tool «مختبر الشبكات», in its plain mode: networkTopology@2
 * devices and ports only), adds the devices, connects the cables and configures them; the SERVER judges the network the learner built
 * (src/learning/lab/networkBuildJudge.ts, shared with the API). Authored config:
 *   • task     — PUBLIC: the statement (`intro`), one goal per check (same ids, same order) and the device kinds the builder offers;
 *   • checks   — the PRIVATE answer key: build checks (`build.device`, `build.link`, `build.count`) and networkTopology@2 checks
 *                (reachability, addresses, VLANs…), on the device ids the builder gives (pc1, sw1, r1…): never served;
 *   • feedback — right / wrong messages, hints and the explanation: never served;
 *   • solution — the authored proof { config, actions }: a network that passes every check (never served; the server also validates
 *                the checks against its config, so a broken key is «unavailable», never a learner's «wrong»).
 * The served body keeps `task` only and carries `serverCheck: true` (checkIndex.ts servedBlock).
 */
export const NETWORK_BUILD_KEY = "network-build";
export const NETWORK_BUILD_VERSION = 1;
/** `lab: true` — a network-LAB exercise (serial WAN, routing, ACL, NAT, IPv6, hubs): the builder runs the full lab, the server judges it
 *  on the lab's own replay with lab checks (src/learning/lab/networkBuildJudge.ts). */
export interface NetworkBuildTask { intro: string; goals: NetworkLabGoal[]; kinds: string[]; lab?: true }
export interface NetworkBuildConfig {
  task: NetworkBuildTask;
  checks?: Record<string, unknown>[];
  feedback?: { correctFeedback?: string; incorrectFeedback?: string; hints?: string[]; explanation?: string };
  solution?: { config: Record<string, unknown>; actions: Record<string, unknown>[] };
}
/** A network-build block (any version). A plain boolean, as isAutomatonDesignBlock. */
export const isNetworkBuildBlock = (block: { type: string; simulationType?: unknown }): boolean =>
  block.type === "simulation" && block.simulationType === NETWORK_BUILD_KEY;
/** A simulation whose answer the SERVER judges (its key never reaches the browser): a network lab or a «صمّم الآلة» exercise. */
export const isServerJudgedSimulation = (block: { type: string; simulationType?: unknown }): block is SimulationBlock =>
  isNetworkLabBlock(block) || isAutomatonDesignBlock(block) || isMachineDesignBlock(block) || isNetworkBuildBlock(block);
/** A guided, stepped animation of a concept (e.g. a packet traversing a path). Registry key = `animationType`. */
export interface AnimationBlock extends ActivityBlockBase {
  type: "animation";
  animationType: string;
}
/** One step of a guided walkthrough (حل مع المعلم). `text` is structured safe spans — never raw HTML. */
export interface GuidedStep {
  /** Stable id (progressive-reveal state and future analytics key off it). */
  id: string;
  text: RichText;
  note?: string;
}
/**
 * A guided walkthrough (حل مع المعلم): a prompt → "think first" → progressively revealed steps → result +
 * explanation. It is a STRUCTURED learning model rendered by a built-in progressive-reveal presenter (not a bespoke
 * simulation), so it needs no registered component; `guidedType` selects the presenter variant ("reveal" default)
 * and keeps guided uniform with the other activity families (version, capabilities, origin enforcement).
 */
export interface GuidedBlock extends ActivityBlockBase {
  type: "guided";
  /** Presenter variant key (default "reveal"); the built-in progressive-reveal presenter handles it. */
  guidedType: string;
  /** Optional opening prompt shown before the student reveals any step. */
  prompt?: RichText;
  /** Ordered steps, revealed one at a time. Must be non-empty (validated). */
  steps: GuidedStep[];
  /** Optional final result, revealed after the last step. */
  result?: RichText;
  /** Optional closing explanation. */
  explanation?: string;
}
/** A diagram the student can inspect/toggle (hotspots, layer toggles). Registry key = `interactionType`. */
export interface InteractiveDiagramBlock extends ActivityBlockBase {
  type: "interactive-diagram";
  interactionType: string;
}

/** The interactive-activity family. All are enrichment-only (validated). */
export type ActivityBlock = SimulationBlock | AnimationBlock | GuidedBlock | InteractiveDiagramBlock;
export type ActivityBlockType = ActivityBlock["type"];
export const ACTIVITY_BLOCK_TYPES: readonly ActivityBlockType[] = ["simulation", "animation", "guided", "interactive-diagram"];

/** True when a block is one of the interactive-activity families (narrows to `ActivityBlock`). */
export function isActivityBlock(block: { type?: string }): block is ActivityBlock {
  return typeof block?.type === "string" && (ACTIVITY_BLOCK_TYPES as readonly string[]).includes(block.type);
}

/** The trusted registry KEY an activity block declares (the plain string; never a component/function/path). The
 *  key field differs per family (simulationType / animationType / guidedType / interactionType) so authoring stays
 *  self-describing; this helper gives the engine one uniform accessor. */
export function activityKey(block: ActivityBlock): string {
  switch (block.type) {
    case "simulation": return block.simulationType;
    case "animation": return block.animationType;
    case "guided": return block.guidedType;
    case "interactive-diagram": return block.interactionType;
  }
}

/** A uniform descriptor view of any activity block (family + key + version + capabilities), for the engine/registry. */
export interface ActivityDescriptor {
  kind: ActivityBlockType;
  key: string;
  version: number;
  capabilities?: ActivityCapabilities;
}
/** Pure projection of an activity block to its descriptor. Never invents fields. */
export function activityDescriptor(block: ActivityBlock): ActivityDescriptor {
  return { kind: block.type, key: activityKey(block), version: block.version, capabilities: block.capabilities };
}

// ────────────────────────────────────────────────────────────────────────────
// Generic structured primitives introduced with the Phase-3B pilot. Both are course-agnostic (reusable by any
// book) and carry NO presentation logic — the Reader decides how to render them.
// ────────────────────────────────────────────────────────────────────────────

/** One item of a `list` block: an optional bold `term` (label) + structured `text`, never raw HTML. */
/** `pageId` (SNET5): a page of the SAME course the item opens, checked by the validator; the Reader shows a button that names it. */
export interface ListItem { id: string; term?: string; text: RichText; note?: string; pageId?: string }
/**
 * A generic labelled/feature LIST — a titled set of items each with an optional term + a short body. It replaces
 * ad-hoc per-page card components (the book's "uses / benefits / management areas" grids all share this shape).
 * `variant` is a presentation hint only.
 */
export interface ListBlock extends BlockBase {
  type: "list";
  variant?: "cards" | "checklist" | "plain" | "ordered";
  title?: string;
  items: ListItem[];
}

/**
 * A generic UNIT-OPENER hero (any book's "الوحدة N" transition page): a large unit number/label + title + a short
 * source subtitle + the book's stated goal. It is course-agnostic — no `if page === 7`, no 791381-named component.
 * Pages that use it set `layout: "opener"` so the Reader renders the hero chrome instead of a normal lesson header.
 */
export interface UnitOpenerBlock extends BlockBase {
  type: "unit-opener";
  /** e.g. "الوحدة الأولى". */
  unitLabel?: string;
  /** e.g. "01" (a short visual marker; not a page number). */
  unitNumber?: string;
  title: string;
  subtitle?: string;
  /** The book's stated goal line (e.g. "الهدف: فكرة أساسية + مثال واضح + تدريب"). */
  goal?: string;
}

/**
 * A generic pointer to a Learning-Practice training (an Exam Library item served by the safe learning-training
 * API). The block carries METADATA ONLY — a training id, the printed label and the module whose publication gates
 * it. No questions, no answers, no titles: the host decides (via the injected `training` seam) whether the training
 * is available and what to show; the renderer never hardcodes a training list. Origin "book" is allowed because the
 * printed page itself lists these trainings (they are the book's QR exercises).
 */
export interface LibraryTrainingBlock extends BlockBase {
  type: "library-training";
  /** Stable training id (e.g. "T01") — the ONLY key the learning-training API accepts. */
  trainingId: string;
  /** The book's printed label (e.g. "تدريب 1"). Always safe to show. */
  label: string;
  /** Module id whose publication makes the training available to a class (progressive-release gate). */
  requiredModuleId: string;
}

/**
 * 791381s Phase 8C-2 (docs/enterprise-791381s-enrichment-plan.md §11.4) — a pointer to an ADVANCED exam item of the platform
 * (multipleSelect, numericResponse, matrix, categorization, inline cloze, label / hotspot diagrams, parametric numeric, table
 * fill…) held in the API's PRIVATE store (api/src/data/learning-exam-items/<course>.json) and served by the practice endpoint
 * /api/learning-exam-item. METADATA ONLY: the item id and the card's label. The question, its key and its explanation never
 * live in the content; the host loads the student projection and the official grader judges the answers. Enrichment only.
 */
export interface ExamItemBlock extends BlockBase {
  type: "exam-item";
  /** Stable item id in the course's private store — the ONLY key the learning-exam-item API accepts. */
  itemId: string;
  /** The card's label (safe to show). */
  label: string;
}

/**
 * One answerable cell of a `practice-table`: a small closed choice list (the printed worksheet's own vocabulary,
 * e.g. «صالح / غير صالح») plus the expected choice (`key`). The Reader checks the choice LOCALLY the moment the
 * learner picks it (immediate, non-persistent feedback); nothing is stored, sent or scored. The key never reaches
 * the DOM before a choice is made and never appears as text/attributes.
 */
export interface PracticeTableSelectCell {
  kind: "select";
  /** The dropdown choices, in authored order (≥ 2, unique, non-empty). */
  options: string[];
  /** The expected choice — MUST be one of `options`. Authored content always carries it; a served body never does (L.6b). */
  key?: string;
}
export type PracticeTableCell = string | PracticeTableSelectCell;
/**
 * A generic INTERACTIVE worksheet table — the same shape as `table` (headers / row-major cells / optional per-column
 * direction) where some cells are answerable dropdowns. It is course-agnostic and carries no page or domain logic:
 * any book's "fill the column" exercise is authored as data (the values, the choices and the expected choice), and
 * the Reader renders the checking UI. At least one cell must be a select cell (otherwise author a `table`).
 */
export interface PracticeTableBlock extends BlockBase, StudyEligibilityOptOut, ServerCheckMarker {
  type: "practice-table";
  caption?: string;
  headers: string[];
  rows: PracticeTableCell[][];
  columnDirs?: ContentDirection[];
  /** CS1 — the hints of a wrong cell and the explanation of a right table. Held by the server (checkIndex.ts), never in the served body. */
  feedback?: { hints?: string[]; explanation?: string };
}

/**
 * A native SVG VISUAL enrichment (teacher-enrichment; §13 accessibility). It is NOT a book image and NOT an
 * interactive activity: it is a lightweight, scalable illustration that helps explain a concept (structure,
 * comparison, flow, hierarchy, resource sharing …). The block carries ONLY DATA — a registry KEY (`visualId`,
 * matched against an exact allowlist of trusted repo SVG components; an unknown key renders a faithful "قيد الإعداد"
 * fallback), a required accessible `alt`, and optional short `title`/`caption` chrome. It never names a component,
 * path or code, and there is no dynamic import of a content string. Any subtle motion always degrades to a still
 * frame under prefers-reduced-motion; `motion` merely documents whether the visual animates.
 */
export interface VisualBlock extends BlockBase {
  type: "visual";
  /** Registry key resolving to a trusted local SVG component (exact allowlist; unknown ⇒ faithful fallback). */
  visualId: string;
  /** Accessible description of the illustration (required — a visual is meaningful, never decorative). */
  alt: string;
  /** Optional short heading rendered above the figure. */
  title?: string;
  /** Optional short caption rendered below the figure. */
  caption?: string;
  /** Whether the visual contains subtle motion (documentation only; motion always respects reduced-motion). */
  motion?: boolean;
}

/** The canonical, strongly-typed block union. */
export type ContentBlock =
  | TextBlock
  | HeadingBlock
  | ImageBlock
  | CalloutBlock
  | ExampleBlock
  | TableBlock
  | CodeBlock
  | DiagramBlock
  | PracticeBlock
  | ListBlock
  | UnitOpenerBlock
  | SimulationBlock
  | AnimationBlock
  | GuidedBlock
  | InteractiveDiagramBlock
  | LibraryTrainingBlock
  | ExamItemBlock
  | PracticeTableBlock
  | VisualBlock;

export type BlockType = ContentBlock["type"];
/** The closed set of supported block types (used by the validator; keep in sync with the union). */
export const BLOCK_TYPES: readonly BlockType[] = [
  "text", "heading", "image", "callout", "example", "table", "code", "diagram", "practice", "list", "unit-opener",
  "simulation", "animation", "guided", "interactive-diagram", "library-training", "practice-table", "visual", "exam-item",
];
export const LIST_VARIANTS: readonly NonNullable<ListBlock["variant"]>[] = ["cards", "checklist", "plain", "ordered"];
export const CALLOUT_KINDS: readonly CalloutKind[] = ["remember", "important", "warning", "tip", "summary", "clarification"];
export const CODE_LANGUAGES: readonly CodeLanguage[] = ["cli", "text", "config", "csharp"];

// ────────────────────────────────────────────────────────────────────────────
// Hierarchy: Course → Module → Lesson → Page. Page is the future Reader unit.
// ────────────────────────────────────────────────────────────────────────────
export interface ContentPage {
  id: string;
  title: string;
  /** Position within its lesson (authoritative; NOT the array index). */
  order: number;
  blocks: ContentBlock[];
  /**
   * REQUIRED for production pages: the source mapping — which original PDF page(s) produced this interactive page
   * (§11, OWNER §4/§5). `source` IS the page's source mapping (`{sourceId, pdfPageStart, pdfPageEnd?}`), so no
   * duplicate `sourceMapping` field is introduced. Default mapping is 1 book page → 1 interactive page; a
   * controlled split (one dense page → two interactive pages) or merge (two small adjacent pages → one) is
   * expressed by the page range + `conversionNote`, and never loses the exact source reference.
   */
  source: ContentSource;
  /** Optional human note explaining a controlled split/merge or other conversion decision (OWNER §5). */
  conversionNote?: string;
  subtitle?: string;
  learningObjective?: string;
  keywords?: string[];
  /**
   * Presentation layout for the Reader. "standard" (default) is a normal lesson page; "opener" renders a unit-opener
   * hero (used with a `unit-opener` block); "practice" is an end-of-unit exercise page («تدريبات الوحدة»: the Reader adds a
   * running score and a «أعد كل الأسئلة» control). Generic + course-agnostic — a hint, never behavior.
   */
  layout?: ContentPageLayout;
  /**
   * A REVISION page (goals, more worked examples, common mistakes, a summary, similar practice): added material that restates a
   * concept another page of the course teaches. The Reader and its search treat it as any page; the student assistant does not take
   * it as a source (api/src/lib/assistant/retrieval-index.js), so its answers keep pointing to the page that teaches the concept.
   */
  revision?: true;
}
export type ContentPageLayout = "standard" | "opener" | "practice";
export const CONTENT_PAGE_LAYOUTS: readonly ContentPageLayout[] = ["standard", "opener", "practice"];

/** The explicit provenance of a block. Returns the declared value; it never invents provenance. */
export function blockOrigin(block: BlockBase): ContentOrigin {
  return block.origin;
}

/**
 * The effective source of a block (OWNER §2 inheritance rule, unchanged): an explicit block `source` wins;
 * otherwise a book-origin block inherits its page's source, and a teacher-enrichment block without a source has
 * none. (A block missing/invalid `origin` is a validation error and does not inherit book provenance here.)
 */
export function effectiveBlockSource(page: ContentPage, block: BlockBase): ContentSource | undefined {
  if (block.source) return block.source;
  return block.origin === "book" ? page.source : undefined;
}

export interface ContentLesson {
  id: string;
  title: string;
  description?: string;
  order: number;
  pages: ContentPage[];
  estimatedMinutes?: number;
}

export interface ContentModule {
  id: string;
  title: string;
  shortTitle?: string;
  description?: string;
  order: number;
  lessons: ContentLesson[];
  /** Modules may carry their own coarse source range. */
  source?: ContentSource;
  /**
   * PARTIAL conversion (Phase 3B): true when this loaded module body intentionally covers only SOME of the pages
   * its manifest lists (the rest are authored in a later batch). The Reader then shows an unconverted page as the
   * professional "قيد الإعداد" state rather than a "missing content" integrity error. Omitted/false ⇒ the body is
   * expected to contain every manifest page of the module, so an absent page IS an integrity problem.
   */
  partial?: boolean;
}

export interface LearningCourseContent {
  schemaVersion: number;
  /** Connects the content to the Phase-1 catalog course (must equal a catalog course id). */
  courseId: string;
  title: string;
  direction: ContentDirection;
  modules: ContentModule[];
}

// ────────────────────────────────────────────────────────────────────────────
// Lightweight MANIFEST (§18) — module/lesson/page identities WITHOUT block bodies.
// Used for the table of contents, jump navigation, search indexing and lazy loading:
// the reader can show a full TOC without loading a single page body.
// ────────────────────────────────────────────────────────────────────────────
export interface PageRef {
  id: string;
  title: string;
  order: number;
  source?: ContentSource;
  keywords?: string[];
}
export interface LessonRef {
  id: string;
  title: string;
  order: number;
  pages: PageRef[];
}
export interface ModuleRef {
  id: string;
  title: string;
  shortTitle?: string;
  order: number;
  lessons: LessonRef[];
}
/** Optional presentation grouping: a Phase-1 "batch" can span MULTIPLE modules (§29). */
export interface BatchRef {
  id: string;
  label: string;
  moduleIds: string[];
}
export interface LearningCourseManifest {
  schemaVersion: number;
  courseId: string;
  title: string;
  direction: ContentDirection;
  modules: ModuleRef[];
  batches?: BatchRef[];
}

/** Derive the lightweight manifest from full content (drops all block bodies). Pure. */
export function deriveManifest(content: LearningCourseContent): LearningCourseManifest {
  return {
    schemaVersion: content.schemaVersion,
    courseId: content.courseId,
    title: content.title,
    direction: content.direction,
    modules: content.modules.map(m => ({
      id: m.id,
      title: m.title,
      shortTitle: m.shortTitle,
      order: m.order,
      lessons: m.lessons.map(l => ({
        id: l.id,
        title: l.title,
        order: l.order,
        pages: l.pages.map(p => ({ id: p.id, title: p.title, order: p.order, source: p.source, keywords: p.keywords })),
      })),
    })),
  };
}
