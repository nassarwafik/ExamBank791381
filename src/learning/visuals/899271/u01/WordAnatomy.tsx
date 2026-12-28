import type { LearningVisualProps } from "../../types";
import { cell, line, say } from "../parts";

/** AUTO-A2 unit 1 (S1 14–17) — the word aab: its symbols from Σ = {a, b}, one per box, numbered, and |aab| = 3. Static. */
export default function WordAnatomy({ ariaLabel, className = "" }: LearningVisualProps) {
  return (
    <svg className={"eb-visual " + className} viewBox="0 0 380 128" role="img" aria-label={ariaLabel} preserveAspectRatio="xMidYMid meet">
      {say("row-label", 190, 18, "Σ = {a, b}")}
      {[..."aab"].map((s, i) => <g key={i} data-node="symbol">{cell(118 + i * 50, 34, 44, s)}{say("meta", 140 + i * 50, 88, String(i + 1))}</g>)}
      {line("M118 94V102H262V94", "link")}{say("part-label", 190, 120, "|aab| = 3")}
    </svg>
  );
}
