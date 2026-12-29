import type { LearningVisualProps } from "../../types";
import { cell, frame, say } from "../parts";

/** EDU-04 unit 7 — L* for L = {a, bb}: zero words of L in a row, then one, then two, and so on. Static. */
export default function KleeneStar({ ariaLabel, className = "" }: LearningVisualProps) {
  return (
    <svg className={"eb-visual " + className} viewBox="0 0 380 206" role="img" aria-label={ariaLabel} preserveAspectRatio="xMidYMid meet">
      {frame(14, 8, 352, 190, "L*", "is-inner")}
      {["ε", "a bb", "aa abb bba bbbb"].map((words, i) => [say("row-label", 44, 58 + i * 44, "L" + "⁰¹²"[i]), ...words.split(" ").map((w, k) => cell(78 + k * 70, 35 + i * 44, 62, w, "is-v4", { "data-power": i }))])}
      {say("row-label", 44, 188, "L³")}{say("meta", 190, 187, "وهكذا بلا نهاية…")}
    </svg>
  );
}
