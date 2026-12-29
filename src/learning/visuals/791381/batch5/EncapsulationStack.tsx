import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, End, Fade, Frame, Start, Title } from "../../kit";

/**
 * «تجزئة البيانات في OSI» (Book 791381, PDF 116; PDF 240) — each layer adds a wrapper («غلاف») and the whole gets a new name:
 * Transport = Segment, Network = Packet, Data Link = Frame; the Frame then leaves as Bits on the cable. Motion TEACHES the
 * nesting, strictly in order and one-shot (wrapper N before wrapper N+1). Reduced motion ⇒ all wrappers nested. Book scope
 * only: names + order + the address each header carries, no header byte layout.
 */
export default function EncapsulationStack({ reducedMotion, ...svg }: LearningVisualProps) {
  const wrap = (id: string, x: number, y: number, w: number, h: number, name: string, adds: string, begin: string) => (
    <g data-wrap={id} opacity={reducedMotion ? 1 : 0}>
      <Box c="seg is-v4" x={x} y={y} w={w} h={h} style={{ strokeWidth: 2 }} />
      <Start c="token" x={x + 12} y={y + 15} s={13.5}>{name}</Start>
      <End x={x + w - 12} y={y + 15}>{adds}</End>
      {!reducedMotion && <Fade id={id} begin={begin} dur="0.9s" values="0;1;1" keyTimes="0;0.6;1" fill="freeze" />}
    </g>
  );
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 266">
      <Title>‏كل طبقة تضيف غلافًا حول ما قبله</Title>
      {wrap("encFrame", 14, 32, 352, 160, "Frame", "ربط البيانات: عنوان MAC", "encPacket.end")}
      {wrap("encPacket", 34, 62, 312, 122, "Packet", "الشبكة: عنوان IP", "encSegment.end")}
      {wrap("encSegment", 54, 92, 272, 84, "Segment", "النقل: رقم المنفذ", "0.2s")}
      {/* Data — always present at the core */}
      <Cell c="node is-target" x={140} y={126} w={100} h={40} r={6} s={15}>Data</Cell>
      <g data-bits="1" opacity={reducedMotion ? 1 : 0}>
        <path d="M 190 194 V 206 m -6 0 h 12 l -6 8 z" style={{ fill: "var(--eb-primary-strong)", stroke: "var(--eb-primary-strong)", strokeWidth: 2 }} />
        <Cell c="bit" x={84} y={216} w={212} h={24} r={5} t="token" s={13}>Bits: 1 0 1 1 0 0 1 0</Cell>
        {!reducedMotion && <Fade begin="encFrame.end" dur="0.6s" values="0;1" fill="freeze" />}
      </g>
      <Base c="caption-svg" x={190} y={257}>‏على الكابل تصبح الرسالة بتات: 0 و 1</Base>
    </Frame>
  );
}
