import type { LearningVisualProps } from "../../types";
import { cell, line, say } from "../parts";

/** EDU-04 unit 7 — R(L1) for L1 = {a, ab}: every word is reversed on its own, as in a mirror. Static. */
export default function ReverseMirror({ ariaLabel, className = "" }: LearningVisualProps) {
  return (
    <svg className={"eb-visual " + className} viewBox="0 0 380 142" role="img" aria-label={ariaLabel} preserveAspectRatio="xMidYMid meet">
      {say("row-label", 100, 22, "L1")}{say("row-label", 280, 22, "R(L1)")}{line("M190 12V134", "link", { strokeDasharray: "5 5" })}
      {["a", "ab"].map((w, i) => [...w].map((s, k) => [
        cell(178 - (w.length - k) * 42, 36 + i * 54, 38, s, "is-v4", { "data-from": w }),
        cell(206 + k * 42, 36 + i * 54, 38, w[w.length - 1 - k], "is-v6", { "data-to": w }),
      ]))}
    </svg>
  );
}
