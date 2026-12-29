import type { LearningVisualProps } from "../../types";
import { Base, Cell, Frame, Line, Msg, Title } from "../../kit";

/**
 * «مصطلحات مهمة في VLAN» (Book 791381, PDF 126) — an ACCESS port belongs to ONE VLAN and serves an end device; a TRUNK carries
 * MORE THAN ONE VLAN over a single cable between switches. Each switch has a VLAN 10 and a VLAN 20 device, so VLAN 10 traffic
 * (square) reaches only VLAN 10 and VLAN 20 traffic (circle) only VLAN 20, both over the same trunk. Reduced motion ⇒ the
 * labelled map with both markers on the trunk.
 */
const Y = 78, PC = 166;
const VLANS = [
  { id: 10, xs: [52, 232], stroke: "var(--eb-primary)", path: `M 52 ${PC - 14} L 96 ${Y} L 284 ${Y} L 232 ${PC - 18}` },
  { id: 20, xs: [148, 328], stroke: "var(--eb-success-tx)", path: `M 328 ${PC - 14} L 284 ${Y} L 96 ${Y} L 148 ${PC - 18}` },
];
export default function VlanAccessTrunkTerms({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 242">
      <Title>‏Access مقابل Trunk</Title>
      <Base x={190} y={46}>‏Trunk: كابل واحد</Base>
      <Base x={190} y={64} s={12}>VLAN 10 + VLAN 20</Base>
      <Line data-trunk="1" x1={124} y1={Y} x2={256} y2={Y} style={{ strokeWidth: 5 }} />
      {/* access links — each one carries a single VLAN */}
      {VLANS.map(v => (
        <g key={v.id} data-access={v.id}>
          {v.xs.map((x, i) => <Line key={x} x1={i ? 284 : 96} y1={Y} x2={x} y2={PC} strokeDasharray={v.id === 20 ? "6 3" : undefined} style={{ stroke: v.stroke }} />)}
          {v.xs.map(x => (
            <g key={x}>
              <Cell c={"node" + (v.id === 10 ? " is-target" : "")} x={x - 37} y={PC - 14} w={74} h={28} r={5} style={{ stroke: v.stroke }}>VLAN {v.id}</Cell>
            </g>
          ))}
        </g>
      ))}
      {VLANS.map(v => (
        <g key={v.id} data-trunkpkt="1" className={v.id === 10 ? "eb-visual-packet" : undefined} transform={reducedMotion ? `translate(${v.id === 10 ? 172 : 208} ${Y})` : undefined}>
          {v.id === 10 ? <Msg w={12} h={12} r={2} /> : <circle r={6.5} style={{ fill: v.stroke }} />}
          {!reducedMotion && <animateMotion dur="4s" repeatCount="indefinite" path={v.path} />}
        </g>
      ))}
      {["SW1", "SW2"].map((l, i) => (
        <g key={l}>
          <Cell c="switch-box" x={68 + i * 188} y={Y - 16} w={56} h={32} r={6} t="node-label is-inverse">{l}</Cell>
        </g>
      ))}
      <Base x={190} y={202}>‏كل وصلة إلى جهاز هي Access: لها VLAN واحدة</Base>
      <Base c="caption-svg" x={190} y={228}>‏Access = جهاز في VLAN واحدة · Trunk = عدة VLAN بين السويتشات</Base>
    </Frame>
  );
}
