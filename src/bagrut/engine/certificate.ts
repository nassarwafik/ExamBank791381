// BGR1 — «بجروتي+»: the certificate status of one student (docs/enterprise-bagrut-bgr-plan.md §5; brief 5.4).
//
// From the cohort's eligibility rules: the requirements of the student's track are passed, enough units, enough 5-unit subjects, and
// the school-assessed items are done. Pure and deterministic.
//
//   eligible        nothing is missing
//   missing         something is still missing, and nothing recorded stands in the way
//   at_risk         as «missing», and a needed component is blocked / suspected, or needs a grade at or above the rule set's threshold
//   impossible      a requirement of the track cannot be passed WITH THE GRADES ON RECORD (a retake can change that)
//   needs_decision  the engine will not decide: an exemption, an unreadable record, an unknown subject or track, or units the rule
//                   set does not state. The brief lists four statuses; this fifth one exists so that nothing is guessed.
//
// The reasons are codes with identifiers; the wording is the screen's.

import { subjectResult, type StudentGrades, type SubjectResult } from "./grades";
import { requiredGrade, type RequiredGrade } from "./required";
import type { CompiledRules } from "./rules";

export type StudentPlan = Readonly<{
  /** The student's track («navigation card»), or null while none is chosen. */
  trackId: string | null;
  /** The subjects the student takes (subject ids, at the chosen number of units). */
  subjects: readonly string[];
  /** The school-assessed items already done (item ids). */
  schoolItemsDone: readonly string[];
}>;

export type CertificateStatus = "eligible" | "missing" | "at_risk" | "impossible" | "needs_decision";
export type SubjectStanding = "passed" | "failed" | "open" | "unreachable" | "needsDecision" | "invalid";
export type CertificateReason =
  | Readonly<{ kind: "trackNotChosen" }>
  | Readonly<{ kind: "trackUnknown"; trackId: string }>
  | Readonly<{ kind: "subjectUnknown"; subjectId: string }>
  | Readonly<{ kind: "subjectNeedsDecision"; subjectId: string }>
  | Readonly<{ kind: "subjectInvalid"; subjectId: string }>
  | Readonly<{ kind: "unitsUnknown"; subjectId: string }>
  | Readonly<{ kind: "slotNotChosen"; slotId: string }>
  | Readonly<{ kind: "slotOpen"; slotId: string; subjectId: string }>
  | Readonly<{ kind: "slotUnreachable"; slotId: string; subjectIds: readonly string[] }>
  | Readonly<{ kind: "unitsShort"; earned: number; reachable: number; min: number }>
  | Readonly<{ kind: "fiveUnitShort"; earned: number; reachable: number; min: number }>
  | Readonly<{ kind: "schoolItemMissing"; itemId: string }>;

export type SubjectStatus = Readonly<{ subjectId: string; standing: SubjectStanding; result: SubjectResult; required: RequiredGrade }>;
export type CertificateResult = Readonly<{
  status: CertificateStatus;
  reasons: readonly CertificateReason[];
  /** Why the status is «at_risk» rather than «missing» (empty otherwise). */
  risks: readonly Readonly<{ subjectId: string; kind: "flagged" | "highRequiredGrade" }>[];
  units: Readonly<{ earned: number; reachable: number; min: number }>;
  fiveUnitSubjects: Readonly<{ earned: number; reachable: number; min: number }>;
  subjects: readonly SubjectStatus[];
}>;

function standingOf(result: SubjectResult, required: RequiredGrade): SubjectStanding {
  if (result.state === "invalid") return "invalid";
  if (result.state === "needsDecision") return "needsDecision";
  if (result.state === "final") return result.passed ? "passed" : "failed";
  return required.kind === "impossible" ? "unreachable" : "open";
}

const RANK: Readonly<Record<SubjectStanding, number>> = { passed: 5, open: 4, needsDecision: 3, invalid: 2, unreachable: 1, failed: 0 };

