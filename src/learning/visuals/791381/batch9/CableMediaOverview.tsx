import type { LearningVisualProps } from "../../types";
import { Box, End, Frame, Mid, Start } from "../../kit";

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
const head = (y: number, label: string) => <End x={352} y={y}>{label}</End>;
const row = (y: number, name: string) => (
  <>
    <Box c="seg" x={4} y={y} w={352} h={25} r={5} />
    <Start x={14} y={y + 13}>{name}</Start>
  </>
);
const section = (kind: string, y: number) => (
  <g>
    <circle cx={74} cy={y} r={10} style={{ fill: "var(--eb-surface-2)", stroke: "var(--eb-muted)", strokeWidth: 1.5 }} />
    {kind === "STP" && <circle cx={74} cy={y} r={7.5} fill="none" style={{ stroke: "var(--eb-warn-tx)", strokeWidth: 2 }} />}
    {kind === "Fiber" ? <circle className="eb-visual-cloud" cx={74} cy={y} r={4} />
      : [[-3, -3], [3, -3], [-3, 3], [3, 3]].map(([a, b]) => <circle key={`${a}${b}`} cx={74 + a} cy={y + b} r={2} style={{ fill: "var(--eb-warn-tx)" }} />)}
  </g>
);
export default function CableMediaOverview(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 330">
      {head(10, "أ · أنواع الكوابل")}
      {CABLES.map(([k, d], i) => (
        <g key={k} data-cable={k}>
          {row(22 + i * 28, k)}
          {section(k, 34.5 + i * 28)}
          <End x={346} y={35 + i * 28} s={12}>{d}</End>
        </g>
      ))}

      {head(121, "ب · الوسيط وسرعته ومداه")}
      {MEDIA.map(([k, speed, range], i) => (
        <g key={k} data-media={k}>
          {row(133 + i * 28, k)}
          <Mid c="token" x={180} y={146 + i * 28} s={13}>{speed}</Mid>
          <End x={346} y={146 + i * 28} s={12}>{range}</End>
        </g>
      ))}

      {head(232, "ج · طريقة التوصيل")}
      {WIRING.map(([k, d], i) => (
        <g key={k} data-wiring={k}>
          {row(244 + i * 28, k)}
          <End x={346} y={257 + i * 28} s={12}>{d}</End>
        </g>
      ))}
    </Frame>
  );
}
