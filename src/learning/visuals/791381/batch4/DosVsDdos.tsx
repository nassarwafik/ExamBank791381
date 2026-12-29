import type { LearningVisualProps } from "../../types";

/**
 * «DoS / DDoS» (Book 791381, PDF 109) — DoS floods a server with many requests from ONE source; DDoS floods the same
 * server with many requests from MANY devices at once. The MOTION makes the distinction visible without relying on
 * labels: the DoS panel streams packets from a single source, the DDoS panel streams from several independent sources
 * simultaneously toward one server. Reduced motion ⇒ still packets. This does not teach any attack implementation.
 */
const Y = 100;
/** an arrow from (x1,y1) to (x2,y2) */
const arrow = (x1: number, y1: number, x2: number, y2: number) => {
  const a = Math.atan2(y2 - y1, x2 - x1), h = (s: number) => `${x2 - 9 * Math.cos(a + s)} ${y2 - 9 * Math.sin(a + s)}`;
  return `M ${x1} ${y1} L ${x2} ${y2} M ${h(0.5)} L ${x2} ${y2} L ${h(-0.5)}`;
};
export default function DosVsDdos({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  // one panel: `ys` are the sources; `per` requests stream from each of them
  const panel = (ox: number, name: string, ys: number[], per: number, a: string, b: string) => {
    const x1 = ox + 28, x2 = ox + 122, end = (y: number) => Y + (y - Y) * 0.25;
    return (
      <g>
        <text className="eb-visual-row-label" x={ox + 90} y="18" textAnchor="middle" style={{ fontSize: 18 }}>{name}</text>
        {ys.map(y => <path key={y} className="eb-visual-link is-strong" fill="none" d={arrow(x1, y, x2, end(y))} />)}
        {ys.map((y, i) => Array.from({ length: per }, (_, k) => {
          const sx = x1 + 28 + (x2 - x1 - 34) * (k + 1) / (per + 1), sy = y + (end(y) - y) * ((sx - x1) / (x2 - x1));
          return reducedMotion
            ? <rect key={y + "-" + k} className="eb-visual-packet-static" x={sx - 5} y={sy - 5} width="10" height="10" rx="2" />
            : (
              <g key={y + "-" + k} className="eb-visual-packet"><rect x="-5" y="-5" width="10" height="10" rx="2" />
                <animateMotion begin={`${-(k * (1.8 / per) + i * 0.25)}s`} dur="1.8s" repeatCount="indefinite" path={`M ${x1} ${y} L ${x2 + 12} ${end(y)}`} />
              </g>
            );
        }))}
        {ys.map(y => (
          <g key={"s" + y} data-src="1">
            <rect className="eb-visual-node" x={ox} y={y - 17} width="56" height="34" rx="7" />
            <text className="eb-visual-node-label" x={ox + 28} y={y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>جهاز</text>
          </g>
        ))}
        <rect className="eb-visual-node is-target" x={ox + 124} y={Y - 34} width="56" height="68" rx="8" />
        <text className="eb-visual-node-label" x={ox + 152} y={Y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>خادم</text>
        <text className="eb-visual-caption-svg" x={ox + 90} y="194" textAnchor="middle" style={{ fontSize: 14 }}>{a}</text>
        <text className="eb-visual-caption-svg" x={ox + 90} y="214" textAnchor="middle" style={{ fontSize: 14 }}>{b}</text>
      </g>
    );
  };
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 222"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {panel(4, "DoS", [Y], 3, "مصدر واحد يُغرق الخادم", "بطلبات كثيرة")}
      <line className="eb-visual-divider" x1="190" y1="8" x2="190" y2="214" />
      {panel(196, "DDoS", [48, Y, 152], 2, "أجهزة كثيرة تُغرقه معًا", "في الوقت نفسه")}
    </svg>
  );
}
