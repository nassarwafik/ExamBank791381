import type { LearningVisualProps } from "../../types";

/**
 * «Router on a Stick» (Book 791381, PDF 151) — one router, a SINGLE Trunk cable to the switch, and on that one physical port the
 * sub-interfaces g0/0.10 (VLAN 10) and g0/0.20 (VLAN 20); below the switch, two computers in each VLAN. The aim is Inter-VLAN
 * Routing. Static map. No IP addresses or commands here (PDF 154).
 */
export default function RouterOnAStick({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 256"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>Router on a Stick</text>
      <rect className="eb-visual-router" x="110" y="32" width="160" height="28" rx="7" />
      <text className="eb-visual-node-label is-inverse" x="190" y="46" textAnchor="middle" dominantBaseline="central">Router</text>
      {["g0/0.10", "g0/0.20"].map((s, i) => (
        <g key={s}>
          <rect className="eb-visual-node is-target" x={112 + i * 80} y="62" width="76" height="24" rx="5" />
          <text className="eb-visual-token" data-subif={s} x={150 + i * 80} y="74" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12.5 }}>{s}</text>
        </g>
      ))}
      <text className="eb-visual-caption-svg" x="278" y="75" dominantBaseline="central">واجهتان فرعيتان</text>
      <line className="eb-visual-link is-strong" x1="190" y1="86" x2="190" y2="126" style={{ strokeWidth: 6 }} />
      <text className="eb-visual-node-label" x="202" y="107" dominantBaseline="central">‏Trunk: كابل واحد</text>
      {[10, 20].map((v, i) => {
        const x = 12 + i * 184;
        return (
          <g key={v} data-vlangroup={v}>
            {[0, 1].map(k => <path key={k} fill="none" style={{ stroke: "var(--eb-muted)", strokeWidth: 2 }} d={`M ${i ? 230 : 150} 140 H ${x + (i ? 128 - k * 80 : 48 + k * 80 - (k ? 6 : 0))} V 206`} />)}
            <rect className="eb-visual-zone" x={x} y="164" width="172" height="80" rx="10" />
            <text className="eb-visual-zone-label" x={x + 86} y="182" textAnchor="middle" style={{ fontSize: 13 }}>VLAN {v}</text>
            {[0, 1].map(k => (
              <g key={k}>
                <rect className="eb-visual-node is-target" x={x + 10 + k * 78} y="206" width="74" height="28" rx="5" />
                <text className="eb-visual-node-label" x={x + 47 + k * 78} y="220" textAnchor="middle" dominantBaseline="central">حاسوب</text>
              </g>
            ))}
          </g>
        );
      })}
      <rect className="eb-visual-switch-box" x="146" y="126" width="88" height="28" rx="6" />
      <text className="eb-visual-node-label is-inverse" x="190" y="140" textAnchor="middle" dominantBaseline="central">Switch</text>
    </svg>
  );
}
