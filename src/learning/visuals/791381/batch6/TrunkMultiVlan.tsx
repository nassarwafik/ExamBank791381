import type { LearningVisualProps } from "../../types";

/**
 * «ما هو Trunk؟» (Book 791381, PDF 147) — ONE cable between Switch 1 and Switch 2 carries VLAN 10, 20 and 30; every frame keeps its
 * Tag. Below, the page's contrast: without a Trunk, a separate cable per VLAN. Motion: the three frames travel Switch 1 →
 * Switch 2 on the same cable and come to rest one behind the other, so all three Tags stay readable; one-shot (freeze). Reduced
 * motion ⇒ the same final frame. No Dot1Q term (PDF 152).
 */
const VLANS = [10, 20, 30];
const START_X = 106, LANE_Y = 74;
const parkedX = (i: number) => 118 + i * 72;
const SW = (y: number, h: number) => [1, 2].map(n => (
  <g key={n}>
    <rect className="eb-visual-switch-box" x={n === 1 ? 6 : 302} y={y} width="72" height={h} rx="6" />
    <text className="eb-visual-node-label is-inverse" x={n === 1 ? 42 : 338} y={y + h / 2} textAnchor="middle" dominantBaseline="central">Switch {n}</text>
  </g>
));
export default function TrunkMultiVlan({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 230"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>‏Trunk: كابل واحد يحمل عدة VLAN</text>
      <g data-trunk="1">
        <line className="eb-visual-link is-strong" x1="78" y1={LANE_Y} x2="302" y2={LANE_Y} style={{ strokeWidth: 5 }} />
        <text className="eb-visual-zone-label" x="190" y="48" textAnchor="middle" style={{ fontSize: 13 }}>Trunk</text>
      </g>
      {/* the leading frame (VLAN 30) leaves first; each rests at its own place on the cable */}
      {VLANS.map((v, i) => (
        <g key={v} data-tagvlan={v} className="eb-visual-packet" transform={`translate(${reducedMotion ? parkedX(i) : START_X} ${LANE_Y})`}>
          <rect x="-28" y="-14" width="56" height="28" rx="5" style={{ stroke: "var(--eb-surface)", strokeWidth: 1.5 }} />
          <text className="eb-visual-node-label is-inverse" x="0" y="0" textAnchor="middle" dominantBaseline="central">Tag {v}</text>
          {!reducedMotion && (
            <animateTransform attributeName="transform" type="translate" begin={`${0.3 + (2 - i) * 0.7}s`} dur={`${0.5 + i * 0.6}s`}
              fill="freeze" from={`${START_X} ${LANE_Y}`} to={`${parkedX(i)} ${LANE_Y}`} />
          )}
        </g>
      ))}
      {SW(LANE_Y - 18, 36)}
      <text className="eb-visual-caption-svg" x="190" y="112" textAnchor="middle">VLAN 10 · VLAN 20 · VLAN 30</text>

      <line className="eb-visual-divider" x1="8" y1="126" x2="372" y2="126" />
      <text className="eb-visual-node-label" x="190" y="146" textAnchor="middle">‏بدون Trunk: كابل منفصل لكل VLAN</text>
      {VLANS.map((v, i) => (
        <g key={v}>
          <line className="eb-visual-link is-strong" x1="78" y1={168 + i * 22} x2="302" y2={168 + i * 22} />
          <rect x="156" y={159 + i * 22} width="68" height="18" rx="4" style={{ fill: "var(--eb-surface-2)" }} />
          <text className="eb-visual-node-label" x="190" y={168 + i * 22} textAnchor="middle" dominantBaseline="central">VLAN {v}</text>
        </g>
      ))}
      {SW(156, 68)}
    </svg>
  );
}
