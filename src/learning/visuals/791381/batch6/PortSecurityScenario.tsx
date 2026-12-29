import type { LearningVisualProps } from "../../types";

/**
 * «سيناريو Port Security» (Book 791381, PDF 181) — the switch port keeps the allowed MAC: PC0 and PC1 work, a stranger is refused
 * AT the port (its line stops at a ✕ before the switch). Static diagram; outcome said by word and sign, not colour alone. No MAC
 * value, learning mode or device count here (PDF 182–184).
 */
const OK = "var(--eb-success-tx)", NO = "var(--eb-danger-tx)";
export default function PortSecurityScenario({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 216"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>‏المسموح يعمل، والغريب يُرفض</text>
      {["PC0", "PC1"].map((id, i) => {
        const y = 56 + i * 50;
        return (
          <g key={id} data-allow="1">
            <path d={`M 164 ${y} H 254 m 0 -5 v 10 l 9 -5 z`} style={{ fill: OK, stroke: OK, strokeWidth: 2.5 }} />
            <rect className="eb-visual-node" x="78" y={y - 16} width="86" height="32" rx="5" style={{ stroke: OK, strokeWidth: 2 }} />
            <text className="eb-visual-node-label" x="121" y={y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>{id}</text>
            <text className="eb-visual-node-label" x="40" y={y} textAnchor="middle" dominantBaseline="central" style={{ fill: OK }}>✓ يعمل</text>
          </g>
        );
      })}
      <g data-deny="1">
        <line className="eb-visual-link" x1="164" y1="156" x2="236" y2="156" strokeDasharray="5 4" style={{ stroke: NO, strokeWidth: 2.5 }} />
        <path d="M 239 149 l 14 14 m 0 -14 l -14 14" style={{ stroke: NO, strokeWidth: 3.5 }} />
        <rect className="eb-visual-node" x="78" y="140" width="86" height="32" rx="5" strokeDasharray="5 3" style={{ stroke: NO, strokeWidth: 2 }} />
        <text className="eb-visual-node-label" x="121" y="156" textAnchor="middle" dominantBaseline="central">جهاز غريب</text>
        <text className="eb-visual-node-label" x="40" y="156" textAnchor="middle" dominantBaseline="central" style={{ fill: NO }}>✕ يُرفض</text>
      </g>
      <rect className="eb-visual-switch-box" x="264" y="36" width="102" height="140" rx="8" />
      <text className="eb-visual-node-label is-inverse" x="315" y="106" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>Switch</text>
      <text className="eb-visual-caption-svg" x="190" y="202" textAnchor="middle">‏المنفذ يحفظ عنوان MAC المسموح، ولا يقبل غيره</text>
    </svg>
  );
}
