import type { LearningVisualProps } from "../../types";

/**
 * «قناع الشبكة Subnet Mask» (Book 791381, PDF 37) — the mask tells which octets are the NETWORK part (255) and which
 * are the HOST part (0). Faithful example IP 192.168.1.100 with mask 255.255.255.0 → network 192.168.1, host 100.
 * Two named rows as in the page's table, and a bracket that names each part. Motion: the network octets light up in turn.
 * Reduced motion ⇒ static highlight.
 */
const IP = [192, 168, 1, 100];
const MASK = [255, 255, 255, 0];
const X0 = 58, CW = 72, GAP = 8;

export default function SubnetMask({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  const netEnd = X0 + 3 * CW + 2 * GAP, hostX = X0 + 3 * (CW + GAP);
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 156"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-row-label" x="6" y="68" textAnchor="start" dominantBaseline="central" style={{ fontSize: 16 }}>IP</text>
      <text className="eb-visual-row-label" x="6" y="120" textAnchor="start" dominantBaseline="central" style={{ fontSize: 16 }}>Mask</text>
      {/* the two parts, bracketed */}
      <path className="eb-visual-link is-strong" fill="none" d={`M ${X0} 40 v -8 H ${netEnd} v 8`} />
      <path className="eb-visual-link" fill="none" d={`M ${hostX} 40 v -8 h ${CW} v 8`} style={{ stroke: "var(--eb-success)", strokeWidth: 2.5 }} />
      <text className="eb-visual-node-label" x={(X0 + netEnd) / 2} y="21" textAnchor="middle" style={{ fontSize: 15 }}>جزء الشبكة</text>
      <text className="eb-visual-node-label" x={hostX + CW / 2} y="21" textAnchor="middle" style={{ fontSize: 15 }}>جزء الجهاز</text>
      {IP.map((v, i) => {
        const x = X0 + i * (CW + GAP), network = MASK[i] === 255;
        const anim = network && !reducedMotion ? " eb-visual-glow-anim" : "";
        return (
          <g key={i}>
            <rect className={"eb-visual-octet" + (network ? " is-network" : " is-host") + anim} x={x} y="46" width={CW} height="44" rx="6"
              style={anim ? { animationDelay: `${i * 0.3}s` } : undefined} />
            <text className="eb-visual-token is-octet" x={x + CW / 2} y="68" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 18 }}>{v}</text>
            <rect className={"eb-visual-octet" + (network ? " is-network" : " is-host")} x={x} y="98" width={CW} height="44" rx="6" strokeDasharray="5 4" />
            <text className="eb-visual-mask-cell" x={x + CW / 2} y="120" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 18 }}>{MASK[i]}</text>
          </g>
        );
      })}
    </svg>
  );
}
