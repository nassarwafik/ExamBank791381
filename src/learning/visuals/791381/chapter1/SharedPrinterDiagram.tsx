import type { LearningVisualProps } from "../../types";

/**
 * «حسنات الشبكة» (Book 791381, PDF 10) — the book's own example: several computers SHARE one printer over the
 * network instead of buying a printer per device. Three computers join one network and a single arrow leaves it to the
 * printer; print-job dots go computer → network → printer. Reduced motion ⇒ no dots (devices + arrows).
 */
const PCS = [40, 120, 200];
const MID = { x: 190, y: 120 };
const PRINTER = { x: 322, y: 120 };

export default function SharedPrinterDiagram({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg
      className={"eb-visual" + (className ? " " + className : "")}
      viewBox="0 0 380 240" role="img" aria-label={ariaLabel}
      xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet"
    >
      {PCS.map((y, i) => <line key={"pl" + i} className="eb-visual-link is-strong" x1="60" y1={y} x2={MID.x} y2={MID.y} />)}
      <path className="eb-visual-link is-strong" fill="none" d={`M ${MID.x} ${MID.y} H 272 m -9 -6 l 9 6 l -9 6`} />
      {/* print-job pulses (motion), under the boxes */}
      {!reducedMotion && PCS.map((y, i) => (
        <circle key={"j" + i} className="eb-visual-dot" r="6">
          <animateMotion dur="3s" begin={`${-i}s`} repeatCount="indefinite" path={`M 60 ${y} L ${MID.x} ${MID.y} L ${PRINTER.x - 40} ${PRINTER.y}`} />
        </circle>
      ))}
      {PCS.map((y, i) => (
        <g key={"pc" + i}>
          <rect className="eb-visual-node" x="8" y={y - 24} width="88" height="48" rx="8" />
          <text className="eb-visual-node-label" x="52" y={y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>{`حاسوب ${i + 1}`}</text>
        </g>
      ))}
      <circle className="eb-visual-hub" cx={MID.x} cy={MID.y} r="34" />
      <text className="eb-visual-hub-label" x={MID.x} y={MID.y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 16 }}>شبكة</text>
      {/* the one shared printer: paper, body, slot */}
      <rect className="eb-visual-node" x={PRINTER.x - 26} y={PRINTER.y - 58} width="52" height="30" rx="2" />
      <rect className="eb-visual-printer" x={PRINTER.x - 48} y={PRINTER.y - 34} width="96" height="68" rx="10" />
      <rect className="eb-visual-printer-slot" x={PRINTER.x - 30} y={PRINTER.y - 22} width="60" height="10" rx="3" />
      <text className="eb-visual-node-label" x={PRINTER.x} y={PRINTER.y + 10} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>طابعة</text>
      <text className="eb-visual-caption-svg" x={PRINTER.x} y={PRINTER.y + 56} textAnchor="middle" style={{ fontSize: 13.5 }}>واحدة للجميع</text>
    </svg>
  );
}
