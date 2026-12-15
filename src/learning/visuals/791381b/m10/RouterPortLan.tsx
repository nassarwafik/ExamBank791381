import type { LearningVisualProps } from "../../types";

/**
 * BGB-D1 — practice exam 1, question 17 (book 791381b): the router whose port Gig0/1 takes the address 192.168.8.254/24, the
 * port that faces the network 192.168.8.0/24 (a switch and two computers). The drawing shows where the address goes, never the
 * order of the commands the student arranges. Static (no motion).
 */
const PCS = [
  { id: "PC1", x: 100, ip: "192.168.8.1" },
  { id: "PC2", x: 280, ip: "192.168.8.2" },
];
export default function RouterPortLan({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 250"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <g data-node="router">
        <rect className="eb-visual-router" x="148" y="14" width="84" height="32" rx="7" />
        <text className="eb-visual-node-label is-inverse" x="190" y="30" textAnchor="middle" dominantBaseline="central" fontSize="12">Router</text>
      </g>
      {/* the port Gig0/1 and its address */}
      <g data-link="gig0/1">
        <line className="eb-visual-link is-strong" x1="190" y1="46" x2="190" y2="96" />
        <text className="eb-visual-token" x="268" y="64" textAnchor="middle" fontSize="11">Gig0/1</text>
        <text className="eb-visual-token" x="268" y="80" textAnchor="middle" fontSize="11">192.168.8.254/24</text>
      </g>
      <g data-node="switch">
        <rect className="eb-visual-switch-box" x="148" y="96" width="84" height="28" rx="6" />
        <text className="eb-visual-node-label is-inverse" x="190" y="110" textAnchor="middle" dominantBaseline="central" fontSize="12">Switch</text>
      </g>
      {/* the network behind the port */}
      <rect className="eb-visual-zone" x="20" y="88" width="340" height="140" rx="12" />
      {PCS.map(pc => (
        <g key={pc.id} data-node={pc.id}>
          <line className="eb-visual-link" x1={pc.x < 190 ? 160 : 220} y1="124" x2={pc.x} y2="150" />
          <rect className="eb-visual-node" x={pc.x - 22} y="150" width="44" height="28" rx="3" />
          <line className="eb-visual-link" x1={pc.x} y1="178" x2={pc.x} y2="184" />
          <line className="eb-visual-link" x1={pc.x - 12} y1="184" x2={pc.x + 12} y2="184" />
          <text className="eb-visual-node-label" x={pc.x} y="200" textAnchor="middle" fontSize="12">{pc.id}</text>
          <text className="eb-visual-token" x={pc.x} y="216" textAnchor="middle" fontSize="10.5">{pc.ip}</text>
        </g>
      ))}
      <text className="eb-visual-zone-label" x="190" y="244" textAnchor="middle">‏الشبكة 192.168.8.0/24</text>
    </svg>
  );
}
