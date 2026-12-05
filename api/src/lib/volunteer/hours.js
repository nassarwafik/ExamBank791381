// TV4 — «تطوعي+»: THE hours computation (docs/enterprise-volunteer-tv-plan.md §5.7; the standalone app's summarizeHours). The student's
// tab, the class report, the printed sheet and the ministry report all call this one function, on the server: there is one number.
//
// Buckets: what needs the student's action (Draft, NeedsCorrection), waiting for the supervisor (Submitted), waiting for the school
// (SupervisorAttested, SchoolUnderReview), verified, and rejected or cancelled. ONLY VERIFIED HOURS COUNT towards a requirement.
// Minutes are summed exactly and shown as hours with one decimal.

const BUCKET = Object.freeze({ Draft: "student", NeedsCorrection: "student", Submitted: "supervisor", SupervisorAttested: "school", SchoolUnderReview: "school", Verified: "verified", Rejected: "closed", Cancelled: "closed" });
const emptyBucket = () => ({ student: 0, supervisor: 0, school: 0, verified: 0, closed: 0 });
const hours = minutes => Math.round((minutes / 60) * 10) / 10;
const asHours = b => ({ studentHours: hours(b.student), supervisorHours: hours(b.supervisor), schoolHours: hours(b.school), verifiedHours: hours(b.verified), closedHours: hours(b.closed) });

/**
 * → { gradeLevel, policyVersion, categories: [{ code, label, kind, requiredHours, mandatory, complete, ...hours }], totals: { ...hours,
 *     requiredMandatoryHours, verifiedMandatoryHours }, mandatoryComplete, excellence } for a student's sessions, the policy in force and
 * the student's grade. `excellence` (the logbook's «مسار التميّز»): every optional requirement of the grade met; null when the grade has none.
 */
function summarizeHours(sessions, policy, gradeLevel) {
  const byCode = new Map(), total = emptyBucket();
  for (const s of sessions || []) {
    const key = BUCKET[s.status];
    if (!key) continue;
    const b = byCode.get(s.categoryCode) || emptyBucket();
    byCode.set(s.categoryCode, b);
    b[key] += Number(s.minutes) || 0;
    total[key] += Number(s.minutes) || 0;
  }
  const categories = [];
  let requiredMandatory = 0, verifiedMandatory = 0, mandatoryComplete = true, optionalCount = 0, optionalComplete = true;
  for (const c of policy ? policy.categories : []) {
    const r = policy.requirements.find(x => x.code === c.code && x.gradeLevel === gradeLevel);
    const b = byCode.get(c.code) || emptyBucket();
    byCode.delete(c.code);
    const required = r && r.hours > 0 ? r.hours : null;
    const complete = required === null ? null : b.verified >= Math.round(required * 60);
    if (required !== null && r.mandatory) { requiredMandatory += required; verifiedMandatory += Math.min(b.verified, Math.round(required * 60)); if (!complete) mandatoryComplete = false; }
    if (required !== null && !r.mandatory) { optionalCount++; if (!complete) optionalComplete = false; }
    categories.push({ code: c.code, label: c.label, kind: c.kind, requiredHours: required, mandatory: Boolean(r && r.mandatory), complete, ...asHours(b) });
  }
  // Hours under a category the current version no longer has (an earlier version's): shown, never counted towards a requirement.
  for (const [code, b] of byCode) categories.push({ code, label: code, kind: "place", requiredHours: null, mandatory: false, complete: null, ...asHours(b) });
  return {
    gradeLevel, policyVersion: policy ? policy.version : null, categories,
    totals: { ...asHours(total), requiredMandatoryHours: requiredMandatory, verifiedMandatoryHours: hours(verifiedMandatory) },
    mandatoryComplete: Boolean(policy) && requiredMandatory > 0 && mandatoryComplete,
    excellence: optionalCount ? optionalComplete : null
  };
}

/**
 * «خطوتك التالية» (ADR 0022 of the standalone app): the ONE thing the student should do now, in this order. → { key, ... }.
 */
function nextStep({ policy, ledger, summary, reflectionForm }) {
  if (!policy) return { key: "no-policy" };
  if (ledger.sessions.some(s => s.status === "NeedsCorrection")) return { key: "correct" };
  if (ledger.applications.some(a => a.status === "NeedsInformation")) return { key: "answer-application" };
  if (ledger.sessions.some(s => s.status === "Submitted" && s.kind === "place")) return { key: "sign" };
  if (ledger.sessions.some(s => s.status === "Draft")) return { key: "finish-draft" };
  const placed = ledger.placements.some(p => p.status === "Active");
  if (!placed && ledger.applications.some(a => a.status === "Submitted")) return { key: "wait-application" };
  if (summary.mandatoryComplete) {
    if (reflectionForm && !ledger.reflections.length) return { key: "reflect" };
    return { key: "done" };
  }
  if (!placed) return { key: "choose-place" };
  if (!ledger.sessions.some(s => s.status !== "Cancelled")) return { key: "first-session" };
  return { key: "next-session" };
}

module.exports = { summarizeHours, nextStep, hours };
