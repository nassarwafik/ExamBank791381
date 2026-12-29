import type { LearningVisualProps } from "../../types";
import { Box, End, Frame, Start } from "../../kit";

/**
 * «أنواع الشبكات اللاسلكية» (Book 791381, PDF 161) — the page's OWN four types, from the nearest to the widest: PAN
 * and WPAN (both very near), WLAN, WWAN, each with the book's idea and example; the bar shows the range (not to
 * scale). Static. Exactly these names — there is NO WMAN on the page.
 */
const TYPES: [string, string, string, number][] = [
  ["PAN", "أجهزة قريبة جدًا", "هاتف وسماعة بلوتوث", 18],
  ["WPAN", "اتصال شخصي لاسلكي", "Bluetooth / IR", 18],
  ["WLAN", "شبكة محلية لاسلكية", "بيت أو مدرسة", 62],
  ["WWAN", "شبكة واسعة لاسلكية", "4G / 5G", 132],
];
export default function WirelessNetworkTypes(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 204">
      <Start x={72} y={10} s={12}>المدى: من الأقرب إلى الأوسع</Start>
      {TYPES.map(([name, idea, ex, range], i) => {
        const y = 22 + i * 45;
        return (
          <g key={name} data-wtype={name}>
            <Box c="seg" x={4} y={y} w={352} h={40} r={7} />
            <Start c="token" x={14} y={y + 20} s={15}>{name}</Start>
            <Box c="router" x={72} y={y + 14} w={range} h={12} r={6} />
            <End x={346} y={y + 12}>{idea}</End>
            <End c="caption-svg" x={346} y={y + 29}>{ex}</End>
          </g>
        );
      })}
    </Frame>
  );
}
