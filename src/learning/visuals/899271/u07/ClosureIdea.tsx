import type { LearningVisualProps } from "../../types";
import { arrow, frame, say, state } from "../parts";

/** EDU-04 unit 7 — closed under union: the result stays regular; not closed under «sublanguage»: the result can leave. Static. */
export default function ClosureIdea({ ariaLabel, className = "" }: LearningVisualProps) {
  return (
    <svg className={"eb-visual " + className} viewBox="0 0 380 208" role="img" aria-label={ariaLabel} preserveAspectRatio="xMidYMid meet">
      {frame(110, 8, 258, 192, "اللغات المنتظمة", "is-inner")}
      {state(330, 64, "L1")}{state(270, 64, "L2")}{arrow(247, 64, 214, 64)}{say("token", 174, 69, "L1 ∪ L2", 14)}
      {say("part-label", 240, 106, "الاتحاد: في الداخل دائمًا ✓")}
      {say("token", 298, 151, "aⁿbᵐ", 16)}{arrow(262, 146, 88, 146)}{say("token", 52, 151, "aⁿbⁿ", 16)}
      {say("part-label", 240, 184, "لغة جزئية: قد تخرج ✗")}
    </svg>
  );
}
