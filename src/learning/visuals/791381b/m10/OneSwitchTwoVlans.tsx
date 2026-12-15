import type { LearningVisualProps } from "../../types";

/**
 * BGB-D1 — practice exam 1, question 21 (book 791381b): two computers on the SAME switch, PC-A in VLAN 10 and PC-B in VLAN 20,
 * and the question between them. The drawing asks, it never answers: no router is drawn. Static (no motion).
 */
const PCS = [
  { id: "PC-A", vlan: "VLAN 10", x: 95, zone: "eb-visual-zone is-inner", port: "Fa0/1", portX: 112 },
  { id: "PC-B", vlan: "VLAN 20", x: 285, zone: "eb-visual-zone", port: "Fa0/2", portX: 268 },
];
export default function OneSwitchTwoVlans({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 220"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {PCS.map(pc => (
        <g key={pc.id} data-vlan={pc.vlan}>
          <rect className={pc.zone} x={pc.x - 70} y="100" width="140" height="108" rx="12" />
          <line className="eb-visual-link" x1={pc.x < 190 ? 168 : 212} y1="58" x2={pc.x} y2="118" />
          <text className="eb-visual-token" x={pc.portX} y="74" textAnchor="middle" fontSize="10.5">{pc.port}</text>
          <rect className="eb-visual-node" x={pc.x - 22} y="118" width="44" height="28" rx="3" />
          <line className="eb-visual-link" x1={pc.x} y1="146" x2={pc.x} y2="152" />
          <line className="eb-visual-link" x1={pc.x - 12} y1="152" x2={pc.x + 12} y2="152" />
          <text className="eb-visual-node-label" x={pc.x} y="170" textAnchor="middle" fontSize="12">{pc.id}</text>
          <text className="eb-visual-zone-label" x={pc.x} y="194" textAnchor="middle">{pc.vlan}</text>
        </g>
      ))}
      <g data-node="switch">
        <rect className="eb-visual-switch-box" x="148" y="28" width="84" height="30" rx="6" />
        <text className="eb-visual-node-label is-inverse" x="190" y="43" textAnchor="middle" dominantBaseline="central" fontSize="12">Switch</text>
      </g>
      {/* the question: can they talk? */}
      <line className="eb-visual-divider" x1="117" y1="132" x2="263" y2="132" />
      <circle className="eb-visual-node is-target" cx="190" cy="132" r="13" />
      <text className="eb-visual-node-label" x="190" y="132" textAnchor="middle" dominantBaseline="central" fontSize="15">?</text>
    </svg>
  );
}
