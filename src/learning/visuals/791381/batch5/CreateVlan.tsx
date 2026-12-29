import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Fade, Frame, Mid, Title, Txt } from "../../kit";

/**
 * «إنشاء VLAN على السويتش» (Book 791381, PDF 130) — `vlan <id>` creates a VLAN and `name <x>` names it; the page's example
 * is vlan 10 / name MNG and vlan 20 / name GAZ, with its own prompts. Motion is causal and one-shot: a VLAN appears in the
 * switch ONLY AFTER its command pair. Reduced motion ⇒ both VLANs present.
 */
const CMDS = [
  { vlan: "VLAN 10", id: 10, name: "MNG" },
  { vlan: "VLAN 20", id: 20, name: "GAZ" },
];
export default function CreateVlan({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 210">
      <Title>‏كل أمر vlan يُنشئ VLAN داخل السويتش</Title>
      <Box c="switch-box" x={246} y={34} w={122} h={146} />
      <Mid c="node-label is-inverse" x={307} y={167}>Switch</Mid>
      {CMDS.map((c, i) => {
        const y = 40 + i * 60;
        return (
          <g key={c.id}>
            <g data-cmd={i} opacity={reducedMotion ? 1 : 0}>
              <Box c="seg is-v4" x={10} y={y} w={212} h={52} r={6} />
              <Txt c="token" x={18} y={y + 20} s={11.3}>Switch(config)# vlan {c.id}</Txt>
              <Txt c="token" x={18} y={y + 40} s={11.3}>Switch(config-vlan)# name {c.name}</Txt>
              {!reducedMotion && <Fade id={`mk${i}`} begin={i === 0 ? "0.2s" : `mk${i - 1}.end`} dur="1.0s" values="0;1;1" keyTimes="0;0.4;1" fill="freeze" />}
            </g>
            <g data-created={c.vlan} opacity={reducedMotion ? 1 : 0}>
              <path d={`M 224 ${y + 26} h 14 m 0 -5 v 10 l 8 -5 z`} style={{ fill: "var(--eb-primary-strong)", stroke: "var(--eb-primary-strong)", strokeWidth: 2 }} />
              <Cell c="node" x={256} y={y + 8} w={102} h={36} r={5}>{c.vlan} · {c.name}</Cell>
              {!reducedMotion && <Fade id={`vl${i}`} begin={`mk${i}.end`} dur="0.8s" values="0;1;1" keyTimes="0;0.5;1" fill="freeze" />}
            </g>
          </g>
        );
      })}
      <Base c="caption-svg" x={190} y={200}>‏الاسم يسهّل الإدارة، ولا يغيّر عمل الشبكة</Base>
    </Frame>
  );
}
