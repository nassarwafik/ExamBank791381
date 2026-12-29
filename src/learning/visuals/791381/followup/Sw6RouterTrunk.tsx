import type { LearningVisualProps } from "../../types";

/**
 * «Trunk على Sw6 مع الراوتر» (Book 791381, PDF 150) — Sw6 goes UP to the router through G0/0, a TRUNK because several
 * VLANs must reach the router, and DOWN to other switches through F0/22, F0/23 and F0/24. Static. Scope of THIS page:
 * the topology and the trunk idea only — no sub-interfaces, addresses or Dot1Q commands (PDF 151–154).
 */
const DOWNLINKS: [string, number][] = [["F0/22", 60], ["F0/23", 180], ["F0/24", 300]];
export default function Sw6RouterTrunk({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 232"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <g data-node="router">
        <rect className="eb-visual-router" x="122" y="4" width="116" height="36" rx="7" />
        <text className="eb-visual-node-label is-inverse" x="180" y="22" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>الراوتر</text>
      </g>
      <g data-link="trunk">
        <line className="eb-visual-link is-strong" x1="180" y1="40" x2="180" y2="96" style={{ strokeWidth: 5 }} />
        <text className="eb-visual-token" x="192" y="60" dominantBaseline="central" style={{ fontSize: 14 }}>TRUNK</text>
        <text className="eb-visual-caption-svg" x="192" y="78" dominantBaseline="central">‏تمرّ عبره عدة VLAN</text>
        <text className="eb-visual-token" x="168" y="82" textAnchor="end" dominantBaseline="central" style={{ fontSize: 14 }}>G0/0</text>
      </g>
      <g data-node="sw6">
        <rect className="eb-visual-switch-box" x="122" y="96" width="116" height="36" rx="7" />
        <text className="eb-visual-node-label is-inverse" x="180" y="114" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>Sw6</text>
      </g>
      {DOWNLINKS.map(([port, x], i) => (
        <g key={port} data-downlink={port}>
          <line className="eb-visual-link is-strong" x1={150 + i * 30} y1="132" x2={x} y2="194" />
          <rect className="eb-visual-seg" x={[78, 156, 234][i]} y="152" width="48" height="22" rx="5" />
          <text className="eb-visual-token" x={[102, 180, 258][i]} y="163" textAnchor="middle" dominantBaseline="central">{port}</text>
          <rect className="eb-visual-switch-box" x={x - 54} y="194" width="108" height="34" rx="7" />
          <text className="eb-visual-node-label is-inverse" x={x} y="211" textAnchor="middle" dominantBaseline="central">سويتش آخر</text>
        </g>
      ))}
    </svg>
  );
}
