import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Frame, Line, Link, Title } from "../../kit";

/**
 * «الشبكة الواسعة WAN» (Book 791381, PDF 207) — scope contrast: a LAN is inside one building and owned by the organisation; a WAN
 * crosses large distances over the telecom companies' lines, for example a branch and the headquarters in two cities. Static
 * diagram. No WAN technologies here (PDF 208–209).
 */
const BOX = (x: number, y: number, w: number, label: string) => (
  <g>
    <Cell c="node is-target" x={x} y={y} w={w} h={28} r={5} s={12.5}>{label}</Cell>
  </g>
);
export default function WanVsLanScope(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 208">
      <Title>‏LAN داخل المبنى، و WAN بين المدن</Title>
      <g data-scope="lan">
        <Box c="seg is-v4" x={8} y={34} w={134} h={164} />
        <Base x={75} y={54} s={15}>LAN</Base>
        <Base x={75} y={73}>شبكة محلية</Base>
        <Box c="node" x={18} y={84} w={114} h={78} r={4} />
        <Base c="caption-svg" x={75} y={100}>مبنى واحد</Base>
        <Link d="M 46 122 H 104" />
        {[46, 104].map(x => (
          <g key={x}>
            <Box c="node is-target" x={x - 18} y={110} w={36} h={24} r={3} />
            <path className="eb-visual-link is-strong" d={`M ${x} 134 v 8 m -10 0 h 20`} />
          </g>
        ))}
        <Base x={75} y={184}>تملكها المؤسسة</Base>
      </g>
      <g data-scope="wan">
        <Box c="seg is-v6" x={150} y={34} w={222} h={164} />
        <Base x={261} y={54} s={15}>WAN</Base>
        <Base x={261} y={73}>مدن أو دول أو قارات</Base>
        <Base c="caption-svg" x={184} y={100}>مدينة أولى</Base>
        <Base c="caption-svg" x={324} y={100}>مدينة ثانية</Base>
        <Line x1={212} y1={124} x2={284} y2={124} strokeDasharray="6 4" />
        {BOX(158, 110, 54, "الفرع")}
        {BOX(280, 110, 86, "المقر الرئيسي")}
        <Base x={261} y={162}>الربط عبر خطوط</Base>
        <Base x={261} y={182}>شركات الاتصالات</Base>
      </g>
    </Frame>
  );
}
