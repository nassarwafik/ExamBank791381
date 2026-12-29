import type { LearningVisualProps } from "../../types";

/**
 * «منافذ الربط بين السويتشات» (Book 791381, PDF 146) — the page's own table: the ports of Sw1-HFA … Sw6-HFA that will
 * be Trunk. The F0 ports lead to other switches; G0/0, on Sw6-HFA only, leads to the router (marked by a second frame
 * and by the key). Static. Scope of PDF 146 only: no Dot1Q and no sub-interfaces.
 */
const SWITCHES: [string, string[]][] = [
  ["Sw1-HFA", ["F0/23", "F0/24"]],
  ["Sw2-HFA", ["F0/22", "F0/23", "F0/24"]],
  ["Sw3-HFA", ["F0/22", "F0/23", "F0/24"]],
  ["Sw4-HFA", ["F0/23", "F0/24"]],
  ["Sw5-HFA", ["F0/22", "F0/23", "F0/24"]],
  ["Sw6-HFA", ["F0/22", "F0/23", "F0/24", "G0/0"]],
];
const port = (p: string, x: number, y: number) => {
  const up = p.startsWith("G");
  return (
    <g key={p}>
      <rect className={"eb-visual-seg " + (up ? "is-v6" : "is-v4")} x={x} y={y} width="41" height="23" rx="4" style={up ? { strokeWidth: 2.5 } : undefined} />
      <text className="eb-visual-token" x={x + 20.5} y={y + 12} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 11 }}>{p}</text>
    </g>
  );
};
export default function InterSwitchTrunkPorts({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 240"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {SWITCHES.map(([name, ports], i) => {
        const x = 4 + (i % 2) * 179, y = 4 + Math.floor(i / 2) * 65;
        return (
          <g key={name} data-switch={name}>
            <rect className="eb-visual-switch-box" x={x} y={y} width="173" height="25" rx="6" />
            <text className="eb-visual-node-label is-inverse" x={x + 86} y={y + 13} textAnchor="middle" dominantBaseline="central">{name}</text>
            {ports.map((p, k) => port(p, x + k * 44, y + 29))}
          </g>
        );
      })}
      <line className="eb-visual-link" x1="4" y1="199" x2="356" y2="199" />
      <g>
        <rect className="eb-visual-seg is-v4" x="334" y="211" width="18" height="18" rx="4" />
        <text className="eb-visual-caption-svg" x="326" y="221" textAnchor="end" dominantBaseline="central">‏Trunk نحو سويتش آخر</text>
        <rect className="eb-visual-seg is-v6" x="150" y="211" width="18" height="18" rx="4" style={{ strokeWidth: 2.5 }} />
        <text className="eb-visual-caption-svg" x="142" y="221" textAnchor="end" dominantBaseline="central">‏Trunk نحو الراوتر</text>
      </g>
    </svg>
  );
}
