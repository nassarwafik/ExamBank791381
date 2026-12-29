import type { LearningVisualProps } from "../../types";
import { Box, End, Frame, Line, Mid, Start, Title, Txt } from "../../kit";

/**
 * «Administrative Distance و METRIC» (Book 791381, PDF 213) — two different questions side by side. METRIC: which path is best
 * WITHIN one protocol (EIGRP = Bandwidth + Delay, OSPF = Bandwidth). AD: which source to trust for the same network, with the
 * page's exact values Connected 0, Static 1, EIGRP 90, OSPF 110, RIP 120. In BOTH the smaller number wins. Static diagram.
 */
const METRIC = [["EIGRP Metric", "Bandwidth + Delay"], ["OSPF Metric", "Bandwidth"]];
const AD: [string, number, string?][] = [["Connected", 0, "يفوز أولًا"], ["Static", 1], ["EIGRP", 90], ["OSPF", 110], ["RIP", 120, "الأخير"]];
export default function AdminDistance(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 302">
      <Title>‏سؤالان مختلفان، وفي الحالتين الأصغر أفضل</Title>
      <g data-concept="metric">
        <Txt x={368} y={46} textAnchor="end">‏METRIC: أي طريق أفضل داخل البروتوكول؟</Txt>
        {METRIC.map(([name, basis], i) => (
          <g key={name} data-metric={name}>
            <Box c="seg is-v6" x={12} y={55 + i * 29} w={356} h={25} r={5} />
            <Start x={24} y={67.5 + i * 29}>{name}</Start>
            <End c="token" x={356} y={67.5 + i * 29} s={12.5}>{basis}</End>
          </g>
        ))}
      </g>
      <Line c="divider" x1={12} y1={122} x2={368} y2={122} />
      <g data-concept="ad">
        <Txt x={368} y={144} textAnchor="end">‏AD: أي مصدر نصدّق للشبكة نفسها؟</Txt>
        {AD.map(([name, v, tag], i) => (
          <g key={name} data-ad={v}>
            <Box c="seg is-v4" x={12} y={153 + i * 29} w={356} h={25} r={5} />
            <Start x={24} y={165.5 + i * 29}>{name}</Start>
            {tag && <Mid c="caption-svg" x={190} y={165.5 + i * 29}>{tag}</Mid>}
            <End c="token is-octet" x={356} y={165.5 + i * 29}>{v}</End>
          </g>
        ))}
      </g>
    </Frame>
  );
}
