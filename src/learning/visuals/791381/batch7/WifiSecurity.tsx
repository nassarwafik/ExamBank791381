import type { LearningVisualProps } from "../../types";
import { Box, End, Frame, Mid, Stroke } from "../../kit";

/**
 * «أمان الشبكة اللاسلكية» (Book 791381, PDF 163) — an OPEN network and the page's three risks (eavesdropping, entry
 * without permission, Spoofing) against a PROTECTED one (encryption + strong password). The state is said by word,
 * padlock and ✕ / ✓, not by the colour alone. Static. Scope of PDF 163 only: no protection-technology names (PDF
 * 164).
 */
const card = (key: string, x: number, open: boolean, title: string, head: string, lines: string[]) => {
  const tone = open ? "var(--eb-danger-tx)" : "var(--eb-success-tx)";
  return (
    <g data-state={key}>
      <Box x={x} y={4} w={172} h={178} r={9} style={{ fill: open ? "var(--eb-danger-bg)" : "var(--eb-success-bg)", stroke: tone, strokeWidth: 1.5 }} />
      <Stroke d={`M ${x + 78} 28 v -7 a 8 8 0 0 1 16 0${open ? " v 2" : " v 7"}`} style={{ stroke: tone, strokeWidth: 3 }} transform={open ? `rotate(-24 ${x + 78} 28)` : undefined} />
      <Box x={x + 73} y={28} w={26} h={18} r={3} style={{ fill: tone }} />
      <Mid x={x + 86} y={62} s={14} style={{ fill: tone }}>{title}</Mid>
      <Mid c="caption-svg" x={x + 86} y={84}>{head}</Mid>
      {lines.map((l, i) => (
        <g key={l}>
          <Mid x={x + 160} y={110 + i * 24} style={{ fill: tone }}>{open ? "✕" : "✓"}</Mid>
          <End x={x + 148} y={110 + i * 24} s={12}>{l}</End>
        </g>
      ))}
    </g>
  );
};
export default function WifiSecurity(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 186">
      {card("protected", 4, false, "شبكة محمية", "تشفير وكلمة مرور قوية", ["البيانات مشفّرة", "الدخول بكلمة مرور فقط", "يصعب التنصّت عليها"])}
      {card("open", 184, true, "شبكة مفتوحة", "بلا كلمة مرور", ["التنصّت على البيانات", "الدخول دون إذن", "‏Spoofing: انتحال الهوية"])}
    </Frame>
  );
}
