import type { LearningVisualProps } from "../../types";
import { Cell, Frame, Line, Mid, Stroke } from "../../kit";

/**
 * «Access Point — نقطة الوصول» (Book 791381, PDF 165) — the page's figure: a wired Switch, one cable to the AP, and
 * the devices reaching the AP by Wi-Fi. The wireless part is ONLY between the devices and the AP (dashed); the rest
 * is wired (solid). Static. The AP is a connection point — not the Internet, and the book never calls it a router.
 */
const DEVICES: [string, number][] = [["هاتف", 40], ["حاسوب", 84], ["لوحي", 128]];
export default function AccessPointBridge(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 196">
      <Mid x={308} y={11}>الأجهزة</Mid>
      <g data-leg="wired">
        <Line x1={86} y1={84} x2={142} y2={84} style={{ strokeWidth: 5 }} />
        <Mid c="caption-svg" x={114} y={68}>كابل</Mid>
      </g>
      <Cell c="switch-box" x={6} y={64} w={80} h={40} r={7} t="node-label is-inverse" s={14}>Switch</Cell>

      <Cell c="server" x={142} y={60} w={64} h={48} r={7} t="node-label is-inverse" s={17}>AP</Cell>
      <Mid c="caption-svg" x={174} y={122}>نقطة الوصول</Mid>

      <g data-leg="wireless">
        {DEVICES.map(([label, y]) => (
          <g key={label}>
            <Line x1={208} y1={84} x2={272} y2={y} strokeDasharray="5 5" />
            <Cell c="node is-target" x={272} y={y - 15} w={72} h={30} r={6}>{label}</Cell>
          </g>
        ))}
      </g>

      {/* which part of the way is wired and which is wireless */}
      <Stroke d="M 8 164 v 6 h 162 v -6 M 178 164 v 6 h 170 v -6" style={{ stroke: "var(--eb-muted)", strokeWidth: 1.5 }} />
      <Mid x={89} y={184}>شبكة سلكية</Mid>
      <Mid x={263} y={184}>‏لاسلكي (Wi-Fi)</Mid>
    </Frame>
  );
}
