import type { LearningVisualProps } from "../../types";
import { ring, say } from "../parts";

/** AUTO-A2 unit 1 (S1 11–13) — A ⊆ B: the circle of A inside the circle of B, with the slide's example words. Static. */
export default function SubsetVenn({ ariaLabel, className = "" }: LearningVisualProps) {
  return (
    <svg className={"eb-visual " + className} viewBox="0 0 380 192" role="img" aria-label={ariaLabel} preserveAspectRatio="xMidYMid meet">
      {ring(190, 96, 165, 85)}{ring(150, 100, 90, 50, "is-inner")}{say("zone-label", 320, 34, "B")}{say("zone-label", 66, 64, "A")}
      {[["aa", 120, 94], ["abb", 168, 90], ["bb", 145, 124], ["aaa", 278, 84], ["bbb", 288, 122]].map(([w, x, y]) => say("token", Number(x), Number(y), String(w), 15))}
    </svg>
  );
}
