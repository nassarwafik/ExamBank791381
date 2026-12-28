import type { LearningVisualProps } from "../../types";
import { gate } from "../parts";

/** AUTO-A2 unit 2 (EX 4–7, S1 45–48) — the electric parking gate: two states, one input (a press of the remote's button). Static. */
export default function ParkingGate({ ariaLabel, className = "" }: LearningVisualProps) {
  return (
    <svg className={"eb-visual " + className} viewBox="0 0 380 190" role="img" aria-label={ariaLabel} preserveAspectRatio="xMidYMid meet">
      {gate(["مغلقة", "مفتوحة"], ["ضغطة زر", "ضغطة زر"])}
    </svg>
  );
}
