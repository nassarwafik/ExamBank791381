import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Frame, Line, Mid, Start, Stroke, Title } from "../../kit";

/**
 * «Router on a Stick» (Book 791381, PDF 151) — one router, a SINGLE Trunk cable to the switch, and on that one physical port the
 * sub-interfaces g0/0.10 (VLAN 10) and g0/0.20 (VLAN 20); below the switch, two computers in each VLAN. The aim is Inter-VLAN
 * Routing. Static map. No IP addresses or commands here (PDF 154).
 */
export default function RouterOnAStick(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 256">
      <Title>Router on a Stick</Title>
      <Cell c="router" x={110} y={32} w={160} h={28} r={7} t="node-label is-inverse">Router</Cell>
      {["g0/0.10", "g0/0.20"].map((s, i) => (
        <g key={s}>
          <Box c="node is-target" x={112 + i * 80} y={62} w={76} h={24} r={5} />
          <Mid c="token" data-subif={s} x={150 + i * 80} y={74} s={12.5}>{s}</Mid>
        </g>
      ))}
      <Start c="caption-svg" x={278} y={75}>واجهتان فرعيتان</Start>
      <Line x1={190} y1={86} x2={190} y2={126} style={{ strokeWidth: 6 }} />
      <Start x={202} y={107}>‏Trunk: كابل واحد</Start>
      {[10, 20].map((v, i) => {
        const x = 12 + i * 184;
        return (
          <g key={v} data-vlangroup={v}>
            {[0, 1].map(k => <Stroke key={k} style={{ stroke: "var(--eb-muted)", strokeWidth: 2 }} d={`M ${i ? 230 : 150} 140 H ${x + (i ? 128 - k * 80 : 48 + k * 80 - (k ? 6 : 0))} V 206`} />)}
            <Box c="zone" x={x} y={164} w={172} h={80} r={10} />
            <Base c="zone-label" x={x + 86} y={182} s={13}>VLAN {v}</Base>
            {[0, 1].map(k => (
              <g key={k}>
                <Cell c="node is-target" x={x + 10 + k * 78} y={206} w={74} h={28} r={5}>حاسوب</Cell>
              </g>
            ))}
          </g>
        );
      })}
      <Cell c="switch-box" x={146} y={126} w={88} h={28} r={6} t="node-label is-inverse">Switch</Cell>
    </Frame>
  );
}
