import type { LearningVisualProps } from "../../types";

/**
 * «SSL / TLS و HTTPS» (Book 791381, PDF 114) — SSL/TLS protects the communication between the browser and the server;
 * HTTPS is simply HTTP plus that security layer. The visual shows the browser↔server exchange crossing a protected
 * (locked/encrypted) channel, and the conceptual equation HTTP + security = HTTPS. Motion TEACHES it: the request crosses
 * the secure channel from browser to server and the answer comes back inside it. Reduced motion ⇒ a still packet in the
 * channel. No TLS handshake, certificate, cipher-suite or key detail (not on this page).
 */
const Y = 58;
export default function HttpsSecureChannel({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  const chip = (x: number, w: number, label: string, cls: string) => (
    <g><rect className={"eb-visual-seg " + cls} x={x} y="104" width={w} height="40" rx="7" /><text className="eb-visual-token" x={x + w / 2} y="124" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 17 }}>{label}</text></g>
  );
  const sign = (x: number, s: string) => <text className="eb-visual-row-label" x={x} y="124" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 20 }}>{s}</text>;
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 152"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {/* secure channel */}
      <text className="eb-visual-node-label" x="190" y="22" textAnchor="middle" style={{ fontSize: 15 }}>قناة محميّة (SSL/TLS)</text>
      <rect data-secure="1" className="eb-visual-seg is-v4" x="76" y={Y - 20} width="228" height="40" rx="6" style={{ strokeWidth: 2.5 }} />
      {!reducedMotion ? (
        <g className="eb-visual-packet"><rect x="-9" y="-7" width="18" height="14" rx="3" /><animateMotion dur="3.6s" repeatCount="indefinite" keyPoints="0;1;0" keyTimes="0;0.5;1" calcMode="linear" path={`M 78 ${Y} L 302 ${Y}`} /></g>
      ) : (
        <rect className="eb-visual-packet-static" x="126" y={Y - 7} width="18" height="14" rx="3" />
      )}
      {/* the lock of the channel */}
      <path d={`M 183 ${Y - 2} v -5 a 7 7 0 0 1 14 0 v 5`} fill="none" style={{ stroke: "var(--eb-primary)", strokeWidth: 3 }} />
      <rect className="eb-visual-router" x="178" y={Y - 3} width="24" height="16" rx="3" />
      {([["المتصفّح", 48], ["الخادم", 332]] as const).map(([l, x]) => (
        <g key={l}>
          <rect className="eb-visual-node" x={x - 42} y={Y - 26} width="84" height="52" rx="8" />
          <text className="eb-visual-node-label" x={x} y={Y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 16 }}>{l}</text>
        </g>
      ))}
      {/* the conceptual equation HTTP + security = HTTPS */}
      {chip(6, 92, "HTTP", "is-v6")}
      {sign(114, "+")}
      {chip(130, 108, "SSL/TLS", "is-v4")}
      {sign(254, "=")}
      {chip(270, 104, "HTTPS", "is-v4")}
    </svg>
  );
}
