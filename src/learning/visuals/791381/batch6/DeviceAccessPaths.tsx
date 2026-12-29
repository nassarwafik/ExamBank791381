import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Frame, Line, Title, Txt } from "../../kit";

/**
 * «طرق الدخول إلى أجهزة Cisco» (Book 791381, PDF 186; PDF 256) — the page's three cards: Console (direct cable, `line console 0`),
 * VTY (remote, Telnet or SSH, `line vty 0 4`), and Enable (the privileged mode, protected by `enable secret`), which comes
 * AFTER one is inside the device. Static diagram; no password value (PDF 187).
 */
const WAYS = [
  { id: "console", x: 8, y: 34, name: "Console", how: "كابل مباشر من قريب", cmd: "line console 0" },
  { id: "vty", x: 202, y: 34, name: "VTY", how: "عن بُعد: Telnet أو SSH", cmd: "line vty 0 4" },
  { id: "enable", x: 95, y: 184, name: "Enable", how: "وضع الأوامر المتقدّم", cmd: "enable secret" },
];
export default function DeviceAccessPaths(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 256">
      <Title>‏طرق الدخول إلى جهاز Cisco</Title>
      <path d="M 93 100 V 136 H 124 m 0 -6 v 12 l 10 -6 z" style={{ stroke: "var(--eb-primary)", strokeWidth: 2.5, fill: "none" }} />
      <path d="M 287 100 V 136 H 256" strokeDasharray="6 4" style={{ stroke: "var(--eb-primary)", strokeWidth: 2.5, fill: "none" }} />
      <path d="M 256 130 v 12 l -10 -6 z M 124 130 v 12 l 10 -6 z M 184 172 h 12 l -6 10 z" style={{ fill: "var(--eb-primary)" }} />
      <Line x1={190} y1={152} x2={190} y2={174} />
      <Txt c="caption-svg" x={204} y={171}>ثم من الداخل</Txt>
      <Cell c="router" x={136} y={120} w={108} h={32} r={7} t="node-label is-inverse">جهاز Cisco</Cell>
      {WAYS.map(w => (
        <g key={w.id} data-access={w.id}>
          <Box c="node is-target" x={w.x} y={w.y} w={w.id === "enable" ? 190 : 170} h={66} r={7} />
          <Base x={w.x + (w.id === "enable" ? 95 : 85)} y={w.y + 19} s={14}>{w.name}</Base>
          <Base c="caption-svg" x={w.x + (w.id === "enable" ? 95 : 85)} y={w.y + 37}>{w.how}</Base>
          <Base c="token" x={w.x + (w.id === "enable" ? 95 : 85)} y={w.y + 56} s={13}>{w.cmd}</Base>
        </g>
      ))}
    </Frame>
  );
}
