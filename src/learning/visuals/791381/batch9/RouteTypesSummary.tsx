import type { LearningVisualProps } from "../../types";
import { Box, Cell, End, Frame, Line, Mid, Start } from "../../kit";

/**
 * «أنواع المسارات والمسار الثابت» (Book 791381, PDF 251) — the three route types, then the book's exact command ip
 * route 192.168.2.0 255.255.255.0 10.0.0.2 cut into its parts, each part named under it, and the default route
 * 0.0.0.0/0. Static. A decoding, not a terminal: no prompt and no output.
 */
const TYPES: [string, string, string][] = [
  ["Static", "يدوي، يكتبه المدير", "لا يتغيّر تلقائيًّا"],
  ["Dynamic", "تلقائي بالبروتوكولات", "OSPF · EIGRP"],
  ["Default", "لكل وجهة غير معروفة", "0.0.0.0/0"],
];
const PARTS: [string, string, number, number][] = [
  ["الأمر", "ip route", 4, 68],
  ["الشبكة الهدف", "192.168.2.0", 78, 88],
  ["القناع", "255.255.255.0", 172, 102],
  ["القفزة التالية", "10.0.0.2", 280, 76],
];
export default function RouteTypesSummary(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 210">
      {TYPES.map(([k, a, b], i) => {
        const x = 4 + i * 119;
        return (
          <g key={k} data-route={k}>
            <Box c="seg is-v6" x={x} y={4} w={114} h={68} r={7} />
            <Mid x={x + 57} y={19} s={14}>{k}</Mid>
            <Mid c="caption-svg" x={x + 57} y={39} s={11.5}>{a}</Mid>
            <Mid x={x + 57} y={58} s={12}>{b}</Mid>
          </g>
        );
      })}

      <Mid x={180} y={92}>نقرأ أمر المسار الثابت جزءًا بعد جزء</Mid>
      <g data-example="static">
        {PARTS.map(([label, v, x, w]) => (
          <g key={v} data-part={label}>
            <Cell c={"seg" + (x > 4 ? " is-v4" : "")} x={x} y={106} w={w} h={26} r={5} t="token" s={11.5}>{v}</Cell>
            <Line x1={x + w / 2} y1={132} x2={x + w / 2} y2={140} />
            <Mid x={x + w / 2} y={149} s={12}>{label}</Mid>
          </g>
        ))}
      </g>
      <g data-part="default">
        <Box c="seg" x={4} y={174} w={352} h={32} r={6} style={{ stroke: "var(--eb-primary)", strokeWidth: 1.5 }} />
        <Start c="token" x={14} y={190} s={13}>0.0.0.0 0.0.0.0</Start>
        <End x={346} y={190}>المسار الافتراضي: الشبكة والقناع أصفار</End>
      </g>
    </Frame>
  );
}
