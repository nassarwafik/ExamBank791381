import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Fade, Frame, Line, Start, Title, Txt } from "../../kit";

/**
 * «الواجهة SVI» (Book 791381, PDF 133) — an SVI is a LOGICAL interface inside the switch for a VLAN, built by the page's exact
 * commands: `interface vlan 10` → `ip address 192.168.10.254 255.255.255.0` → `no shutdown`. The drawing separates it (dashed,
 * no cable) from the physical ports F0/1, F0/2 (solid, cabled). One-shot motion: one command at a time. Reduced motion ⇒ the
 * complete SVI. Nothing about leaving to other networks (PDF 134).
 */
const PORTS = [{ y: 92, name: "F0/1" }, { y: 146, name: "F0/2" }];
const CMDS = [["interface vlan 10"], ["ip address 192.168.10.254", "255.255.255.0"], ["no shutdown"]];
const CMD_Y = [96, 118, 156];
export default function SviInterface({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 232">
      <Title>‏SVI: واجهة منطقية داخل السويتش</Title>
      <g data-vlan="10">
        <Box c="zone" x={8} y={34} w={86} h={162} r={12} />
        <Base c="zone-label" x={51} y={54} s={13}>VLAN 10</Base>
      </g>
      <Box c="node" x={124} y={34} w={246} h={162} r={10} style={{ stroke: "var(--eb-primary)", strokeWidth: 2.5 }} />
      <Base x={156} y={54}>Switch</Base>
      {PORTS.map(p => (
        <g key={p.name}>
          <Line data-physical="1" x1={82} y1={p.y} x2={120} y2={p.y} />
          <Cell c="node is-target" x={20} y={p.y - 14} w={62} h={28} r={5}>جهاز</Cell>
          <Box c="switch-box" x={116} y={p.y - 9} w={18} h={18} r={3} />
          <Start c="token" x={138} y={p.y} s={11.5}>{p.name}</Start>
        </g>
      ))}
      {/* the LOGICAL SVI: dashed, inside the switch, no cable */}
      <Base x={273} y={66}>واجهة افتراضية (SVI)</Base>
      <Box data-svi="1" x={180} y={76} w={184} h={92} strokeDasharray="6 4" style={{ fill: "var(--eb-primary-050)", stroke: "var(--eb-primary-strong)", strokeWidth: 2 }} />
      {CMDS.map((c, i) => (
        <g key={i} data-cmd={i} opacity={reducedMotion ? 1 : 0}>
          {c.map((t, k) => <Txt key={t} c="token" x={k ? 262 : 187} y={CMD_Y[i] + k * 17} s={11.3}>{t}</Txt>)}
          {!reducedMotion && <Fade id={`svi${i}`} begin={i === 0 ? "0.2s" : `svi${i - 1}.end`} dur="0.8s" values="0;1;1" keyTimes="0;0.5;1" fill="freeze" />}
        </g>
      ))}
      <Base c="meta" x={273} y={185} s={12}>‏عنوان IP لإدارة VLAN 10</Base>
      <Base c="caption-svg" x={190} y={219}>‏خط متصل: منفذ فيزيائي · إطار متقطّع: واجهة منطقية</Base>
    </Frame>
  );
}
