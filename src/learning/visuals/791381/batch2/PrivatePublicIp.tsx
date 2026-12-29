import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Frame, Group, Wire, Link, Mid, Msg } from "../../kit";

/**
 * «عنوان خاص وعنوان عام» (Book 791381, PDF 30) — private addresses (192.168.1.x) live inside the local network only. The
 * router stands on the border and faces the internet with ONE public address (203.0.113.7, a documentation address), and
 * the page's public example 8.8.8.8 belongs to a server on the internet. Motion: a packet goes from a computer through the
 * router to that server. Reduced motion ⇒ the packet rests between the router and the internet.
 */
const HOSTS = [{ y: 62, ip: "192.168.1.5" }, { y: 108, ip: "192.168.1.6" }, { y: 154, ip: "192.168.1.20" }];
const Y = 108, RX = 196;   // the router, on the border

export default function PrivatePublicIp({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 194">
      {/* the local network, with its title above the first computer */}
      <Box c="zone" x={4} y={6} w={136} h={180} r={12} />
      <Base c="zone-label" x={72} y={28} s={13}>شبكة محلية — خاصة</Base>
      {/* the internet, with the public server inside it */}
      <Box c="seg is-v6" x={280} y={38} w={96} h={140} r={22} />
      <Base x={328} y={62} s={15}>الإنترنت</Base>
      {HOSTS.map((h, i) => <Wire key={i} c="link" x1={122} y1={h.y} x2={RX} y2={Y} />)}
      <Link d={`M ${RX} ${Y} H 289 m -9 -5 l 9 5 l -9 5`} />
      {!reducedMotion ? (
        <Group c="packet"><Msg h={16} />
          <animateMotion dur="3.4s" repeatCount="indefinite" path={`M 118 ${HOSTS[0].y} L ${RX} ${Y} L 296 ${Y}`} />
        </Group>
      ) : <Box c="packet-static" x={246} y={Y - 8} w={18} h={16} r={3} />}
      {HOSTS.map((h, i) => (
        <g key={"h" + i}>
          <Cell c="node" x={12} y={h.y - 18} w={120} h={36} r={7} t="token" s={14}>{h.ip}</Cell>
        </g>
      ))}
      <Cell c="router" x={RX - 32} y={Y - 24} w={64} h={48} t="node-label is-inverse" s={16}>راوتر</Cell>
      <Base c="token" x={210} y={Y + 45} s={14}>203.0.113.7</Base>
      <Base c="caption-svg" x={210} y={Y + 64} s={13}>عنوانه العام</Base>
      <Box c="node is-target" x={292} y={Y - 28} w={72} h={56} />
      <Mid c="caption-svg" x={328} y={Y - 11} s={13}>سيرفر</Mid>
      <Mid c="token" x={328} y={Y + 11} s={14}>8.8.8.8</Mid>
      <Base c="caption-svg" x={328} y={Y + 53} s={13}>عنوان عام</Base>
    </Frame>
  );
}
