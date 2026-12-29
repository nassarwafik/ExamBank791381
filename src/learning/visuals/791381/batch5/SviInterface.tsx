import type { LearningVisualProps } from "../../types";

/**
 * «الواجهة SVI» (Book 791381, PDF 133) — an SVI is a LOGICAL interface inside the switch for a VLAN, built by the page's exact
 * commands: `interface vlan 10` → `ip address 192.168.10.254 255.255.255.0` → `no shutdown`. The drawing separates it (dashed,
 * no cable) from the physical ports F0/1, F0/2 (solid, cabled). One-shot motion: one command at a time. Reduced motion ⇒ the
 * complete SVI. Nothing about leaving to other networks (PDF 134).
 */
const PORTS = [{ y: 92, name: "F0/1" }, { y: 146, name: "F0/2" }];
const CMDS = [["interface vlan 10"], ["ip address 192.168.10.254", "255.255.255.0"], ["no shutdown"]];
const CMD_Y = [96, 118, 156];
export default function SviInterface({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 232"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>‏SVI: واجهة منطقية داخل السويتش</text>
      <g data-vlan="10">
        <rect className="eb-visual-zone" x="8" y="34" width="86" height="162" rx="12" />
        <text className="eb-visual-zone-label" x="51" y="54" textAnchor="middle" style={{ fontSize: 13 }}>VLAN 10</text>
      </g>
      <rect className="eb-visual-node" x="124" y="34" width="246" height="162" rx="10" style={{ stroke: "var(--eb-primary)", strokeWidth: 2.5 }} />
      <text className="eb-visual-node-label" x="156" y="54" textAnchor="middle">Switch</text>
      {PORTS.map(p => (
        <g key={p.name}>
          <line data-physical="1" className="eb-visual-link is-strong" x1="82" y1={p.y} x2="120" y2={p.y} />
          <rect className="eb-visual-node is-target" x="20" y={p.y - 14} width="62" height="28" rx="5" />
          <text className="eb-visual-node-label" x="51" y={p.y} textAnchor="middle" dominantBaseline="central">جهاز</text>
          <rect className="eb-visual-switch-box" x="116" y={p.y - 9} width="18" height="18" rx="3" />
          <text className="eb-visual-token" x="138" y={p.y} dominantBaseline="central" style={{ fontSize: 11.5 }}>{p.name}</text>
        </g>
      ))}
      {/* the LOGICAL SVI: dashed, inside the switch, no cable */}
      <text className="eb-visual-node-label" x="273" y="66" textAnchor="middle">واجهة افتراضية (SVI)</text>
      <rect data-svi="1" x="180" y="76" width="184" height="92" rx="8" strokeDasharray="6 4" style={{ fill: "var(--eb-primary-050)", stroke: "var(--eb-primary-strong)", strokeWidth: 2 }} />
      {CMDS.map((c, i) => (
        <g key={i} data-cmd={i} opacity={reducedMotion ? 1 : 0}>
          {c.map((t, k) => <text key={t} className="eb-visual-token" x={k ? 262 : 187} y={CMD_Y[i] + k * 17} style={{ fontSize: 11.3 }}>{t}</text>)}
          {!reducedMotion && <animate id={`svi${i}`} attributeName="opacity" begin={i === 0 ? "0.2s" : `svi${i - 1}.end`} dur="0.8s" values="0;1;1" keyTimes="0;0.5;1" fill="freeze" />}
        </g>
      ))}
      <text className="eb-visual-meta" x="273" y="185" textAnchor="middle" style={{ fontSize: 12 }}>‏عنوان IP لإدارة VLAN 10</text>
      <text className="eb-visual-caption-svg" x="190" y="219" textAnchor="middle">‏خط متصل: منفذ فيزيائي · إطار متقطّع: واجهة منطقية</text>
    </svg>
  );
}
