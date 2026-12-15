import type { LearningVisualProps } from "../../types";

/**
 * BGB-D1 — practice exam 2, question 18 (book 791381b): R1 reaches the network 192.168.20.0/24, which is behind its neighbour
 * R2 (10.0.0.2 on the link between them). Only what the question itself gives is drawn; the command the student completes is
 * not. Static (no motion).
 */
export default function StaticRouteR1R2({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 180"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {/* the link between the two routers */}
      <g data-link="r1-r2">
        <line className="eb-visual-link is-strong" x1="112" y1="50" x2="268" y2="50" />
        <text className="eb-visual-token" x="150" y="40" textAnchor="middle" fontSize="11">10.0.0.1</text>
        <text className="eb-visual-token" x="230" y="40" textAnchor="middle" fontSize="11">10.0.0.2</text>
        <text className="eb-visual-meta" x="190" y="68" textAnchor="middle">الرابط بين الراوترين</text>
      </g>
      <g data-node="R1">
        <rect className="eb-visual-router" x="48" y="34" width="64" height="32" rx="7" />
        <text className="eb-visual-node-label is-inverse" x="80" y="50" textAnchor="middle" dominantBaseline="central" fontSize="12">R1</text>
      </g>
      <g data-node="R2">
        <rect className="eb-visual-router" x="268" y="34" width="64" height="32" rx="7" />
        <text className="eb-visual-node-label is-inverse" x="300" y="50" textAnchor="middle" dominantBaseline="central" fontSize="12">R2</text>
      </g>
      {/* the networks behind them; the one behind R2 is the destination */}
      <line className="eb-visual-link" x1="80" y1="66" x2="80" y2="104" />
      <rect className="eb-visual-zone" x="14" y="104" width="132" height="56" rx="10" />
      <text className="eb-visual-zone-label" x="80" y="124" textAnchor="middle">‏شبكة R1</text>
      <text className="eb-visual-token" x="80" y="144" textAnchor="middle" fontSize="10.5">192.168.10.0/24</text>
      <line className="eb-visual-link" x1="300" y1="66" x2="300" y2="104" />
      <rect className="eb-visual-zone is-inner" x="234" y="104" width="132" height="56" rx="10" />
      <text className="eb-visual-zone-label" x="300" y="124" textAnchor="middle">الشبكة الهدف</text>
      <text className="eb-visual-token" x="300" y="144" textAnchor="middle" fontSize="10.5">192.168.20.0/24</text>
    </svg>
  );
}
