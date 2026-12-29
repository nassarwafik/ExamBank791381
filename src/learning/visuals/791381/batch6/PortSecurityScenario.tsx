import type { LearningVisualProps } from "../../types";
import { Base, Cell, Frame, Line, Mid, Title } from "../../kit";

/**
 * «سيناريو Port Security» (Book 791381, PDF 181) — the switch port keeps the allowed MAC: PC0 and PC1 work, a stranger is refused
 * AT the port (its line stops at a ✕ before the switch). Static diagram; outcome said by word and sign, not colour alone. No MAC
 * value, learning mode or device count here (PDF 182–184).
 */
const OK = "var(--eb-success-tx)", NO = "var(--eb-danger-tx)";
export default function PortSecurityScenario(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 216">
      <Title>‏المسموح يعمل، والغريب يُرفض</Title>
      {["PC0", "PC1"].map((id, i) => {
        const y = 56 + i * 50;
        return (
          <g key={id} data-allow="1">
            <path d={`M 164 ${y} H 254 m 0 -5 v 10 l 9 -5 z`} style={{ fill: OK, stroke: OK, strokeWidth: 2.5 }} />
            <Cell c="node" x={78} y={y - 16} w={86} h={32} r={5} style={{ stroke: OK, strokeWidth: 2 }} s={14}>{id}</Cell>
            <Mid x={40} y={y} style={{ fill: OK }}>✓ يعمل</Mid>
          </g>
        );
      })}
      <g data-deny="1">
        <Line c="link" x1={164} y1={156} x2={236} y2={156} strokeDasharray="5 4" style={{ stroke: NO, strokeWidth: 2.5 }} />
        <path d="M 239 149 l 14 14 m 0 -14 l -14 14" style={{ stroke: NO, strokeWidth: 3.5 }} />
        <Cell c="node" x={78} y={140} w={86} h={32} r={5} strokeDasharray="5 3" style={{ stroke: NO, strokeWidth: 2 }}>جهاز غريب</Cell>
        <Mid x={40} y={156} style={{ fill: NO }}>✕ يُرفض</Mid>
      </g>
      <Cell c="switch-box" x={264} y={36} w={102} h={140} t="node-label is-inverse" s={14}>Switch</Cell>
      <Base c="caption-svg" x={190} y={202}>‏المنفذ يحفظ عنوان MAC المسموح، ولا يقبل غيره</Base>
    </Frame>
  );
}
