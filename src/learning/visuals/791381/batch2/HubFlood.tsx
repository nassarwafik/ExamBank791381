import type { LearningVisualProps } from "../../types";
import { Arrow, Box, Cell, Frame, Group, Mid, Msg, Show } from "../../kit";

/**
 * «جهاز Hub» (Book 791381, PDF 50) — a hub sends incoming data to EVERY port; only the intended device uses it, the
 * others ignore it (المرسل ثم Hub ثم جهاز يستعملها وجهازان يتجاهلانها). Motion is causal: one frame goes from the sender PC1 to
 * the hub, and only then a copy leaves on each of the three ports at once. Reduced motion ⇒ a frame shown on every link.
 */
const PORTS = [
  { y: 36, name: "PC2", use: false },
  { y: 106, name: "PC3", use: true },
  { y: 176, name: "PC4", use: false },
];
const HUB = { x: 158, y: 106 }, PX = 264;   // PX = left edge of the receivers

export default function HubFlood({ reducedMotion, ...svg }: LearningVisualProps) {
  const frame = <Msg />;
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 212">
      <Arrow x1={76} y1={HUB.y} x2={HUB.x - 34} y2={HUB.y} />
      {PORTS.map((p, i) => <Arrow key={"l" + i} x1={HUB.x} y1={HUB.y} x2={PX - 2} y2={p.y} />)}
      {!reducedMotion ? (
        <>
          <Group c="packet is-flood" opacity="0"><Show begin="0s;hbOut0.end" dur="1.1s" />{frame}<animateMotion id="hbIn" begin="0s;hbOut0.end" dur="1.1s" path={`M 76 ${HUB.y} L ${HUB.x} ${HUB.y}`} /></Group>
          {PORTS.map((p, i) => (
            <Group key={"pk" + i} c="packet is-flood" opacity="0">
              <Show begin="hbIn.end" dur="1.5s" />
              {frame}<animateMotion id={`hbOut${i}`} begin="hbIn.end" dur="1.5s" path={`M ${HUB.x} ${HUB.y} L ${PX} ${p.y}`} />
            </Group>
          ))}
        </>
      ) : PORTS.map((p, i) => <Box key={"sk" + i} c="packet-static" x={(HUB.x + 30 + PX) / 2 - 9} y={HUB.y + (p.y - HUB.y) * 0.64 - 7} w={18} h={14} r={3} />)}
      <Box c="node" x={6} y={HUB.y - 26} w={70} h={52} />
      <Mid x={41} y={HUB.y - 9} s={15}>PC1</Mid>
      <Mid c="caption-svg" x={41} y={HUB.y + 11} s={13}>المرسِل</Mid>
      <Cell c="hub-box" x={HUB.x - 32} y={HUB.y - 28} w={64} h={56} t="node-label is-inverse" s={17}>Hub</Cell>
      {PORTS.map((p, i) => (
        <g key={"p" + i}>
          <Box c={"node" + (p.use ? " is-target" : "")} x={PX} y={p.y - 26} w={110} h={52} />
          <Mid x={PX + 55} y={p.y - 9} s={15}>{p.name}</Mid>
          <Mid c="caption-svg" x={PX + 55} y={p.y + 11} s={13}>{p.use ? "تصله ويستعملها" : "تصله ويتجاهلها"}</Mid>
        </g>
      ))}
    </Frame>
  );
}
