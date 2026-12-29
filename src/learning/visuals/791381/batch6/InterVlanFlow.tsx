import type { LearningVisualProps } from "../../types";

/**
 * «خلاصة الوحدة — رحلة الحزمة» (Book 791381, PDF 156) — one packet's Inter-VLAN journey: from VLAN 10 through the switch, up the
 * Trunk with a Tag to g0/0.10, routed inside the router to g0/0.20, back down the same Trunk and out to VLAN 20. The arrows and
 * the numbers 1–4 carry the order without motion. Motion: the first leg, then the second, one-shot (freeze at VLAN 20).
 */
const STEPS = [{ x: 64, y: 166 }, { x: 96, y: 74 }, { x: 284, y: 74 }, { x: 316, y: 166 }];
export default function InterVlanFlow({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 252"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>‏رحلة الحزمة من VLAN 10 إلى VLAN 20</text>
      <line className="eb-visual-link is-strong" x1="190" y1="86" x2="190" y2="126" style={{ strokeWidth: 6 }} />
      <text className="eb-visual-node-label" x="178" y="107" textAnchor="end" dominantBaseline="central">Tag 10 ↑</text>
      <text className="eb-visual-node-label" x="202" y="107" dominantBaseline="central">↓ Tag 20</text>
      <text className="eb-visual-zone-label" x="318" y="107" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 13 }}>‏Trunk واحد</text>
      <path d="M 64 200 V 140 H 134" fill="none" style={{ stroke: "var(--eb-primary-strong)", strokeWidth: 2.5 }} />
      <path d="M 236 140 H 316 V 188" fill="none" style={{ stroke: "var(--eb-primary-strong)", strokeWidth: 2.5 }} />
      <path d="M 134 134 v 12 l 10 -6 z M 310 188 h 12 l -6 10 z" style={{ fill: "var(--eb-primary-strong)" }} />
      {!reducedMotion ? (
        <g className="eb-visual-packet" opacity="0">
          <rect x="-7" y="-7" width="14" height="14" rx="3" style={{ fill: "var(--eb-warn)", stroke: "var(--eb-surface)", strokeWidth: 1.5 }} />
          <set attributeName="opacity" to="1" begin="0.4s" fill="freeze" />
          <animateMotion id="ivrUp" begin="0.4s" dur="2.2s" fill="freeze" path="M 64 194 V 140 H 190 V 74 H 150" />
          <animateMotion id="ivrDown" begin="ivrUp.end" dur="2.2s" fill="freeze" path="M 150 74 H 190 H 230 H 190 V 140 H 316 V 190" />
        </g>
      ) : <rect className="eb-visual-packet-static" x="183" y="99" width="14" height="14" rx="3" style={{ fill: "var(--eb-warn)", stroke: "var(--eb-surface)", strokeWidth: 1.5 }} />}
      <rect className="eb-visual-router" x="110" y="32" width="160" height="28" rx="7" />
      <text className="eb-visual-node-label is-inverse" x="190" y="46" textAnchor="middle" dominantBaseline="central">Router</text>
      {["g0/0.10", "g0/0.20"].map((s, i) => (
        <g key={s}>
          <rect className="eb-visual-node is-target" x={112 + i * 80} y="62" width="76" height="24" rx="5" />
          <text className="eb-visual-token" data-subif={s} x={150 + i * 80} y="74" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12.5 }}>{s}</text>
        </g>
      ))}
      <rect className="eb-visual-switch-box" x="146" y="126" width="88" height="28" rx="6" />
      <text className="eb-visual-node-label is-inverse" x="190" y="140" textAnchor="middle" dominantBaseline="central">Switch</text>
      {[10, 20].map((v, i) => (
        <g key={v} data-vlan={v}>
          <rect className="eb-visual-node is-target" x={16 + i * 252} y="200" width="96" height="44" rx="6" />
          <text className="eb-visual-node-label" x={64 + i * 252} y="214" textAnchor="middle" dominantBaseline="central">VLAN {v}</text>
          <text className="eb-visual-caption-svg" x={64 + i * 252} y="232" textAnchor="middle" dominantBaseline="central">{i ? "حاسوب الوجهة" : "حاسوب المصدر"}</text>
        </g>
      ))}
      {STEPS.map((s, i) => (
        <g key={i}>
          <circle className="eb-visual-hub" cx={s.x} cy={s.y} r="11" />
          <text className="eb-visual-node-label is-inverse" x={s.x} y={s.y} textAnchor="middle" dominantBaseline="central">{i + 1}</text>
        </g>
      ))}
      <text className="eb-visual-caption-svg" x="190" y="186" textAnchor="middle">الراوتر يوجّه بين</text>
      <text className="eb-visual-caption-svg" x="190" y="204" textAnchor="middle">الشبكتين</text>
    </svg>
  );
}
