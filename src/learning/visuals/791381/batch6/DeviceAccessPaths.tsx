import type { LearningVisualProps } from "../../types";

/**
 * «طرق الدخول إلى أجهزة Cisco» (Book 791381, PDF 186; PDF 256) — the page's three cards: Console (direct cable, `line console 0`),
 * VTY (remote, Telnet or SSH, `line vty 0 4`), and Enable (the privileged mode, protected by `enable secret`), which comes
 * AFTER one is inside the device. Static diagram; no password value (PDF 187).
 */
const WAYS = [
  { id: "console", x: 8, y: 34, name: "Console", how: "كابل مباشر من قريب", cmd: "line console 0" },
  { id: "vty", x: 202, y: 34, name: "VTY", how: "عن بُعد: Telnet أو SSH", cmd: "line vty 0 4" },
  { id: "enable", x: 95, y: 184, name: "Enable", how: "وضع الأوامر المتقدّم", cmd: "enable secret" },
];
export default function DeviceAccessPaths({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 256"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>‏طرق الدخول إلى جهاز Cisco</text>
      <path d="M 93 100 V 136 H 124 m 0 -6 v 12 l 10 -6 z" style={{ stroke: "var(--eb-primary)", strokeWidth: 2.5, fill: "none" }} />
      <path d="M 287 100 V 136 H 256" strokeDasharray="6 4" style={{ stroke: "var(--eb-primary)", strokeWidth: 2.5, fill: "none" }} />
      <path d="M 256 130 v 12 l -10 -6 z M 124 130 v 12 l 10 -6 z M 184 172 h 12 l -6 10 z" style={{ fill: "var(--eb-primary)" }} />
      <line className="eb-visual-link is-strong" x1="190" y1="152" x2="190" y2="174" />
      <text className="eb-visual-caption-svg" x="204" y="171">ثم من الداخل</text>
      <rect className="eb-visual-router" x="136" y="120" width="108" height="32" rx="7" />
      <text className="eb-visual-node-label is-inverse" x="190" y="136" textAnchor="middle" dominantBaseline="central">جهاز Cisco</text>
      {WAYS.map(w => (
        <g key={w.id} data-access={w.id}>
          <rect className="eb-visual-node is-target" x={w.x} y={w.y} width={w.id === "enable" ? 190 : 170} height="66" rx="7" />
          <text className="eb-visual-node-label" x={w.x + (w.id === "enable" ? 95 : 85)} y={w.y + 19} textAnchor="middle" style={{ fontSize: 14 }}>{w.name}</text>
          <text className="eb-visual-caption-svg" x={w.x + (w.id === "enable" ? 95 : 85)} y={w.y + 37} textAnchor="middle">{w.how}</text>
          <text className="eb-visual-token" x={w.x + (w.id === "enable" ? 95 : 85)} y={w.y + 56} textAnchor="middle" style={{ fontSize: 13 }}>{w.cmd}</text>
        </g>
      ))}
    </svg>
  );
}
