import type { LearningVisualProps } from "../../types";

/**
 * «برمجة السويتش — CLI» (Book 791381, PDF 121) — the page teaches only the IDEA of the CLI: the command interface we
 * program the switch from, one command per line, used for VLANs, ports, passwords and Trunk. No real command or prompt here
 * (they arrive on PDF 122), so the terminal shows four generic lines. One-shot motion: the lines are written one after the
 * other. Reduced motion ⇒ the full terminal.
 */
const LINES = ["تعريف VLAN", "ضبط المنافذ", "كلمات المرور", "إعداد Trunk"];
export default function CliInterface({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 218"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>‏CLI: واجهة الأوامر التي نبرمج منها السويتش</text>
      <rect className="eb-visual-switch-box" x="30" y="34" width="320" height="150" rx="10" />
      <text className="eb-visual-token is-inverse" x="190" y="56" textAnchor="middle" style={{ fontSize: 13 }}>CLI = Command Line Interface</text>
      {LINES.map((l, i) => {
        const y = 68 + i * 28;
        return (
          <g key={l} data-line={i} opacity={reducedMotion ? 1 : 0}>
            <rect className="eb-visual-node" x="46" y={y} width="288" height="23" rx="5" />
            <text className="eb-visual-token" x="60" y={y + 12} dominantBaseline="central">{i + 1}</text>
            <text className="eb-visual-node-label" x="190" y={y + 12} textAnchor="middle" dominantBaseline="central">{l}</text>
            {!reducedMotion && <animate id={`cliLine${i}`} attributeName="opacity" begin={i === 0 ? "0.2s" : `cliLine${i - 1}.end`} dur="0.7s" values="0;1;1" keyTimes="0;0.5;1" fill="freeze" />}
          </g>
        );
      })}
      <text className="eb-visual-caption-svg" x="190" y="206" textAnchor="middle">‏كل أمر يُكتب في سطر مستقل</text>
    </svg>
  );
}
