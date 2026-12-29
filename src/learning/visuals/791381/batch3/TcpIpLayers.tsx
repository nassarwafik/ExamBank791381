import type { LearningVisualProps } from "../../types";
import { Base, Box, End, Frame, Group, Link, Msg, Txt } from "../../kit";

/**
 * «طبقات TCP/IP الأربع» (Book 791381, PDF 82) — the TCP/IP model's four layers, numbered by the book top→bottom as
 * 4 Application, 3 Transport, 2 Internet, 1 Link, with the page's Arabic names. Motion: a data unit travels DOWN beside the
 * stack 4 → 3 → 2 → 1 (the direction data takes as it is sent), along a downward arrow named «إرسال». Reduced motion ⇒ the
 * unit rests at the Application layer.
 */
const LAYERS = [
  { n: 4, en: "Application", ar: "التطبيق" },
  { n: 3, en: "Transport", ar: "النقل" },
  { n: 2, en: "Internet", ar: "الإنترنت" },
  { n: 1, en: "Link", ar: "الربط" },
];
const X = 62, W = 312, H = 44, GAP = 8, Y0 = 6;
export default function TcpIpLayers({ reducedMotion, ...svg }: LearningVisualProps) {
  const yOf = (i: number) => Y0 + i * (H + GAP);
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 212">
      {LAYERS.map((l, i) => (
        <g key={l.en}>
          <Box c="seg is-v4" x={X} y={yOf(i)} w={W} h={H} r={7} />
          <Txt c="token" x={X + 14} y={yOf(i) + H / 2} textAnchor="start" dominantBaseline="central" s={17}>{l.n}. {l.en}</Txt>
          <End x={X + W - 14} y={yOf(i) + H / 2} s={16}>{l.ar}</End>
        </g>
      ))}
      {/* the sending direction, and the data unit going down it */}
      <Base c="caption-svg" x={28} y={20} s={14}>إرسال</Base>
      <Link d={`M 28 30 V ${yOf(3) + H - 2} m -7 -10 l 7 10 l 7 -10`} />
      {!reducedMotion ? (
        <Group c="packet">
          <Msg h={18} />
          <animateMotion dur="4.8s" repeatCount="indefinite" path={`M 28 38 L 28 ${yOf(3) + H / 2}`} />
        </Group>
      ) : (
        <Box c="packet-static" x={19} y={32} w={18} h={18} r={3} />
      )}
    </Frame>
  );
}
