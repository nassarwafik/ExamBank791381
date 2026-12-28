import type { LearningVisualProps } from "../../types";
import { cell, say } from "../parts";

/** EDU-04 unit 8 — the stack of the machine for aⁿbⁿ after every letter of aabb: it grows on a and shrinks on b. Static. */
export default function StackSteps({ ariaLabel, className = "" }: LearningVisualProps) {
  return (
    <svg className={"eb-visual " + className} viewBox="0 0 380 192" role="img" aria-label={ariaLabel} preserveAspectRatio="xMidYMid meet">
      {[["", "q0", "البداية"], ["S", "q1", "ندفع S"], ["SA", "q1", "ندفع A"], ["S", "q3", "نسحب A"], ["", "q2", "نسحب S"]].map(([stack, q, words], i) => (
        <g key={i} data-stack={stack} data-state={q}>
          {say("token", 44 + i * 72, 18, " aabb"[i], 18)}{say("part-label", 44 + i * 72, 38, words)}
          {[..."⏊" + stack].map((c, k) => cell(18 + i * 72, 126 - k * 39, 52, c, k === stack.length ? "is-v4" : ""))}
          {say("row-label", 44 + i * 72, 184, q)}
        </g>
      ))}
    </svg>
  );
}
