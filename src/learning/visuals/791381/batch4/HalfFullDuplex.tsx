import type { LearningVisualProps } from "../../types";

/**
 * «Half Duplex / Full Duplex» (Book 791381, PDF 103) — Half Duplex can carry traffic BOTH ways but only ONE direction
 * at a time; Full Duplex carries both directions SIMULTANEOUSLY. The MOTION is the whole point: on the Half side the
 * A→B and B→A packets are strictly sequenced (one finishes before the other starts, on a single shared line); on the
 * Full side both directions animate at the same time on two lanes. Reduced motion ⇒ one packet against two packets.
 */
export default function HalfFullDuplex({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  const row = (top: number, name: string, ar: string) => (
    <>
      <text className="eb-visual-row-label" x="8" y={top + 18} textAnchor="start" style={{ fontSize: 16 }}>{name}</text>
      <text className="eb-visual-node-label" x="372" y={top + 18} textAnchor="end" style={{ fontSize: 15 }}>{ar}</text>
      {([["A", 8], ["B", 318]] as const).map(([l, x]) => (
        <g key={l}>
          <rect className="eb-visual-node" x={x} y={top + 32} width="54" height="56" rx="8" />
          <text className="eb-visual-node-label" x={x + 27} y={top + 60} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 19 }}>{l}</text>
        </g>
      ))}
    </>
  );
  const sq = <rect x="-9" y="-7" width="18" height="14" rx="3" />, dot = <circle r="7" />;
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 206"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {/* ── HALF DUPLEX — one shared line, one direction at a time ── */}
      <path className="eb-visual-link is-strong" fill="none" d="M 66 60 H 314 m -10 -6 l 10 6 l -10 6 M 76 54 l -10 6 l 10 6" />
      {!reducedMotion ? (
        <>
          <g className="eb-visual-packet" opacity="0"><set attributeName="opacity" to="1" begin="0s;halfBA.end" dur="1.6s" />{sq}<animateMotion id="halfAB" begin="0s;halfBA.end" dur="1.6s" path="M 56 60 L 324 60" /></g>
          <g className="eb-visual-dot is-response" opacity="0"><set attributeName="opacity" to="1" begin="halfAB.end" dur="1.6s" />{dot}<animateMotion id="halfBA" begin="halfAB.end" dur="1.6s" path="M 324 60 L 56 60" /></g>
        </>
      ) : (
        <rect className="eb-visual-packet-static" x="140" y="53" width="18" height="14" rx="3" />
      )}
      {row(0, "Half Duplex", "اتجاه واحد في كل مرة")}
      <line className="eb-visual-divider" x1="4" y1="100" x2="376" y2="100" />
      {/* ── FULL DUPLEX — two lanes, both directions at once ── */}
      <path className="eb-visual-link is-strong" fill="none" d="M 64 155 H 314 m -10 -6 l 10 6 l -10 6" />
      <path className="eb-visual-link is-strong" fill="none" d="M 316 179 H 66 m 10 -6 l -10 6 l 10 6" />
      {!reducedMotion ? (
        <>
          <g data-full-dir="1" className="eb-visual-packet">{sq}<animateMotion id="fullAB" begin="0s" dur="2s" repeatCount="indefinite" path="M 56 155 L 324 155" /></g>
          <g data-full-dir="1" className="eb-visual-dot is-response">{dot}<animateMotion id="fullBA" begin="0s" dur="2s" repeatCount="indefinite" path="M 324 179 L 56 179" /></g>
        </>
      ) : (
        <>
          <rect data-full-dir="1" className="eb-visual-packet-static" x="140" y="148" width="18" height="14" rx="3" />
          <circle data-full-dir="1" className="eb-visual-dot is-response" cx="232" cy="179" r="7" />
        </>
      )}
      {row(107, "Full Duplex", "الاتجاهان في نفس الوقت")}
    </svg>
  );
}
