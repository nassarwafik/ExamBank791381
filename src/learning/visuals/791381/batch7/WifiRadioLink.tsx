import type { LearningVisualProps } from "../../types";
import { Box, Cell, Fade, Frame, Mid, Stroke } from "../../kit";

/**
 * «Wi-Fi — الشبكة اللاسلكية» (Book 791381, PDF 160) — a connection with NO cable: inside the coverage area (dashed
 * frame) the device's signal crosses to the network as radio waves. Motion: the three arcs light up from the device
 * towards the network (one-shot). Still frame: all three drawn. Scope of PDF 160 only: no SSID (PDF 162) and no
 * security terms (PDF 163+).
 */
export default function WifiRadioLink({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 166">
      <Box c="zone" x={6} y={22} w={348} h={112} r={14} />
      <Cell x={126} y={12} w={108} h={20} r={0} f="surface-2">مدى التغطية</Cell>

      <Cell c="node is-target" x={22} y={58} w={78} h={44} r={7} s={14}>الجهاز</Cell>
      <Cell c="server" x={256} y={58} w={82} h={44} r={7} t="node-label is-inverse" s={14}>‏شبكة Wi-Fi</Cell>

      {/* the waves spread from the device towards the network, one after another */}
      {[0, 1, 2].map(k => {
        const r = 34 + k * 42, dx = r * 0.86, dy = r * 0.36;
        return (
          <Stroke key={k} data-wave={k} d={`M ${104 + dx} ${80 - dy} A ${r} ${r} 0 0 1 ${104 + dx} ${80 + dy}`}
            opacity={reducedMotion ? 1 : 0} style={{ stroke: "var(--eb-primary)", strokeWidth: 4, strokeLinecap: "round" }}>
            {!reducedMotion && <Fade id={`wave${k}`} begin={k === 0 ? "0.4s" : `wave${k - 1}.end`} dur="0.5s" values="0;1" fill="freeze" />}
          </Stroke>
        );
      })}
      <Mid c="caption-svg" x={180} y={152} s={13}>بدون كابلات: موجات الراديو تحمل البيانات</Mid>
    </Frame>
  );
}
