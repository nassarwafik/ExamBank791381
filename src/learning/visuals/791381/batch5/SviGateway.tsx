import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Frame, Group, Wire, Mid, Msg, Title, Txt } from "../../kit";

/**
 * «فكرة SVI و Gateway» (Book 791381, PDF 134) — the Default Gateway (the page's example value 192.168.1.254) is the door a
 * VLAN's devices leave through to reach OTHER networks; the VLAN drawn is therefore the matching network 192.168.1.0/24. Motion:
 * a device's packet passes through the gateway and only then reaches the other networks. Reduced motion ⇒ the labelled exit
 * path. The SVI commands themselves belong to PDF 133.
 */
const DEVS = [88, 138];
export default function SviGateway({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 212">
      <Title>‏Gateway: باب الخروج إلى الشبكات الأخرى</Title>
      <g data-vlan="10">
        <Box c="zone" x={10} y={34} w={116} h={140} r={12} />
        <Base c="zone-label" x={68} y={50} s={13}>VLAN</Base>
        <Base c="token" x={68} y={66} s={11.5}>192.168.1.0/24</Base>
      </g>
      {DEVS.map(y => <Wire key={y} x1={98} y1={y} x2={200} y2={113} />)}
      <path d="M 280 113 H 306 m 0 -6 v 12 l 10 -6 z" style={{ fill: "var(--eb-primary)", stroke: "var(--eb-primary)", strokeWidth: 2.5 }} />
      {/* the packet passes UNDER the gateway box — through the door — and out to the other networks */}
      {reducedMotion ? <Box c="packet-static" x={287} y={108} w={10} h={10} r={2} /> : (
        <Group c="packet"><Msg w={12} h={12} r={2} />
          <animateMotion dur="3s" repeatCount="indefinite" keyPoints="0;0.5;1" keyTimes="0;0.5;1" calcMode="linear" path={`M 98 ${DEVS[0]} L 200 113 L 312 113`} /></Group>
      )}
      {DEVS.map(y => (
        <g key={y}>
          <Cell c="node is-target" x={38} y={y - 14} w={60} h={28} r={5}>جهاز</Cell>
        </g>
      ))}
      <g data-gateway="1">
        <Box c="router" x={156} y={86} w={124} h={54} />
        <Mid c="node-label is-inverse" x={218} y={103}>Default Gateway</Mid>
        <Mid c="token is-inverse" x={218} y={124} s={13}>192.168.1.254</Mid>
      </g>
      <path className="eb-visual-cloud" transform="translate(350 116) scale(1.15)" d="M-16 6 a10 10 0 0 1 2 -19 a12 12 0 0 1 22 -2 a9 9 0 0 1 4 21 z" />
      <Txt x={368} y={146} textAnchor="end" s={12}>الشبكات الأخرى</Txt>
      <Base c="caption-svg" x={190} y={200}>‏بدون Gateway تتواصل أجهزة VLAN داخليًا فقط</Base>
    </Frame>
  );
}
