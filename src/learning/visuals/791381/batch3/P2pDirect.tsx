import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Frame, Group, Link, Msg } from "../../kit";

/**
 * «الشبكة المباشرة P2P» (Book 791381, PDF 58) — the ONLY concept this page teaches: two devices communicate DIRECTLY,
 * node-to-node, with NO intermediate device between them (the page's own names: جهاز 1 و جهاز 2, a direct cable). The other
 * topologies belong to later pages. Motion: one packet travels straight from one device to the other and back along the
 * single cable. Reduced motion ⇒ a still packet resting on the cable.
 */
export default function P2pDirect({ reducedMotion, ...svg }: LearningVisualProps) {
  const device = (x: number, label: string) => (
    <g>
      <Cell c="node" x={x - 46} y={42} w={92} h={60} s={17}>{label}</Cell>
    </g>
  );
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 140">
      <Base c="row-label" x={190} y={24} s={18}>P2P</Base>
      {/* the single DIRECT link, two-way */}
      <Link d="M 100 72 H 280 m -10 -6 l 10 6 l -10 6 M 110 66 l -10 6 l 10 6" />
      <Base c="caption-svg" x={190} y={54} s={14}>كابل مباشر</Base>
      {/* the packet travels straight between the two devices — nothing sits in the middle */}
      {!reducedMotion ? (
        <Group c="packet"><Msg w={20} h={16} />
          <animateMotion dur="3s" repeatCount="indefinite" keyPoints="0;1;0" keyTimes="0;0.5;1" calcMode="linear" path="M 84 72 L 296 72" />
        </Group>
      ) : (
        <Box c="packet-static" x={180} y={64} w={20} h={16} r={3} />
      )}
      {device(50, "جهاز 1")}
      {device(330, "جهاز 2")}
      <Base c="caption-svg" x={190} y={128} s={14}>لا يوجد جهاز وسيط بينهما</Base>
    </Frame>
  );
}
