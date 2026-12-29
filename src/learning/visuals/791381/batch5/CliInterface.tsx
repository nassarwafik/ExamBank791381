import type { LearningVisualProps } from "../../types";
import { Base, Box, Fade, Frame, Mid, Start, Title } from "../../kit";

/**
 * «برمجة السويتش — CLI» (Book 791381, PDF 121) — the page teaches only the IDEA of the CLI: the command interface we
 * program the switch from, one command per line, used for VLANs, ports, passwords and Trunk. No real command or prompt here
 * (they arrive on PDF 122), so the terminal shows four generic lines. One-shot motion: the lines are written one after the
 * other. Reduced motion ⇒ the full terminal.
 */
const LINES = ["تعريف VLAN", "ضبط المنافذ", "كلمات المرور", "إعداد Trunk"];
export default function CliInterface({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 218">
      <Title>‏CLI: واجهة الأوامر التي نبرمج منها السويتش</Title>
      <Box c="switch-box" x={30} y={34} w={320} h={150} r={10} />
      <Base c="token is-inverse" x={190} y={56} s={13}>CLI = Command Line Interface</Base>
      {LINES.map((l, i) => {
        const y = 68 + i * 28;
        return (
          <g key={l} data-line={i} opacity={reducedMotion ? 1 : 0}>
            <Box c="node" x={46} y={y} w={288} h={23} r={5} />
            <Start c="token" x={60} y={y + 12}>{i + 1}</Start>
            <Mid x={190} y={y + 12}>{l}</Mid>
            {!reducedMotion && <Fade id={`cliLine${i}`} begin={i === 0 ? "0.2s" : `cliLine${i - 1}.end`} dur="0.7s" values="0;1;1" keyTimes="0;0.5;1" fill="freeze" />}
          </g>
        );
      })}
      <Base c="caption-svg" x={190} y={206}>‏كل أمر يُكتب في سطر مستقل</Base>
    </Frame>
  );
}
