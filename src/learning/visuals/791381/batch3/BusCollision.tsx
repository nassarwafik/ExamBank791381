import type { LearningVisualProps } from "../../types";

/**
 * «مشكلة Bus / التصادم» (Book 791381, PDF 59) — in a Bus every device shares ONE line; if two devices send at the
 * same instant, their data meet on that shared line and collide (Collision), the data is corrupted and re-sent.
 * Motion: two packets travel from opposite ends toward the middle, and only when they meet does the burst appear. Reduced
 * motion ⇒ both packets parked either side of a static collision burst.
 */
const BUS_Y = 112;
export default function BusCollision({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  const pc = (x: number, label: string, sends: boolean) => (
    <g key={label}>
      <line className={"eb-visual-link" + (sends ? " is-strong" : "")} x1={x} y1="50" x2={x} y2={BUS_Y} />
      <rect className="eb-visual-node" x={x - 40} y="6" width="80" height="50" rx="7" />
      <text className="eb-visual-node-label" x={x} y="22" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>{label}</text>
      <text className="eb-visual-caption-svg" x={x} y="42" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 13 }}>{sends ? "يرسل" : "لا يرسل"}</text>
    </g>
  );
  const run = { dur: "3s", repeatCount: "indefinite", keyPoints: "0;1;1", keyTimes: "0;0.6;1", calcMode: "linear" as const };
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 190"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {/* the single shared bus line */}
      <line className="eb-visual-link is-strong" x1="10" y1={BUS_Y} x2="370" y2={BUS_Y} style={{ strokeWidth: 5 }} />
      {!reducedMotion ? (
        <>
          <g className="eb-visual-packet"><rect x="-9" y="-8" width="18" height="16" rx="3" /><animateMotion {...run} path={`M 50 54 L 50 ${BUS_Y} L 181 ${BUS_Y}`} /></g>
          <g className="eb-visual-packet"><rect x="-9" y="-8" width="18" height="16" rx="3" /><animateMotion {...run} path={`M 330 54 L 330 ${BUS_Y} L 199 ${BUS_Y}`} /></g>
        </>
      ) : (
        <>
          <rect className="eb-visual-packet-static" x="146" y={BUS_Y - 8} width="18" height="16" rx="3" />
          <rect className="eb-visual-packet-static" x="216" y={BUS_Y - 8} width="18" height="16" rx="3" />
        </>
      )}
      {pc(50, "PC1", true)}
      {pc(190, "PC2", false)}
      {pc(330, "PC3", true)}
      {/* collision burst at the meeting point */}
      <g opacity={reducedMotion ? 1 : 0}>
        <path className="eb-visual-pin" d={`M190 ${BUS_Y - 26} l6 13 14 -7 -6 14 13 6 -13 6 6 14 -14 -7 -6 13 -6 -13 -14 7 6 -14 -13 -6 13 -6 -6 -14 14 7 z`} />
        {!reducedMotion && <animate attributeName="opacity" dur="3s" repeatCount="indefinite" values="0;0;1;1" keyTimes="0;0.57;0.62;1" />}
      </g>
      <text className="eb-visual-node-label" x="190" y="158" textAnchor="middle" style={{ fontSize: 16, fill: "var(--eb-danger-tx)" }}>تصادم Collision</text>
      <text className="eb-visual-caption-svg" x="190" y="180" textAnchor="middle" style={{ fontSize: 13.5 }}>تتلف البيانات ويُعاد الإرسال</text>
      <text className="eb-visual-caption-svg" x="372" y="138" textAnchor="end" style={{ fontSize: 13 }}>خط واحد مشترك</text>
    </svg>
  );
}
