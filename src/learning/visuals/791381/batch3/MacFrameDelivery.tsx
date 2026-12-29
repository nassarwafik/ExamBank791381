import type { LearningVisualProps } from "../../types";
import { Box, Cell, End, Frame, Group, Link, Mid, Msg, Txt } from "../../kit";

/**
 * «استخدامات MAC Address» (Book 791381, PDF 65) — inside a local network the frame is delivered by MAC address: the
 * Switch uses it to send the data to the intended device. Faithful: a frame that carries «إلى B4:11:C2:07:9E:31» leaves
 * PC1, passes the Switch, and is delivered to PC2, whose network card has that same address. Motion: the frame travels
 * PC1 → Switch → PC2. Reduced motion ⇒ the frame rests between the Switch and PC2.
 */
const MAC1 = "A0:02:AF:2D:10:22", MAC2 = "B4:11:C2:07:9E:31";
const Y = 82;
export default function MacFrameDelivery({ reducedMotion, ...svg }: LearningVisualProps) {
  const pc = (x: number, label: string, tag: string, target: boolean) => (
    <g>
      <Box c={"node" + (target ? " is-target" : "")} x={x - 42} y={Y - 30} w={84} h={60} />
      <Mid x={x} y={Y - 11} s={16}>{label}</Mid>
      <Mid c="caption-svg" x={x} y={Y + 12} s={13}>{tag}</Mid>
    </g>
  );
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 188">
      <Link d={`M 90 ${Y} H 150 m -9 -5 l 9 5 l -9 5`} />
      <Link d={`M 190 ${Y} H 286 m -9 -5 l 9 5 l -9 5`} />
      {!reducedMotion ? (
        <Group c="packet"><Msg w={24} h={18} /><animateMotion dur="3.4s" repeatCount="indefinite" keyPoints="0;1;1" keyTimes="0;0.85;1" calcMode="linear" path={`M 76 ${Y} L 304 ${Y}`} /></Group>
      ) : (
        <Box c="packet-static" x={242} y={Y - 9} w={24} h={18} r={3} />
      )}
      {/* each network card's address stands above its own computer */}
      <Txt c="caption-svg" x={6} y={18} textAnchor="start" s={13}>MAC</Txt>
      <Txt c="token" x={6} y={40} textAnchor="start" s={14}>{MAC1}</Txt>
      <Txt c="caption-svg" x={374} y={18} textAnchor="end" s={13}>MAC</Txt>
      <Txt c="token" x={374} y={40} textAnchor="end" s={14}>{MAC2}</Txt>
      {pc(48, "PC1", "المرسِل", false)}
      {pc(332, "PC2", "المستقبِل", true)}
      <Cell c="switch-box" x={152} y={Y - 26} w={76} h={52} t="node-label is-inverse" s={16}>Switch</Cell>
      {/* what the frame carries, opened up */}
      <Box c="seg is-v4" x={6} y={132} w={368} h={46} />
      <End c="caption-svg" x={364} y={155} s={14}>الإطار يحمل MAC الهدف</End>
      <Txt c="token" x={16} y={155} textAnchor="start" dominantBaseline="central" s={15}>{MAC2}</Txt>
    </Frame>
  );
}
