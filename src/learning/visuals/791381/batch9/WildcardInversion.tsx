import type { LearningVisualProps } from "../../types";

/**
 * «قناع البدل Wildcard» (Book 791381, PDF 243) — 255.255.255.0 becomes 0.0.0.255, octet by octet, by the rule 255 −
 * octet; the subtraction of each octet is written between the two rows. Motion: each octet is worked out after the
 * previous one (one-shot, freeze). Still frame: both rows and all four subtractions.
 */
/** An arrowhead whose tip is at (x, y), pointing right and turned by `deg`. */
const tip = (x: number, y: number, deg = 0, tone = "var(--eb-primary)") => (
  <path d="M0 0l-10 -5.5v11z" transform={`translate(${x} ${y}) rotate(${deg})`} style={{ fill: tone }} />
);
const MASK = ["255", "255", "255", "0"];
const WILD = ["0", "0", "0", "255"];
const cell = (x: number, y: number, v: string, cls: string) => (
  <>
    <rect className={"eb-visual-octet " + cls} x={x} y={y} width="64" height="36" rx="6" />
    <text className="eb-visual-token is-octet" x={x + 32} y={y + 18} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 17 }}>{v}</text>
  </>
);
export default function WildcardInversion({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 162"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-caption-svg" x="180" y="10" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 13 }}>القاعدة لكل خانة: 255 ناقص خانة القناع</text>
      <text className="eb-visual-node-label" x="4" y="44" dominantBaseline="central">Mask</text>
      <text className="eb-visual-node-label" x="4" y="138" dominantBaseline="central">Wildcard</text>
      {MASK.map((v, i) => {
        const x = 76 + i * 70.5;
        return <g key={i} data-mask={v}>{cell(x, 26, v, "is-network")}</g>;
      })}
      {WILD.map((v, i) => {
        const x = 76 + i * 70.5;
        return (
          <g key={i} data-wildcard={v} opacity={reducedMotion ? 1 : 0}>
            {!reducedMotion && <animate id={`wc${i}`} attributeName="opacity" from="0" to="1" dur="0.6s" begin={i === 0 ? "0.4s" : `wc${i - 1}.end`} fill="freeze" />}
            <text className="eb-visual-mask-cell" x={x + 32} y="80" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 11 }}>{`255 − ${MASK[i]}`}</text>
            <line className="eb-visual-link is-strong" x1={x + 32} y1="91" x2={x + 32} y2="106" />
            {tip(x + 32, 116, 90)}
            {cell(x, 120, v, "is-host")}
          </g>
        );
      })}
    </svg>
  );
}
