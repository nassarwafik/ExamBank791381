import type { LearningVisualProps } from "../../types";

/**
 * «Access Point — نقطة الوصول» (Book 791381, PDF 165) — the page's figure: a wired Switch, one cable to the AP, and
 * the devices reaching the AP by Wi-Fi. The wireless part is ONLY between the devices and the AP (dashed); the rest
 * is wired (solid). Static. The AP is a connection point — not the Internet, and the book never calls it a router.
 */
const DEVICES: [string, number][] = [["هاتف", 40], ["حاسوب", 84], ["لوحي", 128]];
export default function AccessPointBridge({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 196"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="308" y="11" textAnchor="middle" dominantBaseline="central">الأجهزة</text>
      <g data-leg="wired">
        <line className="eb-visual-link is-strong" x1="86" y1="84" x2="142" y2="84" style={{ strokeWidth: 5 }} />
        <text className="eb-visual-caption-svg" x="114" y="68" textAnchor="middle" dominantBaseline="central">كابل</text>
      </g>
      <rect className="eb-visual-switch-box" x="6" y="64" width="80" height="40" rx="7" />
      <text className="eb-visual-node-label is-inverse" x="46" y="84" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>Switch</text>

      <rect className="eb-visual-server" x="142" y="60" width="64" height="48" rx="7" />
      <text className="eb-visual-node-label is-inverse" x="174" y="84" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 17 }}>AP</text>
      <text className="eb-visual-caption-svg" x="174" y="122" textAnchor="middle" dominantBaseline="central">نقطة الوصول</text>

      <g data-leg="wireless">
        {DEVICES.map(([label, y]) => (
          <g key={label}>
            <line className="eb-visual-link is-strong" x1="208" y1="84" x2="272" y2={y} strokeDasharray="5 5" />
            <rect className="eb-visual-node is-target" x="272" y={y - 15} width="72" height="30" rx="6" />
            <text className="eb-visual-node-label" x="308" y={y} textAnchor="middle" dominantBaseline="central">{label}</text>
          </g>
        ))}
      </g>

      {/* which part of the way is wired and which is wireless */}
      <path d="M 8 164 v 6 h 162 v -6 M 178 164 v 6 h 170 v -6" fill="none" style={{ stroke: "var(--eb-muted)", strokeWidth: 1.5 }} />
      <text className="eb-visual-node-label" x="89" y="184" textAnchor="middle" dominantBaseline="central">شبكة سلكية</text>
      <text className="eb-visual-node-label" x="263" y="184" textAnchor="middle" dominantBaseline="central">‏لاسلكي (Wi-Fi)</text>
    </svg>
  );
}
