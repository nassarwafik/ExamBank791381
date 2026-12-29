import type { LearningVisualProps } from "../../types";

/**
 * «DHCP عن طريق Server» (Book 791381, PDF 176) — a DEDICATED server (not the router) hands out the settings, through
 * the switch, to the devices of the network 192.168.10.0/24. Static: server → switch → devices, inside the network's
 * frame. It deliberately does NOT redraw the Packet Tracer window (PDF 177–179) and shows no command.
 */
/** An arrowhead whose tip is at (x, y), pointing right and turned by `deg`. */
const tip = (x: number, y: number, deg = 0, tone = "var(--eb-primary)") => (
  <path d="M0 0l-10 -5.5v11z" transform={`translate(${x} ${y}) rotate(${deg})`} style={{ fill: tone }} />
);
const CLIENTS = [46, 92, 138];
export default function DedicatedDhcpServer({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 196"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <rect className="eb-visual-zone" x="4" y="14" width="352" height="156" rx="10" />
      <rect x="92" y="4" width="176" height="20" style={{ fill: "var(--eb-surface-2)" }} />
      <text className="eb-visual-node-label" x="180" y="14" textAnchor="middle" dominantBaseline="central">‏الشبكة <tspan style={{ fontFamily: "var(--eb-font-mono)" }}>192.168.10.0/24</tspan></text>

      <g data-node="server">
        <rect className="eb-visual-server" x="14" y="66" width="88" height="52" rx="7" />
        <text className="eb-visual-node-label is-inverse" x="58" y="84" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>Server</text>
        <text className="eb-visual-node-label is-inverse" x="58" y="103" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12 }}>‏خادم DHCP</text>
      </g>
      <line className="eb-visual-link is-strong" x1="102" y1="92" x2="132" y2="92" />
      {tip(140, 92)}
      <g data-node="switch">
        <rect className="eb-visual-switch-box" x="142" y="74" width="76" height="36" rx="7" />
        <text className="eb-visual-node-label is-inverse" x="180" y="92" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>Switch</text>
      </g>
      {CLIENTS.map((y, i) => (
        <g key={y} data-node="client">
          <line className="eb-visual-link is-strong" x1="218" y1="92" x2="262" y2={92 + (i - 1) * 40} />
          {tip(270, y, (i - 1) * 42)}
          <rect className="eb-visual-node is-target" x="272" y={y - 16} width="74" height="32" rx="6" />
          <text className="eb-visual-node-label" x="309" y={y} textAnchor="middle" dominantBaseline="central">{`جهاز ${i + 1}`}</text>
        </g>
      ))}
      <text className="eb-visual-caption-svg" x="138" y="144" textAnchor="middle" dominantBaseline="central">توزيع تلقائي على كل الأجهزة</text>
      <text className="eb-visual-caption-svg" x="180" y="184" textAnchor="middle" dominantBaseline="central">‏يوزّع عنوان IP والقناع و Gateway و DNS</text>
    </svg>
  );
}
