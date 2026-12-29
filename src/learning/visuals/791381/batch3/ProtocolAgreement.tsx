import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Frame, Group, Line, Link, Mid, Msg, Txt } from "../../kit";

/**
 * «أهم البروتوكولات — الفكرة» (Book 791381, PDF 87) — this page introduces only the IDEA of a protocol: a set of
 * agreed rules (a shared language) that two devices both follow so they understand each other; every network service
 * has a protocol with a clear job. The specific protocol NAMES are taught on later pages and are deliberately NOT shown
 * here. Motion: a message travels from device 1 through the shared rules to device 2. Below, the generic job categories the
 * page mentions (نقل/تصفح/بريد/أمان). Reduced motion ⇒ still.
 */
const JOBS = ["نقل", "تصفّح", "بريد", "أمان"];
export default function ProtocolAgreement({ reducedMotion, ...svg }: LearningVisualProps) {
  const device = (x: number, label: string) => (
    <g>
      <Cell c="node" x={x - 40} y={10} w={80} h={60} s={16}>{label}</Cell>
    </g>
  );
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 190">
      <Link d="M 88 40 H 118 m -9 -5 l 9 5 l -9 5" />
      <Link d="M 260 40 H 290 m -9 -5 l 9 5 l -9 5" />
      {!reducedMotion ? (
        <Group c="packet"><Msg /><animateMotion dur="3.4s" repeatCount="indefinite" path="M 74 40 L 306 40" /></Group>
      ) : (
        <Box c="packet-static" x={90} y={33} w={18} h={14} r={3} />
      )}
      {/* the shared agreed-rules band in the middle (the protocol) */}
      <Box c="seg is-v4" x={120} y={10} w={140} h={60} r={9} style={{ strokeWidth: 2.5 }} />
      <Mid x={190} y={30} s={17}>بروتوكول</Mid>
      <Mid c="caption-svg" x={190} y={54} s={14}>قواعد متّفق عليها</Mid>
      {device(46, "جهاز 1")}
      {device(334, "جهاز 2")}
      <Base c="caption-svg" x={190} y={96} s={14}>يفهم كلٌّ منهما الآخر لأنهما يتّبعان القواعد نفسها</Base>
      <Line c="divider" x1={6} y1={110} x2={374} y2={110} />
      {/* generic job categories the page mentions — NOT specific protocol names */}
      <Txt c="caption-svg" x={374} y={132} textAnchor="end" s={14}>لكل خدمة بروتوكول بمهمة واضحة:</Txt>
      {JOBS.map((j, i) => (
        <g key={j}>
          <Cell c="node" x={290 - i * 95} y={144} w={84} h={36} r={7} s={15}>{j}</Cell>
        </g>
      ))}
    </Frame>
  );
}
