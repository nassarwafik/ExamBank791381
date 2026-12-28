import type { LearningVisualProps } from "../../types";
import { circle, line, say } from "../parts";

/** EDU-04 unit 7 — L1 − L2 is the part of L1 outside L2, that is L1 ∩ L̄2. Static. */
export default function DifferenceVenn({ ariaLabel, className = "" }: LearningVisualProps) {
  return (
    <svg className={"eb-visual " + className} viewBox="0 0 380 170" role="img" aria-label={ariaLabel} preserveAspectRatio="xMidYMid meet">
      {line("M190 45.8A54 54 0 1 0 190 134.2A54 54 0 0 1 190 45.8Z", "zone is-core")}
      {line(circle(159, 90, 54) + circle(221, 90, 54), "zone", { fill: "none" })}
      {say("zone-label", 124, 26, "L1")}{say("zone-label", 256, 26, "L2")}{say("token", 133, 94, "L1−L2", 14)}
    </svg>
  );
}
