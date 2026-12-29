import type { LearningVisualProps } from "../../types";
import { Box, Cell, Frame, Mid } from "../../kit";

/**
 * «Metro-Ethernet و VLAN» (Book 791381, PDF 250) — the PHYSICAL link and the LOGICAL separation in one picture: one
 * Metro-Ethernet fibre joins the two sites, and inside that same fibre each customer has a VLAN of its own, isolated
 * from the other. Static. Exactly the terms of PDF 250.
 */
const site = (key: string, x: number, n: number) => (
  <g data-node={key}>
    <Box c="node is-target" x={x} y={36} w={62} h={102} r={7} />
    <Mid x={x + 31} y={78} s={14}>{`فرع ${n}`}</Mid>
    <Mid c="caption-svg" x={x + 31} y={98}>أو مدرسة</Mid>
  </g>
);
const lane = (id: string, y: number, dash?: string) => (
  <g data-vlan={id}>
    <line x1={78} y1={y + 15} x2={282} y2={y + 15} strokeDasharray={dash} style={{ stroke: "var(--eb-primary)", strokeWidth: 2.5 }} />
    <Cell c="seg" x={104} y={y} w={152} h={30} r={6} strokeDasharray={dash} style={{ stroke: "var(--eb-primary)" }}>{`‏VLAN ${id} للعميل ${id}`}</Cell>
  </g>
);
export default function MetroVlanSummary(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 196">
      <Mid x={180} y={14} s={14}>‏ألياف Metro-Ethernet</Mid>
      <g data-infra="metro-ethernet">
        <Box c="seg is-v6" x={60} y={32} w={240} h={110} r={16} style={{ strokeWidth: 2.5 }} />
      </g>
      {site("branchA", 4, 1)}
      {site("branchB", 294, 2)}
      {lane("A", 44)}
      <Mid c="caption-svg" x={180} y={87}>لا يرى أحدهما الآخر</Mid>
      {lane("B", 100, "6 4")}
      <Mid x={180} y={160}>الألياف: ربط فيزيائي واحد بين المواقع</Mid>
      <Mid x={180} y={182}>‏VLAN: عزل منطقي لكل عميل داخلها</Mid>
    </Frame>
  );
}
