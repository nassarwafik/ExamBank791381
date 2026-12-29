import type { LearningVisualProps } from "../../types";
import { Box, Frame, Wire, Mid } from "../../kit";

/**
 * «IP مقابل MAC — مستوى الملخّص» (Book 791381, PDF 231) — IP is a LOGICAL address (32 bit, four parts) that changes
 * with the network; MAC is a PHYSICAL address (48 bit, six Hex pairs) fixed in the card. The blocks draw both lengths
 * to the same scale. Static. Scope: the logical / physical and 32 / 48 bit distinction only — no address-resolution
 * mechanics.
 */
const SIDES = [
  { key: "ip", name: "IP", kind: "عنوان منطقي", bits: "32 bit", parts: 4, split: "أربع خانات", rows: ["يتغيّر بتغيّر الشبكة", "يحدّد الجهاز على الشبكة"], cls: "is-v4" },
  { key: "mac", name: "MAC", kind: "عنوان فيزيائي", bits: "48 bit", parts: 6, split: "‏ستة أزواج Hex", rows: ["ثابت في بطاقة الشبكة", "يحدّد البطاقة نفسها"], cls: "is-v6" },
];
export default function IpVsMacSummary(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 202">
      {SIDES.map((s, i) => {
        const x = 4 + i * 180, c = x + 86;
        return (
          <g key={s.key} data-side={s.key}>
            <Box c="seg" x={x} y={4} w={172} h={194} r={9} />
            <Mid x={c} y={24} s={18}>{s.name}</Mid>
            <Mid x={c} y={47} s={14}>{s.kind}</Mid>
            {Array.from({ length: s.parts }, (_, k) => (
              <Box key={k} c={"seg " + s.cls} x={c - s.parts * 13 + k * 26 + 1} y={64} w={24} h={20} r={3} />
            ))}
            <Mid c="token" x={c} y={102} s={15}>{s.bits}</Mid>
            <Mid c="caption-svg" x={c} y={122}>{s.split}</Mid>
            <Wire c="link" x1={x + 14} y1={138} x2={x + 158} y2={138} />
            {s.rows.map((r, j) => <Mid key={r} x={c} y={156 + j * 24}>{r}</Mid>)}
          </g>
        );
      })}
    </Frame>
  );
}
