import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Frame, Group, Line, Mid, Msg } from "../../kit";

/**
 * «أمر tracert» (Book 791381, PDF 95) — tracert reveals the PATH to a destination hop by hop: it lists each router
 * the packet passes through on the way, step after step. Motion TEACHES it: a packet goes along the cable and stops in each
 * router in turn — device, 1, 2, 3, destination — instead of jumping straight there. Reduced motion ⇒ a still packet between
 * the device and the first router.
 */
const NODES = [
  { x: 40, label: "جهازك" },
  { x: 118, label: "1" },
  { x: 190, label: "2" },
  { x: 262, label: "3" },
  { x: 340, label: "الوجهة" },
];
const Y = 74;
export default function TracertHops({ reducedMotion, ...svg }: LearningVisualProps) {
  const at = NODES.map(n => ((n.x - 40) / 300).toFixed(3));   // position along the path, twice per stop: arrive, wait
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 156">
      <Base c="row-label" x={190} y={22} s={17}>tracert</Base>
      <Line x1={40} y1={Y} x2={340} y2={Y} />
      {/* packet advances hop by hop along the cable; while it waits in a router it is under it */}
      {!reducedMotion ? (
        <Group c="packet">
          <Msg w={16} h={12} />
          <animateMotion dur="7s" repeatCount="indefinite" calcMode="linear" path={`M 40 ${Y} L 340 ${Y}`}
            keyPoints={at.flatMap(v => [v, v]).join(";")} keyTimes="0;0.02;0.2;0.27;0.44;0.51;0.68;0.75;0.94;1" />
        </Group>
      ) : (
        <Box c="packet-static" x={79} y={Y - 6} w={16} h={12} r={3} />
      )}
      {NODES.map((n, i) => (i === 0 || i === 4 ? (
        <g key={i}>
          <Cell c={"node" + (i ? " is-target" : "")} x={n.x - 36} y={Y - 24} w={72} h={48} s={15}>{n.label}</Cell>
        </g>
      ) : (
        <g key={i}>
          <circle className="eb-visual-hub" cx={n.x} cy={Y} r={20} />
          <Mid c="hub-label" x={n.x} y={Y} s={18}>{n.label}</Mid>
          <Base c="caption-svg" x={n.x} y={Y + 40} s={14}>راوتر</Base>
        </g>
      )))}
      <Base c="caption-svg" x={190} y={144} s={14}>كل راوتر في الطريق قفزة، ويظهر في سطر</Base>
    </Frame>
  );
}
