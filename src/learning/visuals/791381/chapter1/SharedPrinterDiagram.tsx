import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Frame, Line, Link, Mid } from "../../kit";

/**
 * «حسنات الشبكة» (Book 791381, PDF 10) — the book's own example: several computers SHARE one printer over the
 * network instead of buying a printer per device. Three computers join one network and a single arrow leaves it to the
 * printer; print-job dots go computer → network → printer. Reduced motion ⇒ no dots (devices + arrows).
 */
const PCS = [40, 120, 200];
const MID = { x: 190, y: 120 };
const PRINTER = { x: 322, y: 120 };

export default function SharedPrinterDiagram({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 240">
      {PCS.map((y, i) => <Line key={"pl" + i} x1={60} y1={y} x2={MID.x} y2={MID.y} />)}
      <Link d={`M ${MID.x} ${MID.y} H 272 m -9 -6 l 9 6 l -9 6`} />
      {/* print-job pulses (motion), under the boxes */}
      {!reducedMotion && PCS.map((y, i) => (
        <circle key={"j" + i} className="eb-visual-dot" r={6}>
          <animateMotion dur="3s" begin={`${-i}s`} repeatCount="indefinite" path={`M 60 ${y} L ${MID.x} ${MID.y} L ${PRINTER.x - 40} ${PRINTER.y}`} />
        </circle>
      ))}
      {PCS.map((y, i) => (
        <g key={"pc" + i}>
          <Cell c="node" x={8} y={y - 24} w={88} h={48} s={15}>{`حاسوب ${i + 1}`}</Cell>
        </g>
      ))}
      <circle className="eb-visual-hub" cx={MID.x} cy={MID.y} r={34} />
      <Mid c="hub-label" x={MID.x} y={MID.y} s={16}>شبكة</Mid>
      {/* the one shared printer: paper, body, slot */}
      <Box c="node" x={PRINTER.x - 26} y={PRINTER.y - 58} w={52} h={30} r={2} />
      <Box c="printer" x={PRINTER.x - 48} y={PRINTER.y - 34} w={96} h={68} r={10} />
      <Box c="printer-slot" x={PRINTER.x - 30} y={PRINTER.y - 22} w={60} h={10} r={3} />
      <Mid x={PRINTER.x} y={PRINTER.y + 10} s={15}>طابعة</Mid>
      <Base c="caption-svg" x={PRINTER.x} y={PRINTER.y + 56} s={13.5}>واحدة للجميع</Base>
    </Frame>
  );
}
