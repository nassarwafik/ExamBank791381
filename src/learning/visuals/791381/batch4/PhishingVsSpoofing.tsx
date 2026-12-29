import type { ReactNode } from "react";
import type { LearningVisualProps } from "../../types";
import { Box, Cell, Frame, Group, Wire, Link, Mid, Msg, Stroke, Txt } from "../../kit";

/**
 * «Phishing / Spoofing» (Book 791381, PDF 111) — book-level concepts only. Phishing: a fake-looking message or site
 * deceives the USER into acting. Spoofing: an address/identity is FORGED so it appears to come from a trusted party.
 * Two rows keep it conceptual — no real brands, no realistic malicious links, no credential-harvesting mechanics.
 * Motion: in the Phishing row a fake message reaches the user; in the Spoofing row a message leaves a sender that wears a
 * forged identity. Reduced motion ⇒ still packets.
 */
const RED = { stroke: "var(--eb-danger)", strokeWidth: 2.5 };
export default function PhishingVsSpoofing({ reducedMotion, ...svg }: LearningVisualProps) {
  const row = (top: number, name: string, ar: string, to: string, from: ReactNode) => {
    const y = top + 66;
    return (
      <g>
        <Txt c="row-label" x={8} y={top + 18} textAnchor="start" s={17}>{name}</Txt>
        <Txt c="caption-svg" x={372} y={top + 18} textAnchor="end" s={14}>{ar}</Txt>
        <Link d={`M 132 ${y} H 270 m -10 -6 l 10 6 l -10 6`} />
        {!reducedMotion ? <Group c="packet"><Msg /><animateMotion dur="2.8s" repeatCount="indefinite" path={`M 120 ${y} L 286 ${y}`} /></Group>
          : <Box c="packet-static" x={190} y={y - 7} w={18} h={14} r={3} />}
        {from}
        <Cell c="node is-target" x={274} y={y - 28} w={98} h={56} s={16}>{to}</Cell>
      </g>
    );
  };
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 216">
      {/* ── Phishing — a fake message (an envelope) deceives the user ── */}
      {row(0, "Phishing", "تخدع المستخدم ليثق بها", "المستخدم", (
        <g data-phish="1">
          <Box c="node" x={8} y={38} w={124} h={56} style={RED} />
          <Stroke c="link" d="M 12 42 L 70 62 L 128 42" style={{ stroke: "var(--eb-danger)" }} />
          <Mid x={70} y={80} s={15}>رسالة مزيّفة</Mid>
        </g>
      ))}
      <Wire c="divider" x1={4} y1={106} x2={376} y2={106} />
      {/* ── Spoofing — the sender wears a forged identity ── */}
      {row(112, "Spoofing", "تزييف الهوية لتبدو من جهة موثوقة", "المستقبِل", (
        <g>
          <Box c="node" x={8} y={150} w={124} h={56} />
          <Mid x={70} y={163} s={15}>المرسِل</Mid>
          <g data-forged="1">
            <Box c="node" x={14} y={176} w={112} h={25} r={5} strokeDasharray="5 3" style={RED} />
            <Mid x={70} y={188.5} s={14} f="danger-tx">هوية مزيّفة</Mid>
          </g>
        </g>
      ))}
    </Frame>
  );
}
