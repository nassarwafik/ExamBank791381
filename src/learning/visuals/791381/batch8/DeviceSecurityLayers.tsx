import type { LearningVisualProps } from "../../types";

/**
 * «حماية السويتشات والراوترات» (Book 791381, PDF 185) — we protect the Cisco DEVICE ITSELF: its three ways in,
 * Console, VTY and Enable, are each locked by a password, so only the technician changes its settings. Static: three
 * locked entrances leading to the device. Names only — no line / enable COMMANDS (PDF 186) and no password VALUE (PDF
 * 187+).
 */
/** An arrowhead whose tip is at (x, y), pointing right and turned by `deg`. */
const tip = (x: number, y: number, deg = 0, tone = "var(--eb-primary)") => (
  <path d="M0 0l-10 -5.5v11z" transform={`translate(${x} ${y}) rotate(${deg})`} style={{ fill: tone }} />
);
const AREAS: [string, string][] = [["console", "Console"], ["vty", "VTY"], ["enable", "Enable"]];
export default function DeviceSecurityLayers({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 196"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {AREAS.map(([key, label], i) => {
        const x = 58 + i * 122;
        return (
          <g key={key} data-area={key}>
            <rect className="eb-visual-seg is-v4" x={x - 54} y="4" width="108" height="86" rx="8" />
            <text className="eb-visual-node-label" x={x} y="20" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>{label}</text>
            {/* a closed padlock = locked by a password */}
            <path d={`M ${x - 8} 46 v -5 a 8 8 0 0 1 16 0 v 5`} fill="none" style={{ stroke: "var(--eb-primary)", strokeWidth: 3 }} />
            <rect className="eb-visual-router" x={x - 13} y="46" width="26" height="18" rx="3" />
            <text className="eb-visual-caption-svg" x={x} y="78" textAnchor="middle" dominantBaseline="central">كلمة مرور</text>
            <line className="eb-visual-link is-strong" x1={x} y1="90" x2={180 + (i - 1) * 46} y2="116" />
            {tip(180 + (i - 1) * 40, 122, [38, 90, 142][i])}
          </g>
        );
      })}
      <rect className="eb-visual-router" x="104" y="122" width="152" height="46" rx="8" />
      <text className="eb-visual-node-label is-inverse" x="180" y="137" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>‏جهاز Cisco</text>
      <text className="eb-visual-node-label is-inverse" x="180" y="156" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12 }}>سويتش أو راوتر</text>
      <text className="eb-visual-node-label" x="180" y="184" textAnchor="middle" dominantBaseline="central">التقني فقط يعدّل الإعدادات</text>
    </svg>
  );
}
