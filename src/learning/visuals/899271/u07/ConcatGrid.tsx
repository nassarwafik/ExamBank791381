import type { LearningVisualProps } from "../../types";
import { cell, say } from "../parts";

/** EDU-04 unit 7 — L1 · L2 for L1 = {a, ab} and L2 = {b, ab}: every word of L1, followed by every word of L2. Static. */
export default function ConcatGrid({ ariaLabel, className = "" }: LearningVisualProps) {
  return (
    <svg className={"eb-visual " + className} viewBox="0 0 380 168" role="img" aria-label={ariaLabel} preserveAspectRatio="xMidYMid meet">
      {say("row-label", 62, 26, "L1 · L2")}
      {["b", "ab"].map((v, j) => say("row-label", 170 + j * 130, 26, v))}
      {["a", "ab"].map((u, i) => [say("row-label", 62, 74 + i * 66, u), ...["b", "ab"].map((v, j) => (
        <g key={u + v} data-word={u + v}>{[...(u + v)].map((s, k) => cell(170 + j * 130 - (u + v).length * 15 + k * 30 + (k < u.length ? 0 : 5), 50 + i * 66, 28, s, k < u.length ? "is-v4" : "is-v6"))}</g>
      ))])}
    </svg>
  );
}
