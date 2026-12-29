import type { LearningVisualProps } from "../../types";

/**
 * «مراحل عمل DHCP» (Book 791381, PDF 170; PDF 259) — the DORA exchange: Discover and Request go from the device to the server,
 * Offer and ACK come back; every lane has an arrowhead in the direction of its message, so the still frame is complete. Motion:
 * one message per stage, each only after the previous one, one-shot (freeze). No addresses or commands (PDF 171+).
 */
const A = 54, B = 326;
// [stage, y, device → server?, what happens]
const STAGES: [string, number, boolean, string][] = [
  ["Discover", 90, true, "الجهاز يبحث عن خادم"],
  ["Offer", 136, false, "الخادم يعرض عنوانًا"],
  ["Request", 182, true, "الجهاز يطلب العنوان المعروض"],
  ["ACK", 228, false, "الخادم يؤكّد"],
];
const OUT = "var(--eb-primary-strong)", BACK = "var(--eb-success-tx)";
export default function DhcpDora({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 252"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>DORA: Discover · Offer · Request · ACK</text>
      <line className="eb-visual-divider" x1={A} y1="62" x2={A} y2="244" />
      <line className="eb-visual-divider" x1={B} y1="62" x2={B} y2="244" />
      <rect className="eb-visual-node is-target" x="8" y="32" width="92" height="30" rx="6" />
      <text className="eb-visual-node-label" x={A} y="47" textAnchor="middle" dominantBaseline="central">الجهاز</text>
      <rect className="eb-visual-server" x="280" y="32" width="92" height="30" rx="6" />
      <text className="eb-visual-node-label is-inverse" x={B} y="47" textAnchor="middle" dominantBaseline="central">خادم DHCP</text>
      {STAGES.map(([key, y, out, what], i) => (
        <g key={key} data-step={key}>
          <text className="eb-visual-node-label" x="190" y={y - 8} textAnchor="middle">{i + 1}. {key}</text>
          <line x1={out ? A : B} y1={y} x2={out ? B - 12 : A + 12} y2={y} strokeDasharray={out ? undefined : "7 4"} style={{ stroke: out ? OUT : BACK, strokeWidth: 2 }} />
          <path d={out ? `M ${B - 12} ${y - 6} v 12 l 11 -6 z` : `M ${A + 12} ${y - 6} v 12 l -11 -6 z`} style={{ fill: out ? OUT : BACK }} />
          <text className="eb-visual-caption-svg" x="190" y={y + 15} textAnchor="middle">{what}</text>
          {!reducedMotion && (
            <g className="eb-visual-packet" opacity="0">
              <rect x="-6" y="-6" width="12" height="12" rx="2" style={{ fill: out ? OUT : BACK }} />
              <set attributeName="opacity" to="1" begin={i === 0 ? "0.3s" : `dora${i - 1}.end`} fill="freeze" />
              <animateMotion id={`dora${i}`} begin={i === 0 ? "0.3s" : `dora${i - 1}.end`} dur="1.1s" fill="freeze"
                path={out ? `M ${A + 8} ${y} L ${B - 8} ${y}` : `M ${B - 8} ${y} L ${A + 8} ${y}`} />
            </g>
          )}
        </g>
      ))}
    </svg>
  );
}
