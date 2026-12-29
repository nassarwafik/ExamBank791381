import type { LearningVisualProps } from "../../types";

/**
 * «Localhost» (Book 791381, PDF 104) — localhost (127.0.0.1) refers back to the SAME machine: a request sent to it
 * goes down to the device's own network software and loops straight back inside the device, never leaving it. Motion
 * TEACHES it: the packet travels App → network software → back up to App, entirely within the device boundary. Reduced
 * motion ⇒ a still packet on the way down. There is deliberately NO external node.
 */
const APP = { x: 190, y: 52 };
const STACK = { x: 190, y: 128 };
export default function LocalhostLoopback({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  const box = (p: { x: number; y: number }, label: string, cls: string) => (
    <>
      <rect className={"eb-visual-node" + cls} x={p.x - 76} y={p.y - 16} width="152" height="32" rx="7" />
      <text className="eb-visual-node-label" x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>{label}</text>
    </>
  );
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 184"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {/* the single device — everything happens inside it */}
      <rect data-machine="1" className="eb-visual-zone" x="6" y="4" width="368" height="150" rx="16" style={{ strokeWidth: 2.5, strokeDasharray: "none" }} />
      <text className="eb-visual-zone-label" x="360" y="25" textAnchor="end" style={{ fontSize: 15 }}>جهازك localhost</text>
      {/* loopback lanes: down (request) then up (response) */}
      <path className="eb-visual-link is-strong" fill="none" d="M 168 68 V 110 m -6 -9 l 6 9 l 6 -9" />
      <path className="eb-visual-link is-strong" fill="none" d="M 212 112 V 70 m -6 9 l 6 -9 l 6 9" />
      <text className="eb-visual-caption-svg" x="152" y="85" textAnchor="end" style={{ fontSize: 13.5 }}>طلب إلى</text>
      <text className="eb-visual-token" x="152" y="104" textAnchor="end" style={{ fontSize: 15 }}>127.0.0.1</text>
      <text className="eb-visual-caption-svg" x="228" y="95" textAnchor="start" style={{ fontSize: 13.5 }}>الرد من الجهاز نفسه</text>
      {!reducedMotion ? (
        <g data-loopback="1" className="eb-visual-packet">
          <rect x="-7" y="-6" width="14" height="12" rx="2" />
          <animateMotion dur="3s" repeatCount="indefinite" keyPoints="0;0.5;1" keyTimes="0;0.5;1" calcMode="linear"
            path={`M 168 ${APP.y + 16} L 168 ${STACK.y - 16} L 212 ${STACK.y - 16} L 212 ${APP.y + 16}`} />
        </g>
      ) : (
        <rect data-loopback="1" className="eb-visual-packet-static" x="161" y="80" width="14" height="12" rx="2" />
      )}
      {box(APP, "برنامج على الجهاز", " is-target")}
      {box(STACK, "نظام الشبكة فيه", "")}
      <text className="eb-visual-caption-svg" x="190" y="175" textAnchor="middle" style={{ fontSize: 14 }}>لا يخرج شيء من الجهاز</text>
    </svg>
  );
}
