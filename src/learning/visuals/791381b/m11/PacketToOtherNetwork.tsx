import type { LearningVisualProps } from "../../types";

/**
 * BGB-D1 — practice exam 2, question 16 (book 791381b): a computer sends a packet to a computer in ANOTHER network. PC-A in the
 * network 192.168.1.0/24, PC-B in 192.168.2.0/24, and the router between them (its port in each network is that network's
 * default gateway). The drawing shows the networks only, never the order of the steps the student arranges. Static (no motion).
 */
const SIDES = [
  { pc: "PC-A", ip: "192.168.1.10/24", gw: "192.168.1.1", net: "‏الشبكة 1: 192.168.1.0/24", x: 95, sw: "SW1" },
  { pc: "PC-B", ip: "192.168.2.20/24", gw: "192.168.2.1", net: "‏الشبكة 2: 192.168.2.0/24", x: 285, sw: "SW2" },
];
export default function PacketToOtherNetwork({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 250"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {SIDES.map((s, i) => (
        <g key={s.pc} data-network={s.pc}>
          <rect className={i === 0 ? "eb-visual-zone is-inner" : "eb-visual-zone"} x={s.x - 85} y="84" width="170" height="138" rx="12" />
          {/* router port = the default gateway of this network */}
          <line className="eb-visual-link" x1={i === 0 ? 168 : 212} y1="48" x2={s.x} y2="96" />
          <text className="eb-visual-token" x={i === 0 ? 76 : 304} y="56" textAnchor="middle" fontSize="10.5">{s.gw}</text>
          <text className="eb-visual-meta" x={i === 0 ? 76 : 304} y="72" textAnchor="middle">البوّابة</text>
          <rect className="eb-visual-switch-box" x={s.x - 32} y="96" width="64" height="26" rx="6" />
          <text className="eb-visual-node-label is-inverse" x={s.x} y="109" textAnchor="middle" dominantBaseline="central" fontSize="11">{s.sw}</text>
          <line className="eb-visual-link" x1={s.x} y1="122" x2={s.x} y2="144" />
          <rect className="eb-visual-node" x={s.x - 22} y="144" width="44" height="28" rx="3" />
          <line className="eb-visual-link" x1={s.x} y1="172" x2={s.x} y2="178" />
          <line className="eb-visual-link" x1={s.x - 12} y1="178" x2={s.x + 12} y2="178" />
          <text className="eb-visual-node-label" x={s.x} y="194" textAnchor="middle" fontSize="12">{s.pc}</text>
          <text className="eb-visual-token" x={s.x} y="210" textAnchor="middle" fontSize="10.5">{s.ip}</text>
          <text className="eb-visual-zone-label" x={s.x} y="240" textAnchor="middle" fontSize="10.5">{s.net}</text>
        </g>
      ))}
      <g data-node="router">
        <rect className="eb-visual-router" x="148" y="16" width="84" height="32" rx="7" />
        <text className="eb-visual-node-label is-inverse" x="190" y="32" textAnchor="middle" dominantBaseline="central" fontSize="12">Router</text>
      </g>
    </svg>
  );
}
