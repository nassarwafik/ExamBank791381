// Phase SIM-1 (docs/enterprise-learn-then-solve-simulations-sim.md) — WHICH interactive activity may live beside a question, and
// WHERE. Pure (no React, no DOM, no I/O): compiled into the shared server build, so the student sanitizer (the authority that
// decides what reaches a student), finalization and the client apply the SAME table.
//
// An activity is CONTEXT (Phase 13C-A): it never sets, submits, grades or alters an answer or a mark. The risk it carries is
// LEAKAGE, so every approved identity has a code-owned class (`use`):
//   • "explainer" — shows a concept from its own config (no data of the question);
//   • "replay"    — plays recorded data from its config (a trace, a figure): a worked example on OTHER data;
//   • "sandbox"   — COMPUTES for whatever the learner enters (a machine that runs any word): it can answer a question by itself.
// The delivery context (owner decisions D1 / D2 of the plan, §3.1):
//   • "training" — self-study practice (a book's training, an exam published or covered as «تدريب»): every class;
//   • "homework" — an ordinary assignment (its exam says neither «تدريب» nor «امتحان»): explainer and replay;
//   • "exam"     — an official exam (its cover or library record says «امتحان»), and EVERY context that cannot be read: none
//                  (D1: off by default — the per-question opt-in is a later phase; D2: a sandbox never).
// Trust is code-owned: content cannot add an identity, change a class or claim a context. Anything unknown is not allowed.

export type AssessmentActivityUse = "explainer" | "replay" | "sandbox";
export type AssessmentActivityContext = "training" | "homework" | "exam";
export type AssessmentActivityPolicyEntry = Readonly<{
  kind: "simulation" | "animation" | "interactive-diagram";
  key: string;
  versions: readonly number[];
  use: AssessmentActivityUse;
}>;

/** The owner-approved identities (SIM-1, decision D4). Each was audited: its renderer draws only its own config, holds no answer,
 *  hint or solution, and uses no network, storage or code execution. ds-solution and guided/reveal (solution windows) never enter. */
export const ASSESSMENT_ACTIVITY_POLICY: readonly AssessmentActivityPolicyEntry[] = Object.freeze([
  // programming and data structures (ds-figure draws a teacher-given structure: the stricter "replay", D5)
  Object.freeze({ kind: "simulation", key: "ds-trace", versions: Object.freeze([1]), use: "replay" }),
  Object.freeze({ kind: "interactive-diagram", key: "ds-figure", versions: Object.freeze([1]), use: "replay" }),
  Object.freeze({ kind: "simulation", key: "csharp-trace", versions: Object.freeze([1]), use: "replay" }),
  // networks (791381) — the three flows play a scenario from their config: "replay"; the OSI layers explain a fixed concept
  Object.freeze({ kind: "simulation", key: "message-delivery", versions: Object.freeze([1]), use: "replay" }),
  Object.freeze({ kind: "simulation", key: "hub-switch-router-flow", versions: Object.freeze([1]), use: "replay" }),
  Object.freeze({ kind: "interactive-diagram", key: "osi-layers", versions: Object.freeze([1]), use: "explainer" }),
  Object.freeze({ kind: "interactive-diagram", key: "tcp-handshake", versions: Object.freeze([1]), use: "replay" }),
  // automata — the learner may run ANY word on the machine: a sandbox
  Object.freeze({ kind: "simulation", key: "automaton-trace", versions: Object.freeze([1]), use: "sandbox" })
] as AssessmentActivityPolicyEntry[]);

/** The classes each context allows. */
export const ASSESSMENT_ACTIVITY_CONTEXT_USES: Readonly<Record<AssessmentActivityContext, readonly AssessmentActivityUse[]>> = Object.freeze({
  training: Object.freeze(["explainer", "replay", "sandbox"] as AssessmentActivityUse[]),
  homework: Object.freeze(["explainer", "replay"] as AssessmentActivityUse[]),
  exam: Object.freeze([] as AssessmentActivityUse[])
});

const isPlain = (v: unknown): v is Record<string, unknown> => {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const p = Object.getPrototypeOf(v);
  return p === Object.prototype || p === null;
};

/** Exactly "training" or "homework"; anything else (absent, unknown, a different spelling) is the strictest, "exam". */
export const normalizeActivityContext = (value: unknown): AssessmentActivityContext => (value === "training" || value === "homework" ? value : "exam");

/** The policy entry of a descriptor's exact identity (kind, key, whole-number version), or undefined. Never guesses. */
export function assessmentActivityEntry(descriptor: unknown): AssessmentActivityPolicyEntry | undefined {
  if (!isPlain(descriptor)) return undefined;
  const { kind, key, version } = descriptor;
  if (typeof kind !== "string" || typeof key !== "string" || typeof version !== "number" || !Number.isInteger(version)) return undefined;
  return ASSESSMENT_ACTIVITY_POLICY.find(e => e.kind === kind && e.key === key && e.versions.includes(version));
}

/** The class of a descriptor, or undefined when its identity is not approved. */
export const assessmentActivityUse = (descriptor: unknown): AssessmentActivityUse | undefined => assessmentActivityEntry(descriptor)?.use;

/** Whether a descriptor may be delivered LIVE (with its config) in the context. Unknown identity or context ⇒ false (fail closed). */
export function assessmentActivityAllowed(descriptor: unknown, context: unknown): boolean {
  const use = assessmentActivityUse(descriptor);
  return !!use && ASSESSMENT_ACTIVITY_CONTEXT_USES[normalizeActivityContext(context)].includes(use);
}

/** The context of a delivered exam. An explicit context from the server's delivery path wins ("training" for self-study, "exam"
 *  for a library item published as «امتحان»; the explicit "homework" adds nothing). Otherwise the exam's own cover decides:
 *  «تدريب» ⇒ training, no type at all ⇒ homework, «امتحان» or anything unreadable ⇒ exam. */
export function examActivityContext(exam: unknown, explicit?: unknown): AssessmentActivityContext {
  if (explicit === "training" || explicit === "exam") return explicit;
  const cover = isPlain(exam) ? exam.coverPage : undefined;
  if (cover === undefined || cover === null) return "homework";
  if (!isPlain(cover)) return "exam";
  if (cover.activityType === "training") return "training";
  return cover.activityType === undefined ? "homework" : "exam";
}
