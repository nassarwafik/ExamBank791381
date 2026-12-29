import type { LearningVisualProps } from "../../types";

/**
 * «أجهزة في نفس الشبكة» (Book 791381, PDF 43) — devices are in the same network when the NETWORK part stays the same
 * and only the host part differs. Faithful set: 192.168.1.1 / .2 / .10 / .20 on /24 share the prefix 192.168.1.
 *
 * Motion: the SHARED PREFIX `192.168.1.` is highlighted in turn across all four addresses (a staggered pulse), so the
 * "same prefix = same network" idea is what moves — not merely the hub. The prefix is its own <text> (a <tspan> cannot take
 * the pulse). The differing host part is larger and underlined, so it stands out without colour. Reduced motion ⇒ no pulse.
 */
const HOSTS = [
  { x: 78, y: 40, host: "1", name: "PC1" },
  { x: 302, y: 40, host: "2", name: "PC2" },
  { x: 78, y: 186, host: "10", name: "Printer" },
  { x: 302, y: 186, host: "20", name: "Phone" },
];
const HUB = { x: 190, y: 113 };

export default function SameNetwork({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 226"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {HOSTS.map((h, i) => <line key={"l" + i} className="eb-visual-link is-strong" x1={HUB.x} y1={HUB.y} x2={h.x} y2={h.y} />)}
      <circle className="eb-visual-hub" cx={HUB.x} cy={HUB.y} r="36" />
      <text className="eb-visual-hub-label" x={HUB.x} y={HUB.y - 8} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 16 }}>شبكة</text>
      <text className="eb-visual-token is-inverse" x={HUB.x} y={HUB.y + 14} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>/24</text>
      {HOSTS.map((h, i) => (
        <g key={"h" + i}>
          <rect className="eb-visual-node" x={h.x - 72} y={h.y - 30} width="144" height="60" rx="8" />
          <text className="eb-visual-caption-svg" x={h.x} y={h.y - 13} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>{h.name}</text>
          {/* the SHARED network prefix — the element that carries the meaningful motion (staggered across devices) */}
          <text className={"eb-visual-token eb-visual-prefix" + (reducedMotion ? "" : " eb-visual-prefix-anim")} x={h.x + 36} y={h.y + 17} textAnchor="end"
            style={{ fontSize: 14, transformOrigin: "100% 50%", animationDelay: reducedMotion ? undefined : `${i * 0.4}s` }}>192.168.1.</text>
          <text className="eb-visual-token eb-visual-hostpart" x={h.x + 37} y={h.y + 17} textAnchor="start" style={{ fontSize: 18, fill: "var(--eb-success-tx)", textDecoration: "underline" }}>{h.host}</text>
        </g>
      ))}
    </svg>
  );
}
