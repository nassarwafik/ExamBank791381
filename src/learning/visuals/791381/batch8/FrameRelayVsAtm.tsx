import type { LearningVisualProps } from "../../types";
import { Box, Cell, Frame, Line, Mid, Tip } from "../../kit";

/**
 * «تقنيات WAN القديمة» (Book 791381, PDF 208) — the page's two older technologies between two remote sites: Frame
 * Relay carries the data as separate Frames (Packet Switching); ATM carries voice, video and data together on one
 * link. Static. ONLY the book's own facts — nothing modernised, nothing of PDF 209.
 */
const box = (x: number, y: number, w: number, label: string, cls = "eb-visual-router", inverse = true) => (
  <g>
    <rect className={cls} x={x} y={y} width={w} height={30} rx={6} />
    <Mid c={"node-label" + (inverse ? " is-inverse" : "")} x={x + w / 2} y={y + 15}>{label}</Mid>
  </g>
);
const unit = (x: number, y: number, label: string, cls: string) => (
  <g key={x}>
    <Cell c={"seg " + cls} x={x} y={y} w={50} h={24} r={4} s={12}>{label}</Cell>
  </g>
);
const link = (y: number, units: string[], cls: string) => (
  <>
    <Line x1={80} y1={y + 15} x2={270} y2={y + 15} />
    <Tip x={279} y={y + 15} />
    {box(14, y, 66, "موقع 1")}
    {box(280, y, 66, "موقع 2")}
    {units.map((u, i) => unit(92 + i * 58, y + 3, u, cls))}
  </>
);
export default function FrameRelayVsAtm(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 212">
      <g data-tech="frame-relay">
        <Box c="seg" x={4} y={4} w={352} h={98} />
        <Mid x={180} y={20} s={14}>Frame Relay</Mid>
        {link(36, ["Frame", "Frame", "Frame"], "is-v4")}
        <Mid c="caption-svg" x={180} y={86}>‏البيانات على شكل Frames، بطريقة Packet Switching</Mid>
      </g>
      <g data-tech="atm">
        <Box c="seg" x={4} y={110} w={352} h={98} />
        <Mid x={180} y={126} s={14}>ATM</Mid>
        {link(142, ["صوت", "فيديو", "بيانات"], "is-v6")}
        <Mid c="caption-svg" x={180} y={192}>الصوت والفيديو والبيانات معًا على الوصلة نفسها</Mid>
      </g>
    </Frame>
  );
}
