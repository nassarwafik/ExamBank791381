import type { StructuredExam } from "./examTypes";
import { countQuestions } from "./examBuilderState";
import { evaluateExamFinalization, type FinalizationDecision, type FinalizationItem } from "./examFinalization";

/** ES3 — the builder's finalization decision. A new Studio exam starts without a placeholder question, whose missing text used to be what
 *  kept an untouched exam from being finalized; so the builder itself refuses an exam without any question. The shared decision (also the
 *  API's) is unchanged: it reports the empty sections as warnings. */
export function evaluateDraftFinalization(exam: StructuredExam): FinalizationDecision {
  const decision = evaluateExamFinalization(exam);
  if (countQuestions(exam) > 0) return decision;
  const item: FinalizationItem = { kind: "structural", id: "no-questions", message: "لا توجد أسئلة في الامتحان بعد.", evidence: [] };
  return { ...decision, blockers: [item, ...decision.blockers], canFinalize: false };
}
