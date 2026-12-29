import type { LearningVisualProps } from "../../types";

/**
 * «الدخول إلى وضع البرمجة» (Book 791381, PDF 122) — the mode progression the page prints, by its PROMPT only:
 * Switch> --enable--> Switch# --configure terminal--> Switch(config)#, then `vlan 10` as the example command. The page never
 * shows Switch(config-vlan)#, so neither does this drawing. One-shot causal chain: a prompt becomes active, its command
 * appears, and ONLY THEN the next prompt becomes active. Reduced motion ⇒ the full ladder.
 */
const STEPS = [
  { prompt: "Switch>", note: "وضع المستخدم", cmd: "enable" },
  { prompt: "Switch#", note: "وضع الأوامر المتقدّم", cmd: "configure terminal" },
  { prompt: "Switch(config)#", note: "وضع الإعدادات", cmd: "vlan 10" },
];
export default function CliModeLadder({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 250"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>‏الموجّه يتغيّر بعد كل أمر</text>
      {STEPS.map((s, i) => {
        const y = 34 + i * 72, last = i === STEPS.length - 1;
        return (
          <g key={s.cmd} data-step={i}>
            {/* dimmed until reached: the first at 0.2s, each later one only after the PREVIOUS command */}
            <g opacity={reducedMotion ? 1 : 0.3}>
              <rect className="eb-visual-switch-box" x="14" y={y} width="180" height="34" rx="6" />
              <text className="eb-visual-token is-inverse" data-prompt={i} x="28" y={y + 17} dominantBaseline="central" style={{ fontSize: 14 }}>{s.prompt}</text>
              <text className="eb-visual-node-label" x="366" y={y + 17} textAnchor="end" dominantBaseline="central">{s.note}</text>
              {!reducedMotion && <animate id={`active${i}`} attributeName="opacity" begin={i === 0 ? "0.2s" : `cmd${i - 1}.end`} dur="0.5s" values="0.3;1" fill="freeze" />}
            </g>
            <g data-cmd={i} opacity={reducedMotion ? 1 : 0}>
              {!last && <path d={`M 34 ${y + 37} V ${y + 62} m -6 0 h 12 l -6 8 z`} style={{ fill: "var(--eb-primary-strong)", stroke: "var(--eb-primary-strong)", strokeWidth: 2 }} />}
              <rect className="eb-visual-octet is-network" x="52" y={y + 41} width="156" height="24" rx="5" />
              <text className="eb-visual-token" x="130" y={y + 53} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12.5 }}>{s.cmd}</text>
              <text className="eb-visual-meta" x="218" y={y + 53} dominantBaseline="central" style={{ fontSize: 12 }}>{last ? "مثال على أمر إعداد" : "نكتب هذا الأمر"}</text>
              {!reducedMotion && <animate id={`cmd${i}`} attributeName="opacity" begin={`active${i}.end`} dur="0.7s" values="0;1;1" keyTimes="0;0.5;1" fill="freeze" />}
            </g>
          </g>
        );
      })}
    </svg>
  );
}
