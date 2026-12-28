import type { LearningVisualProps } from "../../types";
import { gate } from "../parts";

/** AUTO-A2 unit 2 (EX 8–17) — the turnstile: locked / unlocked, the inputs «بطاقة» and «دفع», and the two self-loops. Static. */
export default function Turnstile({ ariaLabel, className = "" }: LearningVisualProps) {
  return (
    <svg className={"eb-visual " + className} viewBox="0 0 380 190" role="img" aria-label={ariaLabel} preserveAspectRatio="xMidYMid meet">
      {gate(["مقفلة", "غير مقفلة"], ["بطاقة", "دفع"], ["دفع", "بطاقة"])}
    </svg>
  );
}
