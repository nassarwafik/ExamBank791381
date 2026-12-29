import type { LearningVisualProps } from "../../types";

/**
 * «NAT · PAT · APIPA» (Book 791381, PDF 258) — three separate ideas, each as a small path from left to right. NAT: a
 * private address leaves as a public one. PAT: several devices share ONE public address, told apart by Ports. APIPA,
 * in a family of its own under the divider: DHCP failed, so the device gives itself 169.254.x.x — it is never a
 * translation. Static.
 */
/** An arrowhead whose tip is at (x, y), pointing right and turned by `deg`. */
const tip = (x: number, y: number, deg = 0, tone = "var(--eb-primary)") => (
  <path d="M0 0l-10 -5.5v11z" transform={`translate(${x} ${y}) rotate(${deg})`} style={{ fill: tone }} />
);
const chip = (x: number, y: number, w: number, label: string, cls: string, inverse = false) => (
  <g>
    <rect className={cls} x={x} y={y} width={w} height="28" rx="6" />
    <text className={"eb-visual-node-label" + (inverse ? " is-inverse" : "")} x={x + w / 2} y={y + 14} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12 }}>{label}</text>
  </g>
);
const path = (key: string, y: number, idea: string, from: string, via: string, to: string, viaCls = "eb-visual-router", inverse = true) => (
  <g data-concept={key}>
    <rect className="eb-visual-seg" x="4" y={y} width="352" height="64" rx="8" />
    <text className="eb-visual-node-label" x="14" y={y + 15} dominantBaseline="central" style={{ fontSize: 15 }}>{key}</text>
    <text className="eb-visual-caption-svg" x="346" y={y + 15} textAnchor="end" dominantBaseline="central">{idea}</text>
    {chip(12, y + 30, 104, from, "eb-visual-seg is-v4")}
    {chip(140, y + 30, 74, via, viaCls, inverse)}
    {chip(238, y + 30, 110, to, "eb-visual-seg is-v6")}
    <line className="eb-visual-link is-strong" x1="116" y1={y + 44} x2="130" y2={y + 44} />
    {tip(139, y + 44)}
    <line className="eb-visual-link is-strong" x1="214" y1={y + 44} x2="228" y2={y + 44} />
    {tip(237, y + 44)}
  </g>
);
export default function NatPatApipa({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 262"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <g data-family="translation">
        <text className="eb-visual-node-label" x="352" y="10" textAnchor="end" dominantBaseline="central">تحويل العنوان للخروج إلى الإنترنت</text>
        {path("NAT", 22, "العنوان الخاص يصبح عامًّا", "عنوان خاص", "الراوتر", "عنوان عام")}
        {path("PAT", 92, "‏عنوان عام واحد لعدة أجهزة (Ports)", "عدة أجهزة", "الراوتر", "عنوان واحد + منفذ")}
      </g>
      <line className="eb-visual-divider" x1="4" y1="168" x2="356" y2="168" style={{ stroke: "var(--eb-muted)" }} />
      <g data-family="fallback">
        <text className="eb-visual-node-label" x="352" y="182" textAnchor="end" dominantBaseline="central">ليس تحويلًا: علامة على مشكلة</text>
        {path("APIPA", 194, "الجهاز يعطي نفسه عنوانًا", "✕ فشل DHCP", "الجهاز", "169.254.x.x", "eb-visual-node is-target", false)}
      </g>
    </svg>
  );
}
