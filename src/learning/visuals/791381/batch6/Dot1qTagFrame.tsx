import type { LearningVisualProps } from "../../types";
import { Base, Cell, Fade, Frame, Title } from "../../kit";

/**
 * «ما هو Dot1Q؟» (Book 791381, PDF 152) — 802.1Q (Dot1Q) puts a Tag on the frame; the Tag carries the VLAN number, so several
 * VLANs share one Trunk. Both states are drawn: the plain frame, then the same frame on the Trunk with the Tag between its
 * fields. Motion reveals the Tag once (freeze). No `encapsulation dot1Q` command (PDF 154).
 */
const FIELD = (x: number, y: number, w: number, label: string) => (
  <g>
    <Cell c="node" x={x} y={y} w={w} h={36} r={6} s={14}>{label}</Cell>
  </g>
);
export default function Dot1qTagFrame({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 204">
      <Title>‏Dot1Q يضع Tag يحمل رقم VLAN</Title>
      <Base c="caption-svg" x={190} y={44}>الإطار قبل الإضافة</Base>
      {FIELD(84, 52, 104, "MAC")}
      {FIELD(192, 52, 104, "Data")}
      <path d="M 190 92 V 100 m -6 0 h 12 l -6 8 z" style={{ fill: "var(--eb-primary-strong)", stroke: "var(--eb-primary-strong)", strokeWidth: 2 }} />
      <Base c="caption-svg" x={190} y={124}>‏الإطار نفسه على رابط Trunk</Base>
      {FIELD(18, 132, 104, "MAC")}
      {FIELD(258, 132, 104, "Data")}
      <g data-tag="1" opacity={reducedMotion ? 1 : 0}>
        <Cell c="node is-target" x={126} y={132} w={128} h={36} r={6} style={{ strokeWidth: 3 }} t="token" s={14}>Tag: VLAN 10</Cell>
        {!reducedMotion && <Fade id="tagIn" begin="0.6s" dur="0.9s" values="0;1;1" keyTimes="0;0.7;1" fill="freeze" />}
      </g>
      <Base c="caption-svg" x={190} y={191}>‏يعرف الجهاز المستقبِل من Tag لأي VLAN هذه الحزمة</Base>
    </Frame>
  );
}
