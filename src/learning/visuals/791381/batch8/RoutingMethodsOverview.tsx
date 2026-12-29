import type { LearningVisualProps } from "../../types";
import { Box, Cell, End, Frame, Mid, Start } from "../../kit";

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
export default function RoutingMethodsOverview(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 214">
      <Mid x={180} y={12}>التوجيه: اختيار الطريق إلى الشبكة المطلوبة</Mid>
      {METHODS.map(([key, name, desc, badge], i) => {
        const y = 28 + i * 62;
        return (
          <g key={key} data-method={key}>
            <Box c="seg is-v6" x={4} y={y} w={352} h={56} />
            <Start x={16} y={y + 18} s={15}>{name}</Start>
            <Cell c="router" x={238} y={y + 7} w={108} h={22} r={11} t="node-label is-inverse" s={12}>{badge}</Cell>
            <End c="caption-svg" x={344} y={y + 43}>{desc}</End>
          </g>
        );
      })}
    </Frame>
  );
}
