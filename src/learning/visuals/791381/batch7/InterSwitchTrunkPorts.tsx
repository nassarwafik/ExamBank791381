import type { LearningVisualProps } from "../../types";
import { Box, End, Frame, Line, Mid } from "../../kit";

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
      <Box c={"seg " + (up ? "is-v6" : "is-v4")} x={x} y={y} w={41} h={23} r={4} style={up ? { strokeWidth: 2.5 } : undefined} />
      <Mid c="token" x={x + 20.5} y={y + 12} s={11}>{p}</Mid>
    </g>
  );
};
export default function InterSwitchTrunkPorts(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 240">
      {SWITCHES.map(([name, ports], i) => {
        const x = 4 + (i % 2) * 179, y = 4 + Math.floor(i / 2) * 65;
        return (
          <g key={name} data-switch={name}>
            <Box c="switch-box" x={x} y={y} w={173} h={25} r={6} />
            <Mid c="node-label is-inverse" x={x + 86} y={y + 13}>{name}</Mid>
            {ports.map((p, k) => port(p, x + k * 44, y + 29))}
          </g>
        );
      })}
      <Line c="link" x1={4} y1={199} x2={356} y2={199} />
      <g>
        <Box c="seg is-v4" x={334} y={211} w={18} h={18} r={4} />
        <End c="caption-svg" x={326} y={221}>‏Trunk نحو سويتش آخر</End>
        <Box c="seg is-v6" x={150} y={211} w={18} h={18} r={4} style={{ strokeWidth: 2.5 }} />
        <End c="caption-svg" x={142} y={221}>‏Trunk نحو الراوتر</End>
      </g>
    </Frame>
  );
}
