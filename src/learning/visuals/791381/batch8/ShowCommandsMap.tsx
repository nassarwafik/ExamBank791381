import type { LearningVisualProps } from "../../types";
import { Box, End, Frame, Start } from "../../kit";

/**
 * «أوامر الفحص المهمة» (Book 791381, PDF 198) — a decision map: «ماذا أريد أن أفحص؟» (Arabic, right) leads to one of
 * the page's four groups (its printed name, left) with that group's EXACT commands inside its own frame. Static.
 * Nothing added beyond the page's commands; show only inspects, it never changes a setting.
 */
const GROUPS: [string, string, string, string[]][] = [
  ["vlan-ports", "VLAN & Ports", "‏شبكات VLAN والمنافذ", ["show vlan brief", "show ip interface brief", "show mac-address-table", "show vtp status"]],
  ["port-security", "Port Security", "أمان المنافذ", ["show port-security", "", "show port-security interface F0/1"]],
  ["config", "Config", "إعدادات الجهاز", ["show interfaces", "show running-config", "show startup-config"]],
  ["routing-services", "Routing & Services", "التوجيه والخدمات", ["show arp", "show cdp neighbors", "show ip route", "show ip dhcp pool"]],
];
export default function ShowCommandsMap(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 298">
      <End x={352} y={10} s={14}>ماذا أريد أن أفحص؟</End>
      {GROUPS.map(([key, title, ask, cmds], i) => {
        const y = 24 + i * 69;
        return (
          <g key={key} data-group={key}>
            <Box c="seg is-v6" x={4} y={y} w={352} h={63} r={7} />
            <Start x={14} y={y + 13}>{title}</Start>
            <End x={346} y={y + 13}>{ask}</End>
            {cmds.map((c, j) => c && (
              <Start key={c} c="token" x={14 + (j % 2) * 172} y={y + 33 + Math.floor(j / 2) * 18} s={11.5}>{c}</Start>
            ))}
          </g>
        );
      })}
    </Frame>
  );
}
