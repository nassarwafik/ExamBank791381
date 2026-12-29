import type { LearningVisualProps } from "../../types";

/**
 * «Static Route — التوجيه الثابت» (Book 791381, PDF 211) — the administrator writes ONE fixed path by hand on the
 * router (the example is the book's own command of PDF 251), and the packets follow it, through the next router, to
 * the destination network. Motion: one packet runs the route once and stays at the destination (one-shot). No
 * protocol behaviour of any kind on this page.
 */
/** An arrowhead whose tip is at (x, y), pointing right and turned by `deg`. */
const tip = (x: number, y: number, deg = 0, tone = "var(--eb-primary)") => (
  <path d="M0 0l-10 -5.5v11z" transform={`translate(${x} ${y}) rotate(${deg})`} style={{ fill: tone }} />
);
export default function StaticRoutePath({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 204"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <g data-role="admin">
        <rect className="eb-visual-node is-target" x="4" y="4" width="352" height="52" rx="8" />
        <text className="eb-visual-node-label" x="180" y="19" textAnchor="middle" dominantBaseline="central">مدير الشبكة يكتب المسار يدويًا على الراوتر:</text>
        <text className="eb-visual-token" x="180" y="40" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12.5 }}>ip route 192.168.2.0 255.255.255.0 10.0.0.2</text>
      </g>
      <line className="eb-visual-link is-strong" x1="48" y1="56" x2="48" y2="80" />
      {tip(48, 90, 90)}

      <g data-role="router">
        <rect className="eb-visual-router" x="4" y="92" width="88" height="56" rx="7" />
        <text className="eb-visual-node-label is-inverse" x="48" y="112" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>Router</text>
      </g>
      <g data-route="static">
        <line x1="92" y1="136" x2="134" y2="136" style={{ stroke: "var(--eb-success-tx)", strokeWidth: 3.5 }} />
        {tip(143, 136, 0, "var(--eb-success-tx)")}
        <line x1="219" y1="136" x2="254" y2="136" style={{ stroke: "var(--eb-success-tx)", strokeWidth: 3.5 }} />
        {tip(263, 136, 0, "var(--eb-success-tx)")}
        <text className="eb-visual-node-label" x="180" y="80" textAnchor="middle" dominantBaseline="central" style={{ fill: "var(--eb-success-tx)" }}>مسار ثابت واحد</text>
      </g>
      <g data-role="next-hop">
        <rect className="eb-visual-node is-target" x="145" y="92" width="74" height="56" rx="7" />
        <text className="eb-visual-node-label" x="182" y="107" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12 }}>راوتر مجاور</text>
        <text className="eb-visual-token" x="182" y="123" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 11 }}>10.0.0.2</text>
      </g>
      <g data-role="destination">
        <rect className="eb-visual-seg is-v6" x="265" y="92" width="91" height="56" rx="7" />
        <text className="eb-visual-node-label" x="310" y="107" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12 }}>الشبكة الهدف</text>
        <text className="eb-visual-token" x="310" y="123" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 11 }}>192.168.2.0</text>
      </g>
      {!reducedMotion ? (
        <g className="eb-visual-packet">
          <rect x="-6" y="-5" width="12" height="10" rx="2" />
          <animateMotion id="stroll" begin="0s" dur="2s" fill="freeze" calcMode="linear" keyPoints="0;0;1" keyTimes="0;0.2;1" path="M 98 137 L 310 137" />
        </g>
      ) : <rect className="eb-visual-packet-static" x="304" y="132" width="12" height="10" rx="2" />}

      <text className="eb-visual-node-label" x="180" y="168" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12 }}>يناسب الشبكات الصغيرة، ولا يستهلك موارد كثيرة</text>
      <text className="eb-visual-caption-svg" x="180" y="190" textAnchor="middle" dominantBaseline="central">أي تغيير في الشبكة يحتاج تعديلًا يدويًا من المدير</text>
    </svg>
  );
}
