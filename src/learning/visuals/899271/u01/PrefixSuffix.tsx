import type { LearningVisualProps } from "../../types";
import { cell, line, say } from "../parts";

/** AUTO-A2 unit 1 (S1 21–23) — the word aaba: brackets under it for its prefixes (from the start) and over it for its suffixes (to the end). Static. */
export default function PrefixSuffix({ ariaLabel, className = "" }: LearningVisualProps) {
  return (
    <svg className={"eb-visual " + className} viewBox="0 0 380 188" role="img" aria-label={ariaLabel} preserveAspectRatio="xMidYMid meet">
      {say("part-label", 190, 18, "اللواحق")}{say("part-label", 190, 182, "البادئات")}
      {[..."aaba"].map((s, i) => cell(110 + i * 40, 76, 36, s))}
      {["a", "ba", "aba"].map((w, k) => [line(`M${233 - k * 40} ${66 - k * 16}H266`), say("meta", 292, 70 - k * 16, w)])}
      {["a", "aa", "aab"].map((w, k) => [line(`M110 ${122 + k * 16}H${146 + k * 40}`, "link"), say("meta", 88, 126 + k * 16, w)])}
    </svg>
  );
}
