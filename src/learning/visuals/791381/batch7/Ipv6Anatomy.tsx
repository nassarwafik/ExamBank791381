import type { LearningVisualProps } from "../../types";
import { Box, Cell, Frame, Wire, Mid, Start } from "../../kit";

/**
 * «IPv6 — عنوان الجيل الجديد» (Book 791381, PDF 166) — the two lengths drawn to scale: IPv4 is 32 bits, IPv6 is 128
 * bits, four times as long, written with the sixteen hexadecimal digits. Static. Scope of PDF 166 only: no example
 * address and no compression (PDF 167).
 */
export default function Ipv6Anatomy(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 190">
      <g data-proto="ipv4">
        <Start x={8} y={12} s={14}>IPv4</Start>
        <Cell c="seg is-v4" x={8} y={24} w={86} h={30} r={5}>32 بت</Cell>
      </g>
      <g data-proto="ipv6">
        <Start x={8} y={72} s={14}>IPv6</Start>
        <Box c="seg is-v6" x={8} y={84} w={344} h={30} r={5} />
        {[94, 180, 266].map(x => <Wire key={x} c="divider" x1={x} y1={84} x2={x} y2={x === 180 ? 91 : 114} style={{ stroke: "var(--eb-info)" }} />)}
        <Mid x={180} y={99}>128 بت = 4 مرات 32</Mid>
      </g>
      <Mid c="caption-svg" x={180} y={138} s={13}>‏يُكتب بالميزان السادس عشر Hexadecimal</Mid>
      {"0123456789abcdef".split("").map((d, i) => (
        <g key={d}>
          <Cell c={"seg " + (i > 9 ? "is-v6" : "")} x={8.5 + i * 21.5} y={154} w={20} h={26} r={4} t="token" s={14}>{d}</Cell>
        </g>
      ))}
    </Frame>
  );
}
