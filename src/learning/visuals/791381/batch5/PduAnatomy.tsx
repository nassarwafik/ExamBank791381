import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Fade, Frame, Mid, Title, Txt } from "../../kit";

/**
 * «Frame / Packet / Segment» (Book 791381, PDF 117) — each unit's anatomy: Segment = ports + flow control around the data;
 * Packet = source/destination IP + routing around the Segment; Frame = source/destination MAC + error check around the Packet.
 * Motion highlights the added header of each unit in that order. Reduced motion ⇒ the three structures. Field FAMILIES only.
 */
const ROWS = [
  { id: "anaSeg", tag: "Segment", layer: "طبقة النقل", head: ["منافذ", "تحكّم بالتدفّق"], inner: "بيانات", extra: false },
  { id: "anaPkt", tag: "Packet", layer: "طبقة الشبكة", head: ["‏IP المصدر والهدف", "معلومات التوجيه"], inner: "Segment", extra: false },
  { id: "anaFrm", tag: "Frame", layer: "طبقة ربط البيانات", head: ["‏MAC المصدر", "‏MAC الهدف"], inner: "Packet", extra: true },
];
export default function PduAnatomy({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 254">
      <Title>‏كل وحدة تضيف حقولها حول الوحدة الأصغر</Title>
      {ROWS.map((r, i) => {
        const y = 54 + i * 66, innerW = r.extra ? 118 : 216;
        return (
          <g key={r.id} data-pdu={r.tag}>
            <Txt c="token" x={14} y={y - 7} s={14}>{r.tag}</Txt>
            <Txt x={366} y={y - 7} textAnchor="end">{r.layer}</Txt>
            {/* the fields this layer adds */}
            <Box data-head="1" c="octet is-network" x={14} y={y} w={132} h={40} r={5} />
            {r.head.map((t, k) => <Mid key={t} x={80} y={y + 12 + k * 17}>{t}</Mid>)}
            {/* the unit it wraps */}
            <Cell c="node" x={150} y={y} w={innerW} h={40} r={5} s={14}>{r.inner}</Cell>
            {r.extra && <>
              <Cell c="octet is-network" x={272} y={y} w={94} h={40} r={5}>فحص الأخطاء</Cell>
            </>}
            {/* chained emphasis: Segment header → Packet header → Frame header */}
            {!reducedMotion && (
              <Box x={11} y={y - 3} w={138} h={46} r={7} fill="none" stroke="var(--eb-primary-strong)" strokeWidth={3} opacity="0">
                <Fade id={r.id} begin={i === 0 ? "0s;anaFrm.end" : `${ROWS[i - 1].id}.end`} dur="1.0s" values="0;1;1;0" keyTimes="0;0.2;0.8;1" />
              </Box>
            )}
          </g>
        );
      })}
      <Base c="caption-svg" x={190} y={247}>‏Packet يغلّف Segment، و Frame يغلّف Packet</Base>
    </Frame>
  );
}
