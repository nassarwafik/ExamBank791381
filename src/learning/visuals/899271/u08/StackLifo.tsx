import type { LearningVisualProps } from "../../types";
import { cell, line, say } from "../parts";

/**
 * AUTO-A2 unit 8 (S4 36–40) — the stack of a push-down automaton: elements enter and leave only at the top (LIFO), the bottom
 * mark ⏊ is never removed; «ادفع» may push several symbols, «اسحب» removes exactly one. Static.
 */
export default function StackLifo({ ariaLabel, className = "" }: LearningVisualProps) {
  return (
    <svg className={"eb-visual " + className} viewBox="0 0 380 206" role="img" aria-label={ariaLabel} preserveAspectRatio="xMidYMid meet">
      {line("M150 42V200H230V42")}{[..."AAS⏊"].map((c, i) => cell(156, 48 + i * 38, 68, c, i ? "" : "is-v4"))}
      {say("part-label", 272, 72, "← القمة")}{say("meta", 300, 186, "← القاع: لا يُسحب أبدًا")}
      {line("M110 24Q150 14 170 38M160 35L170 39L172 27")}{line("M210 38Q230 14 270 24M260 16L270 24L259 29", "link")}
      {say("part-label", 66, 28, "ادفع (رمز أو أكثر)")}{say("part-label", 324, 28, "اسحب (رمزًا واحدًا)")}
    </svg>
  );
}
