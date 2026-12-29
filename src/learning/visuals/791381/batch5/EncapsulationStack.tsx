import type { LearningVisualProps } from "../../types";

/**
 * «تجزئة البيانات في OSI» (Book 791381, PDF 116; PDF 240) — each layer adds a wrapper («غلاف») and the whole gets a new name:
 * Transport = Segment, Network = Packet, Data Link = Frame; the Frame then leaves as Bits on the cable. Motion TEACHES the
 * nesting, strictly in order and one-shot (wrapper N before wrapper N+1). Reduced motion ⇒ all wrappers nested. Book scope
 * only: names + order + the address each header carries, no header byte layout.
 */
export default function EncapsulationStack({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  const wrap = (id: string, x: number, y: number, w: number, h: number, name: string, adds: string, begin: string) => (
    <g data-wrap={id} opacity={reducedMotion ? 1 : 0}>
      <rect className="eb-visual-seg is-v4" x={x} y={y} width={w} height={h} rx="8" style={{ strokeWidth: 2 }} />
      <text className="eb-visual-token" x={x + 12} y={y + 15} dominantBaseline="central" style={{ fontSize: 13.5 }}>{name}</text>
      <text className="eb-visual-node-label" x={x + w - 12} y={y + 15} textAnchor="end" dominantBaseline="central">{adds}</text>
      {!reducedMotion && <animate id={id} attributeName="opacity" begin={begin} dur="0.9s" values="0;1;1" keyTimes="0;0.6;1" fill="freeze" />}
    </g>
  );
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 266"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>‏كل طبقة تضيف غلافًا حول ما قبله</text>
      {wrap("encFrame", 14, 32, 352, 160, "Frame", "ربط البيانات: عنوان MAC", "encPacket.end")}
      {wrap("encPacket", 34, 62, 312, 122, "Packet", "الشبكة: عنوان IP", "encSegment.end")}
      {wrap("encSegment", 54, 92, 272, 84, "Segment", "النقل: رقم المنفذ", "0.2s")}
      {/* Data — always present at the core */}
      <rect className="eb-visual-node is-target" x="140" y="126" width="100" height="40" rx="6" />
      <text className="eb-visual-node-label" x="190" y="146" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>Data</text>
      <g data-bits="1" opacity={reducedMotion ? 1 : 0}>
        <path d="M 190 194 V 206 m -6 0 h 12 l -6 8 z" style={{ fill: "var(--eb-primary-strong)", stroke: "var(--eb-primary-strong)", strokeWidth: 2 }} />
        <rect className="eb-visual-bit" x="84" y="216" width="212" height="24" rx="5" />
        <text className="eb-visual-token" x="190" y="228" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 13 }}>Bits: 1 0 1 1 0 0 1 0</text>
        {!reducedMotion && <animate attributeName="opacity" begin="encFrame.end" dur="0.6s" values="0;1" fill="freeze" />}
      </g>
      <text className="eb-visual-caption-svg" x="190" y="257" textAnchor="middle">‏على الكابل تصبح الرسالة بتات: 0 و 1</text>
    </svg>
  );
}
