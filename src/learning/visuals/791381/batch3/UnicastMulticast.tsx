import type { LearningVisualProps } from "../../types";

/**
 * «Unicast و Multicast» (Book 791381, PDF 68) — the page's worked contrast: browsing a site is Unicast (one source →
 * one target), while a video stream is Multicast (one source → a chosen GROUP only, never everyone). THE MOTION
 * TEACHES IT: the Unicast panel animates a packet to its single target; the Multicast panel animates a packet to EACH
 * selected group member and NONE to the excluded device, which says «لا يستقبل» as in the book's drawing. Reduced motion ⇒
 * still packets on the receivers' lines.
 */
const TY = [66, 112, 158] as const;   // three target y positions per panel
export default function UnicastMulticast({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  const panel = (ox: number, title: string, eg: string, targets: number[], key: string) => {
    const sx = ox + 27, sy = TY[1], tx = ox + 98;
    return (
      <g data-panel={key}>
        <text className="eb-visual-row-label" x={ox + 89} y="18" textAnchor="middle" style={{ fontSize: 17 }}>{title}</text>
        <text className="eb-visual-caption-svg" x={ox + 89} y="38" textAnchor="middle" style={{ fontSize: 14 }}>{eg}</text>
        {TY.map((ty, t) => {
          const on = targets.includes(t);
          return <line key={t} className={"eb-visual-link" + (on ? " is-strong" : "")} x1={sx} y1={sy} x2={tx} y2={ty} strokeDasharray={on ? undefined : "4 5"} style={on ? undefined : { stroke: "var(--eb-muted)" }} />;
        })}
        {/* one packet per SELECTED target (never to the excluded member) */}
        {targets.map(t => (reducedMotion
          ? <rect key={t} className="eb-visual-packet-static" x={ox + 70} y={sy + (TY[t] - sy) * 0.72 - 6} width="14" height="12" rx="2" />
          : (
            <g key={t} data-mt="1" className="eb-visual-packet">
              <rect x="-7" y="-6" width="14" height="12" rx="2" />
              <animateMotion dur="2.6s" repeatCount="indefinite" path={`M ${sx + 14} ${sy} L ${tx + 8} ${TY[t]}`} />
            </g>
          )))}
        <rect className="eb-visual-hub" x={ox} y={sy - 22} width="58" height="44" rx="7" />
        <text className="eb-visual-hub-label" x={ox + 29} y={sy} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>المصدر</text>
        {TY.map((ty, t) => {
          const on = targets.includes(t);
          return (
            <g key={t}>
              <rect className={"eb-visual-node" + (on ? " is-target" : "")} x={tx} y={ty - 18} width="80" height="36" rx="7" />
              <text className="eb-visual-node-label" x={tx + 40} y={ty} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14, fontWeight: on ? 700 : 500 }}>{on ? "يستقبل" : "لا يستقبل"}</text>
            </g>
          );
        })}
      </g>
    );
  };
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 184"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {panel(5, "Unicast", "تصفّح موقع", [1], "unicast")}
      <line className="eb-visual-divider" x1="190" y1="8" x2="190" y2="178" />
      {panel(197, "Multicast", "بث فيديو لمشتركين", [0, 2], "multicast")}
    </svg>
  );
}
