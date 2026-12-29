import type { LearningVisualProps } from "../../types";
import { Box, Frame, Group, Line, Mid, Msg } from "../../kit";

/**
 * «ما هو عنوان IP؟» (Book 791381, PDF 25) — an IP is a unique address for each device, like a house address: without
 * it the message never reaches the right place. The message on the left says «إلى 192.168.1.5» and reaches the one device
 * that owns that address. Motion: the packet goes through the network to that device only. Reduced motion ⇒ packet on the way.
 */
const DEVICES = [
  { y: 38, ip: "192.168.1.5", target: true },
  { y: 112, ip: "192.168.1.6", target: false },
  { y: 186, ip: "192.168.1.7", target: false },
];
const HUB = { x: 170, y: 112 }, DX = 254;   // DX = left edge of the devices

export default function IpIdentity({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 224">
      <Line x1={100} y1={HUB.y} x2={HUB.x} y2={HUB.y} />
      {DEVICES.map((d, i) => (
        <Line key={i} c={"link" + (d.target ? " is-strong" : "")} x1={HUB.x} y1={HUB.y} x2={DX} y2={d.y} strokeDasharray={d.target ? undefined : "4 5"} style={d.target ? undefined : { stroke: "var(--eb-muted)" }} />
      ))}
      {!reducedMotion ? (
        <Group c="packet">
          <Msg h={16} />
          <animateMotion dur="3.2s" repeatCount="indefinite" keyPoints="0;1;1" keyTimes="0;0.8;1" calcMode="linear" path={`M 96 ${HUB.y} L ${HUB.x} ${HUB.y} L ${DX + 14} ${DEVICES[0].y - 12}`} />
        </Group>
      ) : <Box c="packet-static" x={214} y={56} w={18} h={16} r={3} />}
      {/* the message with its destination address */}
      <Box c="node is-target" x={6} y={HUB.y - 30} w={104} h={60} />
      <Mid x={58} y={HUB.y - 12} s={14}>رسالة إلى</Mid>
      <Mid c="token" x={58} y={HUB.y + 12} s={14}>192.168.1.5</Mid>
      <circle className="eb-visual-hub" cx={HUB.x} cy={HUB.y} r={34} />
      <Mid c="hub-label" x={HUB.x} y={HUB.y} s={16}>شبكة</Mid>
      {DEVICES.map((d, i) => (
        <g key={"d" + i}>
          <Box c={"node" + (d.target ? " is-target" : "")} x={DX} y={d.y - 28} w={120} h={56} />
          <Mid c="token" x={DX + 60} y={d.y - 10} s={15}>{d.ip}</Mid>
          <Mid c="caption-svg" x={DX + 60} y={d.y + 13} s={13}>{d.target ? "العنوان نفسه: تصله" : "عنوان آخر"}</Mid>
        </g>
      ))}
    </Frame>
  );
}
