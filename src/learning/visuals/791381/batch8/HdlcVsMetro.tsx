import type { LearningVisualProps } from "../../types";
import { Box, Frame, Wire, Link, Mid } from "../../kit";

/**
 * «HDLC و Metro Ethernet» (Book 791381, PDF 209) — what each one links: HDLC runs on a serial WAN line between two
 * routers; Metro Ethernet joins several branches inside one city through the provider's network (speed, stability,
 * easy to extend). Static. It makes no claim about which is newer, and names nothing of PDF 208.
 */
const box = (x: number, y: number, w: number, label: string, cls = "eb-visual-router", inverse = true) => (
  <g>
    <rect className={cls} x={x} y={y} width={w} height={30} rx={6} />
    <Mid c={"node-label" + (inverse ? " is-inverse" : "")} x={x + w / 2} y={y + 15}>{label}</Mid>
  </g>
);
export default function HdlcVsMetro(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 258">
      <g data-tech="hdlc">
        <Box c="seg" x={4} y={4} w={352} h={96} />
        <Mid x={180} y={20} s={14}>HDLC</Mid>
        <Link d="M 90 53 H 170 l 10 -9 v 18 l 10 -9 H 270" />
        {box(14, 38, 76, "راوتر 1")}
        {box(270, 38, 76, "راوتر 2")}
        <Mid c="caption-svg" x={130} y={42}>Serial</Mid>
        <Mid c="caption-svg" x={230} y={42}>‏خط WAN</Mid>
        <Mid c="caption-svg" x={180} y={84}>‏بروتوكول يربط جهازين عبر خط WAN</Mid>
      </g>
      <g data-tech="metro-ethernet">
        <Box c="seg" x={4} y={108} w={352} h={146} />
        <Mid x={180} y={124} s={14}>Metro Ethernet</Mid>
        {[58, 180, 302].map(x => <Wire key={x} x1={180 + (x - 180) * 0.55} y1={166} x2={x} y2={188} />)}
        {box(100, 138, 160, "شبكة المزوّد في المدينة", "eb-visual-seg is-v6", false)}
        {box(14, 186, 88, "فرع 1")}
        {box(136, 186, 88, "فرع 2")}
        {box(258, 186, 88, "فرع 3")}
        <Mid c="caption-svg" x={180} y={236}>عدة مواقع في مدينة: سرعة واستقرار وسهولة توسعة</Mid>
      </g>
    </Frame>
  );
}
