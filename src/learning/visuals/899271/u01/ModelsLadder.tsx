import type { LearningVisualProps } from "../../types";
import { arrow, say } from "../parts";

/**
 * AUTO-A2 «الوحدة الخامسة: الأتمتة», unit 1 (S1 5–8) — the map of the unit: three models, each adding memory to the one before
 * (finite automaton → push-down automaton → Turing machine). Static.
 */
export default function ModelsLadder({ ariaLabel, className = "" }: LearningVisualProps) {
  return (
    <svg className={"eb-visual " + className} viewBox="0 0 380 186" role="img" aria-label={ariaLabel} preserveAspectRatio="xMidYMid meet">
      {[["آلة تورنغ", "+ شريط تقرأ وتكتب عليه"], ["أوتومات مكدّس", "+ مكدّس غير محدود"], ["أوتومات منتهٍ", "ذاكرة: الحالة فقط"]].map(([name, memory], i) => (
        <g key={name} data-node="model">
          <rect className={"eb-visual-node" + (i ? "" : " is-target")} x={65 + i * 20} y={8 + i * 60} width={250 - i * 40} height="50" rx="8" />
          {say("node-label", 190, 29 + i * 60, name)}{say("meta", 190, 48 + i * 60, memory)}
        </g>
      ))}
      {arrow(340, 172, 340, 30)}{say("part-label", 340, 20, "أقوى")}
    </svg>
  );
}
