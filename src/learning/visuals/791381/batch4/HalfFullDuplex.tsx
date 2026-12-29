import type { LearningVisualProps } from "../../types";
import { Box, Cell, Frame, Group, Wire, Link, Msg, Show, Txt } from "../../kit";

/**
 * «Half Duplex / Full Duplex» (Book 791381, PDF 103) — Half Duplex can carry traffic BOTH ways but only ONE direction
 * at a time; Full Duplex carries both directions SIMULTANEOUSLY. The MOTION is the whole point: on the Half side the
 * A→B and B→A packets are strictly sequenced (one finishes before the other starts, on a single shared line); on the
 * Full side both directions animate at the same time on two lanes. Reduced motion ⇒ one packet against two packets.
 */
export default function HalfFullDuplex({ reducedMotion, ...svg }: LearningVisualProps) {
  const row = (top: number, name: string, ar: string) => (
    <>
      <Txt c="row-label" x={8} y={top + 18} textAnchor="start" s={16}>{name}</Txt>
      <Txt x={372} y={top + 18} textAnchor="end" s={15}>{ar}</Txt>
      {([["A", 8], ["B", 318]] as const).map(([l, x]) => (
        <g key={l}>
          <Cell c="node" x={x} y={top + 32} w={54} h={56} s={19}>{l}</Cell>
        </g>
      ))}
    </>
  );
  const sq = <Msg />, dot = <circle r={7} />;
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 206">
      {/* ── HALF DUPLEX — one shared line, one direction at a time ── */}
      <Link d="M 66 60 H 314 m -10 -6 l 10 6 l -10 6 M 76 54 l -10 6 l 10 6" />
      {!reducedMotion ? (
        <>
          <Group c="packet" opacity="0"><Show begin="0s;halfBA.end" dur="1.6s" />{sq}<animateMotion id="halfAB" begin="0s;halfBA.end" dur="1.6s" path="M 56 60 L 324 60" /></Group>
          <Group c="dot is-response" opacity="0"><Show begin="halfAB.end" dur="1.6s" />{dot}<animateMotion id="halfBA" begin="halfAB.end" dur="1.6s" path="M 324 60 L 56 60" /></Group>
        </>
      ) : (
        <Box c="packet-static" x={140} y={53} w={18} h={14} r={3} />
      )}
      {row(0, "Half Duplex", "اتجاه واحد في كل مرة")}
      <Wire c="divider" x1={4} y1={100} x2={376} y2={100} />
      {/* ── FULL DUPLEX — two lanes, both directions at once ── */}
      <Link d="M 64 155 H 314 m -10 -6 l 10 6 l -10 6" />
      <Link d="M 316 179 H 66 m 10 -6 l -10 6 l 10 6" />
      {!reducedMotion ? (
        <>
          <Group data-full-dir="1" c="packet">{sq}<animateMotion id="fullAB" begin="0s" dur="2s" repeatCount="indefinite" path="M 56 155 L 324 155" /></Group>
          <Group data-full-dir="1" c="dot is-response">{dot}<animateMotion id="fullBA" begin="0s" dur="2s" repeatCount="indefinite" path="M 324 179 L 56 179" /></Group>
        </>
      ) : (
        <>
          <Box data-full-dir="1" c="packet-static" x={140} y={148} w={18} h={14} r={3} />
          <circle data-full-dir="1" className="eb-visual-dot is-response" cx={232} cy={179} r={7} />
        </>
      )}
      {row(107, "Full Duplex", "الاتجاهان في نفس الوقت")}
    </Frame>
  );
}
