import type { LearningVisualProps } from "../../types";

/**
 * «مقدمة DHCP» (Book 791381, PDF 169) — the two ways a network can provide DHCP (teacher-authorized, unit-level): the
 * router itself, or a dedicated server. Either way a new device receives the same settings by itself: IP address with
 * its mask, Gateway and DNS. Motion TEACHES «تلقائيًا»: the settings appear one after another (one-shot, freeze).
 * Still frame: all delivered. No DORA exchange, no address values and no commands — those are later pages.
 */
/** An arrowhead whose tip is at (x, y), pointing right and turned by `deg`. */
const tip = (x: number, y: number, deg = 0, tone = "var(--eb-primary)") => (
  <path d="M0 0l-10 -5.5v11z" transform={`translate(${x} ${y}) rotate(${deg})`} style={{ fill: tone }} />
);
const SETTINGS: [string, string, string][] = [
  ["IP", "IP + Mask", "العنوان والقناع"],
  ["Gateway", "Gateway", "البوابة"],
  ["DNS", "DNS", "خادم الأسماء"],
];
const source = (key: string, y: number, cls: string, name: string, note: string) => (
  <g data-source={key}>
    <rect className={cls} x="4" y={y} width="100" height="52" rx="7" />
    <text className="eb-visual-node-label is-inverse" x="54" y={y + 18} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>{name}</text>
    <text className="eb-visual-node-label is-inverse" x="54" y={y + 37} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12 }}>{note}</text>
  </g>
);
export default function DhcpAutomaticConfig({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 196"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {source("router", 30, "eb-visual-router", "الراوتر", "‏يعمل كخادم DHCP")}
      <text className="eb-visual-node-label" x="54" y="96" textAnchor="middle" dominantBaseline="central">أو</text>
      {source("server", 110, "eb-visual-server", "‏خادم DHCP", "جهاز مخصّص")}

      {/* one of the two → the settings → the new device */}
      <path className="eb-visual-link is-strong" d="M 104 56 H 116 V 136 H 104 M 116 96 H 124" fill="none" />
      {tip(132, 96)}
      <text className="eb-visual-node-label" x="190" y="12" textAnchor="middle" dominantBaseline="central">الإعدادات تصل تلقائيًا</text>
      {SETTINGS.map(([key, token, label], i) => (
        <g key={key} data-setting={key} opacity={reducedMotion ? 1 : 0}>
          {!reducedMotion && <animate id={`cfg${i}`} attributeName="opacity" begin={i === 0 ? "0.4s" : `cfg${i - 1}.end`} dur="0.6s" values="0;1" fill="freeze" />}
          <rect className="eb-visual-seg is-v6" x="134" y={26 + i * 48} width="112" height="42" rx="6" />
          <text className="eb-visual-token" x="190" y={39 + i * 48} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 13 }}>{token}</text>
          <text className="eb-visual-caption-svg" x="190" y={57 + i * 48} textAnchor="middle" dominantBaseline="central">{label}</text>
        </g>
      ))}
      <line className="eb-visual-link is-strong" x1="250" y1="96" x2="260" y2="96" />
      {tip(268, 96)}
      <g data-node="client">
        <rect className="eb-visual-node is-target" x="270" y="66" width="86" height="60" rx="7" />
        <text className="eb-visual-node-label" x="313" y="86" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>جهاز جديد</text>
        <text className="eb-visual-caption-svg" x="313" y="107" textAnchor="middle" dominantBaseline="central">ينضمّ للشبكة</text>
      </g>
      <text className="eb-visual-caption-svg" x="180" y="184" textAnchor="middle" dominantBaseline="central">بلا إدخال يدوي على كل جهاز</text>
    </svg>
  );
}
