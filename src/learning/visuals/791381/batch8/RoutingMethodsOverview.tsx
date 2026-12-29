import type { LearningVisualProps } from "../../types";

/**
 * «بروتوكولات التوجيه» (Book 791381, PDF 210) — routing = choosing the way to the needed network, and the page's
 * three methods with their own badges: Static Route, OSPF, EIGRP. Static cards. Scope of PDF 210: no per-protocol
 * CONFIG command (PDF 214+).
 */
const METHODS: [string, string, string, string][] = [
  ["static", "Static Route", "مسار يدوي يكتبه مدير الشبكة بنفسه", "يدوي · بسيط"],
  ["ospf", "OSPF", "‏ذكي: يختار الطريق حسب السرعة (Bandwidth)", "Link-State"],
  ["eigrp", "EIGRP", "‏بروتوكول Cisco يعتمد على Bandwidth + Delay", "Cisco · متطور"],
];
export default function RoutingMethodsOverview({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 214"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="180" y="12" textAnchor="middle" dominantBaseline="central">التوجيه: اختيار الطريق إلى الشبكة المطلوبة</text>
      {METHODS.map(([key, name, desc, badge], i) => {
        const y = 28 + i * 62;
        return (
          <g key={key} data-method={key}>
            <rect className="eb-visual-seg is-v6" x="4" y={y} width="352" height="56" rx="8" />
            <text className="eb-visual-node-label" x="16" y={y + 18} dominantBaseline="central" style={{ fontSize: 15 }}>{name}</text>
            <rect className="eb-visual-router" x="238" y={y + 7} width="108" height="22" rx="11" />
            <text className="eb-visual-node-label is-inverse" x="292" y={y + 18} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12 }}>{badge}</text>
            <text className="eb-visual-caption-svg" x="344" y={y + 43} textAnchor="end" dominantBaseline="central">{desc}</text>
          </g>
        );
      })}
    </svg>
  );
}
