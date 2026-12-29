import type { LearningVisualProps } from "../../types";

/**
 * «Router on a Stick — VLAN 10 / 20» (Book 791381, PDF 154) — THIS page's config as a topology: the router's one
 * physical port g0/0 is split into g0/0.10 (complete: encapsulation dot1Q 10, gateway 192.168.10.254) and g0/0.20
 * (only OPENED — the page ends there, so its frame is dashed); one Trunk cable carries both VLANs to the switch,
 * which serves the two groups. Static. Never shows the values of PDF 155 (VLAN 30 / 40) nor a dot1Q or an address for
 * VLAN 20.
 */
const sub = (x: number, name: string, lines: string[], ip?: string) => (
  <g data-subif={name}>
    <rect className={"eb-visual-seg " + (x < 100 ? "is-v4" : "is-v6")} x={x} y="34" width="162" height="80" rx="7" strokeDasharray={ip ? undefined : "5 4"} />
    <text className="eb-visual-token" x={x + 81} y="48" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 13 }}>{name}</text>
    <text className="eb-visual-node-label" x={x + 81} y="66" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12 }}>{lines[0]}</text>
    <text className="eb-visual-node-label" x={x + 81} y="84" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12, fontWeight: 400 }}>{lines[1]}</text>
    {ip && <text className="eb-visual-token" x={x + 81} y="102" textAnchor="middle" dominantBaseline="central">{ip}</text>}
  </g>
);
const group = (x: number, vlan: number) => (
  <g data-vlangroup={vlan}>
    <line className="eb-visual-link is-strong" x1={x < 180 ? 154 : 206} y1="222" x2={x} y2="248" />
    <rect className={"eb-visual-seg " + (x < 180 ? "is-v4" : "is-v6")} x={x - 66} y="248" width="132" height="32" rx="6" />
    <text className="eb-visual-node-label" x={x} y="264" textAnchor="middle" dominantBaseline="central">{`‏أجهزة VLAN ${vlan}`}</text>
  </g>
);
export default function SubinterfacesVlan1020({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 284"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {/* the router and, inside it, the sub-interfaces of its one physical port g0/0 */}
      <g data-node="router">
        <rect className="eb-visual-node is-target" x="4" y="4" width="352" height="126" rx="9" />
        <text className="eb-visual-node-label" x="180" y="19" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>الراوتر</text>
      </g>
      {sub(12, "g0/0.10", ["encapsulation dot1Q 10", "‏بوابة أجهزة VLAN 10"], "192.168.10.254")}
      {sub(186, "g0/0.20", ["‏واجهة لـ VLAN 20", "فُتحت، وإعدادها يأتي لاحقًا"])}
      <rect className="eb-visual-router" x="146" y="119" width="68" height="26" rx="6" />
      <text className="eb-visual-token is-inverse" x="180" y="132" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 13 }}>g0/0</text>

      <line className="eb-visual-link is-strong" x1="180" y1="145" x2="180" y2="190" style={{ strokeWidth: 5 }} />
      <text className="eb-visual-token" x="192" y="168" dominantBaseline="central" style={{ fontSize: 13 }}>Trunk</text>
      <text className="eb-visual-caption-svg" x="168" y="168" textAnchor="end" dominantBaseline="central">كابل واحد لكل الشبكات</text>

      <g data-node="switch">
        <rect className="eb-visual-switch-box" x="124" y="190" width="112" height="32" rx="7" />
        <text className="eb-visual-node-label is-inverse" x="180" y="206" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>السويتش</text>
      </g>
      {group(80, 10)}
      {group(280, 20)}
    </svg>
  );
}
