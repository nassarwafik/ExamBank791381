import type { LearningVisualProps } from "../../types";

/**
 * «SSID — اسم شبكة Wi-Fi» (Book 791381, PDF 162) — the Access Point broadcasts the network NAME, so the network
 * becomes visible and the device finds it. Motion, one-shot: the name label TRAVELS from the Access Point to the
 * device (ssidMove), and only then (begin = ssidMove.end) «وجد الشبكة» appears. Still frame: the final state. Scope
 * of PDF 162 only: no security technology names.
 */
/** An arrowhead whose tip is at (x, y), pointing right and turned by `deg`. */
const tip = (x: number, y: number, deg = 0, tone = "var(--eb-primary)") => (
  <path d="M0 0l-10 -5.5v11z" transform={`translate(${x} ${y}) rotate(${deg})`} style={{ fill: tone }} />
);
const AP = { x: 50, y: 80 }, DEV = { x: 326, y: 80 };
const name = (
  <>
    <rect className="eb-visual-seg is-v4" x="-28" y="-14" width="56" height="28" rx="7" />
    <text className="eb-visual-token" x="0" y="0" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>SSID</text>
  </>
);
export default function SsidBeacon({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 164"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="14" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>‏SSID = اسم الشبكة اللاسلكية</text>

      <rect className="eb-visual-server" x="6" y={AP.y - 22} width="88" height="44" rx="7" />
      <text className="eb-visual-node-label is-inverse" x={AP.x} y={AP.y} textAnchor="middle" dominantBaseline="central">Access Point</text>
      <text className="eb-visual-caption-svg" x={AP.x} y={AP.y + 36} textAnchor="middle" dominantBaseline="central">يبثّ الاسم</text>

      {/* the broadcast: radio waves leaving the Access Point, and their direction */}
      {[0, 1, 2].map(k => (
        <path key={k} d={`M ${116 + k * 36} ${AP.y - 18 - k * 5} q ${12 + k * 3} ${18 + k * 5} 0 ${36 + k * 10}`} fill="none" style={{ stroke: "var(--eb-primary-300)", strokeWidth: 3, strokeLinecap: "round" }} />
      ))}
      <line className="eb-visual-link is-strong" x1="96" y1={AP.y} x2="274" y2={DEV.y} strokeDasharray="5 5" />
      {tip(284, DEV.y)}

      <rect className="eb-visual-node is-target" x="286" y={DEV.y - 24} width="80" height="48" rx="7" />
      <text className="eb-visual-node-label" x={DEV.x} y={DEV.y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>الجهاز</text>

      {!reducedMotion ? (
        <g data-ssid="1">
          {name}
          <animateMotion id="ssidMove" begin="0s" dur="1.6s" fill="freeze" calcMode="linear" keyPoints="0;0;1" keyTimes="0;0.25;1" path={`M 126 ${AP.y} L 254 ${DEV.y}`} />
        </g>
      ) : <g data-ssid="1" transform={`translate(254 ${DEV.y})`}>{name}</g>}

      {/* the found state — revealed only after the name has arrived */}
      <text className="eb-visual-node-label" data-found="1" x={DEV.x} y={DEV.y + 38} textAnchor="middle" dominantBaseline="central" style={{ fill: "var(--eb-success-tx)" }} opacity={reducedMotion ? 1 : 0}>
        ✓ وجد الشبكة
        {!reducedMotion && <animate id="ssidFound" attributeName="opacity" begin="ssidMove.end" dur="0.6s" values="0;1" fill="freeze" />}
      </text>
      <text className="eb-visual-caption-svg" x="190" y="150" textAnchor="middle" dominantBaseline="central">الاسم يجعل الشبكة مرئية في قائمة الجهاز، وهو ليس كلمة السر</text>
    </svg>
  );
}
