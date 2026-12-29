import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Fade, Frame, Line, Mid, Start, Title, Txt } from "../../kit";

/**
 * «ربط المنافذ مع VLAN» / «توضيح Access Ports» / «إعداد Untagged / Access» (Book 791381, PDF 131, 132, 138) — an access
 * port belongs to exactly ONE VLAN. The steps: `interface f0/1` (or `interface range f0/1-10` for several ports) →
 * `switchport mode access` → `switchport access vlan 10`. Motion is causal and one-shot: each command appears in turn and
 * the device becomes a VLAN 10 member ONLY after the last one. Reduced motion ⇒ the member end state.
 */
const STEPS = ["interface f0/1", "switchport mode access", "switchport access vlan 10"];
export default function AccessPortToVlan({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 226">
      <Title>‏المنفذ يدخل VLAN 10 بعد الأمر الثالث</Title>
      {STEPS.map((s, i) => {
        const y = 38 + i * 38;
        return (
          <g key={s} data-step={i} opacity={reducedMotion ? 1 : 0}>
            <Box c="seg is-v4" x={12} y={y} w={216} h={30} r={6} />
            <circle className="eb-visual-hub" cx={27} cy={y + 15} r={9} />
            <Mid c="node-label is-inverse" x={27} y={y + 15} s={12}>{i + 1}</Mid>
            <Start c="token" x={41} y={y + 15} s={11.5}>{s}</Start>
            {!reducedMotion && <Fade id={`ap${i}`} begin={i === 0 ? "0.2s" : `ap${i - 1}.end`} dur="0.9s" values="0;1;1" keyTimes="0;0.4;1" fill="freeze" />}
          </g>
        );
      })}
      <Txt c="meta" x={228} y={166} textAnchor="end" s={12}>‏لعدة منافذ معًا يكون الأمر الأول:</Txt>
      <Txt c="token" x={41} y={185} s={11.5}>interface range f0/1-10</Txt>
      <g data-vlan="10">
        <Box c="zone" x={242} y={38} w={126} h={150} r={12} />
        <Base c="zone-label" x={305} y={56} s={13}>VLAN 10</Base>
      </g>
      <Line x1={305} y1={92} x2={305} y2={124} />
      <Cell c="switch-box" x={265} y={64} w={80} h={28} r={6} t="node-label is-inverse">Switch</Cell>
      <Start c="token" x={312} y={108}>F0/1</Start>
      <g data-device="1">
        <Box c="node" x={265} y={124} w={80} h={28} r={5} />
        <g opacity={reducedMotion ? 1 : 0}>
          <Box data-member="1" c="node is-target" x={265} y={124} w={80} h={28} r={5} />
          <Base x={305} y={172} s={12} f="success-tx">‏✓ عضو في VLAN 10</Base>
          {!reducedMotion && <Fade id="apJoin" begin="ap2.end" dur="0.8s" values="0;1;1" keyTimes="0;0.6;1" fill="freeze" />}
        </g>
        <Mid x={305} y={138}>حاسوب</Mid>
      </g>
      <Base c="caption-svg" x={190} y={214}>‏Access Port = جهاز واحد في VLAN واحدة، بلا Tag</Base>
    </Frame>
  );
}
