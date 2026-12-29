import type { LearningVisualProps } from "../../types";

/**
 * «جهاز Switch» (Book 791381, PDF 52) — a switch remembers MAC addresses and sends the frame to the intended device
 * ONLY; the others receive nothing. Faithful to the page's example: PC1 sends a file to PC3. Motion: a single frame travels
 * PC1 → Switch → PC3 and no frame goes to PC2 or PC4. Reduced motion ⇒ one static frame on the way to PC3.
 */
const PORTS = [
  { y: 36, name: "PC2", dest: false },
  { y: 106, name: "PC3", dest: true },
  { y: 176, name: "PC4", dest: false },
];
const SW = { x: 158, y: 106 }, PX = 264;   // PX = left edge of the receivers

export default function SwitchUnicast({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 246"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <path className="eb-visual-link is-strong" fill="none" d={`M 76 ${SW.y} H ${SW.x - 38} m -9 -5 l 9 5 l -9 5`} />
      {PORTS.map((p, i) => (p.dest
        ? <path key={i} className="eb-visual-link is-strong" fill="none" d={`M ${SW.x} ${SW.y} H ${PX - 2} m -9 -5 l 9 5 l -9 5`} />
        : <line key={i} className="eb-visual-link" x1={SW.x} y1={SW.y} x2={PX} y2={p.y} strokeDasharray="4 5" style={{ stroke: "var(--eb-muted)" }} />))}
      {!reducedMotion ? (
        <g className="eb-visual-packet"><rect x="-9" y="-7" width="18" height="14" rx="3" />
          <animateMotion dur="3.2s" repeatCount="indefinite" keyTimes="0;0.8;1" keyPoints="0;1;1" calcMode="linear" path={`M 76 ${SW.y} L ${PX + 20} ${SW.y}`} />
        </g>
      ) : (
        <rect className="eb-visual-packet-static" x="214" y={SW.y - 7} width="18" height="14" rx="3" />
      )}
      <rect className="eb-visual-node" x="6" y={SW.y - 26} width="70" height="52" rx="8" />
      <text className="eb-visual-node-label" x="41" y={SW.y - 9} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>PC1</text>
      <text className="eb-visual-caption-svg" x="41" y={SW.y + 11} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 13 }}>المرسِل</text>
      <rect className="eb-visual-switch-box" x={SW.x - 36} y={SW.y - 28} width="72" height="56" rx="8" />
      <text className="eb-visual-node-label is-inverse" x={SW.x} y={SW.y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 16 }}>Switch</text>
      {PORTS.map((p, i) => (
        <g key={"p" + i}>
          <rect className={"eb-visual-node" + (p.dest ? " is-target" : "")} x={PX} y={p.y - 26} width="110" height="52" rx="8" />
          <text className="eb-visual-node-label" x={PX + 55} y={p.y - 9} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>{p.name}</text>
          <text className="eb-visual-caption-svg" x={PX + 55} y={p.y + 11} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 13 }}>{p.dest ? "المقصود: تصله" : "لا يصله شيء"}</text>
        </g>
      ))}
      <text className="eb-visual-caption-svg" x="190" y="234" textAnchor="middle" style={{ fontSize: 13.5 }}>يعرف منفذ PC3 لأنه يحفظ عناوين MAC</text>
    </svg>
  );
}
