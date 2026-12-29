import type { LearningVisualProps } from "../../types";

/**
 * «مثال OSPF» (Book 791381, PDF 215) — the page's topology table drawn: R1 and R2 joined by 10.0.0.0/30 (two valid addresses, one
 * per router: 10.0.0.1 and 10.0.0.2), the LAN 192.168.1.0/24 behind R1 and 192.168.2.0/24 behind R2, all in area 0. Static
 * diagram. The wildcard masks are a two-line legend; no `router ospf` / `network` command lines (PDF 216–217).
 */
const R = [
  { id: "R1", x: 82, lan: "192.168.1.0/24", ip: "10.0.0.1", at: 152 },
  { id: "R2", x: 298, lan: "192.168.2.0/24", ip: "10.0.0.2", at: 228 },
];
export default function OspfTopology({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 246"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>‏مثال OSPF: راوتران وثلاث شبكات</text>
      <rect className="eb-visual-zone" x="8" y="32" width="364" height="152" rx="14" />
      <text className="eb-visual-zone-label" x="190" y="50" textAnchor="middle" style={{ fontSize: 13 }}>area 0</text>
      <line className="eb-visual-link is-strong" x1="112" y1="88" x2="268" y2="88" style={{ strokeWidth: 3 }} />
      <text className="eb-visual-token" x="190" y="78" textAnchor="middle" style={{ fontSize: 13 }}>10.0.0.0/30</text>
      {R.map(r => (
        <g key={r.id} data-router={r.id}>
          <line className="eb-visual-link is-strong" x1={r.x} y1="104" x2={r.x} y2="130" />
          <rect className="eb-visual-router" x={r.x - 32} y="72" width="64" height="32" rx="7" />
          <text className="eb-visual-node-label is-inverse" x={r.x} y="88" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>{r.id}</text>
          <text className="eb-visual-token" x={r.at} y="106" textAnchor="middle">{r.ip}</text>
          <rect className="eb-visual-node is-target" x={r.x - 64} y="130" width="128" height="44" rx="8" />
          <text className="eb-visual-node-label" x={r.x} y="144" textAnchor="middle" dominantBaseline="central">‏شبكة LAN</text>
          <text className="eb-visual-token" x={r.x} y="162" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 13 }}>{r.lan}</text>
        </g>
      ))}
      <text className="eb-visual-caption-svg" x="190" y="206" textAnchor="middle">‏مقلوب القناع (wildcard)</text>
      <text className="eb-visual-token" x="100" y="230" textAnchor="middle" style={{ fontSize: 13 }}>/24 = 0.0.0.255</text>
      <text className="eb-visual-token" x="280" y="230" textAnchor="middle" style={{ fontSize: 13 }}>/30 = 0.0.0.3</text>
    </svg>
  );
}
