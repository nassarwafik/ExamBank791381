import type { LearningVisualProps } from "../../types";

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
      <rect x={x} y="4" width="172" height="178" rx="9" style={{ fill: open ? "var(--eb-danger-bg)" : "var(--eb-success-bg)", stroke: tone, strokeWidth: 1.5 }} />
      <path d={`M ${x + 78} 28 v -7 a 8 8 0 0 1 16 0${open ? " v 2" : " v 7"}`} fill="none" style={{ stroke: tone, strokeWidth: 3 }} transform={open ? `rotate(-24 ${x + 78} 28)` : undefined} />
      <rect x={x + 73} y="28" width="26" height="18" rx="3" style={{ fill: tone }} />
      <text className="eb-visual-node-label" x={x + 86} y="62" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14, fill: tone }}>{title}</text>
      <text className="eb-visual-caption-svg" x={x + 86} y="84" textAnchor="middle" dominantBaseline="central">{head}</text>
      {lines.map((l, i) => (
        <g key={l}>
          <text className="eb-visual-node-label" x={x + 160} y={110 + i * 24} textAnchor="middle" dominantBaseline="central" style={{ fill: tone }}>{open ? "✕" : "✓"}</text>
          <text className="eb-visual-node-label" x={x + 148} y={110 + i * 24} textAnchor="end" dominantBaseline="central" style={{ fontSize: 12 }}>{l}</text>
        </g>
      ))}
    </g>
  );
};
export default function WifiSecurity({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 186"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {card("protected", 4, false, "شبكة محمية", "تشفير وكلمة مرور قوية", ["البيانات مشفّرة", "الدخول بكلمة مرور فقط", "يصعب التنصّت عليها"])}
      {card("open", 184, true, "شبكة مفتوحة", "بلا كلمة مرور", ["التنصّت على البيانات", "الدخول دون إذن", "‏Spoofing: انتحال الهوية"])}
    </svg>
  );
}
