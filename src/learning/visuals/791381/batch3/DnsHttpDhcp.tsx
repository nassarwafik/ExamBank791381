import type { LearningVisualProps } from "../../types";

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
export default function DnsHttpDhcp({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  // RTL reading: step 1 on the right
  const xOf = (i: number) => 374 - (i + 1) * W - i * GAP, cOf = (i: number) => xOf(i) + W / 2;
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 172"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <line className="eb-visual-link" x1={cOf(0)} y1="22" x2={cOf(2)} y2="22" />
      {/* the marker runs along the line, under the numbers, and rests at each step */}
      {!reducedMotion && (
        <circle className="eb-visual-hub-box" r="9">
          <animateMotion dur="6s" repeatCount="indefinite" keyPoints="0;0;0.5;0.5;1;1" keyTimes="0;0.2;0.35;0.6;0.75;1" calcMode="linear" path={`M ${cOf(0)} 22 L ${cOf(2)} 22`} />
        </circle>
      )}
      {STEPS.map((s, i) => (
        <g key={s.en}>
          <circle className="eb-visual-dot" cx={cOf(i)} cy="22" r="15" />
          <text className="eb-visual-token is-inverse" x={cOf(i)} y="22" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 16 }}>{i + 1}</text>
          <rect className="eb-visual-seg is-v4" x={xOf(i)} y="46" width={W} height="118" rx="8" />
          <text className="eb-visual-row-label" x={cOf(i)} y="72" textAnchor="middle" style={{ fontSize: 18 }}>{s.en}</text>
          {s.ar.map((l, k) => <text key={l} className="eb-visual-caption-svg" x={cOf(i)} y={100 + k * 22} textAnchor="middle" style={{ fontSize: 14 }}>{l}</text>)}
          {i < 2 && <path className="eb-visual-link is-strong" fill="none" d={`M ${xOf(i) - 3} 105 h ${-(GAP - 6)} m 7 -6 l -7 6 l 7 6`} />}
        </g>
      ))}
    </svg>
  );
}
