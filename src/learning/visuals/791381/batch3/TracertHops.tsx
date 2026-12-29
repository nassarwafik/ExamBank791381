import type { LearningVisualProps } from "../../types";

/**
 * «أمر tracert» (Book 791381, PDF 95) — tracert reveals the PATH to a destination hop by hop: it lists each router
 * the packet passes through on the way, step after step. Motion TEACHES it: a packet goes along the cable and stops in each
 * router in turn — device, 1, 2, 3, destination — instead of jumping straight there. Reduced motion ⇒ a still packet between
 * the device and the first router.
 */
const NODES = [
  { x: 40, label: "جهازك" },
  { x: 118, label: "1" },
  { x: 190, label: "2" },
  { x: 262, label: "3" },
  { x: 340, label: "الوجهة" },
];
const Y = 74;
export default function TracertHops({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  const at = NODES.map(n => ((n.x - 40) / 300).toFixed(3));   // position along the path, twice per stop: arrive, wait
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 156"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-row-label" x="190" y="22" textAnchor="middle" style={{ fontSize: 17 }}>tracert</text>
      <line className="eb-visual-link is-strong" x1="40" y1={Y} x2="340" y2={Y} />
      {/* packet advances hop by hop along the cable; while it waits in a router it is under it */}
      {!reducedMotion ? (
        <g className="eb-visual-packet">
          <rect x="-8" y="-6" width="16" height="12" rx="3" />
          <animateMotion dur="7s" repeatCount="indefinite" calcMode="linear" path={`M 40 ${Y} L 340 ${Y}`}
            keyPoints={at.flatMap(v => [v, v]).join(";")} keyTimes="0;0.02;0.2;0.27;0.44;0.51;0.68;0.75;0.94;1" />
        </g>
      ) : (
        <rect className="eb-visual-packet-static" x="79" y={Y - 6} width="16" height="12" rx="3" />
      )}
      {NODES.map((n, i) => (i === 0 || i === 4 ? (
        <g key={i}>
          <rect className={"eb-visual-node" + (i ? " is-target" : "")} x={n.x - 36} y={Y - 24} width="72" height="48" rx="8" />
          <text className="eb-visual-node-label" x={n.x} y={Y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>{n.label}</text>
        </g>
      ) : (
        <g key={i}>
          <circle className="eb-visual-hub" cx={n.x} cy={Y} r="20" />
          <text className="eb-visual-hub-label" x={n.x} y={Y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 18 }}>{n.label}</text>
          <text className="eb-visual-caption-svg" x={n.x} y={Y + 40} textAnchor="middle" style={{ fontSize: 14 }}>راوتر</text>
        </g>
      )))}
      <text className="eb-visual-caption-svg" x="190" y="144" textAnchor="middle" style={{ fontSize: 14 }}>كل راوتر في الطريق قفزة، ويظهر في سطر</text>
    </svg>
  );
}
