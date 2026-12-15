import type { LearningVisualProps } from "../../types";

/**
 * BGB-D1 — practice exam 1, question 16 (book 791381b): the network the question describes in words. A computer on port f0/5
 * of Switch-1 joins VLAN 30, and port g0/1 joins Switch-1 to Switch-2 as a trunk that carries every VLAN. The drawing shows the
 * setting only, never the commands the student completes. Static (no motion).
 */
export default function VlanAccessTrunk({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 150"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {/* the computer on f0/5, in VLAN 30 */}
      <g data-node="pc">
        <rect className="eb-visual-node" x="32" y="52" width="44" height="28" rx="3" />
        <line className="eb-visual-link" x1="54" y1="80" x2="54" y2="87" />
        <line className="eb-visual-link" x1="42" y1="87" x2="66" y2="87" />
        <text className="eb-visual-node-label" x="54" y="104" textAnchor="middle" fontSize="12">الحاسوب</text>
        <text className="eb-visual-token" x="54" y="121" textAnchor="middle" fontSize="11">VLAN 30</text>
      </g>
      <g data-link="access">
        <line className="eb-visual-link" x1="76" y1="66" x2="140" y2="66" />
        <text className="eb-visual-token" x="108" y="58" textAnchor="middle" fontSize="11">f0/5</text>
      </g>

      {/* Switch-1 */}
      <g data-node="switch-1">
        <rect className="eb-visual-switch-box" x="140" y="51" width="84" height="30" rx="6" />
        <text className="eb-visual-node-label is-inverse" x="182" y="66" textAnchor="middle" dominantBaseline="central" fontSize="12">Switch-1</text>
      </g>

      {/* the trunk on g0/1 */}
      <g data-link="trunk">
        <line className="eb-visual-link is-strong" x1="224" y1="66" x2="288" y2="66" strokeWidth="4" />
        <text className="eb-visual-token" x="256" y="58" textAnchor="middle" fontSize="11">g0/1</text>
        <text className="eb-visual-part-label" x="256" y="90" textAnchor="middle">Trunk</text>
        <text className="eb-visual-meta" x="256" y="106" textAnchor="middle">‏كل الـ VLANs</text>
      </g>

      {/* Switch-2 */}
      <g data-node="switch-2">
        <rect className="eb-visual-switch-box" x="288" y="51" width="84" height="30" rx="6" />
        <text className="eb-visual-node-label is-inverse" x="330" y="66" textAnchor="middle" dominantBaseline="central" fontSize="12">Switch-2</text>
      </g>
    </svg>
  );
}
