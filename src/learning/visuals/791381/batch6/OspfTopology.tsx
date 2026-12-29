import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Frame, Wire, Mid, Title } from "../../kit";

/**
 * «مثال OSPF» (Book 791381, PDF 215) — the page's topology table drawn: R1 and R2 joined by 10.0.0.0/30 (two valid addresses, one
 * per router: 10.0.0.1 and 10.0.0.2), the LAN 192.168.1.0/24 behind R1 and 192.168.2.0/24 behind R2, all in area 0. Static
 * diagram. The wildcard masks are a two-line legend; no `router ospf` / `network` command lines (PDF 216–217).
 */
const R = [
  { id: "R1", x: 82, lan: "192.168.1.0/24", ip: "10.0.0.1", at: 152 },
  { id: "R2", x: 298, lan: "192.168.2.0/24", ip: "10.0.0.2", at: 228 },
];
export default function OspfTopology(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 246">
      <Title>‏مثال OSPF: راوتران وثلاث شبكات</Title>
      <Box c="zone" x={8} y={32} w={364} h={152} r={14} />
      <Base c="zone-label" x={190} y={50} s={13}>area 0</Base>
      <Wire x1={112} y1={88} x2={268} y2={88} style={{ strokeWidth: 3 }} />
      <Base c="token" x={190} y={78} s={13}>10.0.0.0/30</Base>
      {R.map(r => (
        <g key={r.id} data-router={r.id}>
          <Wire x1={r.x} y1={104} x2={r.x} y2={130} />
          <Cell c="router" x={r.x - 32} y={72} w={64} h={32} r={7} t="node-label is-inverse" s={14}>{r.id}</Cell>
          <Base c="token" x={r.at} y={106}>{r.ip}</Base>
          <Box c="node is-target" x={r.x - 64} y={130} w={128} h={44} />
          <Mid x={r.x} y={144}>‏شبكة LAN</Mid>
          <Mid c="token" x={r.x} y={162} s={13}>{r.lan}</Mid>
        </g>
      ))}
      <Base c="caption-svg" x={190} y={206}>‏مقلوب القناع (wildcard)</Base>
      <Base c="token" x={100} y={230} s={13}>/24 = 0.0.0.255</Base>
      <Base c="token" x={280} y={230} s={13}>/30 = 0.0.0.3</Base>
    </Frame>
  );
}
