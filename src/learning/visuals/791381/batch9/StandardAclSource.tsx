import type { LearningVisualProps } from "../../types";

/**
 * «Standard ACL» (Book 791381, PDF 224) — a Standard ACL (numbers 1–99) asks ONE question, «من المصدر؟», and then
 * permits (✓, solid) or denies (✕, dashed). Motion: the packet travels once from the source to the list and stops
 * there to be checked (one-shot). Still frame: the packet at the list. None of the criteria of the Extended list
 * appears here.
 */
/** An arrowhead whose tip is at (x, y), pointing right and turned by `deg`. */
const tip = (x: number, y: number, deg = 0, tone = "var(--eb-primary)") => (
  <path d="M0 0l-10 -5.5v11z" transform={`translate(${x} ${y}) rotate(${deg})`} style={{ fill: tone }} />
);
/** One outcome: the arrow leaves the list (x1, y1) and its tip touches the outcome's box. */
const outcome = (key: string, y1: number, y: number, tone: string, label: string, dash?: string) => {
  const x1 = 238, a = Math.atan2(y - y1, 289 - x1);
  return (
    <g data-decision={key}>
      <line x1={x1} y1={y1} x2={289 - 8 * Math.cos(a)} y2={y - 8 * Math.sin(a)} strokeDasharray={dash} style={{ stroke: `var(--eb-${tone}-tx)`, strokeWidth: 2.5 }} />
      {tip(289, y, a * 180 / Math.PI, `var(--eb-${tone}-tx)`)}
      <rect x="290" y={y - 15} width="66" height="30" rx="6" style={{ fill: `var(--eb-${tone}-bg)`, stroke: `var(--eb-${tone}-tx)`, strokeWidth: 1.5 }} />
      <text className="eb-visual-node-label" x="323" y={y} textAnchor="middle" dominantBaseline="central" style={{ fill: `var(--eb-${tone}-tx)` }}>{label}</text>
    </g>
  );
};
export default function StandardAclSource({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 166"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <g data-node="source">
        <rect className="eb-visual-node is-target" x="4" y="74" width="100" height="52" rx="7" />
        <text className="eb-visual-node-label" x="54" y="90" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>المصدر</text>
        <text className="eb-visual-token" x="54" y="110" textAnchor="middle" dominantBaseline="central">192.168.1.0</text>
      </g>
      <line className="eb-visual-link is-strong" x1="104" y1="100" x2="158" y2="100" />
      {tip(168, 100)}
      <rect className="eb-visual-router" x="170" y="70" width="68" height="60" rx="8" />
      <text className="eb-visual-node-label is-inverse" x="204" y="90" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 17 }}>ACL</text>
      <text className="eb-visual-token is-inverse" x="204" y="112" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>1–99</text>
      <text className="eb-visual-node-label" x="204" y="54" textAnchor="middle" dominantBaseline="central">Standard</text>
      <g data-reads="source">
        <text className="eb-visual-node-label" x="180" y="16" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>‏سؤال واحد: ما عنوان IP المصدر؟</text>
      </g>
      {outcome("permit", 88, 58, "success", "✓ Permit")}
      {outcome("deny", 112, 142, "danger", "✕ Deny", "6 4")}
      {!reducedMotion ? (
        <g className="eb-visual-packet"><rect x="-7" y="-7" width="14" height="14" rx="3" />
          <animateMotion id="stdIn" begin="0s" dur="1.6s" fill="freeze" calcMode="linear" keyPoints="0;0;1" keyTimes="0;0.25;1" path="M 112 100 L 148 100" /></g>
      ) : <rect className="eb-visual-packet-static" x="141" y="93" width="14" height="14" rx="3" />}
    </svg>
  );
}
