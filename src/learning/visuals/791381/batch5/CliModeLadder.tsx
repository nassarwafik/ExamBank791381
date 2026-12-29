import type { LearningVisualProps } from "../../types";
import { Box, Cell, End, Fade, Frame, Start, Title } from "../../kit";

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
export default function CliModeLadder({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 250">
      <Title>‏الموجّه يتغيّر بعد كل أمر</Title>
      {STEPS.map((s, i) => {
        const y = 34 + i * 72, last = i === STEPS.length - 1;
        return (
          <g key={s.cmd} data-step={i}>
            {/* dimmed until reached: the first at 0.2s, each later one only after the PREVIOUS command */}
            <g opacity={reducedMotion ? 1 : 0.3}>
              <Box c="switch-box" x={14} y={y} w={180} h={34} r={6} />
              <Start c="token is-inverse" data-prompt={i} x={28} y={y + 17} s={14}>{s.prompt}</Start>
              <End x={366} y={y + 17}>{s.note}</End>
              {!reducedMotion && <Fade id={`active${i}`} begin={i === 0 ? "0.2s" : `cmd${i - 1}.end`} dur="0.5s" values="0.3;1" fill="freeze" />}
            </g>
            <g data-cmd={i} opacity={reducedMotion ? 1 : 0}>
              {!last && <path d={`M 34 ${y + 37} V ${y + 62} m -6 0 h 12 l -6 8 z`} style={{ fill: "var(--eb-primary-strong)", stroke: "var(--eb-primary-strong)", strokeWidth: 2 }} />}
              <Cell c="octet is-network" x={52} y={y + 41} w={156} h={24} r={5} t="token" s={12.5}>{s.cmd}</Cell>
              <Start c="meta" x={218} y={y + 53} s={12}>{last ? "مثال على أمر إعداد" : "نكتب هذا الأمر"}</Start>
              {!reducedMotion && <Fade id={`cmd${i}`} begin={`active${i}.end`} dur="0.7s" values="0;1;1" keyTimes="0;0.5;1" fill="freeze" />}
            </g>
          </g>
        );
      })}
    </Frame>
  );
}
