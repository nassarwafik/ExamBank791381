import type { LearningVisualProps } from "../../types";

/**
 * «مصطلحات مهمة في VLAN» (Book 791381, PDF 126) — an ACCESS port belongs to ONE VLAN and serves an end device; a TRUNK carries
 * MORE THAN ONE VLAN over a single cable between switches. Each switch has a VLAN 10 and a VLAN 20 device, so VLAN 10 traffic
 * (square) reaches only VLAN 10 and VLAN 20 traffic (circle) only VLAN 20, both over the same trunk. Reduced motion ⇒ the
 * labelled map with both markers on the trunk.
 */
const Y = 78, PC = 166;
const VLANS = [
  { id: 10, xs: [52, 232], stroke: "var(--eb-primary)", path: `M 52 ${PC - 14} L 96 ${Y} L 284 ${Y} L 232 ${PC - 18}` },
  { id: 20, xs: [148, 328], stroke: "var(--eb-success-tx)", path: `M 328 ${PC - 14} L 284 ${Y} L 96 ${Y} L 148 ${PC - 18}` },
];
export default function VlanAccessTrunkTerms({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 242"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>‏Access مقابل Trunk</text>
      <text className="eb-visual-node-label" x="190" y="46" textAnchor="middle">‏Trunk: كابل واحد</text>
      <text className="eb-visual-node-label" x="190" y="64" textAnchor="middle" style={{ fontSize: 12 }}>VLAN 10 + VLAN 20</text>
      <line data-trunk="1" className="eb-visual-link is-strong" x1="124" y1={Y} x2="256" y2={Y} style={{ strokeWidth: 5 }} />
      {/* access links — each one carries a single VLAN */}
      {VLANS.map(v => (
        <g key={v.id} data-access={v.id}>
          {v.xs.map((x, i) => <line key={x} className="eb-visual-link is-strong" x1={i ? 284 : 96} y1={Y} x2={x} y2={PC} strokeDasharray={v.id === 20 ? "6 3" : undefined} style={{ stroke: v.stroke }} />)}
          {v.xs.map(x => (
            <g key={x}>
              <rect className={"eb-visual-node" + (v.id === 10 ? " is-target" : "")} x={x - 37} y={PC - 14} width="74" height="28" rx="5" style={{ stroke: v.stroke }} />
              <text className="eb-visual-node-label" x={x} y={PC} textAnchor="middle" dominantBaseline="central">VLAN {v.id}</text>
            </g>
          ))}
        </g>
      ))}
      {VLANS.map(v => (
        <g key={v.id} data-trunkpkt="1" className={v.id === 10 ? "eb-visual-packet" : undefined} transform={reducedMotion ? `translate(${v.id === 10 ? 172 : 208} ${Y})` : undefined}>
          {v.id === 10 ? <rect x="-6" y="-6" width="12" height="12" rx="2" /> : <circle r="6.5" style={{ fill: v.stroke }} />}
          {!reducedMotion && <animateMotion dur="4s" repeatCount="indefinite" path={v.path} />}
        </g>
      ))}
      {["SW1", "SW2"].map((l, i) => (
        <g key={l}>
          <rect className="eb-visual-switch-box" x={68 + i * 188} y={Y - 16} width="56" height="32" rx="6" />
          <text className="eb-visual-node-label is-inverse" x={96 + i * 188} y={Y} textAnchor="middle" dominantBaseline="central">{l}</text>
        </g>
      ))}
      <text className="eb-visual-node-label" x="190" y="202" textAnchor="middle">‏كل وصلة إلى جهاز هي Access: لها VLAN واحدة</text>
      <text className="eb-visual-caption-svg" x="190" y="228" textAnchor="middle">‏Access = جهاز في VLAN واحدة · Trunk = عدة VLAN بين السويتشات</text>
    </svg>
  );
}
