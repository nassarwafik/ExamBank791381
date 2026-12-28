import type { LearningVisualProps } from "../../types";
import { ring, say } from "../parts";

/** AUTO-A2 units 1 and 4 (S1 30, S2 64–68) — L1 = {aⁿbⁿ | n ≥ 1} ⊆ L2 = {aⁿbᵐ | n,m ≥ 1} ⊆ L3 = {aⁿbᵐ | n,m ≥ 0}, as on the slides. Static. */
export default function LanguagesNested({ ariaLabel, className = "" }: LearningVisualProps) {
  return (
    <svg className={"eb-visual " + className} viewBox="0 0 380 212" role="img" aria-label={ariaLabel} preserveAspectRatio="xMidYMid meet">
      {ring(190, 106, 170, 98)}{ring(175, 96, 115, 66, "is-inner")}{ring(160, 88, 60, 34, "is-core")}
      {[["L1", 160, 78], ["L2", 250, 68], ["L3", 320, 114]].map(([w, x, y]) => say("zone-label", Number(x), Number(y), String(w)))}
      {[["ab, aabb", 160, 100], ["aab, abb", 235, 136], ["ε, aa, b, bbb", 190, 184]].map(([w, x, y]) => say("token", Number(x), Number(y), String(w)))}
    </svg>
  );
}
