import type { LearningVisualProps } from "../../types";

/**
 * «ما هي VLAN؟» / «فكرة VLAN» (Book 791381, PDF 125, 127) — one physical switch divided LOGICALLY: VLAN 10 = الإدارة, VLAN 20 =
 * المحاسبة; the cables do not change. Motion TEACHES the separation: VLAN 10 traffic (square) goes device → switch → device
 * inside VLAN 10, and VLAN 20 traffic (circle) stays inside VLAN 20. Reduced motion ⇒ the two groups with one marker each. No
 * inter-VLAN routing here.
 */
const GROUPS = [
  { vlan: 10, name: "الإدارة", zone: 8, x: 69, port: 160, color: "var(--eb-primary-strong)" },
  { vlan: 20, name: "المحاسبة", zone: 250, x: 311, port: 220, color: "var(--eb-success-tx)" },
];
const YS = [88, 168];
export default function VlanSegmentation({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 234"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>‏سويتش واحد مقسّم منطقيًا إلى شبكتين</text>
      <line className="eb-visual-divider" x1="190" y1="38" x2="190" y2="198" style={{ stroke: "var(--eb-muted)" }} />
      {GROUPS.map(g => (
        <g key={g.vlan} data-vlan={g.vlan}>
          <rect className="eb-visual-zone" x={g.zone} y="34" width="122" height="168" rx="12" style={{ stroke: g.color }} />
          <text className="eb-visual-zone-label" x={g.x} y="54" textAnchor="middle" style={{ fontSize: 12.5, fill: g.color }}>VLAN {g.vlan} · {g.name}</text>
          {YS.map(y => <line key={y} className="eb-visual-link is-strong" x1={g.port} y1="128" x2={g.x} y2={y} style={{ stroke: g.color }} />)}
        </g>
      ))}
      {/* traffic stays inside each VLAN, although both use the same switch */}
      {GROUPS.map(g => {
        const mark = g.vlan === 10 ? <rect x="-6" y="-6" width="12" height="12" rx="2" /> : <circle r="6.5" style={{ fill: g.color }} />;
        return (
          <g key={g.vlan} data-flow={g.vlan} className={g.vlan === 10 ? "eb-visual-packet" : undefined} transform={reducedMotion ? `translate(${g.vlan === 10 ? 133 : 247} 116)` : undefined}>
            {mark}
            {!reducedMotion && <animateMotion dur="3s" repeatCount="indefinite" keyPoints="0;0.5;1" keyTimes="0;0.5;1" calcMode="linear" path={`M ${g.x} ${YS[0]} L ${g.port} 128 L ${g.x} ${YS[1]}`} />}
          </g>
        );
      })}
      {GROUPS.map(g => YS.map(y => (
        <g key={g.vlan + "-" + y}>
          <rect className={"eb-visual-node" + (g.vlan === 10 ? " is-target" : "")} x={g.x - 34} y={y - 15} width="68" height="30" rx="5" style={{ stroke: g.color }} />
          <text className="eb-visual-node-label" x={g.x} y={y} textAnchor="middle" dominantBaseline="central">حاسوب</text>
        </g>
      )))}
      <rect className="eb-visual-switch-box" x="155" y="111" width="70" height="34" rx="6" />
      <text className="eb-visual-node-label is-inverse" x="190" y="128" textAnchor="middle" dominantBaseline="central">Switch</text>
      <text className="eb-visual-caption-svg" x="190" y="223" textAnchor="middle">‏الحركة تبقى داخل VLAN نفسها، والكابلات لم تتغيّر</text>
    </svg>
  );
}
