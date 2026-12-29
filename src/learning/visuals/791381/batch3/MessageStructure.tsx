import type { LearningVisualProps } from "../../types";
import { Box, End, Frame, Mid, Txt } from "../../kit";

/**
 * «مبنى الرسائل في الشبكات» (Book 791381, PDF 73) — a network message carries addressing fields BEFORE its data. The
 * page's worked Unicast example PC1 → PC2: the MAC header (الهدف ثم المصدر), then the IP header (المصدر ثم الهدف), then
 * the data. The fields are numbered in the order they stand in the message and stacked, so every full address is readable.
 * Motion: a highlight goes through the fields in that order. Reduced motion ⇒ a static message.
 */
const FIELDS = [
  { ar: "MAC الهدف", v: "B4:11:C2:07:9E:31", who: "كرت PC2" },
  { ar: "MAC المصدر", v: "A0:02:AF:2D:10:22", who: "كرت PC1" },
  { ar: "IP المصدر", v: "192.168.1.10", who: "PC1" },
  { ar: "IP الهدف", v: "192.168.1.20", who: "PC2" },
];
const H = 34, GAP = 5, Y0 = 32;
export default function MessageStructure({ reducedMotion, ...svg }: LearningVisualProps) {
  const yOf = (i: number) => Y0 + i * (H + GAP);
  const row = (i: number, cls: string) => (
    <Box c={"seg " + cls} x={34} y={yOf(i)} w={338} h={H} r={6}>
      {/* one field at a time takes a thick border: 5 fields, 0.8 s each */}
      {!reducedMotion && <animate attributeName="stroke-width" dur="4s" begin={`${i * 0.8}s`} repeatCount="indefinite" values="4;4;1.2;1.2" keyTimes="0;0.18;0.22;1" />}
    </Box>
  );
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 230">
      <Txt x={372} y={20} textAnchor="end" s={15}>رسالة Unicast من PC1 إلى PC2</Txt>
      {FIELDS.map((f, i) => (
        <g key={i}>
          {row(i, "is-v4")}
          <End c="caption-svg" x={362} y={yOf(i) + H / 2} s={14}>{f.ar}</End>
          <Txt c="token" x={44} y={yOf(i) + H / 2} textAnchor="start" dominantBaseline="central" s={15}>{f.v}</Txt>
          <Mid c="caption-svg" x={238} y={yOf(i) + H / 2} s={13}>{f.who}</Mid>
        </g>
      ))}
      {row(4, "is-v6")}
      <Mid x={203} y={yOf(4) + H / 2} s={15}>البيانات</Mid>
      {[0, 1, 2, 3, 4].map(i => <Mid key={i} c="token" x={17} y={yOf(i) + H / 2} s={15}>{i + 1}</Mid>)}
    </Frame>
  );
}
