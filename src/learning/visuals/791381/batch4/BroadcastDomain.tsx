import type { LearningVisualProps } from "../../types";

/**
 * «Broadcast Domain» (Book 791381, PDF 100) — a broadcast sent inside a switch domain reaches ALL devices in that
 * same broadcast domain. Motion TEACHES the fan-out and is causal: the broadcast first travels from the source up to
 * the switch, and ONLY THEN fans out to every device at once (each device is reached). Reduced motion ⇒ a still frame
 * with a copy on each of the four arrows. (Router splitting is NOT shown — that is the PDF-101 interactive.)
 */
const SW = { x: 190, y: 136 };
const SRC = { x: 190, y: 212 };
const TARGETS = [{ x: 55, y: 60 }, { x: 145, y: 60 }, { x: 235, y: 60 }, { x: 325, y: 60 }];
/** an arrow from (x1,y1) to (x2,y2) */
const arrow = (x1: number, y1: number, x2: number, y2: number) => {
  const a = Math.atan2(y2 - y1, x2 - x1), h = (s: number) => `${x2 - 10 * Math.cos(a + s)} ${y2 - 10 * Math.sin(a + s)}`;
  return `M ${x1} ${y1} L ${x2} ${y2} M ${h(0.5)} L ${x2} ${y2} L ${h(-0.5)}`;
};
export default function BroadcastDomain({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 250"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <rect className="eb-visual-zone" x="4" y="4" width="372" height="242" rx="16" />
      <text className="eb-visual-zone-label" x="362" y="26" textAnchor="end" style={{ fontSize: 16 }}>مجال بث واحد</text>
      {TARGETS.map((t, i) => <path key={i} className="eb-visual-link is-strong" fill="none" d={arrow(SW.x, SW.y, t.x + (SW.x - t.x) * 0.32, t.y + 24)} />)}
      <path className="eb-visual-link is-strong" fill="none" d={arrow(SRC.x, SRC.y, SW.x, SW.y + 24)} />
      {/* causal motion: source → switch first, then fan-out to ALL devices; a copy is shown only while it travels */}
      {!reducedMotion ? (
        <>
          <g className="eb-visual-packet" opacity="0"><set attributeName="opacity" to="1" begin="0s;bcFan0.end" dur="1s" /><rect x="-8" y="-7" width="16" height="14" rx="3" /><animateMotion id="bcUp" begin="0s;bcFan0.end" dur="1s" path={`M ${SRC.x} ${SRC.y} L ${SW.x} ${SW.y}`} /></g>
          {TARGETS.map((t, i) => (
            <g key={i} data-recv="1" className="eb-visual-packet" opacity="0">
              <set attributeName="opacity" to="1" begin="bcUp.end" dur="1.4s" />
              <rect x="-8" y="-7" width="16" height="14" rx="3" />
              <animateMotion id={i === 0 ? "bcFan0" : undefined} begin="bcUp.end" dur="1.4s" path={`M ${SW.x} ${SW.y} L ${t.x} ${t.y}`} />
            </g>
          ))}
        </>
      ) : (
        TARGETS.map((t, i) => <rect key={i} data-recv="1" className="eb-visual-packet-static" x={SW.x + (t.x - SW.x) * 0.45 - 8} y={SW.y + (t.y - SW.y) * 0.45 - 7} width="16" height="14" rx="3" />)
      )}
      {TARGETS.map((t, i) => (
        <g key={"t" + i}>
          <rect className="eb-visual-node is-target" x={t.x - 40} y={t.y - 22} width="80" height="44" rx="7" />
          <text className="eb-visual-node-label" x={t.x} y={t.y - 9} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>{`PC${i + 2}`}</text>
          <text className="eb-visual-caption-svg" x={t.x} y={t.y + 10} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 13 }}>يستقبل</text>
        </g>
      ))}
      <rect className="eb-visual-switch-box" x={SW.x - 40} y={SW.y - 21} width="80" height="42" rx="7" />
      <text className="eb-visual-node-label is-inverse" x={SW.x} y={SW.y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 17 }}>Switch</text>
      <rect className="eb-visual-node" x={SRC.x - 40} y={SRC.y - 24} width="80" height="48" rx="7" />
      <text className="eb-visual-node-label" x={SRC.x} y={SRC.y - 9} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>PC1</text>
      <text className="eb-visual-caption-svg" x={SRC.x} y={SRC.y + 11} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 13 }}>المرسِل</text>
    </svg>
  );
}