export function certificateStatus(c: CompiledRules, plan: StudentPlan, grades: StudentGrades): CertificateResult {
  if (!plan || typeof plan !== "object" || !Array.isArray(plan.subjects) || !Array.isArray(plan.schoolItemsDone)) throw new RangeError("A student plan needs its subjects and school items.");
  const reasons: CertificateReason[] = [];
  const eligibility = c.rules.eligibility;

  const chosen = [...new Set(plan.subjects)];
  const subjects: SubjectStatus[] = [];
  for (const subjectId of chosen) {
    if (typeof subjectId !== "string" || !c.subject.has(subjectId)) { reasons.push({ kind: "subjectUnknown", subjectId: String(subjectId) }); continue; }
    const result = subjectResult(c, subjectId, grades);
    const required = requiredGrade(c, subjectId, grades);
    subjects.push({ subjectId, standing: standingOf(result, required), result, required });
  }
  const byId = new Map(subjects.map(s => [s.subjectId, s]));

  let track = null;
  if (plan.trackId === null) reasons.push({ kind: "trackNotChosen" });
  else {
    track = c.track.get(plan.trackId) || null;
    if (!track) reasons.push({ kind: "trackUnknown", trackId: String(plan.trackId) });
  }

  // Units are counted once per requirement: two levels of one slot (mathematics at 3 and at 4 units) are one subject, at its best level.
  const groupOf = new Map<string, string>();
  for (const slot of track ? track.slots : []) for (const id of slot.anyOf) if (!groupOf.has(id)) groupOf.set(id, "slot:" + slot.slotId);
  const groups = new Map<string, SubjectStatus[]>();
  for (const s of subjects) {
    const group = groupOf.get(s.subjectId) || "subject:" + s.subjectId;
    groups.set(group, [...(groups.get(group) || []), s]);
  }

  for (const slot of track ? track.slots : []) {
    const taken = slot.anyOf.map(id => byId.get(id)).filter((s): s is SubjectStatus => Boolean(s));
    if (!taken.length) { reasons.push({ kind: "slotNotChosen", slotId: slot.slotId }); continue; }
    const best = taken.reduce((a, b) => (RANK[b.standing] > RANK[a.standing] ? b : a));
    if (best.standing === "open") reasons.push({ kind: "slotOpen", slotId: slot.slotId, subjectId: best.subjectId });
    else if (best.standing === "failed" || best.standing === "unreachable") reasons.push({ kind: "slotUnreachable", slotId: slot.slotId, subjectIds: taken.map(s => s.subjectId) });
  }
  for (const s of subjects) {
    if (s.standing === "needsDecision") reasons.push({ kind: "subjectNeedsDecision", subjectId: s.subjectId });
    if (s.standing === "invalid") reasons.push({ kind: "subjectInvalid", subjectId: s.subjectId });
  }

  let earned = 0, reachable = 0, fiveEarned = 0, fiveReachable = 0;
  for (const members of groups.values()) {
    let groupEarned = 0, groupReachable = 0;
    for (const s of members) {
      if (s.standing !== "passed" && s.standing !== "open") continue;
      const units = c.subject.get(s.subjectId)?.units ?? null;
      if (units === null) { reasons.push({ kind: "unitsUnknown", subjectId: s.subjectId }); continue; }
      if (s.standing === "passed") groupEarned = Math.max(groupEarned, units);
      groupReachable = Math.max(groupReachable, units);
    }
    earned += groupEarned; reachable += groupReachable;
    if (groupEarned >= 5) fiveEarned++;
    if (groupReachable >= 5) fiveReachable++;
  }
  if (earned < eligibility.minUnits) reasons.push({ kind: "unitsShort", earned, reachable, min: eligibility.minUnits });
  if (fiveEarned < eligibility.minFiveUnitSubjects) reasons.push({ kind: "fiveUnitShort", earned: fiveEarned, reachable: fiveReachable, min: eligibility.minFiveUnitSubjects });
  for (const item of eligibility.schoolItems) if (!plan.schoolItemsDone.includes(item.itemId)) reasons.push({ kind: "schoolItemMissing", itemId: item.itemId });

  const risks: { subjectId: string; kind: "flagged" | "highRequiredGrade" }[] = [];
  for (const s of subjects) {
    if (s.standing !== "open") continue;
    if (s.result.components.some(part => part.state === "missing" && (part.flags.includes("blocked") || part.flags.includes("suspected")))) risks.push({ subjectId: s.subjectId, kind: "flagged" });
    else if (eligibility.atRiskRequiredGrade !== null && s.required.kind === "required" && s.required.grade >= eligibility.atRiskRequiredGrade) risks.push({ subjectId: s.subjectId, kind: "highRequiredGrade" });
  }

  const UNDECIDED = new Set(["trackUnknown", "subjectUnknown", "subjectNeedsDecision", "subjectInvalid", "unitsUnknown"]);
  const status: CertificateStatus = reasons.some(r => r.kind === "slotUnreachable") ? "impossible"
    : reasons.some(r => UNDECIDED.has(r.kind)) ? "needs_decision"
    : !reasons.length ? "eligible"
    : risks.length ? "at_risk" : "missing";
  return {
    status, reasons, risks: status === "at_risk" ? risks : [],
    units: { earned, reachable, min: eligibility.minUnits },
    fiveUnitSubjects: { earned: fiveEarned, reachable: fiveReachable, min: eligibility.minFiveUnitSubjects },
    subjects
  };
}

/** The homeroom teacher's manual estimate, as the school workbook writes it. */
export type ManualEstimate = "eligible" | "chance" | "slim";
const ESTIMATE_BY_TEXT: Readonly<Record<string, ManualEstimate>> = { "זכאי": "eligible", "יש סיכוי": "chance", "סיכוי קלוש": "slim" };
/** The estimate a workbook cell holds, or null for anything else (never guessed). */
export function parseManualEstimate(text: unknown): ManualEstimate | null {
  const key = typeof text === "string" ? text.trim().replace(/\s+/g, " ") : "";
  return Object.prototype.hasOwnProperty.call(ESTIMATE_BY_TEXT, key) ? ESTIMATE_BY_TEXT[key] : null;
}

// Which computed statuses each estimate is consistent with. UNCONFIRMED by the layer coordinator (design record §13): a disagreement
// only raises a flag for the coordinator to look at; it changes no grade and no status.
const CONSISTENT: Readonly<Record<ManualEstimate, readonly CertificateStatus[]>> = {
  eligible: ["eligible", "missing"],
  chance: ["missing", "at_risk"],
  slim: ["at_risk", "impossible"]
};
/** Whether the teacher's estimate and the computed status disagree. A status the engine did not decide never «disagrees». */
export function estimateDisagrees(estimate: ManualEstimate | null, status: CertificateStatus): boolean {
  if (estimate === null || status === "needs_decision") return false;
  return !CONSISTENT[estimate].includes(status);
}
