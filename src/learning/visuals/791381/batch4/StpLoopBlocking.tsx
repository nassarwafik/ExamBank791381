import type { LearningVisualProps } from "../../types";

/**
 * «بروتوكول STP» (Book 791381, PDF 102) — three switches (SW1·SW2·SW3) wired with redundant links would form a LOOP;
 * STP disables one redundant link for the time being — in the book's own drawing the link between SW2 and SW3 — so one way
 * only is left and the endless circulation stops. Motion TEACHES it: a packet from SW2 to SW3 goes over SW1 and never
 * crosses the disabled link, which is drawn broken with a clear ✗ and its name. Reduced motion ⇒ a still packet on the
 * active way. (No root-election / BPDU detail — not on this page.)
 */
const SW1 = { x: 190, y: 42 };
const SW2 = { x: 66, y: 156 };
const SW3 = { x: 314, y: 156 };
export default function StpLoopBlocking({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 222"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {/* the active links */}
      {[SW2, SW3].map(p => <line key={p.x} className="eb-visual-link is-strong" x1={SW1.x} y1={SW1.y} x2={p.x} y2={p.y} style={{ strokeWidth: 3.5 }} />)}
      <text className="eb-visual-caption-svg" x="190" y="112" textAnchor="middle" style={{ fontSize: 14 }}>الطريق الفعّال</text>
      {/* the redundant link STP disables */}
      <line data-blocked="1" className="eb-visual-divider" x1={SW2.x} y1={SW2.y} x2={SW3.x} y2={SW3.y} style={{ stroke: "var(--eb-danger)", strokeWidth: 3 }} />
      <g data-blockmark="1">
        <circle className="eb-visual-pin" cx="190" cy={SW2.y} r="15" />
        <path d={`M 184 ${SW2.y - 6} l 12 12 M 196 ${SW2.y - 6} l -12 12`} fill="none" style={{ stroke: "var(--eb-surface)", strokeWidth: 3.5 }} />
      </g>
      <text className="eb-visual-node-label" x="190" y="196" textAnchor="middle" style={{ fontSize: 15, fill: "var(--eb-danger-tx)" }}>رابط معطّل مؤقّتًا</text>
      <text className="eb-visual-caption-svg" x="190" y="216" textAnchor="middle" style={{ fontSize: 14 }}>منفذ محظور، والكابل في مكانه</text>
      {/* packet travels ONLY the active way, never the disabled link */}
      {!reducedMotion ? (
        <g className="eb-visual-packet">
          <rect x="-9" y="-8" width="18" height="16" rx="3" />
          <animateMotion dur="4s" repeatCount="indefinite" keyPoints="0;0.5;1" keyTimes="0;0.5;1" calcMode="linear"
            path={`M ${SW2.x} ${SW2.y} L ${SW1.x} ${SW1.y} L ${SW3.x} ${SW3.y}`} />
        </g>
      ) : (
        <rect className="eb-visual-packet-static" x={(SW1.x + SW2.x) / 2 - 9} y={(SW1.y + SW2.y) / 2 - 8} width="18" height="16" rx="3" />
      )}
      {[SW1, SW2, SW3].map((p, i) => (
        <g key={i}>
          <rect className="eb-visual-switch-box" x={p.x - 42} y={p.y - 24} width="84" height="48" rx="8" />
          <text className="eb-visual-node-label is-inverse" x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 18 }}>{`SW${i + 1}`}</text>
        </g>
      ))}
    </svg>
  );
}
