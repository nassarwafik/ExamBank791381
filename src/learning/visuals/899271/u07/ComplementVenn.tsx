import type { LearningVisualProps } from "../../types";
import { circle, line, say } from "../parts";

/** EDU-04 unit 7 — the complement of L1 = {a, ab} is every other word over {a, b}: the shaded part, with ε in it. Static. */
export default function ComplementVenn({ ariaLabel, className = "" }: LearningVisualProps) {
  return (
    <svg className={"eb-visual " + className} viewBox="0 0 380 182" role="img" aria-label={ariaLabel} preserveAspectRatio="xMidYMid meet">
      {say("zone-label", 190, 18, "كل الكلمات فوق {a, b}")}
      {line("M20 28H360V178H20Z" + circle(130, 103, 54), "zone is-core")}
      {say("zone-label", 130, 72, "L1")}{say("zone-label", 290, 52, "L̄1", 15)}
      {["a", "ab"].map((w, i) => say("token", 112 + i * 36, 108, w, 17, { "data-side": "in" }))}
      {["ε", "aa", "b", "ba", "abb"].map((w, i) => say("token", 230 + i * 24, 82 + (i % 2) * 40 + i * 6, w, 17, { "data-side": "out" }))}
    </svg>
  );
}
