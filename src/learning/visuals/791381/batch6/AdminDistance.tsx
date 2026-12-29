import type { LearningVisualProps } from "../../types";

/**
 * «Administrative Distance و METRIC» (Book 791381, PDF 213) — two different questions side by side. METRIC: which path is best
 * WITHIN one protocol (EIGRP = Bandwidth + Delay, OSPF = Bandwidth). AD: which source to trust for the same network, with the
 * page's exact values Connected 0, Static 1, EIGRP 90, OSPF 110, RIP 120. In BOTH the smaller number wins. Static diagram.
 */
const METRIC = [["EIGRP Metric", "Bandwidth + Delay"], ["OSPF Metric", "Bandwidth"]];
const AD: [string, number, string?][] = [["Connected", 0, "يفوز أولًا"], ["Static", 1], ["EIGRP", 90], ["OSPF", 110], ["RIP", 120, "الأخير"]];
export default function AdminDistance({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 302"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>‏سؤالان مختلفان، وفي الحالتين الأصغر أفضل</text>
      <g data-concept="metric">
        <text className="eb-visual-node-label" x="368" y="46" textAnchor="end">‏METRIC: أي طريق أفضل داخل البروتوكول؟</text>
        {METRIC.map(([name, basis], i) => (
          <g key={name} data-metric={name}>
            <rect className="eb-visual-seg is-v6" x="12" y={55 + i * 29} width="356" height="25" rx="5" />
            <text className="eb-visual-node-label" x="24" y={67.5 + i * 29} dominantBaseline="central">{name}</text>
            <text className="eb-visual-token" x="356" y={67.5 + i * 29} textAnchor="end" dominantBaseline="central" style={{ fontSize: 12.5 }}>{basis}</text>
          </g>
        ))}
      </g>
      <line className="eb-visual-divider" x1="12" y1="122" x2="368" y2="122" />
      <g data-concept="ad">
        <text className="eb-visual-node-label" x="368" y="144" textAnchor="end">‏AD: أي مصدر نصدّق للشبكة نفسها؟</text>
        {AD.map(([name, v, tag], i) => (
          <g key={name} data-ad={v}>
            <rect className="eb-visual-seg is-v4" x="12" y={153 + i * 29} width="356" height="25" rx="5" />
            <text className="eb-visual-node-label" x="24" y={165.5 + i * 29} dominantBaseline="central">{name}</text>
            {tag && <text className="eb-visual-caption-svg" x="190" y={165.5 + i * 29} textAnchor="middle" dominantBaseline="central">{tag}</text>}
            <text className="eb-visual-token is-octet" x="356" y={165.5 + i * 29} textAnchor="end" dominantBaseline="central">{v}</text>
          </g>
        ))}
      </g>
    </svg>
  );
}
