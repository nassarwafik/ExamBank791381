import type { LearningVisualProps } from "../../types";

/**
 * «جدول مثال VLAN» / «توزيع الأجهزة على VLAN» (Book 791381, PDF 128–129) — the page's OWN devices and addresses:
 * Pc1-ADMIN, Pc2-ADMIN → VLAN 10 (الإدارة), 192.168.10.1 / .2; Pc1-GAZ, Pc2-GAZ → VLAN 20 (المحاسبة), 192.168.20.1 / .2, all /24.
 * The switch knows the VLAN from the PORT, so every cable ends in a named port (F0/1, F0/2 inside the page's range f0/1-10 for
 * VLAN 10; F0/11, F0/12 as an example for VLAN 20). Motion highlights device + port, one after the other.
 */
const DEVS = [
  { name: "Pc1-ADMIN", ip: "192.168.10.1", port: "F0/1", vlan: 10, y: 92 },
  { name: "Pc2-ADMIN", ip: "192.168.10.2", port: "F0/2", vlan: 10, y: 172 },
  { name: "Pc1-GAZ", ip: "192.168.20.1", port: "F0/11", vlan: 20, y: 92 },
  { name: "Pc2-GAZ", ip: "192.168.20.2", port: "F0/12", vlan: 20, y: 172 },
];
const ZONES = [
  { vlan: 10, name: "الإدارة", x: 6, color: "var(--eb-primary-strong)" },
  { vlan: 20, name: "المحاسبة", x: 248, color: "var(--eb-success-tx)" },
];
export default function VlanExampleTopology({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 246"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>‏أي جهاز في أي VLAN؟</text>
      {ZONES.map(z => (
        <g key={z.vlan} data-vlan={z.vlan}>
          <rect className="eb-visual-zone" x={z.x} y="34" width="126" height="178" rx="12" style={{ stroke: z.color }} />
          <text className="eb-visual-zone-label" x={z.x + 63} y="54" textAnchor="middle" style={{ fontSize: 12.5, fill: z.color }}>VLAN {z.vlan} · {z.name}</text>
        </g>
      ))}
      <rect className="eb-visual-switch-box" x="148" y="66" width="84" height="132" rx="8" />
      <text className="eb-visual-node-label is-inverse" x="190" y="132" textAnchor="middle" dominantBaseline="central">Switch</text>
      {DEVS.map((d, i) => {
        const left = d.vlan === 10, x = left ? 12 : 254, port = left ? 152 : 191, color = ZONES[left ? 0 : 1].color;
        return (
          <g key={d.name} data-dev={d.name}>
            <line className="eb-visual-link is-strong" x1={left ? 126 : 254} y1={d.y} x2={left ? 152 : 228} y2={d.y} style={{ stroke: color }} />
            <rect className={"eb-visual-node" + (left ? " is-target" : "")} x={x} y={d.y - 22} width="114" height="44" rx="6" style={{ stroke: color }} />
            <text className="eb-visual-node-label" x={x + 57} y={d.y - 8} textAnchor="middle" dominantBaseline="central">{d.name}</text>
            <text className="eb-visual-token" x={x + 57} y={d.y + 10} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12.5 }}>{d.ip}</text>
            <rect className="eb-visual-node" x={port} y={d.y - 11} width="37" height="22" rx="4" />
            <text className="eb-visual-node-label" x={port + 18.5} y={d.y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 11.5 }}>{d.port}</text>
            {!reducedMotion && (
              <rect x={left ? 8 : 187} y={d.y - 26} width="185" height="52" rx="8" fill="none" stroke="var(--eb-warn)" strokeWidth="3" opacity="0">
                <animate id={`vlanAssoc${i}`} attributeName="opacity" begin={i === 0 ? "0s;vlanAssoc3.end" : `vlanAssoc${i - 1}.end`} dur="1.2s" values="0;1;1;0" keyTimes="0;0.2;0.8;1" />
              </rect>
            )}
          </g>
        );
      })}
      <text className="eb-visual-caption-svg" x="190" y="234" textAnchor="middle">‏السويتش يعرف VLAN من المنفذ، لا من اسم الجهاز</text>
    </svg>
  );
}
