import type { LearningVisualProps } from "../../types";
import { Base, Cell, Frame, Link, Stroke, Txt } from "../../kit";

/**
 * «قناع الشبكة Subnet Mask» (Book 791381, PDF 37) — the mask tells which octets are the NETWORK part (255) and which
 * are the HOST part (0). Faithful example IP 192.168.1.100 with mask 255.255.255.0 → network 192.168.1, host 100.
 * Two named rows as in the page's table, and a bracket that names each part. Motion: the network octets light up in turn.
 * Reduced motion ⇒ static highlight.
 */
const IP = [192, 168, 1, 100];
const MASK = [255, 255, 255, 0];
const X0 = 58, CW = 72, GAP = 8;

export default function SubnetMask({ reducedMotion, ...svg }: LearningVisualProps) {
  const netEnd = X0 + 3 * CW + 2 * GAP, hostX = X0 + 3 * (CW + GAP);
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 156">
      <Txt c="row-label" x={6} y={68} textAnchor="start" dominantBaseline="central" s={16}>IP</Txt>
      <Txt c="row-label" x={6} y={120} textAnchor="start" dominantBaseline="central" s={16}>Mask</Txt>
      {/* the two parts, bracketed */}
      <Link d={`M ${X0} 40 v -8 H ${netEnd} v 8`} />
      <Stroke c="link" d={`M ${hostX} 40 v -8 h ${CW} v 8`} style={{ stroke: "var(--eb-success)", strokeWidth: 2.5 }} />
      <Base x={(X0 + netEnd) / 2} y={21} s={15}>جزء الشبكة</Base>
      <Base x={hostX + CW / 2} y={21} s={15}>جزء الجهاز</Base>
      {IP.map((v, i) => {
        const x = X0 + i * (CW + GAP), network = MASK[i] === 255;
        const anim = network && !reducedMotion ? " eb-visual-glow-anim" : "";
        return (
          <g key={i}>
            <Cell c={"octet" + (network ? " is-network" : " is-host") + anim} x={x} y={46} w={CW} h={44} r={6}
              style={anim ? { animationDelay: `${i * 0.3}s` } : undefined} t="token is-octet" s={18}>{v}</Cell>
            <Cell c={"octet" + (network ? " is-network" : " is-host")} x={x} y={98} w={CW} h={44} r={6} strokeDasharray="5 4" t="mask-cell" s={18}>{MASK[i]}</Cell>
          </g>
        );
      })}
    </Frame>
  );
}
