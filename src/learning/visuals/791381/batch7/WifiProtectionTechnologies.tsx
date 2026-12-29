import type { LearningVisualProps } from "../../types";
import { Box, End, Frame, Start } from "../../kit";

/**
 * «تقنيات حماية Wi-Fi» (Book 791381, PDF 164) — the page's technologies from the oldest and weakest to the newest and
 * best: WEP «ضعيف», WPA «أفضل من WEP», WPA2 / WPA3 «الأفضل» (one tier, as in the book), each with a protection meter
 * of 1, 2 or 3 blocks. Static. Exactly these names and ratings; no key length and no 802.11 detail.
 */
const RUNGS: [string, string, string, string][] = [
  ["WEP", "ضعيف", "الأقدم، ولا يُوصى به إطلاقًا", "danger"],
  ["WPA", "‏أفضل من WEP", "‏حسّن WEP بمفاتيح تتغيّر", "info"],
  ["WPA2 / WPA3", "الأفضل", "الأحدث والأكثر أمانًا، ويُوصى به اليوم", "success"],
];
export default function WifiProtectionTechnologies(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 190">
      {RUNGS.map(([tech, rate, desc, tone], i) => {
        const y = 4 + i * 63;
        return (
          <g key={tech} data-tech={tech}>
            <Box x={4} y={y} w={352} h={54} style={{ fill: `var(--eb-${tone}-bg)`, stroke: `var(--eb-${tone}-tx)`, strokeWidth: 1.5 }} />
            <Start x={16} y={y + 18} s={15}>{tech}</Start>
            <End x={344} y={y + 18} s={14} style={{ fill: `var(--eb-${tone}-tx)` }}>{rate}</End>
            {[0, 1, 2].map(k => (
              <Box key={k} x={16 + k * 26} y={y + 34} w={22} h={9} r={2} style={{ fill: k <= i ? `var(--eb-${tone}-tx)` : "none", stroke: `var(--eb-${tone}-tx)`, strokeWidth: 1.2 }} />
            ))}
            <End c="caption-svg" x={344} y={y + 39}>{desc}</End>
            {i < 2 && <path d={`M 172 ${y + 55} h 16 l -8 7 z`} style={{ fill: "var(--eb-muted)" }} />}
          </g>
        );
      })}
    </Frame>
  );
}
