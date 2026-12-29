import type { LearningVisualProps } from "../../types";

/**
 * «ما هو VTP؟» (Book 791381, PDF 140) — the ROLES: one switch is the Server (defines the VLANs and sends the
 * updates), the others are Clients (receive them), and the updates run over the Trunk links, from the Server down.
 * Static. Scope of PDF 140 only: no vtp mode / domain / password commands (PDF 142); the travelling update itself is
 * the m19 vtp-propagation drawing.
 */
/** An arrowhead whose tip is at (x, y), pointing right and turned by `deg`. */
const tip = (x: number, y: number, deg = 0, tone = "var(--eb-primary)") => (
  <path d="M0 0l-10 -5.5v11z" transform={`translate(${x} ${y}) rotate(${deg})`} style={{ fill: tone }} />
);
const CLIENTS = [{ x: 80, from: 140, deg: 137 }, { x: 280, from: 220, deg: 43 }];
export default function VtpRoles({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 204"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-token" x="180" y="16" textAnchor="middle" style={{ fontSize: 13 }}>VTP = VLAN Trunking Protocol</text>
      <text className="eb-visual-caption-svg" x="180" y="36" textAnchor="middle">‏بروتوكول من Cisco لإدارة VLAN على عدة سويتشات</text>

      <g data-role="server">
        <rect className="eb-visual-server" x="100" y="48" width="160" height="46" rx="7" />
        <text className="eb-visual-node-label is-inverse" x="180" y="63" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>Server</text>
        <text className="eb-visual-node-label is-inverse" x="180" y="82" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12 }}>‏يعرّف VLAN ويرسل التحديثات</text>
      </g>

      {CLIENTS.map((c, i) => (
        <g key={i} data-role="client">
          <line className="eb-visual-link is-strong" x1={c.from} y1="94" x2={c.x + (i ? -6 : 6)} y2="144" />
          {tip(c.x, 150, c.deg)}
          <text className="eb-visual-token" x={i ? 270 : 90} y="120" textAnchor={i ? "start" : "end"}>Trunk</text>
          <rect className="eb-visual-switch-box" x={c.x - 68} y="150" width="136" height="46" rx="7" />
          <text className="eb-visual-node-label is-inverse" x={c.x} y="165" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>Client</text>
          <text className="eb-visual-node-label is-inverse" x={c.x} y="184" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12 }}>يستقبل التحديثات</text>
        </g>
      ))}
      <text className="eb-visual-caption-svg" x="180" y="132" textAnchor="middle">‏تحديثات VLAN</text>
    </svg>
  );
}
