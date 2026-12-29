import type { LearningVisualProps } from "../../types";
import { Base, Cell, Frame, Group, Wire, Title } from "../../kit";

/**
 * «ما هو Trunk؟» (Book 791381, PDF 147) — ONE cable between Switch 1 and Switch 2 carries VLAN 10, 20 and 30; every frame keeps its
 * Tag. Below, the page's contrast: without a Trunk, a separate cable per VLAN. Motion: the three frames travel Switch 1 →
 * Switch 2 on the same cable and come to rest one behind the other, so all three Tags stay readable; one-shot (freeze). Reduced
 * motion ⇒ the same final frame. No Dot1Q term (PDF 152).
 */
const VLANS = [10, 20, 30];
const START_X = 106, LANE_Y = 74;
const parkedX = (i: number) => 118 + i * 72;
const SW = (y: number, h: number) => [1, 2].map(n => (
  <g key={n}>
    <Cell c="switch-box" x={n === 1 ? 6 : 302} y={y} w={72} h={h} r={6} t="node-label is-inverse">Switch {n}</Cell>
  </g>
));
export default function TrunkMultiVlan({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 230">
      <Title>‏Trunk: كابل واحد يحمل عدة VLAN</Title>
      <g data-trunk="1">
        <Wire x1={78} y1={LANE_Y} x2={302} y2={LANE_Y} style={{ strokeWidth: 5 }} />
        <Base c="zone-label" x={190} y={48} s={13}>Trunk</Base>
      </g>
      {/* the leading frame (VLAN 30) leaves first; each rests at its own place on the cable */}
      {VLANS.map((v, i) => (
        <Group key={v} data-tagvlan={v} c="packet" transform={`translate(${reducedMotion ? parkedX(i) : START_X} ${LANE_Y})`}>
          <Cell x={-28} y={-14} w={56} h={28} r={5} style={{ stroke: "var(--eb-surface)", strokeWidth: 1.5 }} t="node-label is-inverse">Tag {v}</Cell>
          {!reducedMotion && (
            <animateTransform attributeName="transform" type="translate" begin={`${0.3 + (2 - i) * 0.7}s`} dur={`${0.5 + i * 0.6}s`}
              fill="freeze" from={`${START_X} ${LANE_Y}`} to={`${parkedX(i)} ${LANE_Y}`} />
          )}
        </Group>
      ))}
      {SW(LANE_Y - 18, 36)}
      <Base c="caption-svg" x={190} y={112}>VLAN 10 · VLAN 20 · VLAN 30</Base>

      <Wire c="divider" x1={8} y1={126} x2={372} y2={126} />
      <Base x={190} y={146}>‏بدون Trunk: كابل منفصل لكل VLAN</Base>
      {VLANS.map((v, i) => (
        <g key={v}>
          <Wire x1={78} y1={168 + i * 22} x2={302} y2={168 + i * 22} />
          <Cell x={156} y={159 + i * 22} w={68} h={18} r={4} style={{ fill: "var(--eb-surface-2)" }}>VLAN {v}</Cell>
        </g>
      ))}
      {SW(156, 68)}
    </Frame>
  );
}
