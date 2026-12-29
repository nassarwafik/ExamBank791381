import type { LearningVisualProps } from "../../types";

/**
 * «أوامر السويتش والراوتر» (Book 791381, PDF 192) — the reference unit's opening page: Cisco devices are managed
 * through the CLI, by typing direct commands; the commands differ by device and version, what matters is a command's
 * function and when to use it, and the CLI counts in the practical exams. Static. No actual command and no command
 * FAMILY (those are PDF 193–197).
 */
/** An arrowhead whose tip is at (x, y), pointing right and turned by `deg`. */
const tip = (x: number, y: number, deg = 0, tone = "var(--eb-primary)") => (
  <path d="M0 0l-10 -5.5v11z" transform={`translate(${x} ${y}) rotate(${deg})`} style={{ fill: tone }} />
);
const IDEAS = [
  "الأوامر تختلف حسب نوع الجهاز والإصدار",
  "المطلوب: وظيفة الأمر ومتى يُستخدم",
  "‏CLI مهم في أسئلة البرمجة والامتحانات العملية",
];
export default function CiscoCliOverview({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 196"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <g data-node="cli">
        <rect className="eb-visual-seg is-v4" x="4" y="6" width="116" height="56" rx="8" />
        <text className="eb-visual-node-label" x="62" y="25" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 16 }}>CLI</text>
        <text className="eb-visual-caption-svg" x="62" y="46" textAnchor="middle" dominantBaseline="central">سطر الأوامر</text>
      </g>
      <text className="eb-visual-node-label" x="180" y="20" textAnchor="middle" dominantBaseline="central">أوامر مباشرة</text>
      <line className="eb-visual-link is-strong" x1="122" y1="36" x2="228" y2="36" />
      {tip(238, 36)}
      <text className="eb-visual-caption-svg" x="180" y="52" textAnchor="middle" dominantBaseline="central">لإعداد الجهاز</text>
      <g data-node="device">
        <rect className="eb-visual-router" x="240" y="6" width="116" height="56" rx="8" />
        <text className="eb-visual-node-label is-inverse" x="298" y="25" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>‏جهاز Cisco</text>
        <text className="eb-visual-node-label is-inverse" x="298" y="46" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12 }}>سويتش أو راوتر</text>
      </g>
      {IDEAS.map((idea, i) => (
        <g key={i} data-idea={i}>
          <rect className="eb-visual-seg is-v6" x="4" y={80 + i * 39} width="352" height="32" rx="6" />
          <circle className="eb-visual-dot" cx="338" cy={96 + i * 39} r="4" />
          <text className="eb-visual-node-label" x="326" y={96 + i * 39} textAnchor="end" dominantBaseline="central">{idea}</text>
        </g>
      ))}
    </svg>
  );
}
