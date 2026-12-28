import type { LearningVisualProps } from "../../types";
import { cell, line, say } from "../parts";

/** EDU-04 unit 9 — abba = wR(w) for w = ab: the first half is pushed, and every letter of the second half pops its twin. Static. */
export default function MirrorWord({ ariaLabel, className = "" }: LearningVisualProps) {
  return (
    <svg className={"eb-visual " + className} viewBox="0 0 380 164" role="img" aria-label={ariaLabel} preserveAspectRatio="xMidYMid meet">
      {[0, 1].map(i => line(`M${86 + i * 64} 70C${86 + i * 64} ${14 + i * 26} ${294 - i * 64} ${14 + i * 26} ${294 - i * 64} 70`, undefined, { "data-pair": i ? "bb" : "aa" }))}
      {line("M190 14V126", "link", { strokeDasharray: "5 5" })}
      {[..."abba"].map((s, i) => cell(62 + i * 64 + (i > 1 ? 16 : 0), 74, 48, s, i < 2 ? "is-v4" : "is-v6"))}
      {say("row-label", 118, 132, "w")}{say("row-label", 262, 132, "R(w)")}
      {say("part-label", 118, 154, "ندفع")}{say("part-label", 262, 154, "نسحب المطابق")}
    </svg>
  );
}
