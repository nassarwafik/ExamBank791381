import type { LearningVisualProps } from "../../types";
import { Base, Box, Frame, Wire, Mid, Txt } from "../../kit";

/**
 * «IPv4 و IPv6» (Book 791381, PDF 26) — a comparison: IPv4 is 32 bits in 4 numeric octets (192.168.1.5) while IPv6
 * is 128 bits in 8 hex groups (2001:db8::1). Each box of a row holds its own part of the page's example address, so the
 * student counts 4 parts against 8. Motion: a soft emphasis sweeps the boxes. Reduced motion ⇒ both rows static.
 */
function Row({ label, parts, gap, cls, token, meta, reducedMotion, delay }:
  { label: string; parts: string[]; gap: number; cls: string; token: string; meta: string; reducedMotion: boolean; delay: number }) {
  const w = (364 - (parts.length - 1) * gap) / parts.length;
  return (
    <>
      <Txt c="row-label" x={8} y={0} textAnchor="start" s={17}>{label}</Txt>
      <Txt c="token" x={372} y={0} textAnchor="end" s={16}>{token}</Txt>
      {parts.map((p, i) => {
        const x = 8 + i * (w + gap);
        return (
          <g key={i}>
            <Box c={"seg " + cls + (reducedMotion ? "" : " eb-visual-glow-anim")} x={x} y={12} w={w} h={36} r={4} style={reducedMotion ? undefined : { animationDelay: `${delay + i * 0.15}s` }} />
            <Mid c="token" x={x + w / 2} y={30} s={parts.length > 4 ? 14 : 17} f="text-heading">{p}</Mid>
          </g>
        );
      })}
      <Base c="caption-svg" x={190} y={68} s={13.5}>{meta}</Base>
    </>
  );
}

export default function Ipv4VsIpv6({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 212">
      <g transform="translate(0 24)"><Row label="IPv4" parts={["192", "168", "1", "5"]} gap={10} cls="is-v4" token="192.168.1.5" meta="4 مقاطع من الأرقام فقط، طولها 32 بت" reducedMotion={reducedMotion} delay={0} /></g>
      <Wire c="divider" x1={8} y1={106} x2={372} y2={106} />
      <g transform="translate(0 134)"><Row label="IPv6" parts={["2001", "0db8", "0", "0", "0", "0", "0", "1"]} gap={6} cls="is-v6" token="2001:db8::1" meta="8 مجموعات من أرقام وحروف، طولها 128 بت" reducedMotion={reducedMotion} delay={0.6} /></g>
    </Frame>
  );
}
