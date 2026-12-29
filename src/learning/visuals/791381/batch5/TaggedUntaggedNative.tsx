import type { LearningVisualProps } from "../../types";
import { Base, Cell, Frame, Line, Start, Title, Txt } from "../../kit";

/**
 * «Native / Tagged / Untagged VLAN» (Book 791381, PDF 135–137) — the page's three cases: TAGGED frames (VLAN 10, 20) cross the
 * Trunk F0/24 carrying their number; the NATIVE VLAN (99) crosses it WITHOUT a tag; an ACCESS port (F0/1) serves a normal
 * device, untagged. Motion: the three frames cross the trunk one behind the other, evenly spaced (negative begins, so no frame
 * waits outside the cable). Reduced motion ⇒ the three frames parked on the trunk.
 */
const X1 = 84, X2 = 296, Y = 86;
const FRAMES = [
  { id: "t10", vlan: "VLAN 10", tag: "Tag 10", tagged: true },
  { id: "t20", vlan: "VLAN 20", tag: "Tag 20", tagged: true },
  { id: "nat", vlan: "VLAN 99", tag: "بلا Tag", tagged: false },
];
export default function TaggedUntaggedNative({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 214">
      <Title>‏ثلاث حالات: Tagged و Native و Untagged</Title>
      <Base x={190} y={44}>‏Trunk بين السويتشين</Base>
      <Line data-trunk="1" x1={X1 - 14} y1={Y} x2={X2 + 14} y2={Y} style={{ strokeWidth: 4 }} />
      {FRAMES.map((f, i) => (
        <g key={f.id} data-frame={f.id} transform={reducedMotion ? `translate(${118 + i * 72} ${Y})` : undefined}>
          <Base x={0} y={-18} s={12}>{f.vlan}</Base>
          <Cell x={-26} y={-12} w={52} h={24} r={4} c={f.tagged ? "node is-target" : "node"} strokeDasharray={f.tagged ? undefined : "4 3"} style={f.tagged ? undefined : { stroke: "var(--eb-success-tx)", strokeWidth: 2 }} s={12}>{f.tag}</Cell>
          {!reducedMotion && <animateMotion dur="6s" begin={`${i * 2 - 4}s`} repeatCount="indefinite" path={`M ${X1} ${Y} L ${X2} ${Y}`} />}
        </g>
      ))}
      {["SW1", "SW2"].map((l, i) => (
        <g key={l}>
          <Cell c="switch-box" x={12 + i * 298} y={Y - 32} w={58} h={60} r={6} t="node-label is-inverse">{l}</Cell>
        </g>
      ))}
      <Txt c="token" x={76} y={112}>F0/24</Txt>
      {/* the access device — untagged */}
      <g data-access="1">
        <Line x1={41} y1={Y + 28} x2={41} y2={160} />
        <Start c="token" x={48} y={138}>F0/1</Start>
        <Cell c="node" x={12} y={160} w={58} h={30} r={5}>PC</Cell>
      </g>
      {/* legend */}
      <Txt data-legend="tagged" x={368} y={146} textAnchor="end">‏Tagged: حزم VLAN 10 و 20 تحمل Tag</Txt>
      <Txt data-legend="native" x={368} y={170} textAnchor="end">‏Native: VLAN 99 تعبر Trunk بلا Tag</Txt>
      <Txt data-legend="access" x={368} y={194} textAnchor="end">‏Untagged: منفذ Access للجهاز بلا Tag</Txt>
    </Frame>
  );
}
