import type { LearningVisualProps } from "../../types";
import { Box, Cell, End, Frame, Wire, Mid, Start } from "../../kit";

/**
 * «Router on a Stick — VLAN 30 / 40» (Book 791381, PDF 155) — the same topology as PDF 154 with THIS page's values:
 * g0/0 carries g0/0.30 (encapsulation dot1Q 30, 192.168.30.254) and g0/0.40 (encapsulation dot1Q 40, 192.168.40.254),
 * each the gateway of its VLAN. Static. Never shows the VLAN 10 / 20 values of PDF 154.
 */
const sub = (x: number, name: string, lines: string[], ip?: string) => (
  <g data-subif={name}>
    <Box c={"seg " + (x < 100 ? "is-v4" : "is-v6")} x={x} y={34} w={162} h={80} r={7} />
    <Mid c="token" x={x + 81} y={48} s={13}>{name}</Mid>
    <Mid x={x + 81} y={66} s={12}>{lines[0]}</Mid>
    <Mid x={x + 81} y={84} s={12} style={{ fontWeight: 400 }}>{lines[1]}</Mid>
    {ip && <Mid c="token" x={x + 81} y={102}>{ip}</Mid>}
  </g>
);
const group = (x: number, vlan: number) => (
  <g data-vlangroup={vlan}>
    <Wire x1={x < 180 ? 154 : 206} y1={222} x2={x} y2={248} />
    <Cell c={"seg " + (x < 180 ? "is-v4" : "is-v6")} x={x - 66} y={248} w={132} h={32} r={6}>{`‏أجهزة VLAN ${vlan}`}</Cell>
  </g>
);
export default function SubinterfacesVlan3040(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 284">
      {/* the router and, inside it, the sub-interfaces of its one physical port g0/0 */}
      <g data-node="router">
        <Box c="node is-target" x={4} y={4} w={352} h={126} r={9} />
        <Mid x={180} y={19} s={14}>الراوتر</Mid>
      </g>
      {sub(12, "g0/0.30", ["encapsulation dot1Q 30", "‏بوابة أجهزة VLAN 30"], "192.168.30.254")}
      {sub(186, "g0/0.40", ["encapsulation dot1Q 40", "‏بوابة أجهزة VLAN 40"], "192.168.40.254")}
      <Cell c="router" x={146} y={119} w={68} h={26} r={6} t="token is-inverse" s={13}>g0/0</Cell>

      <Wire x1={180} y1={145} x2={180} y2={190} style={{ strokeWidth: 5 }} />
      <Start c="token" x={192} y={168} s={13}>Trunk</Start>
      <End c="caption-svg" x={168} y={168}>كابل واحد لكل الشبكات</End>

      <g data-node="switch">
        <Cell c="switch-box" x={124} y={190} w={112} h={32} r={7} t="node-label is-inverse" s={14}>السويتش</Cell>
      </g>
      {group(80, 30)}
      {group(280, 40)}
    </Frame>
  );
}
