import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, End, Frame, Group, Wire, Mid, Show, Start, Stroke, Title } from "../../kit";

/**
 * «خلاصة الوحدة — رحلة الحزمة» (Book 791381, PDF 156) — one packet's Inter-VLAN journey: from VLAN 10 through the switch, up the
 * Trunk with a Tag to g0/0.10, routed inside the router to g0/0.20, back down the same Trunk and out to VLAN 20. The arrows and
 * the numbers 1–4 carry the order without motion. Motion: the first leg, then the second, one-shot (freeze at VLAN 20).
 */
const STEPS = [{ x: 64, y: 166 }, { x: 96, y: 74 }, { x: 284, y: 74 }, { x: 316, y: 166 }];
export default function InterVlanFlow({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 252">
      <Title>‏رحلة الحزمة من VLAN 10 إلى VLAN 20</Title>
      <Wire x1={190} y1={86} x2={190} y2={126} style={{ strokeWidth: 6 }} />
      <End x={178} y={107}>Tag 10 ↑</End>
      <Start x={202} y={107}>↓ Tag 20</Start>
      <Mid c="zone-label" x={318} y={107} s={13}>‏Trunk واحد</Mid>
      <Stroke d="M 64 200 V 140 H 134" style={{ stroke: "var(--eb-primary-strong)", strokeWidth: 2.5 }} />
      <Stroke d="M 236 140 H 316 V 188" style={{ stroke: "var(--eb-primary-strong)", strokeWidth: 2.5 }} />
      <path d="M 134 134 v 12 l 10 -6 z M 310 188 h 12 l -6 10 z" style={{ fill: "var(--eb-primary-strong)" }} />
      {!reducedMotion ? (
        <Group c="packet" opacity="0">
          <Box x={-7} y={-7} w={14} h={14} r={3} style={{ fill: "var(--eb-warn)", stroke: "var(--eb-surface)", strokeWidth: 1.5 }} />
          <Show begin="0.4s" fill="freeze" />
          <animateMotion id="ivrUp" begin="0.4s" dur="2.2s" fill="freeze" path="M 64 194 V 140 H 190 V 74 H 150" />
          <animateMotion id="ivrDown" begin="ivrUp.end" dur="2.2s" fill="freeze" path="M 150 74 H 190 H 230 H 190 V 140 H 316 V 190" />
        </Group>
      ) : <Box c="packet-static" x={183} y={99} w={14} h={14} r={3} style={{ fill: "var(--eb-warn)", stroke: "var(--eb-surface)", strokeWidth: 1.5 }} />}
      <Cell c="router" x={110} y={32} w={160} h={28} r={7} t="node-label is-inverse">Router</Cell>
      {["g0/0.10", "g0/0.20"].map((s, i) => (
        <g key={s}>
          <Box c="node is-target" x={112 + i * 80} y={62} w={76} h={24} r={5} />
          <Mid c="token" data-subif={s} x={150 + i * 80} y={74} s={12.5}>{s}</Mid>
        </g>
      ))}
      <Cell c="switch-box" x={146} y={126} w={88} h={28} r={6} t="node-label is-inverse">Switch</Cell>
      {[10, 20].map((v, i) => (
        <g key={v} data-vlan={v}>
          <Box c="node is-target" x={16 + i * 252} y={200} w={96} h={44} r={6} />
          <Mid x={64 + i * 252} y={214}>VLAN {v}</Mid>
          <Mid c="caption-svg" x={64 + i * 252} y={232}>{i ? "حاسوب الوجهة" : "حاسوب المصدر"}</Mid>
        </g>
      ))}
      {STEPS.map((s, i) => (
        <g key={i}>
          <circle className="eb-visual-hub" cx={s.x} cy={s.y} r={11} />
          <Mid c="node-label is-inverse" x={s.x} y={s.y}>{i + 1}</Mid>
        </g>
      ))}
      <Base c="caption-svg" x={190} y={186}>الراوتر يوجّه بين</Base>
      <Base c="caption-svg" x={190} y={204}>الشبكتين</Base>
    </Frame>
  );
}
