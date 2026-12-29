import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Frame, Group, Line, Mid, Show, Title } from "../../kit";

/**
 * «ACL» (Book 791381, PDF 223; PDF 257) — an ACL at a router interface is a gate: BOTH lanes meet it; the first device's packet is
 * permitted and reaches the destination, the second device's packet is denied and stops at the gate. Below: the placement rule
 * (Standard = source only, near the destination; Extended = source + destination + protocol + port, near the source). One-shot
 * motion (fixed begins, freeze). Reduced motion ⇒ one packet past the router, one stopped. No access-list command lines.
 */
const OK = "var(--eb-success-tx)", NO = "var(--eb-danger-tx)";
export default function AclGate({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 262">
      <Title>‏ACL: بوابة على واجهة الراوتر</Title>

      <g data-decision="permit">
        <Base x={122} y={62} s={12.5} style={{ fill: OK }}>Permit ✓</Base>
        <path d="M 88 74 H 292 m 0 -5 v 10 l 9 -5 z" style={{ fill: OK, stroke: OK, strokeWidth: 2.5 }} />
        <Cell c="node" x={8} y={59} w={80} h={30} r={5} style={{ stroke: OK }} s={12}>الجهاز الأول</Cell>
      </g>
      <g data-decision="deny">
        <Base x={122} y={146} s={12.5} style={{ fill: NO }}>Deny ✕</Base>
        <Line c="link" x1={88} y1={124} x2={156} y2={124} strokeDasharray="5 4" style={{ stroke: NO, strokeWidth: 2.5 }} />
        <Cell c="node" x={8} y={109} w={80} h={30} r={5} style={{ stroke: NO }} s={12}>الجهاز الثاني</Cell>
      </g>
      {/* the gate cuts both lanes at the interface, just before the router */}
      <Box c="node is-target" x={156} y={44} w={40} h={108} r={6} style={{ strokeWidth: 3 }} />
      <Mid x={176} y={99} s={14}>ACL</Mid>
      <Box c="router" x={196} y={52} w={72} h={92} r={7} />
      <Mid c="node-label is-inverse" x={232} y={99}>Router</Mid>
      <Cell c="node" x={302} y={59} w={70} h={30} r={5}>الوجهة</Cell>
      {!reducedMotion ? <>
        <Group c="packet" opacity="0"><Box x={-6} y={-6} w={12} h={12} r={2} style={{ fill: OK }} />
          <Show begin="0.4s" fill="freeze" />
          <animateMotion id="aclPermit" begin="0.4s" dur="1.6s" fill="freeze" path="M 94 74 H 284" /></Group>
        <Group c="packet" opacity="0"><Box x={-6} y={-6} w={12} h={12} r={2} style={{ fill: NO }} />
          <Show begin="0.4s" fill="freeze" />
          <animateMotion id="aclDeny" begin="0.4s" dur="0.8s" fill="freeze" path="M 94 124 H 148" /></Group>
      </> : <>
        <Box c="packet-static" x={273} y={68} w={12} h={12} r={2} style={{ fill: OK }} />
        <Box c="packet-static" x={142} y={118} w={12} h={12} r={2} style={{ fill: NO }} />
      </>}

      {/* placement rule */}
      {[{ t: "Standard", a: "قريبة من الوجهة", b: ["تفحص المصدر فقط"], x: 8 }, { t: "Extended", a: "قريبة من المصدر", b: ["تفحص المصدر والوجهة", "والبروتوكول والمنفذ"], x: 194 }].map(r => (
        <g key={r.t}>
          <Box c="seg is-v4" x={r.x} y={166} w={178} h={88} />
          <Base x={r.x + 89} y={184} s={14}>{r.t}</Base>
          <Base x={r.x + 89} y={204} f="primary-strong">{r.a}</Base>
          {r.b.map((l, i) => <Base key={l} c="caption-svg" x={r.x + 89} y={224 + i * 18}>{l}</Base>)}
        </g>
      ))}
    </Frame>
  );
}
