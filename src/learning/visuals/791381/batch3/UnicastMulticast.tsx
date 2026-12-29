import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Frame, Group, Wire, Mid, Msg } from "../../kit";

/**
 * «Unicast و Multicast» (Book 791381, PDF 68) — the page's worked contrast: browsing a site is Unicast (one source →
 * one target), while a video stream is Multicast (one source → a chosen GROUP only, never everyone). THE MOTION
 * TEACHES IT: the Unicast panel animates a packet to its single target; the Multicast panel animates a packet to EACH
 * selected group member and NONE to the excluded device, which says «لا يستقبل» as in the book's drawing. Reduced motion ⇒
 * still packets on the receivers' lines.
 */
const TY = [66, 112, 158] as const;   // three target y positions per panel
export default function UnicastMulticast({ reducedMotion, ...svg }: LearningVisualProps) {
  const panel = (ox: number, title: string, eg: string, targets: number[], key: string) => {
    const sx = ox + 27, sy = TY[1], tx = ox + 98;
    return (
      <g data-panel={key}>
        <Base c="row-label" x={ox + 89} y={18} s={17}>{title}</Base>
        <Base c="caption-svg" x={ox + 89} y={38} s={14}>{eg}</Base>
        {TY.map((ty, t) => {
          const on = targets.includes(t);
          return <Wire key={t} c={"link" + (on ? " is-strong" : "")} x1={sx} y1={sy} x2={tx} y2={ty} strokeDasharray={on ? undefined : "4 5"} style={on ? undefined : { stroke: "var(--eb-muted)" }} />;
        })}
        {/* one packet per SELECTED target (never to the excluded member) */}
        {targets.map(t => (reducedMotion
          ? <Box key={t} c="packet-static" x={ox + 70} y={sy + (TY[t] - sy) * 0.72 - 6} w={14} h={12} r={2} />
          : (
            <Group key={t} data-mt="1" c="packet">
              <Msg w={14} h={12} r={2} />
              <animateMotion dur="2.6s" repeatCount="indefinite" path={`M ${sx + 14} ${sy} L ${tx + 8} ${TY[t]}`} />
            </Group>
          )))}
        <Cell c="hub" x={ox} y={sy - 22} w={58} h={44} r={7} t="hub-label" s={14}>المصدر</Cell>
        {TY.map((ty, t) => {
          const on = targets.includes(t);
          return (
            <g key={t}>
              <Box c={"node" + (on ? " is-target" : "")} x={tx} y={ty - 18} w={80} h={36} r={7} />
              <Mid x={tx + 40} y={ty} s={14} style={{ fontWeight: on ? 700 : 500 }}>{on ? "يستقبل" : "لا يستقبل"}</Mid>
            </g>
          );
        })}
      </g>
    );
  };
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 184">
      {panel(5, "Unicast", "تصفّح موقع", [1], "unicast")}
      <Wire c="divider" x1={190} y1={8} x2={190} y2={178} />
      {panel(197, "Multicast", "بث فيديو لمشتركين", [0, 2], "multicast")}
    </Frame>
  );
}
