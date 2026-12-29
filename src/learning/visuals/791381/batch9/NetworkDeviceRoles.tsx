import type { LearningVisualProps } from "../../types";
import { Box, End, Frame, Start } from "../../kit";

/**
 * «أجهزة الشبكة — الوظيفة والطبقة» (Book 791381, PDF 234) — the exact five devices of the summary table, each with
 * its role and the OSI layer it works at (name and number). Static. No device is added.
 */
const DEVICES: { key: string; role: string; layer: string; n: number }[] = [
  { key: "Hub", role: "يرسل للجميع (قديم)", layer: "Physical", n: 1 },
  { key: "Switch", role: "‏يرسل للمقصود فقط ويحفظ MAC", layer: "Data Link", n: 2 },
  { key: "Router", role: "‏يربط شبكات مختلفة ويفهم IP", layer: "Network", n: 3 },
  { key: "Access Point", role: "‏نقطة وصول Wi-Fi لاسلكية", layer: "Data Link", n: 2 },
  { key: "Modem", role: "يحوّل الإشارة: رقمي وتناظري", layer: "Physical", n: 1 },
];
export default function NetworkDeviceRoles(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 228">
      {DEVICES.map((d, i) => {
        const y = 4 + i * 45;
        return (
          <g key={d.key} data-device={d.key} data-layer={d.layer}>
            <Box c="seg" x={4} y={y} w={352} h={40} r={7} />
            <Start x={14} y={y + 20} s={14}>{d.key}</Start>
            <End x={346} y={y + 12}>{d.role}</End>
            <End c="caption-svg" x={346} y={y + 29}>{`‏الطبقة ${d.n}: ${d.layer}`}</End>
            {/* the layer as a height: 1, 2 or 3 steps */}
            {[1, 2, 3].map(k => <Box key={k} c={k <= d.n ? "router" : "bit"} x={116} y={y + 36 - k * 11} w={26} h={8} r={2} />)}
          </g>
        );
      })}
    </Frame>
  );
}
