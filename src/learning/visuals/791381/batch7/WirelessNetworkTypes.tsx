import type { LearningVisualProps } from "../../types";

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
export default function WirelessNetworkTypes({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 204"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="72" y="10" dominantBaseline="central" style={{ fontSize: 12 }}>المدى: من الأقرب إلى الأوسع</text>
      {TYPES.map(([name, idea, ex, range], i) => {
        const y = 22 + i * 45;
        return (
          <g key={name} data-wtype={name}>
            <rect className="eb-visual-seg" x="4" y={y} width="352" height="40" rx="7" />
            <text className="eb-visual-token" x="14" y={y + 20} dominantBaseline="central" style={{ fontSize: 15 }}>{name}</text>
            <rect className="eb-visual-router" x="72" y={y + 14} width={range} height="12" rx="6" />
            <text className="eb-visual-node-label" x="346" y={y + 12} textAnchor="end" dominantBaseline="central">{idea}</text>
            <text className="eb-visual-caption-svg" x="346" y={y + 29} textAnchor="end" dominantBaseline="central">{ex}</text>
          </g>
        );
      })}
    </svg>
  );
}
