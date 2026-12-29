import type { LearningVisualProps } from "../../types";

/**
 * «DMZ — المنطقة العازلة» (Book 791381, PDF 159) — three zones in order: Internet, DMZ (Web / Mail / DNS), internal
 * network, with a firewall on each border. Motion TEACHES the isolation: the visitor crosses firewall 1 and stops
 * inside the DMZ (one-shot); its way on is cut (✕) at firewall 2. Still frame: the visitor already standing in the
 * DMZ. Scope: the zones, the services, the firewalls.
 */
/** An arrowhead whose tip is at (x, y), pointing right and turned by `deg`. */
const tip = (x: number, y: number, deg = 0, tone = "var(--eb-primary)") => (
  <path d="M0 0l-10 -5.5v11z" transform={`translate(${x} ${y}) rotate(${deg})`} style={{ fill: tone }} />
);
const zone = (key: string, x: number, w: number, cls: string, lines: string[]) => (
  <g data-zone={key}>
    <rect className={"eb-visual-seg " + cls} x={x} y="6" width={w} height="138" rx="8" />
    <text className="eb-visual-node-label" x={x + w / 2} y="26" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 13.5 }}>{lines[0]}</text>
    <text className="eb-visual-caption-svg" x={x + w / 2} y="102" textAnchor="middle" dominantBaseline="central">{lines[1]}</text>
    <text className="eb-visual-node-label" x={x + w / 2} y="124" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12 }}>{lines[2]}</text>
  </g>
);
const firewall = (n: number, x: number) => (
  <g data-firewall={n}>
    <rect x={x - 4} y="2" width="8" height="146" rx="2" style={{ fill: "var(--eb-danger-tx)" }} />
    <text className="eb-visual-node-label" x={x} y="163" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12, fill: "var(--eb-danger-tx)" }}>{`جدار حماية ${n}`}</text>
  </g>
);
export default function DmzThreeZone({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 176"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {zone("internet", 6, 106, "", ["الإنترنت", "خارج الشبكة", "الزائر يبدأ هنا"])}
      {zone("dmz", 136, 108, "is-v4", ["DMZ", "خدمات عامة", "Web · Mail · DNS"])}
      {zone("internal", 268, 106, "", ["الشبكة الداخلية", "محمية", "لا يصلها الزائر"])}

      {/* the visitor's way: through firewall 1 into the DMZ, cut at firewall 2 */}
      <line className="eb-visual-link is-strong" x1="59" y1="64" x2="172" y2="64" />
      {tip(180, 64)}
      <line className="eb-visual-link" x1="204" y1="64" x2="240" y2="64" strokeDasharray="4 4" style={{ stroke: "var(--eb-danger-tx)" }} />
      {firewall(1, 124)}
      {firewall(2, 256)}
      <circle cx="256" cy="64" r="11" style={{ fill: "var(--eb-surface)", stroke: "var(--eb-danger-tx)", strokeWidth: 2 }} />
      <text className="eb-visual-node-label" x="256" y="64" textAnchor="middle" dominantBaseline="central" style={{ fill: "var(--eb-danger-tx)" }}>✕</text>
      <text className="eb-visual-caption-svg" x="59" y="82" textAnchor="middle" dominantBaseline="central">الزائر</text>
      <circle className="eb-visual-node is-target" cx="59" cy="64" r="6" />

      {!reducedMotion ? (
        <g className="eb-visual-packet" data-stop="1">
          <rect x="-7" y="-7" width="14" height="14" rx="3" />
          <animateMotion id="dmzVisit" begin="0s" dur="1.8s" fill="freeze" calcMode="linear" keyPoints="0;0;1" keyTimes="0;0.25;1" path="M 59 64 L 190 64" />
        </g>
      ) : <rect className="eb-visual-packet-static" data-stop="1" x="183" y="57" width="14" height="14" rx="3" />}
    </svg>
  );
}
