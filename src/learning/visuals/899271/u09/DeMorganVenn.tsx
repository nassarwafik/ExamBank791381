import type { LearningVisualProps } from "../../types";
import { circle, line, say } from "../parts";

/** EDU-04 unit 9 — outside L1 and outside L2, shaded together, leave only L1 ∩ L2 clear. Static. */
export default function DeMorganVenn({ ariaLabel, className = "" }: LearningVisualProps) {
  const box = "M20 8H360V172H20Z";
  return (
    <svg className={"eb-visual " + className} viewBox="0 0 380 178" role="img" aria-label={ariaLabel} preserveAspectRatio="xMidYMid meet">
      {line(box + circle(158, 90, 62), "zone is-core", { opacity: 0.6 })}{line(box + circle(222, 90, 62), "seg is-v6", { opacity: 0.6 })}
      {say("zone-label", 110, 24, "L1")}{say("zone-label", 270, 24, "L2")}
      {say("token", 124, 86, "L̄2", 16)}{say("meta", 124, 106, "خارج L2")}{say("token", 256, 86, "L̄1", 16)}{say("meta", 256, 106, "خارج L1")}
      {say("token", 190, 94, "L1∩L2", 13)}{say("meta", 190, 166, "خارج الاثنتين")}
    </svg>
  );
}
