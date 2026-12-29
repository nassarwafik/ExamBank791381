import type { LearningVisualProps } from "../../types";

/**
 * «منافذ السويتش» / «برمجة المنافذ من CLI» (Book 791381, PDF 123–124) — every port has a name: F0/1 … F0/24 (F0/1 first from
 * the left, numbered 1 above 2 as on the device) and the faster Gigabit ports G0/1, G0/2. PDF 124 gives the steps in WORDS
 * only, so this drawing shows port SELECTION, never a command. One-shot motion: «نحدّد المنفذ F0/1» appears, then the port is
 * highlighted. Reduced motion ⇒ F0/1 already selected.
 */
const SELECTED = { fill: "var(--eb-primary-200)", stroke: "var(--eb-warn)", strokeWidth: 3 };
const px = (i: number) => 21 + Math.floor((i - 1) / 2) * 23.5;
const py = (i: number) => (i % 2 ? 54 : 80);
export default function SwitchPortsMap({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 212"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>‏واجهة السويتش من الأمام: لكل منفذ اسم</text>
      <rect className="eb-visual-switch-box" x="12" y="46" width="356" height="62" rx="8" />
      {Array.from({ length: 24 }, (_, k) => k + 1).map(i => (
        <g key={i}>
          <rect data-fe={i} data-selected={i === 1 ? "1" : undefined} className="eb-visual-node" x={px(i)} y={py(i)} width="21" height="21" rx="3" style={i === 1 && reducedMotion ? SELECTED : undefined} />
          {i === 1 && !reducedMotion && (
            <rect data-highlight="1" x={px(1)} y={py(1)} width="21" height="21" rx="3" opacity="0" style={SELECTED}>
              <animate id="portSel" attributeName="opacity" begin="portLabel.end" dur="0.6s" values="0;1" fill="freeze" />
            </rect>
          )}
          <text className="eb-visual-node-label" x={px(i) + 10.5} y={py(i) + 11} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 11 }}>{i}</text>
        </g>
      ))}
      {[1, 2].map(i => (
        <g key={i}>
          <rect className="eb-visual-octet is-network" x="320" y={py(i)} width="34" height="21" rx="3" />
          <text className="eb-visual-node-label" x="337" y={py(i) + 11} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 11 }}>{i}</text>
        </g>
      ))}
      {/* the names, outside the chassis */}
      <text className="eb-visual-token" x="17" y="39">F0/1</text>
      <text className="eb-visual-token" x="290" y="123" textAnchor="middle">F0/24</text>
      <text className="eb-visual-token" x="337" y="39" textAnchor="middle">G0/1</text>
      <text className="eb-visual-token" x="337" y="123" textAnchor="middle">G0/2</text>
      <text className="eb-visual-caption-svg" x="130" y="124" textAnchor="middle">‏FastEthernet: من 1 إلى 24</text>
      <text className="eb-visual-caption-svg" x="337" y="140" textAnchor="middle">‏Gigabit أسرع</text>
      <g data-select="1" opacity={reducedMotion ? 1 : 0}>
        <rect className="eb-visual-seg is-v4" x="100" y="148" width="180" height="28" rx="6" />
        <text className="eb-visual-node-label" x="190" y="162" textAnchor="middle" dominantBaseline="central">‏نحدّد أولًا المنفذ F0/1</text>
        {!reducedMotion && <animate id="portLabel" attributeName="opacity" begin="0.2s" dur="0.7s" values="0;1;1" keyTimes="0;0.5;1" fill="freeze" />}
      </g>
      <text className="eb-visual-caption-svg" x="190" y="198" textAnchor="middle">‏ثم نحدّد نوعه (Access أو Trunk)، ثم نربطه بـ VLAN</text>
    </svg>
  );
}
