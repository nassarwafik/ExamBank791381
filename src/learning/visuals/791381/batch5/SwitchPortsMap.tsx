import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Fade, Frame, Mid, Title, Txt } from "../../kit";

/**
 * «منافذ السويتش» / «برمجة المنافذ من CLI» (Book 791381, PDF 123–124) — every port has a name: F0/1 … F0/24 (F0/1 first from
 * the left, numbered 1 above 2 as on the device) and the faster Gigabit ports G0/1, G0/2. PDF 124 gives the steps in WORDS
 * only, so this drawing shows port SELECTION, never a command. One-shot motion: «نحدّد المنفذ F0/1» appears, then the port is
 * highlighted. Reduced motion ⇒ F0/1 already selected.
 */
const SELECTED = { fill: "var(--eb-primary-200)", stroke: "var(--eb-warn)", strokeWidth: 3 };
const px = (i: number) => 21 + Math.floor((i - 1) / 2) * 23.5;
const py = (i: number) => (i % 2 ? 54 : 80);
export default function SwitchPortsMap({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 212">
      <Title>‏واجهة السويتش من الأمام: لكل منفذ اسم</Title>
      <Box c="switch-box" x={12} y={46} w={356} h={62} />
      {Array.from({ length: 24 }, (_, k) => k + 1).map(i => (
        <g key={i}>
          <Box data-fe={i} data-selected={i === 1 ? "1" : undefined} c="node" x={px(i)} y={py(i)} w={21} h={21} r={3} style={i === 1 && reducedMotion ? SELECTED : undefined} />
          {i === 1 && !reducedMotion && (
            <Box data-highlight="1" x={px(1)} y={py(1)} w={21} h={21} r={3} opacity="0" style={SELECTED}>
              <Fade id="portSel" begin="portLabel.end" dur="0.6s" values="0;1" fill="freeze" />
            </Box>
          )}
          <Mid x={px(i) + 10.5} y={py(i) + 11} s={11}>{i}</Mid>
        </g>
      ))}
      {[1, 2].map(i => (
        <g key={i}>
          <Box c="octet is-network" x={320} y={py(i)} w={34} h={21} r={3} />
          <Mid x={337} y={py(i) + 11} s={11}>{i}</Mid>
        </g>
      ))}
      {/* the names, outside the chassis */}
      <Txt c="token" x={17} y={39}>F0/1</Txt>
      <Base c="token" x={290} y={123}>F0/24</Base>
      <Base c="token" x={337} y={39}>G0/1</Base>
      <Base c="token" x={337} y={123}>G0/2</Base>
      <Base c="caption-svg" x={130} y={124}>‏FastEthernet: من 1 إلى 24</Base>
      <Base c="caption-svg" x={337} y={140}>‏Gigabit أسرع</Base>
      <g data-select="1" opacity={reducedMotion ? 1 : 0}>
        <Cell c="seg is-v4" x={100} y={148} w={180} h={28} r={6}>‏نحدّد أولًا المنفذ F0/1</Cell>
        {!reducedMotion && <Fade id="portLabel" begin="0.2s" dur="0.7s" values="0;1;1" keyTimes="0;0.5;1" fill="freeze" />}
      </g>
      <Base c="caption-svg" x={190} y={198}>‏ثم نحدّد نوعه (Access أو Trunk)، ثم نربطه بـ VLAN</Base>
    </Frame>
  );
}
