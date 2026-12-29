import type { LearningVisualProps } from "../../types";
import { Base, Box, Fade, Frame, Group, Line, Mid, Msg, Txt } from "../../kit";

/**
 * «مشكلة Bus / التصادم» (Book 791381, PDF 59) — in a Bus every device shares ONE line; if two devices send at the
 * same instant, their data meet on that shared line and collide (Collision), the data is corrupted and re-sent.
 * Motion: two packets travel from opposite ends toward the middle, and only when they meet does the burst appear. Reduced
 * motion ⇒ both packets parked either side of a static collision burst.
 */
const BUS_Y = 112;
export default function BusCollision({ reducedMotion, ...svg }: LearningVisualProps) {
  const pc = (x: number, label: string, sends: boolean) => (
    <g key={label}>
      <Line c={"link" + (sends ? " is-strong" : "")} x1={x} y1={50} x2={x} y2={BUS_Y} />
      <Box c="node" x={x - 40} y={6} w={80} h={50} r={7} />
      <Mid x={x} y={22} s={15}>{label}</Mid>
      <Mid c="caption-svg" x={x} y={42} s={13}>{sends ? "يرسل" : "لا يرسل"}</Mid>
    </g>
  );
  const run = { dur: "3s", repeatCount: "indefinite", keyPoints: "0;1;1", keyTimes: "0;0.6;1", calcMode: "linear" as const };
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 190">
      {/* the single shared bus line */}
      <Line x1={10} y1={BUS_Y} x2={370} y2={BUS_Y} style={{ strokeWidth: 5 }} />
      {!reducedMotion ? (
        <>
          <Group c="packet"><Msg h={16} /><animateMotion {...run} path={`M 50 54 L 50 ${BUS_Y} L 181 ${BUS_Y}`} /></Group>
          <Group c="packet"><Msg h={16} /><animateMotion {...run} path={`M 330 54 L 330 ${BUS_Y} L 199 ${BUS_Y}`} /></Group>
        </>
      ) : (
        <>
          <Box c="packet-static" x={146} y={BUS_Y - 8} w={18} h={16} r={3} />
          <Box c="packet-static" x={216} y={BUS_Y - 8} w={18} h={16} r={3} />
        </>
      )}
      {pc(50, "PC1", true)}
      {pc(190, "PC2", false)}
      {pc(330, "PC3", true)}
      {/* collision burst at the meeting point */}
      <g opacity={reducedMotion ? 1 : 0}>
        <path className="eb-visual-pin" d={`M190 ${BUS_Y - 26} l6 13 14 -7 -6 14 13 6 -13 6 6 14 -14 -7 -6 13 -6 -13 -14 7 6 -14 -13 -6 13 -6 -6 -14 14 7 z`} />
        {!reducedMotion && <Fade dur="3s" repeatCount="indefinite" values="0;0;1;1" keyTimes="0;0.57;0.62;1" />}
      </g>
      <Base x={190} y={158} s={16} f="danger-tx">تصادم Collision</Base>
      <Base c="caption-svg" x={190} y={180} s={13.5}>تتلف البيانات ويُعاد الإرسال</Base>
      <Txt c="caption-svg" x={372} y={138} textAnchor="end" s={13}>خط واحد مشترك</Txt>
    </Frame>
  );
}
