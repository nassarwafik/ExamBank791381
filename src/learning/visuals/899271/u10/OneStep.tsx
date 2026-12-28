import type { LearningVisualProps } from "../../types";
import { arrow, cell, say } from "../parts";

/** EDU-04 unit 10 — one step of a Turing machine, (q0, a, q3, A, R): write, move, change the state. Static. */
export default function OneStep({ ariaLabel, className = "" }: LearningVisualProps) {
  return (
    <svg className={"eb-visual " + className} viewBox="0 0 380 196" role="img" aria-label={ariaLabel} preserveAspectRatio="xMidYMid meet">
      {[["├ab∆", "q0", "قبل", 1] as const, ["├Ab∆", "q3", "بعد", 2] as const].map(([tape, q, words, head], r) => (
        <g key={q} data-tape={tape} data-state={q} data-head={head}>
          {[...tape].map((c, i) => cell(86 + i * 54, 46 + r * 104, 50, c, i === head ? "is-v4" : ""))}
          {say("row-label", 111 + head * 54, 18 + r * 104, q)}{arrow(111 + head * 54, 24 + r * 104, 111 + head * 54, 42 + r * 104)}
          {say("part-label", 342, 70 + r * 104, words)}
        </g>
      ))}
      {say("row-label", 80, 112, "(q0, a, q3, A, R)")}
    </svg>
  );
}
