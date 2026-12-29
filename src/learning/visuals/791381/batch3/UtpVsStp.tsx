import type { LearningVisualProps } from "../../types";

/**
 * «الكوابل: UTP و STP» (Book 791381, PDF 62) — the ONLY cables this page teaches are the twisted-pair pair: UTP with
 * NO shield and STP with a metallic shield; the point is protection against external interference. (Other cable kinds are
 * introduced on PDF 63 and are NOT shown here.) Motion TEACHES the distinction: interference comes down on both — it reaches
 * the wires inside UTP, but the STP metallic shield stops it. Reduced motion ⇒ the same two end states, still.
 */
const P = 26;   // length of one twist
export default function UtpVsStp({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  const panel = (ox: number, name: string, ar: string[], shielded: boolean) => {
    const cx = ox + 88, y = 128, stop = shielded ? 84 : 116;
    const wire = (k: number) => `M ${ox + 10} ${y + (k ? 9 : -9)}` + Array.from({ length: 6 }, (_, i) => ` q ${P / 2} ${(i + k) % 2 ? -28 : 28} ${P} 0`).join("");
    const bolt = <path className="eb-visual-pin" d="M 3 -16 L -8 3 L -1 3 L -4 16 L 8 -4 L 1 -4 Z" />;
    return (
      <g>
        <text className="eb-visual-row-label" x={cx} y="20" textAnchor="middle" style={{ fontSize: 18 }}>{name}</text>
        <text className="eb-visual-caption-svg" x={cx + 18} y="72" textAnchor="start" style={{ fontSize: 14 }}>تشويش</text>
        {/* outer plastic jacket, then the metal shield (STP only) */}
        <rect className="eb-visual-node" x={ox} y={y - 34} width="176" height="68" rx="12" />
        {shielded && <rect className="eb-visual-node" x={ox + 5} y={y - 29} width="166" height="58" rx="9" strokeDasharray="7 3" style={{ stroke: "var(--eb-primary)", strokeWidth: 5 }} />}
        {/* the twisted pair (two intertwined wires) */}
        {[0, 1].map(k => <path key={k} className="eb-visual-link is-strong" fill="none" d={wire(k)} style={{ strokeWidth: 3.5, stroke: k ? "var(--eb-info-tx)" : "var(--eb-success-tx)" }} />)}
        {/* external interference, and how far it gets */}
        <line className="eb-visual-divider" x1={cx} y1="32" x2={cx} y2={stop - 12} style={{ stroke: "var(--eb-danger)" }} />
        {!reducedMotion
          ? <g>{bolt}<animateMotion dur="2.6s" repeatCount="indefinite" keyPoints="0;1;1" keyTimes="0;0.6;1" calcMode="linear" path={`M ${cx} 46 L ${cx} ${stop}`} /></g>
          : <g transform={`translate(${cx} ${stop})`}>{bolt}</g>}
        {ar.map((l, k) => <text key={l} className="eb-visual-caption-svg" x={cx} y={y + 58 + k * 20} textAnchor="middle" style={{ fontSize: 14 }}>{l}</text>)}
      </g>
    );
  };
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 216"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {panel(6, "UTP", ["بلا درع:", "التشويش يصل إلى السلكين"], false)}
      {panel(198, "STP", ["درع معدني:", "يصدّ التشويش قبل السلكين"], true)}
    </svg>
  );
}
