import type { LearningVisualProps } from "../../types";
import { Box, Cell, End, Frame, Line, Mid, Start } from "../../kit";

/**
 * «Trunk على Sw6 مع الراوتر» (Book 791381, PDF 150) — Sw6 goes UP to the router through G0/0, a TRUNK because several
 * VLANs must reach the router, and DOWN to other switches through F0/22, F0/23 and F0/24. Static. Scope of THIS page:
 * the topology and the trunk idea only — no sub-interfaces, addresses or Dot1Q commands (PDF 151–154).
 */
const DOWNLINKS: [string, number][] = [["F0/22", 60], ["F0/23", 180], ["F0/24", 300]];
export default function Sw6RouterTrunk(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 232">
      <g data-node="router">
        <Cell c="router" x={122} y={4} w={116} h={36} r={7} t="node-label is-inverse" s={14}>الراوتر</Cell>
      </g>
      <g data-link="trunk">
        <Line x1={180} y1={40} x2={180} y2={96} style={{ strokeWidth: 5 }} />
        <Start c="token" x={192} y={60} s={14}>TRUNK</Start>
        <Start c="caption-svg" x={192} y={78}>‏تمرّ عبره عدة VLAN</Start>
        <End c="token" x={168} y={82} s={14}>G0/0</End>
      </g>
      <g data-node="sw6">
        <Cell c="switch-box" x={122} y={96} w={116} h={36} r={7} t="node-label is-inverse" s={14}>Sw6</Cell>
      </g>
      {DOWNLINKS.map(([port, x], i) => (
        <g key={port} data-downlink={port}>
          <Line x1={150 + i * 30} y1={132} x2={x} y2={194} />
          <Box c="seg" x={[78, 156, 234][i]} y={152} w={48} h={22} r={5} />
          <Mid c="token" x={[102, 180, 258][i]} y={163}>{port}</Mid>
          <Cell c="switch-box" x={x - 54} y={194} w={108} h={34} r={7} t="node-label is-inverse">سويتش آخر</Cell>
        </g>
      ))}
    </Frame>
  );
}
