import type { LearningVisualProps } from "../../types";
import { Box, End, Frame, Line, Mid, Start, Tip } from "../../kit";

/**
 * «NAT · PAT · APIPA» (Book 791381, PDF 258) — three separate ideas, each as a small path from left to right. NAT: a
 * private address leaves as a public one. PAT: several devices share ONE public address, told apart by Ports. APIPA,
 * in a family of its own under the divider: DHCP failed, so the device gives itself 169.254.x.x — it is never a
 * translation. Static.
 */
const chip = (x: number, y: number, w: number, label: string, cls: string, inverse = false) => (
  <g>
    <rect className={cls} x={x} y={y} width={w} height={28} rx={6} />
    <Mid c={"node-label" + (inverse ? " is-inverse" : "")} x={x + w / 2} y={y + 14} s={12}>{label}</Mid>
  </g>
);
const path = (key: string, y: number, idea: string, from: string, via: string, to: string, viaCls = "eb-visual-router", inverse = true) => (
  <g data-concept={key}>
    <Box c="seg" x={4} y={y} w={352} h={64} />
    <Start x={14} y={y + 15} s={15}>{key}</Start>
    <End c="caption-svg" x={346} y={y + 15}>{idea}</End>
    {chip(12, y + 30, 104, from, "eb-visual-seg is-v4")}
    {chip(140, y + 30, 74, via, viaCls, inverse)}
    {chip(238, y + 30, 110, to, "eb-visual-seg is-v6")}
    <Line x1={116} y1={y + 44} x2={130} y2={y + 44} />
    <Tip x={139} y={y + 44} />
    <Line x1={214} y1={y + 44} x2={228} y2={y + 44} />
    <Tip x={237} y={y + 44} />
  </g>
);
export default function NatPatApipa(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 262">
      <g data-family="translation">
        <End x={352} y={10}>تحويل العنوان للخروج إلى الإنترنت</End>
        {path("NAT", 22, "العنوان الخاص يصبح عامًّا", "عنوان خاص", "الراوتر", "عنوان عام")}
        {path("PAT", 92, "‏عنوان عام واحد لعدة أجهزة (Ports)", "عدة أجهزة", "الراوتر", "عنوان واحد + منفذ")}
      </g>
      <Line c="divider" x1={4} y1={168} x2={356} y2={168} style={{ stroke: "var(--eb-muted)" }} />
      <g data-family="fallback">
        <End x={352} y={182}>ليس تحويلًا: علامة على مشكلة</End>
        {path("APIPA", 194, "الجهاز يعطي نفسه عنوانًا", "✕ فشل DHCP", "الجهاز", "169.254.x.x", "eb-visual-node is-target", false)}
      </g>
    </Frame>
  );
}
