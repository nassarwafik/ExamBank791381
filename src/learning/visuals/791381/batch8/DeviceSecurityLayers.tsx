import type { LearningVisualProps } from "../../types";
import { Box, Frame, Line, Mid, Stroke, Tip } from "../../kit";

/**
 * «حماية السويتشات والراوترات» (Book 791381, PDF 185) — we protect the Cisco DEVICE ITSELF: its three ways in,
 * Console, VTY and Enable, are each locked by a password, so only the technician changes its settings. Static: three
 * locked entrances leading to the device. Names only — no line / enable COMMANDS (PDF 186) and no password VALUE (PDF
 * 187+).
 */
const AREAS: [string, string][] = [["console", "Console"], ["vty", "VTY"], ["enable", "Enable"]];
export default function DeviceSecurityLayers(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 196">
      {AREAS.map(([key, label], i) => {
        const x = 58 + i * 122;
        return (
          <g key={key} data-area={key}>
            <Box c="seg is-v4" x={x - 54} y={4} w={108} h={86} />
            <Mid x={x} y={20} s={14}>{label}</Mid>
            {/* a closed padlock = locked by a password */}
            <Stroke d={`M ${x - 8} 46 v -5 a 8 8 0 0 1 16 0 v 5`} style={{ stroke: "var(--eb-primary)", strokeWidth: 3 }} />
            <Box c="router" x={x - 13} y={46} w={26} h={18} r={3} />
            <Mid c="caption-svg" x={x} y={78}>كلمة مرور</Mid>
            <Line x1={x} y1={90} x2={180 + (i - 1) * 46} y2={116} />
            <Tip x={180 + (i - 1) * 40} y={122} deg={[38, 90, 142][i]} />
          </g>
        );
      })}
      <Box c="router" x={104} y={122} w={152} h={46} />
      <Mid c="node-label is-inverse" x={180} y={137} s={14}>‏جهاز Cisco</Mid>
      <Mid c="node-label is-inverse" x={180} y={156} s={12}>سويتش أو راوتر</Mid>
      <Mid x={180} y={184}>التقني فقط يعدّل الإعدادات</Mid>
    </Frame>
  );
}
