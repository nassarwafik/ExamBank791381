import type { LearningVisualProps } from "../../types";
import { arrow, say, state } from "../parts";

/** EDU-04 unit 2 — two paths of the machine «starts with a»: abb ends in the accepting state q1, bab stays in the trap q2. Static. */
export default function AcceptRejectPath({ ariaLabel, className = "" }: LearningVisualProps) {
  return (
    <svg className={"eb-visual " + className} viewBox="0 0 380 190" role="img" aria-label={ariaLabel} preserveAspectRatio="xMidYMid meet">
      {[["abb", "q0 q1 q1 q1", "انتهت في حالة قبول: مقبولة ✓"], ["bab", "q0 q2 q2 q2", "انتهت في المصيدة: مرفوضة ✗"]].map(([w, path, words], r) => (
        <g key={w}>
          {path.split(" ").map((q, i) => state(55 + i * 90, 40 + r * 94, q, q === "q1"))}
          {[...w].map((s, i) => [arrow(78 + i * 90, 40 + r * 94, 121 + i * 90, 40 + r * 94), say("token", 99 + i * 90, 30 + r * 94, s, 16)])}
          {say("part-label", 190, 82 + r * 94, words)}
        </g>
      ))}
    </svg>
  );
}
