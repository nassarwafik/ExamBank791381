import type { LearningVisualProps } from "../../types";
import { frame, say } from "../parts";

/** EDU-04 unit 10 — the three models: each family contains the one before it, and one language that the smaller model cannot accept. Static. */
export default function LanguageFamilies({ ariaLabel, className = "" }: LearningVisualProps) {
  return (
    <svg className={"eb-visual " + className} viewBox="0 0 380 244" role="img" aria-label={ariaLabel} preserveAspectRatio="xMidYMid meet">
      {[[12, 8, "ما تقبله آلة تورنغ", "aⁿbⁿcⁿ", "حالات وشريط"] as const, [34, 78, "اللغات الخالية من السياق", "aⁿbⁿ", "حالات ومكدّس"] as const, [58, 148, "اللغات المنتظمة", "aⁿbᵐ", "حالات فقط"] as const].map(([x, y, name, word, memory]) => [
        frame(x, y, 380 - 2 * x, 236 - y - x / 2, name, x === 58 ? "is-core" : ""), say("token", 118, y + 48, word, 16), say("meta", 254, y + 47, memory),
      ])}
    </svg>
  );
}
