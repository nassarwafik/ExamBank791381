import type { LearningVisualProps } from "../../types";
import { Base, Box, Frame, Line, Mid, Tip, Txt } from "../../kit";

/**
 * «ما هو VTP؟» (Book 791381, PDF 140) — the ROLES: one switch is the Server (defines the VLANs and sends the
 * updates), the others are Clients (receive them), and the updates run over the Trunk links, from the Server down.
 * Static. Scope of PDF 140 only: no vtp mode / domain / password commands (PDF 142); the travelling update itself is
 * the m19 vtp-propagation drawing.
 */
const CLIENTS = [{ x: 80, from: 140, deg: 137 }, { x: 280, from: 220, deg: 43 }];
export default function VtpRoles(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 204">
      <Base c="token" x={180} y={16} s={13}>VTP = VLAN Trunking Protocol</Base>
      <Base c="caption-svg" x={180} y={36}>‏بروتوكول من Cisco لإدارة VLAN على عدة سويتشات</Base>

      <g data-role="server">
        <Box c="server" x={100} y={48} w={160} h={46} r={7} />
        <Mid c="node-label is-inverse" x={180} y={63} s={14}>Server</Mid>
        <Mid c="node-label is-inverse" x={180} y={82} s={12}>‏يعرّف VLAN ويرسل التحديثات</Mid>
      </g>

      {CLIENTS.map((c, i) => (
        <g key={i} data-role="client">
          <Line x1={c.from} y1={94} x2={c.x + (i ? -6 : 6)} y2={144} />
          <Tip x={c.x} y={150} deg={c.deg} />
          <Txt c="token" x={i ? 270 : 90} y={120} textAnchor={i ? "start" : "end"}>Trunk</Txt>
          <Box c="switch-box" x={c.x - 68} y={150} w={136} h={46} r={7} />
          <Mid c="node-label is-inverse" x={c.x} y={165} s={14}>Client</Mid>
          <Mid c="node-label is-inverse" x={c.x} y={184} s={12}>يستقبل التحديثات</Mid>
        </g>
      ))}
      <Base c="caption-svg" x={180} y={132}>‏تحديثات VLAN</Base>
    </Frame>
  );
}
