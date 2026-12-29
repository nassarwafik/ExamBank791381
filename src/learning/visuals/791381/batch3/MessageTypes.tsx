import type { LearningVisualProps } from "../../types";

/**
 * «Unicast / Multicast / Broadcast» (Book 791381, PDF 67) — the three ways a message is addressed: Unicast to ONE
 * device, Multicast to a chosen GROUP, Broadcast to ALL devices. Each row is the same small network — source, Switch, four
 * devices, each on its own cable — so a message to one device never passes through another. THE MOTION TEACHES THE REACH: a
 * packet travels to EVERY destination the type reaches (never to a non-member). A device that receives has a full line, a
 * thick box and a check; one that does not has a dashed line and says «لا يستقبل». Reduced motion ⇒ still packets.
 */
const ROWS = [
  { key: "Unicast", ar: "إلى جهاز واحد", hit: [1] },
  { key: "Multicast", ar: "إلى مجموعة محدّدة", hit: [0, 2] },
  { key: "Broadcast", ar: "إلى كل الأجهزة", hit: [0, 1, 2, 3] },
];
const DX = 230, SX = 40, SW = 140;   // devices' left edge · source centre · Switch centre
export default function MessageTypes({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 450"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {ROWS.map((r, i) => {
        const top = i * 152, y = top + 88, ty = (t: number) => top + 43 + t * 30;
        return (
          <g key={r.key} data-row={r.key}>
            {i > 0 && <line className="eb-visual-divider" x1="4" y1={top - 6} x2="376" y2={top - 6} />}
            <text className="eb-visual-row-label" x="8" y={top + 18} textAnchor="start" style={{ fontSize: 17 }}>{r.key}</text>
            <text className="eb-visual-node-label" x="372" y={top + 18} textAnchor="end" style={{ fontSize: 15 }}>{r.ar}</text>
            <line className="eb-visual-link is-strong" x1={SX} y1={y} x2={SW} y2={y} />
            {[0, 1, 2, 3].map(t => {
              const on = r.hit.includes(t);
              return <line key={t} className={"eb-visual-link" + (on ? " is-strong" : "")} x1={SW} y1={y} x2={DX} y2={ty(t)} strokeDasharray={on ? undefined : "4 5"} style={on ? undefined : { stroke: "var(--eb-muted)" }} />;
            })}
            {/* ONE packet per REACHED destination (never to a non-member) */}
            {r.hit.map(t => (reducedMotion
              ? <rect key={t} className="eb-visual-packet-static" x="194" y={y + (ty(t) - y) * 0.7 - 6} width="14" height="12" rx="2" />
              : (
                <g key={t} data-mt="1" className="eb-visual-packet">
                  <rect x="-7" y="-6" width="14" height="12" rx="2" />
                  <animateMotion dur="3s" repeatCount="indefinite" path={`M ${SX} ${y} L ${SW} ${y} L ${DX + 8} ${ty(t)}`} />
                </g>
              )))}
            <rect className="eb-visual-hub" x={SX - 34} y={y - 20} width="68" height="40" rx="7" />
            <text className="eb-visual-hub-label" x={SX} y={y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>المصدر</text>
            <rect className="eb-visual-node" x={SW - 30} y={y - 18} width="60" height="36" rx="7" style={{ strokeWidth: 2 }} />
            <text className="eb-visual-node-label" x={SW} y={y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>Switch</text>
            {[0, 1, 2, 3].map(t => {
              const on = r.hit.includes(t);
              return (
                <g key={t}>
                  <rect className={"eb-visual-node" + (on ? " is-target" : "")} x={DX} y={ty(t) - 13} width="144" height="26" rx="6" />
                  <text className="eb-visual-node-label" x={DX + 10} y={ty(t)} textAnchor="start" dominantBaseline="central" style={{ fontSize: 14 }}>{`PC${t + 2}`}</text>
                  <text className="eb-visual-caption-svg" x={DX + 134} y={ty(t)} textAnchor="end" dominantBaseline="central" style={{ fontSize: 13.5, fontWeight: on ? 700 : 500 }}>{on ? "يستقبل" : "لا يستقبل"}</text>
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}
