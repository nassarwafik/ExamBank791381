import type { LearningVisualProps } from "../../types";

/**
 * «أوامر CMD و Show» (Book 791381, PDF 262) — a map from the question (Arabic, right) to the command (left), split by
 * the place where it is typed: six CMD commands on the computer, six Show commands on the switch or router. Static. A
 * map, never a terminal: no prompt and no output is invented.
 */
const CMD: [string, string][] = [
  ["ping 8.8.8.8", "اختبار الاتصال"],
  ["tracert", "مسار الوصول"],
  ["ipconfig", "‏عرض عنوان IP"],
  ["ipconfig /all", "تفاصيل كاملة"],
  ["nslookup", "‏فحص DNS"],
  ["arp -a", "‏عنوان MAC لكل IP معروف"],
];
const SHOW: [string, string][] = [
  ["show vlan brief", "‏شبكات VLAN ومنافذها"],
  ["show interfaces trunk", "‏منافذ Trunk"],
  ["show mac address-table", "‏جدول MAC"],
  ["show interfaces status", "حالة المنافذ"],
  ["show vtp status", "‏إعدادات VTP"],
  ["show spanning-tree", "‏معلومات STP"],
];
const section = (y: number, attr: "data-cmd" | "data-show", where: string, tag: string, cls: string, items: [string, string][]) => (
  <g>
    <rect className={cls} x="4" y={y} width="352" height="26" rx="6" />
    <text className="eb-visual-node-label is-inverse" x="14" y={y + 13} dominantBaseline="central" style={{ fontSize: 14 }}>{tag}</text>
    <text className="eb-visual-node-label is-inverse" x="346" y={y + 13} textAnchor="end" dominantBaseline="central">{where}</text>
    {items.map(([cmd, purpose], i) => (
      <g key={cmd} {...{ [attr]: cmd }}>
        <rect className="eb-visual-seg" x="4" y={y + 30 + i * 25} width="352" height="22" rx="4" />
        <text className="eb-visual-token" x="14" y={y + 41 + i * 25} dominantBaseline="central" style={{ fontSize: 12.5 }}>{cmd}</text>
        <text className="eb-visual-node-label" x="346" y={y + 41 + i * 25} textAnchor="end" dominantBaseline="central" style={{ fontSize: 12 }}>{purpose}</text>
      </g>
    ))}
  </g>
);
export default function TroubleshootingCommandMap({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 362"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {section(2, "data-cmd", "على الحاسوب", "CMD", "eb-visual-router", CMD)}
      {section(184, "data-show", "على السويتش أو الراوتر", "Show", "eb-visual-server", SHOW)}
    </svg>
  );
}
