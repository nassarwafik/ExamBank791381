import type { LearningVisualProps } from "../../types";
import { Box, Cell, Frame, Line, Mid, Tip } from "../../kit";

/**
 * «DHCP عن طريق Server» (Book 791381, PDF 176) — a DEDICATED server (not the router) hands out the settings, through
 * the switch, to the devices of the network 192.168.10.0/24. Static: server → switch → devices, inside the network's
 * frame. It deliberately does NOT redraw the Packet Tracer window (PDF 177–179) and shows no command.
 */
const CLIENTS = [46, 92, 138];
export default function DedicatedDhcpServer(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 196">
      <Box c="zone" x={4} y={14} w={352} h={156} r={10} />
      <Cell x={92} y={4} w={176} h={20} r={0} f="surface-2">‏الشبكة <tspan style={{ fontFamily: "var(--eb-font-mono)" }}>192.168.10.0/24</tspan></Cell>

      <g data-node="server">
        <Box c="server" x={14} y={66} w={88} h={52} r={7} />
        <Mid c="node-label is-inverse" x={58} y={84} s={14}>Server</Mid>
        <Mid c="node-label is-inverse" x={58} y={103} s={12}>‏خادم DHCP</Mid>
      </g>
      <Line x1={102} y1={92} x2={132} y2={92} />
      <Tip x={140} y={92} />
      <g data-node="switch">
        <Cell c="switch-box" x={142} y={74} w={76} h={36} r={7} t="node-label is-inverse" s={14}>Switch</Cell>
      </g>
      {CLIENTS.map((y, i) => (
        <g key={y} data-node="client">
          <Line x1={218} y1={92} x2={262} y2={92 + (i - 1) * 40} />
          <Tip x={270} y={y} deg={(i - 1) * 42} />
          <Cell c="node is-target" x={272} y={y - 16} w={74} h={32} r={6}>{`جهاز ${i + 1}`}</Cell>
        </g>
      ))}
      <Mid c="caption-svg" x={138} y={144}>توزيع تلقائي على كل الأجهزة</Mid>
      <Mid c="caption-svg" x={180} y={184}>‏يوزّع عنوان IP والقناع و Gateway و DNS</Mid>
    </Frame>
  );
}
