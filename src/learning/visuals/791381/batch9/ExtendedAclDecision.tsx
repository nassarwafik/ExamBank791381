import type { LearningVisualProps } from "../../types";

/**
 * «Extended ACL» (Book 791381, PDF 227) — an Extended ACL (numbers 100–199) checks four fields together: source,
 * destination, protocol, port; only then it permits (✓, solid) or denies (✕, dashed). Motion: the four fields light
 * up in order (one-shot, freeze). Still frame: all four lit. The raw command line is not drawn.
 */
/** An arrowhead whose tip is at (x, y), pointing right and turned by `deg`. */
const tip = (x: number, y: number, deg = 0, tone = "var(--eb-primary)") => (
  <path d="M0 0l-10 -5.5v11z" transform={`translate(${x} ${y}) rotate(${deg})`} style={{ fill: tone }} />
);
const FIELDS: [string, string, string][] = [
  ["source", "المصدر", "Source IP"],
  ["destination", "الوجهة", "Destination IP"],
  ["protocol", "البروتوكول", "TCP · UDP · ICMP"],
  ["port", "المنفذ", "Port 80 · 443"],
];
/** One outcome: the arrow leaves the list (x1, y1) and its tip touches the outcome's box. */
const outcome = (key: string, y1: number, y: number, tone: string, label: string, dash?: string) => {
  const x1 = 258, a = Math.atan2(y - y1, 289 - x1);
  return (
    <g data-decision={key}>
      <line x1={x1} y1={y1} x2={289 - 8 * Math.cos(a)} y2={y - 8 * Math.sin(a)} strokeDasharray={dash} style={{ stroke: `var(--eb-${tone}-tx)`, strokeWidth: 2.5 }} />
      {tip(289, y, a * 180 / Math.PI, `var(--eb-${tone}-tx)`)}
      <rect x="290" y={y - 15} width="66" height="30" rx="6" style={{ fill: `var(--eb-${tone}-bg)`, stroke: `var(--eb-${tone}-tx)`, strokeWidth: 1.5 }} />
      <text className="eb-visual-node-label" x="323" y={y} textAnchor="middle" dominantBaseline="central" style={{ fill: `var(--eb-${tone}-tx)` }}>{label}</text>
    </g>
  );
};
export default function ExtendedAclDecision({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 192"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {FIELDS.map(([key, label, detail], i) => {
        const y = 4 + i * 47;
        return (
          <g key={key} data-field={key}>
            <rect className="eb-visual-seg" x="4" y={y} width="140" height="42" rx="7" />
            <rect className="eb-visual-seg is-v4" x="4" y={y} width="140" height="42" rx="7" style={{ strokeWidth: 2.5 }} opacity={reducedMotion ? 1 : 0}>
              {!reducedMotion && <animate id={`ext${i}`} attributeName="opacity" from="0" to="1" dur="0.6s" begin={i === 0 ? "0.3s" : `ext${i - 1}.end`} fill="freeze" />}
            </rect>
            <text className="eb-visual-node-label" x="74" y={y + 13} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>{label}</text>
            <text className="eb-visual-node-label" x="74" y={y + 31} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12 }}>{detail}</text>
            <line className="eb-visual-link is-strong" x1="144" y1={y + 21} x2="166" y2={y + 21} />
          </g>
        );
      })}
      {/* the four fields are read together */}
      <path className="eb-visual-link is-strong" d="M 166 25 V 166 M 166 100 H 172" fill="none" />
      {tip(182, 100)}
      <rect className="eb-visual-router" x="184" y="70" width="74" height="60" rx="8" />
      <text className="eb-visual-node-label is-inverse" x="221" y="90" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 17 }}>ACL</text>
      <text className="eb-visual-token is-inverse" x="221" y="112" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 13 }}>100–199</text>
      <text className="eb-visual-node-label" x="221" y="54" textAnchor="middle" dominantBaseline="central">Extended</text>
      {outcome("permit", 88, 58, "success", "✓ Permit")}
      {outcome("deny", 112, 142, "danger", "✕ Deny", "6 4")}
      <text className="eb-visual-node-label" x="268" y="182" textAnchor="middle" dominantBaseline="central">تفحص الأربعة معًا ثم تقرّر</text>
    </svg>
  );
}
