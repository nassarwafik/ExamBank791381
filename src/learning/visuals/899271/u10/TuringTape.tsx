import type { LearningVisualProps } from "../../types";
import { arrow, cell, say } from "../parts";

/**
 * AUTO-A2 unit 10 (S5 48, 51) — the Turing machine: an unbounded tape starting with the left mark ├, the word a b b, blank cells ∆,
 * the read / write head under the first letter and the control holding the current state. Static.
 */
export default function TuringTape({ ariaLabel, className = "" }: LearningVisualProps) {
  return (
    <svg className={"eb-visual " + className} viewBox="0 0 380 170" role="img" aria-label={ariaLabel} preserveAspectRatio="xMidYMid meet">
      {say("row-label", 100, 36, "q0")}{say("meta", 100, 18, "وحدة التحكم")}{arrow(100, 44, 100, 70)}
      {[..."├abb∆∆∆"].map((c, i) => cell(41 + i * 40, 76, 38, c, i === 1 ? "is-v4" : ""))}{say("meta", 336, 98, "…")}
      {say("meta", 60, 132, "البداية")}{say("meta", 280, 132, "خانات فارغة بلا حدّ")}{say("part-label", 150, 158, "الرأس يقرأ ويكتب ويتحرك L أو R")}
    </svg>
  );
}
