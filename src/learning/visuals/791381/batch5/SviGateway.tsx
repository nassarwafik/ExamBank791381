import type { LearningVisualProps } from "../../types";

/**
 * «فكرة SVI و Gateway» (Book 791381, PDF 134) — the Default Gateway (the page's example value 192.168.1.254) is the door a
 * VLAN's devices leave through to reach OTHER networks; the VLAN drawn is therefore the matching network 192.168.1.0/24. Motion:
 * a device's packet passes through the gateway and only then reaches the other networks. Reduced motion ⇒ the labelled exit
 * path. The SVI commands themselves belong to PDF 133.
 */
const DEVS = [88, 138];
export default function SviGateway({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 212"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>‏Gateway: باب الخروج إلى الشبكات الأخرى</text>
      <g data-vlan="10">
        <rect className="eb-visual-zone" x="10" y="34" width="116" height="140" rx="12" />
        <text className="eb-visual-zone-label" x="68" y="50" textAnchor="middle" style={{ fontSize: 13 }}>VLAN</text>
        <text className="eb-visual-token" x="68" y="66" textAnchor="middle" style={{ fontSize: 11.5 }}>192.168.1.0/24</text>
      </g>
      {DEVS.map(y => <line key={y} className="eb-visual-link is-strong" x1="98" y1={y} x2="200" y2="113" />)}
      <path d="M 280 113 H 306 m 0 -6 v 12 l 10 -6 z" style={{ fill: "var(--eb-primary)", stroke: "var(--eb-primary)", strokeWidth: 2.5 }} />
      {/* the packet passes UNDER the gateway box — through the door — and out to the other networks */}
      {reducedMotion ? <rect className="eb-visual-packet-static" x="287" y="108" width="10" height="10" rx="2" /> : (
        <g className="eb-visual-packet"><rect x="-6" y="-6" width="12" height="12" rx="2" />
          <animateMotion dur="3s" repeatCount="indefinite" keyPoints="0;0.5;1" keyTimes="0;0.5;1" calcMode="linear" path={`M 98 ${DEVS[0]} L 200 113 L 312 113`} /></g>
      )}
      {DEVS.map(y => (
        <g key={y}>
          <rect className="eb-visual-node is-target" x="38" y={y - 14} width="60" height="28" rx="5" />
          <text className="eb-visual-node-label" x="68" y={y} textAnchor="middle" dominantBaseline="central">جهاز</text>
        </g>
      ))}
      <g data-gateway="1">
        <rect className="eb-visual-router" x="156" y="86" width="124" height="54" rx="8" />
        <text className="eb-visual-node-label is-inverse" x="218" y="103" textAnchor="middle" dominantBaseline="central">Default Gateway</text>
        <text className="eb-visual-token is-inverse" x="218" y="124" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 13 }}>192.168.1.254</text>
      </g>
      <path className="eb-visual-cloud" transform="translate(350 116) scale(1.15)" d="M-16 6 a10 10 0 0 1 2 -19 a12 12 0 0 1 22 -2 a9 9 0 0 1 4 21 z" />
      <text className="eb-visual-node-label" x="368" y="146" textAnchor="end" style={{ fontSize: 12 }}>الشبكات الأخرى</text>
      <text className="eb-visual-caption-svg" x="190" y="200" textAnchor="middle">‏بدون Gateway تتواصل أجهزة VLAN داخليًا فقط</text>
    </svg>
  );
}
