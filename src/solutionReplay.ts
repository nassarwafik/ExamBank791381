// Phase SIM-2 (docs/enterprise-learn-then-solve-simulations-sim.md §4) — «شاهد الحل يتحرك»: a question's PRIVATE moving solution.
//
//   question.solutionReplay = { kind, key, version, title?, description?, config }
//
// The same shape as an activity descriptor (13C-A / SIM-1), limited to an approved identity of class "replay" whose config the
// renderer's own STRICT pure reader accepts (ds-trace, ds-figure, csharp-trace). It is teacher-private like the answer key:
//   • the student sanitizer ALWAYS removes it from the exam (it is listed with the grading secrets);
//   • it is delivered only by a review surface the server opens AFTER the student's answers are final — the training review after a
//     submission (learning-training.js, withheld with the review by O5), or an assignment's results once released, the assignment
//     closed and the teacher's «إظهار الحل المتحرك» on (api/src/lib/solution-replays.js). Never in an official exam.
// It lives beside `answer` (not inside it) because several question types refuse an unknown key in their answer key.
//
// The «practice is not the solution» rule (§3.2): a family fingerprint of a replay (the code and the run's first state; the figure)
// lets finalization refuse a «تدرّب أولًا» activity that is the question's own moving solution (PRACTICE_SAME_AS_SOLUTION).
// Pure (no React, no DOM, no I/O): compiled into the shared server build.
import { assessmentActivityEntry } from "./assessmentActivityPolicy";
import { readDsTrace, readDsFigure } from "./learning/activities/ds";
import { readTraceConfig } from "./learning/activities/csharpTrace";

export const SOLUTION_REPLAY_FIELDS = ["kind", "key", "version", "title", "description", "config"] as const;
/** The largest stored moving solution (its JSON), so one question can never bloat an exam or a review response. */
export const SOLUTION_REPLAY_MAX_BYTES = 150_000;
const TEXT_MAX = 300;

export type SolutionReplayDescriptor = Readonly<{
  id: string; kind: "simulation" | "interactive-diagram"; key: string; version: number;
  title: string; description?: string; config: Record<string, unknown>; placement: "after";
}>;
export type SolutionReplayIssueCode = "SOLUTION_REPLAY_INVALID" | "SOLUTION_REPLAY_NOT_ALLOWED" | "SOLUTION_REPLAY_UNREADABLE" | "SOLUTION_REPLAY_TOO_LARGE";
export type SolutionReplayIssue = { code: SolutionReplayIssueCode; message: string };

const isPlain = (v: unknown): v is Record<string, unknown> => {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const p = Object.getPrototypeOf(v);
  return p === Object.prototype || p === null;
};

/** The strict pure reader of each identity a moving solution may use (a "replay" of the policy table with a reader). */
const READERS: Readonly<Record<string, (config: unknown) => unknown>> = Object.freeze({
  "simulation/ds-trace": (c: unknown) => readDsTrace(c),
  "interactive-diagram/ds-figure": readDsFigure,
  "simulation/csharp-trace": readTraceConfig
});
const identity = (d: Record<string, unknown>) => d.kind + "/" + d.key;
const readerOf = (d: Record<string, unknown>) => (Object.prototype.hasOwnProperty.call(READERS, identity(d)) ? READERS[identity(d)] : undefined);

