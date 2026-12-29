import type { LearningVisualProps } from "../../types";

/**
 * «Port Security» (Book 791381, PDF 180) — the CONCEPT: the switch port decides by the device's MAC address. The
 * known device passes (✓, solid line, on to the network); the unknown one is stopped at the port (✕, dashed line that
 * ends there). Motion: the deny outcome appears once, after the allowed one. Scope of THIS page: no scenario hosts
 * (PDF 181) and no configuration keywords (PDF 182+).
 */
/** An arrowhead whose tip is at (x, y), pointing right and turned by `deg`. */
const tip = (x: number, y: number, deg = 0, tone = "var(--eb-primary)") => (
  <path d="M0 0l-10 -5.5v11z" transform={`translate(${x} ${y}) rotate(${deg})`} style={{ fill: tone }} />
);
const device = (y: number, tone: string, name: string, mac: string) => (
  <>
    <rect x="4" y={y} width="104" height="48" rx="7" style={{ fill: `var(--eb-${tone}-bg)`, stroke: `var(--eb-${tone}-tx)`, strokeWidth: 2 }} />
    <text className="eb-visual-node-label" x="56" y={y + 16} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>{name}</text>
    <text className="eb-visual-caption-svg" x="56" y={y + 34} textAnchor="middle" dominantBaseline="central">{mac}</text>
  </>
);
const verdict = (y: number, tone: string, word: string) => (
  <text className="eb-visual-node-label" x="160" y={y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14, fill: `var(--eb-${tone}-tx)` }}>{word}</text>
);
export default function PortSecurityConcept({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 184"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-caption-svg" x="180" y="10" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 13 }}>‏المنفذ يقرّر حسب عنوان MAC</text>
      <g data-node="switch">
        <rect className="eb-visual-switch-box" x="202" y="62" width="72" height="72" rx="7" />
        <text className="eb-visual-node-label is-inverse" x="241" y="98" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>Switch</text>
        <rect className="eb-visual-seg" x="194" y="84" width="16" height="28" rx="3" style={{ stroke: "var(--eb-primary)", strokeWidth: 2.5 }} />
        <text className="eb-visual-caption-svg" x="238" y="148" textAnchor="middle" dominantBaseline="central">منفذ محمي</text>
      </g>

      <g data-outcome="allow">
        {device(28, "success", "جهاز معروف", "‏MAC مسموح")}
        <line x1="108" y1="56" x2="184" y2="88" style={{ stroke: "var(--eb-success-tx)", strokeWidth: 3 }} />
        {tip(192, 91, 23, "var(--eb-success-tx)")}
        {verdict(47, "success", "✓ يُسمح")}
        <line x1="274" y1="98" x2="284" y2="98" style={{ stroke: "var(--eb-success-tx)", strokeWidth: 3 }} />
        {tip(293, 98, 0, "var(--eb-success-tx)")}
      </g>
      <g data-outcome="deny" opacity={reducedMotion ? 1 : 0}>
        {!reducedMotion && <animate id="deny" attributeName="opacity" begin="0.7s" dur="0.6s" values="0;1" fill="freeze" />}
        {device(120, "danger", "جهاز مجهول", "‏MAC غير مسموح")}
        <line x1="108" y1="140" x2="172" y2="113" strokeDasharray="6 4" style={{ stroke: "var(--eb-danger-tx)", strokeWidth: 3 }} />
        <path d="M 173 105 l 12 12 m 0 -12 l -12 12" fill="none" style={{ stroke: "var(--eb-danger-tx)", strokeWidth: 3.5, strokeLinecap: "round" }} />
        {verdict(149, "danger", "✕ يُمنع")}
      </g>

      <rect className="eb-visual-seg is-v4" x="296" y="78" width="60" height="40" rx="7" />
      <text className="eb-visual-node-label" x="326" y="98" textAnchor="middle" dominantBaseline="central">الشبكة</text>
    </svg>
  );
}
