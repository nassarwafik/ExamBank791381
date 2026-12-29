import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, End, Frame, Wire, Mid, Title } from "../../kit";

/**
 * «مثال DHCP على الراوتر» (Book 791381, PDF 171) — on 192.168.1.0/24 the example hands out ONLY 192.168.1.10 → 192.168.1.50;
 * .1–.9, .51–.253 and the gateway .254 are not handed out. The router itself plays both roles: DHCP server and Gateway. Static
 * diagram; no CLI command words (they arrive on the next pages). Bands are not to scale.
 */
const OK = "var(--eb-success-tx)", NO = "var(--eb-danger-tx)";
const OUTSIDE = [
  { id: "before", x: 8, w: 66, range: ".1 – .9", name: "✕ لا تُوزَّع" },
  { id: "after", x: 232, w: 82, range: ".51 – .253", name: "✕ لا تُوزَّع" },
  { id: "gateway", x: 318, w: 54, range: ".254", name: "البوابة" },
];
export default function DhcpPoolExcluded(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 224">
      <Title>‏توزيع عناوين الشبكة 192.168.1.0/24</Title>
      {OUTSIDE.map(b => (
        <g key={b.id} data-band={b.id}>
          <Cell c="node" x={b.x} y={36} w={b.w} h={56} r={6} strokeDasharray="5 3" style={{ stroke: "var(--eb-muted)" }} t="token" s={12}>{b.range}</Cell>
          <Base x={b.x + b.w / 2} y={110} s={12} style={{ fill: b.id === "gateway" ? undefined : NO }}>{b.name}</Base>
        </g>
      ))}
      <g data-band="pool">
        <Box x={78} y={36} w={150} h={56} r={6} style={{ fill: "var(--eb-success-bg)", stroke: OK, strokeWidth: 2.5 }} />
        <Mid c="token" x={153} y={54} s={13}>192.168.1.10</Mid>
        <Base x={153} y={110} s={12.5} style={{ fill: OK }}>✓ نطاق التوزيع</Base>
        <Mid c="token" x={153} y={76} s={13}>192.168.1.50</Mid>
        <End x={220} y={54} s={12}>من</End>
        <End x={220} y={76} s={12}>إلى</End>
      </g>
      {/* the router plays both roles */}
      <g data-band="router">
        <Wire x1={102} y1={160} x2={278} y2={160} />
        <Box c="router" x={124} y={134} w={132} h={52} r={7} />
        <Mid c="node-label is-inverse" x={190} y={150}>الراوتر</Mid>
        <Mid c="token is-inverse" x={190} y={171} s={13}>192.168.1.254</Mid>
        <Cell c="node is-target" x={8} y={145} w={96} h={30} r={6}>خادم DHCP</Cell>
        <Cell c="node is-target" x={276} y={145} w={96} h={30} r={6}>البوابة</Cell>
      </g>
      <Base c="caption-svg" x={190} y={210}>‏الراوتر نفسه يوزّع العناوين وهو بوابة الأجهزة</Base>
    </Frame>
  );
}
