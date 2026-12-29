import type { LearningVisualProps } from "../../types";

/**
 * «الكوابل ووسائط الاتصال» (Book 791381, PDF 235) — the page's three groups: (A) cable types, with a cross-section
 * (UTP wires only, STP wires inside a shield, Fiber one glass core); (B) the media table with the book's exact speed
 * and range; (C) wiring — Straight between two different kinds, Cross between two of the same kind, Roll-over for the
 * console. Static. No Cat5 / Cat6, connector or outside figure is added.
 */
const CABLES: [string, string][] = [
  ["UTP", "نحاسي بدون حماية، الأشيع"],
  ["STP", "نحاسي مع حماية ضد التشويش"],
  ["Fiber", "ألياف، مسافات طويلة وسرعة"],
];
const MEDIA: [string, string, string][] = [
  ["UTP", "1 Gbps", "100 م"],
  ["Fiber", "100 Gbps", "عدّة كم"],
  ["Coaxial", "10 Mbps", "قصير"],
];
const WIRING: [string, string][] = [
  ["Straight", "بين نوعين مختلفين: حاسوب مع سويتش"],
  ["Cross", "بين نوع واحد: سويتش مع سويتش"],
  ["Roll-over", "لمنفذ الكونسول عند الإعداد"],
];
const head = (y: number, label: string) => <text className="eb-visual-node-label" x="352" y={y} textAnchor="end" dominantBaseline="central">{label}</text>;
const row = (y: number, name: string) => (
  <>
    <rect className="eb-visual-seg" x="4" y={y} width="352" height="25" rx="5" />
    <text className="eb-visual-node-label" x="14" y={y + 13} dominantBaseline="central">{name}</text>
  </>
);
const section = (kind: string, y: number) => (
  <g>
    <circle cx="74" cy={y} r="10" style={{ fill: "var(--eb-surface-2)", stroke: "var(--eb-muted)", strokeWidth: 1.5 }} />
    {kind === "STP" && <circle cx="74" cy={y} r="7.5" fill="none" style={{ stroke: "var(--eb-warn-tx)", strokeWidth: 2 }} />}
    {kind === "Fiber" ? <circle className="eb-visual-cloud" cx="74" cy={y} r="4" />
      : [[-3, -3], [3, -3], [-3, 3], [3, 3]].map(([a, b]) => <circle key={`${a}${b}`} cx={74 + a} cy={y + b} r="2" style={{ fill: "var(--eb-warn-tx)" }} />)}
  </g>
);
export default function CableMediaOverview({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 330"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {head(10, "أ · أنواع الكوابل")}
      {CABLES.map(([k, d], i) => (
        <g key={k} data-cable={k}>
          {row(22 + i * 28, k)}
          {section(k, 34.5 + i * 28)}
          <text className="eb-visual-node-label" x="346" y={35 + i * 28} textAnchor="end" dominantBaseline="central" style={{ fontSize: 12 }}>{d}</text>
        </g>
      ))}

      {head(121, "ب · الوسيط وسرعته ومداه")}
      {MEDIA.map(([k, speed, range], i) => (
        <g key={k} data-media={k}>
          {row(133 + i * 28, k)}
          <text className="eb-visual-token" x="180" y={146 + i * 28} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 13 }}>{speed}</text>
          <text className="eb-visual-node-label" x="346" y={146 + i * 28} textAnchor="end" dominantBaseline="central" style={{ fontSize: 12 }}>{range}</text>
        </g>
      ))}

      {head(232, "ج · طريقة التوصيل")}
      {WIRING.map(([k, d], i) => (
        <g key={k} data-wiring={k}>
          {row(244 + i * 28, k)}
          <text className="eb-visual-node-label" x="346" y={257 + i * 28} textAnchor="end" dominantBaseline="central" style={{ fontSize: 12 }}>{d}</text>
        </g>
      ))}
    </svg>
  );
}
