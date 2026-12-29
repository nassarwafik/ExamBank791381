import type { LearningVisualProps } from "../../types";

/**
 * «IPv6 — عنوان الجيل الجديد» (Book 791381, PDF 166) — the two lengths drawn to scale: IPv4 is 32 bits, IPv6 is 128
 * bits, four times as long, written with the sixteen hexadecimal digits. Static. Scope of PDF 166 only: no example
 * address and no compression (PDF 167).
 */
export default function Ipv6Anatomy({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 190"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <g data-proto="ipv4">
        <text className="eb-visual-node-label" x="8" y="12" dominantBaseline="central" style={{ fontSize: 14 }}>IPv4</text>
        <rect className="eb-visual-seg is-v4" x="8" y="24" width="86" height="30" rx="5" />
        <text className="eb-visual-node-label" x="51" y="39" textAnchor="middle" dominantBaseline="central">32 بت</text>
      </g>
      <g data-proto="ipv6">
        <text className="eb-visual-node-label" x="8" y="72" dominantBaseline="central" style={{ fontSize: 14 }}>IPv6</text>
        <rect className="eb-visual-seg is-v6" x="8" y="84" width="344" height="30" rx="5" />
        {[94, 266].map(x => <line key={x} className="eb-visual-divider" x1={x} y1="84" x2={x} y2="114" style={{ stroke: "var(--eb-info)" }} />)}
        <text className="eb-visual-node-label" x="180" y="99" textAnchor="middle" dominantBaseline="central">128 بت = 4 مرات 32</text>
      </g>
      <text className="eb-visual-caption-svg" x="180" y="138" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 13 }}>‏يُكتب بالميزان السادس عشر Hexadecimal</text>
      {"0123456789abcdef".split("").map((d, i) => (
        <g key={d}>
          <rect className={"eb-visual-seg " + (i > 9 ? "is-v6" : "")} x={8.5 + i * 21.5} y="154" width="20" height="26" rx="4" />
          <text className="eb-visual-token" x={18.5 + i * 21.5} y="167" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>{d}</text>
        </g>
      ))}
    </svg>
  );
}
