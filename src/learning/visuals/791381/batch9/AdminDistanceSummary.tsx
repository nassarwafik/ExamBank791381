import type { LearningVisualProps } from "../../types";

/**
 * «المسافة الإدارية AD» (Book 791381, PDF 252) — the trust in the SOURCE of a route, the smaller the more trusted.
 * The book's exact values from the most to the least trusted: Connected 0, Static 1, EIGRP 90, OSPF 110, RIP 120,
 * with an arrow that says the direction. Static. AD only — the comparison with the other measure lives on PDF 213.
 */
/** An arrowhead whose tip is at (x, y), pointing right and turned by `deg`. */
const tip = (x: number, y: number, deg = 0, tone = "var(--eb-primary)") => (
  <path d="M0 0l-10 -5.5v11z" transform={`translate(${x} ${y}) rotate(${deg})`} style={{ fill: tone }} />
);
const AD: [string, string][] = [["Connected", "0"], ["Static", "1"], ["EIGRP", "90"], ["OSPF", "110"], ["RIP", "120"]];
export default function AdminDistanceSummary({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 190"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="180" y="11" textAnchor="middle" dominantBaseline="central">الرقم الأصغر أوثق، فيختاره الراوتر أولًا</text>
      {AD.map(([name, ad], i) => {
        const y = 24 + i * 33;
        return (
          <g key={name} data-ad={ad}>
            <rect className={"eb-visual-seg" + (i === 0 ? " is-v4" : "")} x="4" y={y} width="240" height="28" rx="6" style={i === 0 ? { strokeWidth: 2.5 } : undefined} />
            <text className="eb-visual-node-label" x="16" y={y + 14} dominantBaseline="central" style={{ fontSize: 14 }}>{name}</text>
            <text className="eb-visual-token" x="232" y={y + 14} textAnchor="end" dominantBaseline="central" style={{ fontSize: 16 }}>{ad}</text>
          </g>
        );
      })}
      <text className="eb-visual-node-label" x="304" y="38" textAnchor="middle" dominantBaseline="central" style={{ fill: "var(--eb-success-tx)" }}>الأكثر ثقة</text>
      <line className="eb-visual-link is-strong" x1="304" y1="54" x2="304" y2="142" />
      {tip(304, 152, 90)}
      <text className="eb-visual-node-label" x="304" y="170" textAnchor="middle" dominantBaseline="central" style={{ fill: "var(--eb-danger-tx)" }}>الأقل ثقة</text>
    </svg>
  );
}
