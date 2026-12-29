import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Frame, Group, Line, Link, Mid, Msg } from "../../kit";

/**
 * «جهاز Switch» (Book 791381, PDF 52) — a switch remembers MAC addresses and sends the frame to the intended device
 * ONLY; the others receive nothing. Faithful to the page's example: PC1 sends a file to PC3. Motion: a single frame travels
 * PC1 → Switch → PC3 and no frame goes to PC2 or PC4. Reduced motion ⇒ one static frame on the way to PC3.
 */
const PORTS = [
  { y: 36, name: "PC2", dest: false },
  { y: 106, name: "PC3", dest: true },
  { y: 176, name: "PC4", dest: false },
];
const SW = { x: 158, y: 106 }, PX = 264;   // PX = left edge of the receivers

export default function SwitchUnicast({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 246">
      <Link d={`M 76 ${SW.y} H ${SW.x - 38} m -9 -5 l 9 5 l -9 5`} />
      {PORTS.map((p, i) => (p.dest
        ? <Link key={i} d={`M ${SW.x} ${SW.y} H ${PX - 2} m -9 -5 l 9 5 l -9 5`} />
        : <Line key={i} c="link" x1={SW.x} y1={SW.y} x2={PX} y2={p.y} strokeDasharray="4 5" style={{ stroke: "var(--eb-muted)" }} />))}
      {!reducedMotion ? (
        <Group c="packet"><Msg />
          <animateMotion dur="3.2s" repeatCount="indefinite" keyTimes="0;0.8;1" keyPoints="0;1;1" calcMode="linear" path={`M 76 ${SW.y} L ${PX + 20} ${SW.y}`} />
        </Group>
      ) : (
        <Box c="packet-static" x={214} y={SW.y - 7} w={18} h={14} r={3} />
      )}
      <Box c="node" x={6} y={SW.y - 26} w={70} h={52} />
      <Mid x={41} y={SW.y - 9} s={15}>PC1</Mid>
      <Mid c="caption-svg" x={41} y={SW.y + 11} s={13}>المرسِل</Mid>
      <Cell c="switch-box" x={SW.x - 36} y={SW.y - 28} w={72} h={56} t="node-label is-inverse" s={16}>Switch</Cell>
      {PORTS.map((p, i) => (
        <g key={"p" + i}>
          <Box c={"node" + (p.dest ? " is-target" : "")} x={PX} y={p.y - 26} w={110} h={52} />
          <Mid x={PX + 55} y={p.y - 9} s={15}>{p.name}</Mid>
          <Mid c="caption-svg" x={PX + 55} y={p.y + 11} s={13}>{p.dest ? "المقصود: تصله" : "لا يصله شيء"}</Mid>
        </g>
      ))}
      <Base c="caption-svg" x={190} y={234} s={13.5}>يعرف منفذ PC3 لأنه يحفظ عناوين MAC</Base>
    </Frame>
  );
}
