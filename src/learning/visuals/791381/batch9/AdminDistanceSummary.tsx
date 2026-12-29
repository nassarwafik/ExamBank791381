import type { LearningVisualProps } from "../../types";
import { Box, End, Frame, Wire, Mid, Start, Tip } from "../../kit";

/**
 * «المسافة الإدارية AD» (Book 791381, PDF 252) — the trust in the SOURCE of a route, the smaller the more trusted.
 * The book's exact values from the most to the least trusted: Connected 0, Static 1, EIGRP 90, OSPF 110, RIP 120,
 * with an arrow that says the direction. Static. AD only — the comparison with the other measure lives on PDF 213.
 */
const AD: [string, string][] = [["Connected", "0"], ["Static", "1"], ["EIGRP", "90"], ["OSPF", "110"], ["RIP", "120"]];
export default function AdminDistanceSummary(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 190">
      <Mid x={180} y={11}>الرقم الأصغر أوثق، فيختاره الراوتر أولًا</Mid>
      {AD.map(([name, ad], i) => {
        const y = 24 + i * 33;
        return (
          <g key={name} data-ad={ad}>
            <Box c={"seg" + (i === 0 ? " is-v4" : "")} x={4} y={y} w={240} h={28} r={6} style={i === 0 ? { strokeWidth: 2.5 } : undefined} />
            <Start x={16} y={y + 14} s={14}>{name}</Start>
            <End c="token" x={232} y={y + 14} s={16}>{ad}</End>
          </g>
        );
      })}
      <Mid x={304} y={38} f="success-tx">الأكثر ثقة</Mid>
      <Wire x1={304} y1={54} x2={304} y2={142} />
      <Tip x={304} y={152} deg={90} />
      <Mid x={304} y={170} f="danger-tx">الأقل ثقة</Mid>
    </Frame>
  );
}
