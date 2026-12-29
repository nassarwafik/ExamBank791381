import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Frame, Line, Msg, Title } from "../../kit";

/**
 * «ما هي VLAN؟» / «فكرة VLAN» (Book 791381, PDF 125, 127) — one physical switch divided LOGICALLY: VLAN 10 = الإدارة, VLAN 20 =
 * المحاسبة; the cables do not change. Motion TEACHES the separation: VLAN 10 traffic (square) goes device → switch → device
 * inside VLAN 10, and VLAN 20 traffic (circle) stays inside VLAN 20. Reduced motion ⇒ the two groups with one marker each. No
 * inter-VLAN routing here.
 */
const GROUPS = [
  { vlan: 10, name: "الإدارة", zone: 8, x: 69, port: 160, color: "var(--eb-primary-strong)" },
  { vlan: 20, name: "المحاسبة", zone: 250, x: 311, port: 220, color: "var(--eb-success-tx)" },
];
const YS = [88, 168];
export default function VlanSegmentation({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 234">
      <Title>‏سويتش واحد مقسّم منطقيًا إلى شبكتين</Title>
      <Line c="divider" x1={190} y1={38} x2={190} y2={198} style={{ stroke: "var(--eb-muted)" }} />
      {GROUPS.map(g => (
        <g key={g.vlan} data-vlan={g.vlan}>
          <Box c="zone" x={g.zone} y={34} w={122} h={168} r={12} style={{ stroke: g.color }} />
          <Base c="zone-label" x={g.x} y={54} s={12.5} style={{ fill: g.color }}>VLAN {g.vlan} · {g.name}</Base>
          {YS.map(y => <Line key={y} x1={g.port} y1={128} x2={g.x} y2={y} style={{ stroke: g.color }} />)}
        </g>
      ))}
      {/* traffic stays inside each VLAN, although both use the same switch */}
      {GROUPS.map(g => {
        const mark = g.vlan === 10 ? <Msg w={12} h={12} r={2} /> : <circle r={6.5} style={{ fill: g.color }} />;
        return (
          <g key={g.vlan} data-flow={g.vlan} className={g.vlan === 10 ? "eb-visual-packet" : undefined} transform={reducedMotion ? `translate(${g.vlan === 10 ? 133 : 247} 116)` : undefined}>
            {mark}
            {!reducedMotion && <animateMotion dur="3s" repeatCount="indefinite" keyPoints="0;0.5;1" keyTimes="0;0.5;1" calcMode="linear" path={`M ${g.x} ${YS[0]} L ${g.port} 128 L ${g.x} ${YS[1]}`} />}
          </g>
        );
      })}
      {GROUPS.map(g => YS.map(y => (
        <g key={g.vlan + "-" + y}>
          <Cell c={"node" + (g.vlan === 10 ? " is-target" : "")} x={g.x - 34} y={y - 15} w={68} h={30} r={5} style={{ stroke: g.color }}>حاسوب</Cell>
        </g>
      )))}
      <Cell c="switch-box" x={155} y={111} w={70} h={34} r={6} t="node-label is-inverse">Switch</Cell>
      <Base c="caption-svg" x={190} y={223}>‏الحركة تبقى داخل VLAN نفسها، والكابلات لم تتغيّر</Base>
    </Frame>
  );
}
