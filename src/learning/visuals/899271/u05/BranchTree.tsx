import type { LearningVisualProps } from "../../types";
import { arrow, say, state } from "../parts";

/** EDU-04 unit 5 — every path of the machine «ends with b» on the word bb: one reaches q1 at the end, so bb is accepted; one stops midway. Static. */
export default function BranchTree({ ariaLabel, className = "" }: LearningVisualProps) {
  return (
    <svg className={"eb-visual " + className} viewBox="0 0 380 226" role="img" aria-label={ariaLabel} preserveAspectRatio="xMidYMid meet">
      {state(100, 32, "q0")}{state(100, 106, "q0")}{state(250, 106, "q1", true)}{state(40, 180, "q0")}{state(160, 180, "q1", true)}
      {arrow(100, 54, 100, 83)}{arrow(120, 42, 229, 95)}{arrow(86, 123, 55, 162)}{arrow(114, 123, 145, 162)}
      {[[112, 74], [184, 64], [60, 140], [140, 140]].map(([x, y]) => say("token", x, y, "b", 15))}
      {["البداية", "بعد b الأولى", "بعد b الثانية"].map((w, i) => say("meta", 330, 36 + i * 74, w))}
      {say("part-label", 250, 142, "لا سهم: يتوقف ✗")}{say("part-label", 40, 216, "ليست قبولًا ✗")}{say("part-label", 160, 216, "قبول ✓")}
    </svg>
  );
}
