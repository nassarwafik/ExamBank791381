import type { LearningVisualProps } from "../../types";
import { Base, Box, Frame, Wire, Link, Mid } from "../../kit";

/**
 * «DNS / HTTP / DHCP» (Book 791381, PDF 88) — the worked sequence when a student joins the network and opens
 * google.com: (1) DHCP hands the device an IP automatically, (2) DNS turns the name google.com into an IP address,
 * (3) HTTP fetches the web page. Three ordered steps, read from the right, with arrows between them and a marker that
 * advances along the numbers. Reduced motion ⇒ no marker; the numbers and arrows carry the order.
 */
const STEPS = [
  { en: "DHCP", ar: ["يمنح الجهاز", "عنوان IP", "تلقائيًا"] },
  { en: "DNS", ar: ["يحوّل الاسم", "google.com", "إلى عنوان IP"] },
  { en: "HTTP", ar: ["يجلب صفحة", "الويب", "من الخادم"] },
];
const W = 108, GAP = 22;
export default function DnsHttpDhcp({ reducedMotion, ...svg }: LearningVisualProps) {
  // RTL reading: step 1 on the right
  const xOf = (i: number) => 374 - (i + 1) * W - i * GAP, cOf = (i: number) => xOf(i) + W / 2;
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 172">
      <Wire c="link" x1={cOf(0)} y1={22} x2={cOf(2)} y2={22} />
      {/* the marker runs along the line, under the numbers, and rests at each step */}
      {!reducedMotion && (
        <circle className="eb-visual-hub-box" r={9}>
          <animateMotion dur="6s" repeatCount="indefinite" keyPoints="0;0;0.5;0.5;1;1" keyTimes="0;0.2;0.35;0.6;0.75;1" calcMode="linear" path={`M ${cOf(0)} 22 L ${cOf(2)} 22`} />
        </circle>
      )}
      {STEPS.map((s, i) => (
        <g key={s.en}>
          <circle className="eb-visual-dot" cx={cOf(i)} cy={22} r={15} />
          <Mid c="token is-inverse" x={cOf(i)} y={22} s={16}>{i + 1}</Mid>
          <Box c="seg is-v4" x={xOf(i)} y={46} w={W} h={118} />
          <Base c="row-label" x={cOf(i)} y={72} s={18}>{s.en}</Base>
          {s.ar.map((l, k) => <Base key={l} c="caption-svg" x={cOf(i)} y={100 + k * 22} s={14}>{l}</Base>)}
          {i < 2 && <Link d={`M ${xOf(i) - 3} 105 h ${-(GAP - 6)} m 7 -6 l -7 6 l 7 6`} />}
        </g>
      ))}
    </Frame>
  );
}
