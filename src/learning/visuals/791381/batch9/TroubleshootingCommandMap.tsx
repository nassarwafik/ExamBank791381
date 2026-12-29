import type { LearningVisualProps } from "../../types";
import { Box, End, Frame, Start } from "../../kit";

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
    <rect className={cls} x={4} y={y} width={352} height={26} rx={6} />
    <Start c="node-label is-inverse" x={14} y={y + 13} s={14}>{tag}</Start>
    <End c="node-label is-inverse" x={346} y={y + 13}>{where}</End>
    {items.map(([cmd, purpose], i) => (
      <g key={cmd} {...{ [attr]: cmd }}>
        <Box c="seg" x={4} y={y + 30 + i * 25} w={352} h={22} r={4} />
        <Start c="token" x={14} y={y + 41 + i * 25} s={12.5}>{cmd}</Start>
        <End x={346} y={y + 41 + i * 25} s={12}>{purpose}</End>
      </g>
    ))}
  </g>
);
export default function TroubleshootingCommandMap(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 362">
      {section(2, "data-cmd", "على الحاسوب", "CMD", "eb-visual-router", CMD)}
      {section(184, "data-show", "على السويتش أو الراوتر", "Show", "eb-visual-server", SHOW)}
    </Frame>
  );
}
