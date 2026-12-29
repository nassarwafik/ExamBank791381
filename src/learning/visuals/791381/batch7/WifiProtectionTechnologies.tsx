import type { LearningVisualProps } from "../../types";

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
export default function WifiProtectionTechnologies({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 190"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {RUNGS.map(([tech, rate, desc, tone], i) => {
        const y = 4 + i * 63;
        return (
          <g key={tech} data-tech={tech}>
            <rect x="4" y={y} width="352" height="54" rx="8" style={{ fill: `var(--eb-${tone}-bg)`, stroke: `var(--eb-${tone}-tx)`, strokeWidth: 1.5 }} />
            <text className="eb-visual-node-label" x="16" y={y + 18} dominantBaseline="central" style={{ fontSize: 15 }}>{tech}</text>
            <text className="eb-visual-node-label" x="344" y={y + 18} textAnchor="end" dominantBaseline="central" style={{ fontSize: 14, fill: `var(--eb-${tone}-tx)` }}>{rate}</text>
            {[0, 1, 2].map(k => (
              <rect key={k} x={16 + k * 26} y={y + 34} width="22" height="9" rx="2" style={{ fill: k <= i ? `var(--eb-${tone}-tx)` : "none", stroke: `var(--eb-${tone}-tx)`, strokeWidth: 1.2 }} />
            ))}
            <text className="eb-visual-caption-svg" x="344" y={y + 39} textAnchor="end" dominantBaseline="central">{desc}</text>
            {i < 2 && <path d={`M 172 ${y + 55} h 16 l -8 7 z`} style={{ fill: "var(--eb-muted)" }} />}
          </g>
        );
      })}
    </svg>
  );
}
