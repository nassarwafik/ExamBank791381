import type { LearningVisualProps } from "../../types";

/**
 * «كيف يعمل VTP؟» (Book 791381, PDF 141) — one switch is the Server, the others are Clients; a VLAN defined on the Server reaches
 * the Clients automatically over the Trunk links. Motion: the update leaves the Server on every link and each Client then shows
 * the VLAN it received; one-shot (freeze). Reduced motion ⇒ the delivered state. No VTP commands here (PDF 142).
 */
const LINKS = [
  { x: 62, d: "M 140 78 V 104 H 62 V" },
  { x: 190, d: "M 190 78 V" },
  { x: 318, d: "M 240 78 V 104 H 318 V" },
];
export default function VtpPropagation({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 232"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>‏VTP: نعرّف VLAN مرّة واحدة</text>
      <g data-role="server">
        <rect className="eb-visual-server" x="110" y="32" width="160" height="46" rx="7" />
        <text className="eb-visual-node-label is-inverse" x="190" y="46" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>Server</text>
        <text className="eb-visual-node-label is-inverse" x="190" y="65" textAnchor="middle" dominantBaseline="central">‏هنا نعرّف VLAN 10</text>
      </g>
      {LINKS.map((l, i) => (
        <g key={l.x} data-role="client" data-recv={i + 1}>
          <path d={l.d + " 144"} fill="none" style={{ stroke: "var(--eb-primary-strong)", strokeWidth: 2.5 }} />
          <path d={`M ${l.x - 6} 144 h 12 l -6 10 z`} style={{ fill: "var(--eb-primary-strong)" }} />
          <text className="eb-visual-node-label" x={l.x + 10} y="126" dominantBaseline="central" style={{ fontSize: 12 }}>Trunk</text>
          <rect className="eb-visual-switch-box" x={l.x - 54} y="156" width="108" height="50" rx="7" />
          <text className="eb-visual-node-label is-inverse" x={l.x} y="171" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>Client</text>
          <g opacity={reducedMotion ? 1 : 0}>
            <text className="eb-visual-node-label is-inverse" x={l.x} y="191" textAnchor="middle" dominantBaseline="central">VLAN 10 ✓</text>
            {!reducedMotion && <animate attributeName="opacity" begin="vtpSend.end" dur="0.5s" values="0;1" fill="freeze" />}
          </g>
          {reducedMotion ? <rect className="eb-visual-packet-static" x={l.x - 6} y="120" width="12" height="12" rx="2" /> : (
            <g className="eb-visual-packet" opacity="0">
              <rect x="-6" y="-6" width="12" height="12" rx="2" />
              <set attributeName="opacity" to="1" begin="0.4s" fill="freeze" />
              <animateMotion id={i === 0 ? "vtpSend" : undefined} begin="0.4s" dur="1.6s" fill="freeze" path={l.d + " 144"} />
            </g>
          )}
        </g>
      ))}
      <text className="eb-visual-caption-svg" x="190" y="224" textAnchor="middle">‏تصل VLAN تلقائيًا إلى كل Client</text>
    </svg>
  );
}
