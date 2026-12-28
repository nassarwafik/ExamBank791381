import type { LearningVisualProps } from "../../types";
import { arrow, line, say, state } from "../parts";

/**
 * AUTO-A2 unit 6 (S3 43–46) — the picture of the non-regularity proof: from q0 two different words wi = aⁱ and wj = aʲ reach the
 * SAME state q (finitely many states), then the same suffix w = bⁱ leads both to the accepting state — so aʲbⁱ is accepted too.
 * Static.
 */
export default function SameStatePaths({ ariaLabel, className = "" }: LearningVisualProps) {
  return (
    <svg className={"eb-visual " + className} viewBox="0 0 380 160" role="img" aria-label={ariaLabel} preserveAspectRatio="xMidYMid meet">
      {arrow(14, 82, 40, 82)}{state(62, 82, "q0")}{state(252, 82, "q")}{arrow(274, 82, 319, 82)}{state(342, 82, "", true)}
      {line("M78 68C120 18 196 18 236 67")}{line("M78 96C120 146 196 146 236 97", "link", { strokeDasharray: "6 4" })}
      {say("part-label", 150, 22, "wi = aⁱ")}{say("part-label", 150, 154, "wj = aʲ")}{say("part-label", 296, 72, "w = bⁱ")}
    </svg>
  );
}
