import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Fade, Frame, Line, Mid, Title } from "../../kit";

/**
 * «جدول مثال VLAN» / «توزيع الأجهزة على VLAN» (Book 791381, PDF 128–129) — the page's OWN devices and addresses:
 * Pc1-ADMIN, Pc2-ADMIN → VLAN 10 (الإدارة), 192.168.10.1 / .2; Pc1-GAZ, Pc2-GAZ → VLAN 20 (المحاسبة), 192.168.20.1 / .2, all /24.
 * The switch knows the VLAN from the PORT, so every cable ends in a named port (F0/1, F0/2 inside the page's range f0/1-10 for
 * VLAN 10; F0/11, F0/12 as an example for VLAN 20). Motion highlights device + port, one after the other.
 */
const DEVS = [
  { name: "Pc1-ADMIN", ip: "192.168.10.1", port: "F0/1", vlan: 10, y: 92 },
  { name: "Pc2-ADMIN", ip: "192.168.10.2", port: "F0/2", vlan: 10, y: 172 },
  { name: "Pc1-GAZ", ip: "192.168.20.1", port: "F0/11", vlan: 20, y: 92 },
  { name: "Pc2-GAZ", ip: "192.168.20.2", port: "F0/12", vlan: 20, y: 172 },
];
const ZONES = [
  { vlan: 10, name: "الإدارة", x: 6, color: "var(--eb-primary-strong)" },
  { vlan: 20, name: "المحاسبة", x: 248, color: "var(--eb-success-tx)" },
];
export default function VlanExampleTopology({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 246">
      <Title>‏أي جهاز في أي VLAN؟</Title>
      {ZONES.map(z => (
        <g key={z.vlan} data-vlan={z.vlan}>
          <Box c="zone" x={z.x} y={34} w={126} h={178} r={12} style={{ stroke: z.color }} />
          <Base c="zone-label" x={z.x + 63} y={54} s={12.5} style={{ fill: z.color }}>VLAN {z.vlan} · {z.name}</Base>
        </g>
      ))}
      <Cell c="switch-box" x={148} y={66} w={84} h={132} t="node-label is-inverse">Switch</Cell>
      {DEVS.map((d, i) => {
        const left = d.vlan === 10, x = left ? 12 : 254, port = left ? 152 : 191, color = ZONES[left ? 0 : 1].color;
        return (
          <g key={d.name} data-dev={d.name}>
            <Line x1={left ? 126 : 254} y1={d.y} x2={left ? 152 : 228} y2={d.y} style={{ stroke: color }} />
            <Box c={"node" + (left ? " is-target" : "")} x={x} y={d.y - 22} w={114} h={44} r={6} style={{ stroke: color }} />
            <Mid x={x + 57} y={d.y - 8}>{d.name}</Mid>
            <Mid c="token" x={x + 57} y={d.y + 10} s={12.5}>{d.ip}</Mid>
            <Cell c="node" x={port} y={d.y - 11} w={37} h={22} r={4} s={11.5}>{d.port}</Cell>
            {!reducedMotion && (
              <Box x={left ? 8 : 187} y={d.y - 26} w={185} h={52} fill="none" stroke="var(--eb-warn)" strokeWidth={3} opacity="0">
                <Fade id={`vlanAssoc${i}`} begin={i === 0 ? "0s;vlanAssoc3.end" : `vlanAssoc${i - 1}.end`} dur="1.2s" values="0;1;1;0" keyTimes="0;0.2;0.8;1" />
              </Box>
            )}
          </g>
        );
      })}
      <Base c="caption-svg" x={190} y={234}>‏السويتش يعرف VLAN من المنفذ، لا من اسم الجهاز</Base>
    </Frame>
  );
}
