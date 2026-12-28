import type { LearningVisualProps } from "../../types";
import { circle, line, say } from "../parts";

/** AUTO-A2 unit 4 (S2 59) — union and intersection of L1 and L2: the whole of both circles, and only their common part. Static. */
export default function UnionIntersection({ ariaLabel, className = "" }: LearningVisualProps) {
  return (
    <svg className={"eb-visual " + className} viewBox="0 0 380 144" role="img" aria-label={ariaLabel} preserveAspectRatio="xMidYMid meet">
      {line(circle(70, 56, 45), "zone is-core")}{line(circle(120, 56, 45), "zone is-core")}
      {line(circle(260, 56, 45) + circle(310, 56, 45), "zone", { fill: "none" })}{line("M285 18.5A45 45 0 0 1 285 93.5A45 45 0 0 1 285 18.5Z", "zone is-core")}
      {[["L1 ∪ L2", "في إحداهما على الأقل"], ["L1 ∩ L2", "في الاثنتين معًا"]].map(([name, words], i) => [say("zone-label", 55 + i * 190, 60, "L1"), say("zone-label", 137 + i * 190, 60, "L2"), say("row-label", 95 + i * 190, 118, name), say("meta", 95 + i * 190, 134, words)])}
    </svg>
  );
}
