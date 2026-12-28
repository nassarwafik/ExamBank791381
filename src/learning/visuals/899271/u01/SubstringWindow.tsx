import type { LearningVisualProps } from "../../types";
import { cell, say } from "../parts";

/** EDU-04 unit 1 — a subword is consecutive: ab is one in aaba, while aaa needs a jump over b. Static. */
export default function SubstringWindow({ ariaLabel, className = "" }: LearningVisualProps) {
  return (
    <svg className={"eb-visual " + className} viewBox="0 0 380 182" role="img" aria-label={ariaLabel} preserveAspectRatio="xMidYMid meet">
      {[["ab", "جزئية: رموز متتالية ✓", [1, 2]] as const, ["aaa", "ليست جزئية: قفزنا فوق b ✗", [0, 1, 3]] as const].map(([w, words, take], r) => (
        <g key={w}>
          {[..."aaba"].map((s, i) => cell(95 + i * 48, 14 + r * 88, 44, s, take.some(k => k === i) ? "is-v4" : "", { "data-taken": take.some(k => k === i) ? s : undefined }))}
          {say("row-label", 330, 38 + r * 88, w)}
          {say("part-label", 190, 70 + r * 88, words)}
        </g>
      ))}
    </svg>
  );
}
