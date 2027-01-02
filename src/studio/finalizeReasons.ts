import type { FinalizationDecision } from "../examFinalization";
import { blockerCount } from "./studioReview";

const SHOWN = 3;
/** ES1 — why «اعتماد نهائي» is refused, for the place the button is: the count, the first blockers as the decision words them, and how
 *  many more the review lists. Empty when the decision allows finalization. */
export function finalizeReasons(decision: FinalizationDecision): string[] {
  if (decision.canFinalize) return [];
  const rest = decision.blockers.length - SHOWN;
  return ["الاعتماد غير متاح بعد: " + blockerCount(decision.blockers.length) + ".", ...decision.blockers.slice(0, SHOWN).map(b => b.message),
    ...(rest > 0 ? ["وفي خطوة المراجعة " + blockerCount(rest) + (rest === 1 ? " آخر." : rest === 2 ? " آخران." : " أخرى.")] : [])];
}
