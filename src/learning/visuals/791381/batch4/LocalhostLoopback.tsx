import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Frame, Group, Link, Msg, Txt } from "../../kit";

/**
 * «Localhost» (Book 791381, PDF 104) — localhost (127.0.0.1) refers back to the SAME machine: a request sent to it
 * goes down to the device's own network software and loops straight back inside the device, never leaving it. Motion
 * TEACHES it: the packet travels App → network software → back up to App, entirely within the device boundary. Reduced
 * motion ⇒ a still packet on the way down. There is deliberately NO external node.
 */
const APP = { x: 190, y: 52 };
const STACK = { x: 190, y: 128 };
export default function LocalhostLoopback({ reducedMotion, ...svg }: LearningVisualProps) {
  const box = (p: { x: number; y: number }, label: string, cls: string) => (
    <>
      <Cell c={"node" + cls} x={p.x - 76} y={p.y - 16} w={152} h={32} r={7} s={15}>{label}</Cell>
    </>
  );
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 184">
      {/* the single device — everything happens inside it */}
      <Box data-machine="1" c="zone" x={6} y={4} w={368} h={150} r={16} style={{ strokeWidth: 2.5, strokeDasharray: "none" }} />
      <Txt c="zone-label" x={360} y={25} textAnchor="end" s={15}>جهازك localhost</Txt>
      {/* loopback lanes: down (request) then up (response) */}
      <Link d="M 168 68 V 110 m -6 -9 l 6 9 l 6 -9" />
      <Link d="M 212 112 V 70 m -6 9 l 6 -9 l 6 9" />
      <Txt c="caption-svg" x={152} y={85} textAnchor="end" s={13.5}>طلب إلى</Txt>
      <Txt c="token" x={152} y={104} textAnchor="end" s={15}>127.0.0.1</Txt>
      <Txt c="caption-svg" x={228} y={95} textAnchor="start" s={13.5}>الرد من الجهاز نفسه</Txt>
      {!reducedMotion ? (
        <Group data-loopback="1" c="packet">
          <Msg w={14} h={12} r={2} />
          <animateMotion dur="3s" repeatCount="indefinite" keyPoints="0;0.5;1" keyTimes="0;0.5;1" calcMode="linear"
            path={`M 168 ${APP.y + 16} L 168 ${STACK.y - 16} L 212 ${STACK.y - 16} L 212 ${APP.y + 16}`} />
        </Group>
      ) : (
        <Box data-loopback="1" c="packet-static" x={161} y={80} w={14} h={12} r={2} />
      )}
      {box(APP, "برنامج على الجهاز", " is-target")}
      {box(STACK, "نظام الشبكة فيه", "")}
      <Base c="caption-svg" x={190} y={175} s={14}>لا يخرج شيء من الجهاز</Base>
    </Frame>
  );
}
