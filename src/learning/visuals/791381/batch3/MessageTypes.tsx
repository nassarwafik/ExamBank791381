import type { LearningVisualProps } from "../../types";
import { Box, Cell, End, Frame, Group, Line, Msg, Txt } from "../../kit";

/**
 * «Unicast / Multicast / Broadcast» (Book 791381, PDF 67) — the three ways a message is addressed: Unicast to ONE
 * device, Multicast to a chosen GROUP, Broadcast to ALL devices. Each row is the same small network — source, Switch, four
 * devices, each on its own cable — so a message to one device never passes through another. THE MOTION TEACHES THE REACH: a
 * packet travels to EVERY destination the type reaches (never to a non-member). A device that receives has a full line, a
 * thick box and a check; one that does not has a dashed line and says «لا يستقبل». Reduced motion ⇒ still packets.
 */
const ROWS = [
  { key: "Unicast", ar: "إلى جهاز واحد", hit: [1] },
  { key: "Multicast", ar: "إلى مجموعة محدّدة", hit: [0, 2] },
  { key: "Broadcast", ar: "إلى كل الأجهزة", hit: [0, 1, 2, 3] },
];
const DX = 230, SX = 40, SW = 140;   // devices' left edge · source centre · Switch centre
export default function MessageTypes({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 450">
      {ROWS.map((r, i) => {
        const top = i * 152, y = top + 88, ty = (t: number) => top + 43 + t * 30;
        return (
          <g key={r.key} data-row={r.key}>
            {i > 0 && <Line c="divider" x1={4} y1={top - 6} x2={376} y2={top - 6} />}
            <Txt c="row-label" x={8} y={top + 18} textAnchor="start" s={17}>{r.key}</Txt>
            <Txt x={372} y={top + 18} textAnchor="end" s={15}>{r.ar}</Txt>
            <Line x1={SX} y1={y} x2={SW} y2={y} />
            {[0, 1, 2, 3].map(t => {
              const on = r.hit.includes(t);
              return <Line key={t} c={"link" + (on ? " is-strong" : "")} x1={SW} y1={y} x2={DX} y2={ty(t)} strokeDasharray={on ? undefined : "4 5"} style={on ? undefined : { stroke: "var(--eb-muted)" }} />;
            })}
            {/* ONE packet per REACHED destination (never to a non-member) */}
            {r.hit.map(t => (reducedMotion
              ? <Box key={t} c="packet-static" x={194} y={y + (ty(t) - y) * 0.7 - 6} w={14} h={12} r={2} />
              : (
                <Group key={t} data-mt="1" c="packet">
                  <Msg w={14} h={12} r={2} />
                  <animateMotion dur="3s" repeatCount="indefinite" path={`M ${SX} ${y} L ${SW} ${y} L ${DX + 8} ${ty(t)}`} />
                </Group>
              )))}
            <Cell c="hub" x={SX - 34} y={y - 20} w={68} h={40} r={7} t="hub-label" s={14}>المصدر</Cell>
            <Cell c="node" x={SW - 30} y={y - 18} w={60} h={36} r={7} style={{ strokeWidth: 2 }} s={14}>Switch</Cell>
            {[0, 1, 2, 3].map(t => {
              const on = r.hit.includes(t);
              return (
                <g key={t}>
                  <Box c={"node" + (on ? " is-target" : "")} x={DX} y={ty(t) - 13} w={144} h={26} r={6} />
                  <Txt x={DX + 10} y={ty(t)} textAnchor="start" dominantBaseline="central" s={14}>{`PC${t + 2}`}</Txt>
                  <End c="caption-svg" x={DX + 134} y={ty(t)} s={13.5} style={{ fontWeight: on ? 700 : 500 }}>{on ? "يستقبل" : "لا يستقبل"}</End>
                </g>
              );
            })}
          </g>
        );
      })}
    </Frame>
  );
}
