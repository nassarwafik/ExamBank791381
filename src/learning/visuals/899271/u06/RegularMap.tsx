import type { LearningVisualProps } from "../../types";
import { frame, say } from "../parts";

/** EDU-04 unit 6 — finite languages are inside the regular ones; some infinite languages are regular and some are not. Static. */
export default function RegularMap({ ariaLabel, className = "" }: LearningVisualProps) {
  return (
    <svg className={"eb-visual " + className} viewBox="0 0 380 232" role="img" aria-label={ariaLabel} preserveAspectRatio="xMidYMid meet">
      {frame(12, 8, 356, 216, "كل اللغات")}{frame(28, 78, 324, 134, "اللغات المنتظمة", "is-inner")}{frame(216, 112, 122, 86, "اللغات المنتهية", "is-core")}
      {say("token", 116, 60, "aᵏ", 17)}{say("meta", 240, 58, "k مربّع عدد")}
      {say("token", 118, 150, "aⁿbᵐ", 17)}{say("meta", 118, 172, "n + m زوجي")}
      {say("token", 277, 164, "{ab, aab}", 15)}{say("meta", 277, 186, "كلمتان فقط")}
    </svg>
  );
}
