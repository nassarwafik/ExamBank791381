import type { LearningVisualProps } from "../../types";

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
export default function ShowCommandsMap({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 298"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="352" y="10" textAnchor="end" dominantBaseline="central" style={{ fontSize: 14 }}>ماذا أريد أن أفحص؟</text>
      {GROUPS.map(([key, title, ask, cmds], i) => {
        const y = 24 + i * 69;
        return (
          <g key={key} data-group={key}>
            <rect className="eb-visual-seg is-v6" x="4" y={y} width="352" height="63" rx="7" />
            <text className="eb-visual-node-label" x="14" y={y + 13} dominantBaseline="central">{title}</text>
            <text className="eb-visual-node-label" x="346" y={y + 13} textAnchor="end" dominantBaseline="central">{ask}</text>
            {cmds.map((c, j) => c && (
              <text key={c} className="eb-visual-token" x={14 + (j % 2) * 172} y={y + 33 + Math.floor(j / 2) * 18} dominantBaseline="central" style={{ fontSize: 11.5 }}>{c}</text>
            ))}
          </g>
        );
      })}
    </svg>
  );
}
