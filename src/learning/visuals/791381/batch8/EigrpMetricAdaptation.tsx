import type { LearningVisualProps } from "../../types";

/**
 * «EIGRP» (Book 791381, PDF 218) — the concept page only: an advanced Distance Vector protocol from Cisco that
 * chooses the path by a metric of Bandwidth + Delay and adapts quickly to a change. Static: the metric feeding the
 * choice, then a change and the quick new path. No neighbours, no example of PDF 219 and no command of PDF 220–221.
 */
/** An arrowhead whose tip is at (x, y), pointing right and turned by `deg`. */
const tip = (x: number, y: number, deg = 0, tone = "var(--eb-primary)") => (
  <path d="M0 0l-10 -5.5v11z" transform={`translate(${x} ${y}) rotate(${deg})`} style={{ fill: tone }} />
);
const card = (x: number, y: number, w: number, label: string, cls: string, inverse = false) => (
  <g>
    <rect className={cls} x={x} y={y} width={w} height="32" rx="6" />
    <text className={"eb-visual-node-label" + (inverse ? " is-inverse" : "")} x={x + w / 2} y={y + 16} textAnchor="middle" dominantBaseline="central">{label}</text>
  </g>
);
export default function EigrpMetricAdaptation({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 226"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="180" y="12" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 16 }}>EIGRP</text>
      <text className="eb-visual-caption-svg" x="180" y="31" textAnchor="middle" dominantBaseline="central">Enhanced Interior Gateway Routing Protocol</text>
      <g data-badge="distance-vector">
        <rect className="eb-visual-router" x="58" y="43" width="136" height="24" rx="12" />
        <text className="eb-visual-node-label is-inverse" x="126" y="55" textAnchor="middle" dominantBaseline="central">Distance Vector</text>
      </g>
      <g data-badge="cisco">
        <rect className="eb-visual-router" x="204" y="43" width="98" height="24" rx="12" />
        <text className="eb-visual-node-label is-inverse" x="253" y="55" textAnchor="middle" dominantBaseline="central">‏من Cisco</text>
      </g>

      <g data-metric="1">
        <text className="eb-visual-node-label" x="180" y="88" textAnchor="middle" dominantBaseline="central">‏المقياس (Metric) = Bandwidth + Delay</text>
        {card(4, 102, 92, "Bandwidth", "eb-visual-seg is-v6")}
        <text className="eb-visual-node-label" x="106" y="118" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 17 }}>+</text>
        {card(116, 102, 66, "Delay", "eb-visual-seg is-v6")}
        <line className="eb-visual-link is-strong" x1="182" y1="118" x2="212" y2="118" />
        {tip(222, 118)}
        {card(224, 102, 132, "اختيار المسار", "eb-visual-router", true)}
      </g>

      <line className="eb-visual-divider" x1="4" y1="150" x2="356" y2="150" />
      <g data-adapt="1">
        {card(4, 164, 132, "تغيّر في الشبكة", "eb-visual-seg is-v4")}
        <line className="eb-visual-link is-strong" x1="136" y1="180" x2="212" y2="180" />
        {tip(222, 180)}
        <text className="eb-visual-node-label" x="176" y="169" textAnchor="middle" dominantBaseline="central">سريع</text>
        {card(224, 164, 132, "اختيار مسار جديد", "eb-visual-router", true)}
        <text className="eb-visual-caption-svg" x="180" y="214" textAnchor="middle" dominantBaseline="central">سريع في التكيّف مع التغييرات</text>
      </g>
    </svg>
  );
}
