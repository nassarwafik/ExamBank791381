import type { LearningVisualProps } from "../../types";
import { Box, Cell, Fade, Frame, Wire, Mid, Stroke, Tip } from "../../kit";

/**
 * «SSID — اسم شبكة Wi-Fi» (Book 791381, PDF 162) — the Access Point broadcasts the network NAME, so the network
 * becomes visible and the device finds it. Motion, one-shot: the name label TRAVELS from the Access Point to the
 * device (ssidMove), and only then (begin = ssidMove.end) «وجد الشبكة» appears. Still frame: the final state. Scope
 * of PDF 162 only: no security technology names.
 */
const AP = { x: 50, y: 80 }, DEV = { x: 326, y: 80 };
const name = (
  <>
    <Cell c="seg is-v4" x={-28} y={-14} w={56} h={28} r={7} t="token" s={14}>SSID</Cell>
  </>
);
export default function SsidBeacon({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 164">
      <Mid x={190} y={14} s={14}>‏SSID = اسم الشبكة اللاسلكية</Mid>

      <Box c="server" x={6} y={AP.y - 22} w={88} h={44} r={7} />
      <Mid c="node-label is-inverse" x={AP.x} y={AP.y}>Access Point</Mid>
      <Mid c="caption-svg" x={AP.x} y={AP.y + 36}>يبثّ الاسم</Mid>

      {/* the broadcast: radio waves leaving the Access Point, and their direction */}
      {[0, 1, 2].map(k => (
        <Stroke key={k} d={`M ${116 + k * 36} ${AP.y - 18 - k * 5} q ${12 + k * 3} ${18 + k * 5} 0 ${36 + k * 10}`} style={{ stroke: "var(--eb-primary-300)", strokeWidth: 3, strokeLinecap: "round" }} />
      ))}
      <Wire x1={96} y1={AP.y} x2={274} y2={DEV.y} strokeDasharray="5 5" />
      <Tip x={284} y={DEV.y} />

      <Box c="node is-target" x={286} y={DEV.y - 24} w={80} h={48} r={7} />
      <Mid x={DEV.x} y={DEV.y} s={14}>الجهاز</Mid>

      {!reducedMotion ? (
        <g data-ssid="1">
          {name}
          <animateMotion id="ssidMove" begin="0s" dur="1.6s" fill="freeze" calcMode="linear" keyPoints="0;0;1" keyTimes="0;0.25;1" path={`M 126 ${AP.y} L 254 ${DEV.y}`} />
        </g>
      ) : <g data-ssid="1" transform={`translate(254 ${DEV.y})`}>{name}</g>}

      {/* the found state — revealed only after the name has arrived */}
      <Mid data-found="1" x={DEV.x} y={DEV.y + 38} f="success-tx" opacity={reducedMotion ? 1 : 0}>
        ✓ وجد الشبكة
        {!reducedMotion && <Fade id="ssidFound" begin="ssidMove.end" dur="0.6s" values="0;1" fill="freeze" />}
      </Mid>
      <Mid c="caption-svg" x={190} y={150}>الاسم يجعل الشبكة مرئية في قائمة الجهاز، وهو ليس كلمة السر</Mid>
    </Frame>
  );
}
