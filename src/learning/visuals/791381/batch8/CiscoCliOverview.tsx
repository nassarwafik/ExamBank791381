import type { LearningVisualProps } from "../../types";
import { Box, End, Frame, Wire, Mid, Tip } from "../../kit";

/**
 * «أوامر السويتش والراوتر» (Book 791381, PDF 192) — the reference unit's opening page: Cisco devices are managed
 * through the CLI, by typing direct commands; the commands differ by device and version, what matters is a command's
 * function and when to use it, and the CLI counts in the practical exams. Static. No actual command and no command
 * FAMILY (those are PDF 193–197).
 */
const IDEAS = [
  "الأوامر تختلف حسب نوع الجهاز والإصدار",
  "المطلوب: وظيفة الأمر ومتى يُستخدم",
  "‏CLI مهم في أسئلة البرمجة والامتحانات العملية",
];
export default function CiscoCliOverview(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 196">
      <g data-node="cli">
        <Box c="seg is-v4" x={4} y={6} w={116} h={56} />
        <Mid x={62} y={25} s={16}>CLI</Mid>
        <Mid c="caption-svg" x={62} y={46}>سطر الأوامر</Mid>
      </g>
      <Mid x={180} y={20}>أوامر مباشرة</Mid>
      <Wire x1={122} y1={36} x2={228} y2={36} />
      <Tip x={238} y={36} />
      <Mid c="caption-svg" x={180} y={52}>لإعداد الجهاز</Mid>
      <g data-node="device">
        <Box c="router" x={240} y={6} w={116} h={56} />
        <Mid c="node-label is-inverse" x={298} y={25} s={14}>‏جهاز Cisco</Mid>
        <Mid c="node-label is-inverse" x={298} y={46} s={12}>سويتش أو راوتر</Mid>
      </g>
      {IDEAS.map((idea, i) => (
        <g key={i} data-idea={i}>
          <Box c="seg is-v6" x={4} y={80 + i * 39} w={352} h={32} r={6} />
          <circle className="eb-visual-dot" cx={338} cy={96 + i * 39} r={4} />
          <End x={326} y={96 + i * 39}>{idea}</End>
        </g>
      ))}
    </Frame>
  );
}
