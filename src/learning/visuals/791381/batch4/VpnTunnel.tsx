import type { LearningVisualProps } from "../../types";

/**
 * «VPN» (Book 791381, PDF 113) — a VPN creates a secure connection over the internet and encrypts the data while it
 * is in transit; it suits remote work and public/untrusted Wi-Fi. Motion TEACHES it: the data travels from the remote
 * device through an ENCRYPTED TUNNEL that crosses the public/untrusted zone and reaches the trusted network — the
 * packet visibly stays inside the tunnel the whole way across the untrusted area. Reduced motion ⇒ a still packet
 * inside the tunnel. The book says the real IP is only partially hidden, so no claim of complete anonymity is made.
 */
const Y = 83;
export default function VpnTunnel({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  const end = (x: number, lines: string[]) => (
    <g>
      <rect className="eb-visual-node" x={x - 38} y={Y - 28} width="76" height="56" rx="8" />
      {lines.map((l, i) => <text key={l} className="eb-visual-node-label" x={x} y={Y + (lines.length > 1 ? -10 + i * 20 : 0)} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>{l}</text>)}
    </g>
  );
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 186"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {/* public / untrusted zone the traffic must cross */}
      <rect data-untrusted="1" className="eb-visual-zone" x="92" y="6" width="196" height="134" rx="12" style={{ stroke: "var(--eb-danger)" }} />
      <text className="eb-visual-zone-label" x="190" y="28" textAnchor="middle" style={{ fontSize: 14, fill: "var(--eb-danger-tx)" }}>شبكة عامة غير موثوقة</text>
      {/* the encrypted tunnel crossing the untrusted zone */}
      <text className="eb-visual-node-label" x="190" y="56" textAnchor="middle" style={{ fontSize: 15 }}>نفق مشفّر</text>
      <rect data-tunnel="1" className="eb-visual-seg is-v4" x="70" y={Y - 17} width="240" height="34" rx="6" style={{ strokeWidth: 2.5 }} />
      {/* data stays INSIDE the tunnel across the untrusted zone */}
      {!reducedMotion ? (
        <g className="eb-visual-packet"><rect x="-9" y="-7" width="18" height="14" rx="3" /><animateMotion dur="3.4s" repeatCount="indefinite" path="M 74 83 L 306 83" /></g>
      ) : (
        <rect className="eb-visual-packet-static" x="124" y={Y - 7} width="18" height="14" rx="3" />
      )}
      <path d={`M 184 ${Y - 1} v -4 a 6 6 0 0 1 12 0 v 4`} fill="none" style={{ stroke: "var(--eb-primary)", strokeWidth: 3 }} />
      <rect className="eb-visual-router" x="179" y={Y - 2} width="22" height="14" rx="3" />
      <text className="eb-visual-caption-svg" x="190" y="124" textAnchor="middle" style={{ fontSize: 13.5 }}>البيانات مشفّرة هنا</text>
      {end(44, ["جهازك"])}
      {end(336, ["وجهة", "موثوقة"])}
      <text className="eb-visual-caption-svg" x="190" y="160" textAnchor="middle" style={{ fontSize: 13.5 }}>مناسب للعمل عن بُعد وشبكات Wi-Fi العامة</text>
      <text className="eb-visual-caption-svg" x="190" y="180" textAnchor="middle" style={{ fontSize: 13.5 }}>يخفي عنوان IP الحقيقي جزئيًا</text>
    </svg>
  );
}
