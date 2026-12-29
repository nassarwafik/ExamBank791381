import type { LearningVisualProps } from "../../types";

/**
 * «ما هي الشبكة؟» (Book 791381, PDF 8) — a network IS a set of connected devices that exchange data.
 *
 * Four everyday devices (حاسوب، هاتف، طابعة، لوحي) are joined by one network; every link has an arrow head at both ends
 * because data goes both ways. The pulses travel from one device THROUGH the network to another one, so the student sees an
 * exchange between devices. Reduced motion ⇒ the pulses are not rendered (still frame of devices + two-way links).
 */
const NODES = [
  { x: 60, y: 42, label: "حاسوب" },
  { x: 320, y: 42, label: "هاتف" },
  { x: 60, y: 198, label: "طابعة" },
  { x: 320, y: 198, label: "لوحي" },
];
const HUB = { x: 190, y: 120 };
const TRIPS = [[0, 2], [1, 0], [3, 1]];   // حاسوب → طابعة · هاتف → حاسوب · لوحي → هاتف
/** a two-way arrow from (x1,y1) to (x2,y2) */
const both = (x1: number, y1: number, x2: number, y2: number) => {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const head = (x: number, y: number, t: number) => [0.5, -0.5].map(s => `M ${x} ${y} L ${x - 9 * Math.cos(t + s)} ${y - 9 * Math.sin(t + s)}`).join(" ");
  return `M ${x1} ${y1} L ${x2} ${y2} ${head(x2, y2, a)} ${head(x1, y1, a + Math.PI)}`;
};

export default function NetworkConnectedDevices({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg
      className={"eb-visual" + (className ? " " + className : "")}
      viewBox="0 0 380 240" role="img" aria-label={ariaLabel}
      xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet"
    >
      {NODES.map((n, i) => {
        const sx = Math.sign(n.x - HUB.x), sy = Math.sign(n.y - HUB.y);
        return <path key={i} className="eb-visual-link is-strong" fill="none" d={both(HUB.x + sx * 35, HUB.y + sy * 21, n.x - sx * 35, n.y - sy * 27)} />;
      })}
      {/* traveling data pulses, under the boxes — omitted entirely under reduced motion */}
      {!reducedMotion && TRIPS.map(([a, b], i) => (
        <circle key={"dot" + i} className="eb-visual-dot" r="6">
          <animateMotion dur="3s" begin={`${-i}s`} repeatCount="indefinite" path={`M ${NODES[a].x} ${NODES[a].y} L ${HUB.x} ${HUB.y} L ${NODES[b].x} ${NODES[b].y}`} />
        </circle>
      ))}
      <circle className="eb-visual-hub" cx={HUB.x} cy={HUB.y} r="36" />
      <text className="eb-visual-hub-label" x={HUB.x} y={HUB.y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 16 }}>شبكة</text>
      {NODES.map((n, i) => (
        <g key={"nd" + i}>
          <rect className="eb-visual-node" x={n.x - 46} y={n.y - 24} width="92" height="48" rx="9" />
          <text className="eb-visual-node-label" x={n.x} y={n.y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>{n.label}</text>
        </g>
      ))}
    </svg>
  );
}
