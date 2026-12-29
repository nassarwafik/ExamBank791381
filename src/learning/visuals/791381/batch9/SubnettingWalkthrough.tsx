import type { LearningVisualProps } from "../../types";

/**
 * «مثال التجزئة 192.168.1.25/24» (Book 791381, PDF 242) — the book's own example: /24 cuts the address after the
 * third octet (three network octets, one host octet), and the four results follow, each with the rule that gives it.
 * Motion: the results appear in order, one-shot (freeze). Still frame: all four shown. No other example.
 */
const OCTETS = ["192", "168", "1", "25"];
const RESULTS: [string, string, string][] = [
  ["الشبكة", "192.168.1.0", "جزء الجهاز كلّه 0"],
  ["أول جهاز", "192.168.1.1", "الشبكة + 1"],
  ["آخر جهاز", "192.168.1.254", "البث − 1"],
  ["البث", "192.168.1.255", "جزء الجهاز 255"],
];
export default function SubnettingWalkthrough({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 214"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-token" x="180" y="11" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>192.168.1.25/24</text>
      <g data-part="ip">
        {OCTETS.map((v, i) => {
          const network = i < 3, x = (network ? 4 : 16) + i * 84;
          return (
            <g key={i} data-band={network ? "network" : "host"}>
              <rect className={"eb-visual-octet " + (network ? "is-network" : "is-host")} x={x} y="26" width="80" height="34" rx="6" />
              <text className="eb-visual-token is-octet" x={x + 40} y="43" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 17 }}>{v}</text>
            </g>
          );
        })}
      </g>
      {/* the prefix boundary: 24 network bits on its left, 8 host bits on its right */}
      <g data-part="prefix">
        <line x1="260" y1="22" x2="260" y2="86" strokeDasharray="4 3" style={{ stroke: "var(--eb-primary)", strokeWidth: 2 }} />
        <text className="eb-visual-node-label" x="128" y="75" textAnchor="middle" dominantBaseline="central">‏جزء الشبكة: 24 بت</text>
        <text className="eb-visual-node-label" x="310" y="75" textAnchor="middle" dominantBaseline="central" style={{ fill: "var(--eb-success-tx)" }}>جزء الجهاز</text>
      </g>
      <g data-part="result">
        {RESULTS.map(([label, val, rule], i) => {
          const y = 92 + i * 30;
          return (
            <g key={label} data-result={label} opacity={reducedMotion ? 1 : 0}>
              {!reducedMotion && <animate id={`sub${i}`} attributeName="opacity" from="0" to="1" dur="0.5s" begin={i === 0 ? "0.5s" : `sub${i - 1}.end`} fill="freeze" />}
              <rect className="eb-visual-seg" x="4" y={y} width="352" height="26" rx="5" />
              <text className="eb-visual-token" x="14" y={y + 13} dominantBaseline="central" style={{ fontSize: 14 }}>{val}</text>
              <text className="eb-visual-caption-svg" x="268" y={y + 13} textAnchor="end" dominantBaseline="central">{rule}</text>
              <text className="eb-visual-node-label" x="346" y={y + 13} textAnchor="end" dominantBaseline="central">{label}</text>
            </g>
          );
        })}
      </g>
    </svg>
  );
}