/** Every reason a stored `solutionReplay` cannot be delivered (empty = valid). Finalization blocks on any of them. */
export function solutionReplayIssues(raw: unknown): SolutionReplayIssue[] {
  if (!isPlain(raw)) return [{ code: "SOLUTION_REPLAY_INVALID", message: "الحل المتحرك يجب أن يكون كائنًا: النوع والمفتاح والإصدار والإعدادات." }];
  const issues: SolutionReplayIssue[] = [];
  const unknown = Object.keys(raw).filter(k => !(SOLUTION_REPLAY_FIELDS as readonly string[]).includes(k));
  if (unknown.length) issues.push({ code: "SOLUTION_REPLAY_INVALID", message: "حقول غير معروفة في الحل المتحرك: " + unknown.join("، ") });
  for (const f of ["title", "description"] as const) {
    if (raw[f] !== undefined && (typeof raw[f] !== "string" || (raw[f] as string).length > TEXT_MAX)) issues.push({ code: "SOLUTION_REPLAY_INVALID", message: "نص غير صالح في الحل المتحرك: " + f });
  }
  const entry = assessmentActivityEntry(raw);
  if (!entry || entry.use !== "replay" || !readerOf(raw)) {
    issues.push({ code: "SOLUTION_REPLAY_NOT_ALLOWED", message: "الحل المتحرك يجب أن يكون تتبّعًا أو رسمًا معتمدًا: تتبّع مباني المعطيات (ds-trace)، أو رسم مبنى (ds-figure)، أو تتبّع سي شارب (csharp-trace)، بالإصدار 1." });
    return issues;
  }
  let readable = false;
  try { readable = isPlain(raw.config) && readerOf(raw)!(raw.config) !== null; } catch { readable = false; }
  if (!readable) issues.push({ code: "SOLUTION_REPLAY_UNREADABLE", message: "إعدادات الحل المتحرك لا تُقرأ: يجب أن تكون تتبّعًا مسجّلًا كاملًا كما يقرؤه المشغّل." });
  let size = Infinity;
  try { size = JSON.stringify(raw).length; } catch { size = Infinity; }
  if (size > SOLUTION_REPLAY_MAX_BYTES) issues.push({ code: "SOLUTION_REPLAY_TOO_LARGE", message: "الحل المتحرك كبير جدًا (الحد " + SOLUTION_REPLAY_MAX_BYTES + " حرف). اختصر التتبّع." });
  return issues;
}

/** The descriptor a review surface delivers, or null when the stored value is not valid (never a partial replay). */
export function projectSolutionReplay(raw: unknown, id: string): SolutionReplayDescriptor | null {
  if (solutionReplayIssues(raw).length) return null;
  const d = raw as Record<string, unknown>;
  return {
    id: "solution-" + String(id).slice(0, 120), kind: d.kind as SolutionReplayDescriptor["kind"], key: d.key as string, version: d.version as number,
    title: typeof d.title === "string" && d.title.trim() ? d.title : "شاهد الحل يتحرك",
    ...(typeof d.description === "string" && d.description.trim() ? { description: d.description } : {}),
    config: JSON.parse(JSON.stringify(d.config)) as Record<string, unknown>, placement: "after"
  };
}

/**
 * The family fingerprint of a replay-class descriptor (an activity or a moving solution), or undefined when it has none:
 *   ds-trace / csharp-trace — the code and the FIRST recorded state (frames and structures): the same program from the same state
 *                             is the same run; other data gives another first state;
 *   ds-figure               — the drawing's panels.
 */
export function practiceFingerprint(raw: unknown): string | undefined {
  if (!isPlain(raw)) return undefined;
  const entry = assessmentActivityEntry(raw);
  if (!entry) return undefined;
  try {
    if (entry.key === "ds-trace") {
      const t = readDsTrace(raw.config);
      return t ? JSON.stringify(["ds-trace", (raw.config as Record<string, unknown>).code, (raw.config as Record<string, unknown>).stdin ?? "", t.steps[0].frames, t.steps[0].objs]) : undefined;
    }
    if (entry.key === "csharp-trace") {
      const t = readTraceConfig(raw.config) as unknown as { steps: unknown[] } | null;
      return t ? JSON.stringify(["csharp-trace", (raw.config as Record<string, unknown>).code, (raw.config as Record<string, unknown>).stdin ?? "", t.steps[0]]) : undefined;
    }
    if (entry.key === "ds-figure") return readDsFigure(raw.config) ? JSON.stringify(["ds-figure", (raw.config as Record<string, unknown>).panels]) : undefined;
  } catch { return undefined; }
  return undefined;
}

/** true when a «تدرّب أولًا» activity is the question's own moving solution (same identity family and the same fingerprint). */
export function practiceSameAsSolution(activity: unknown, solutionReplay: unknown): boolean {
  const a = practiceFingerprint(activity), s = practiceFingerprint(solutionReplay);
  return a !== undefined && s !== undefined && a === s;
}
