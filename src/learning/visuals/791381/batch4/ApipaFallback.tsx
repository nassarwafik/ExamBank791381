import type { LearningVisualProps } from "../../types";

/**
 * «APIPA» (Book 791381, PDF 105) — when a client asks for automatic configuration but finds NO DHCP server to answer,
 * it falls back and gives ITSELF an APIPA address 169.254.x.x, which works only inside the local network. Motion
 * TEACHES it: the client sends a DHCP request toward the server, which does not answer (marked ✗), so no reply
 * returns; then the fallback address appears under the client. Reduced motion ⇒ a still frame with all three stages.
 * It deliberately does NOT claim normal internet connectivity.
 */
const Y = 64;
export default function ApipaFallback({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 190"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-caption-svg" x="190" y="42" textAnchor="middle" style={{ fontSize: 14 }}>أريد عنوان IP</text>
      <path className="eb-visual-link is-strong" fill="none" d={`M 96 ${Y} H 280 m -10 -6 l 10 6 l -10 6`} />
      {/* bounded causal cycle: the request goes out (nothing returns — no DHCP reply); on arrival the no-response mark
          appears; ONLY THEN the APIPA fallback is revealed; the next request waits for the fallback stage to finish. */}
      {!reducedMotion ? (
        <g className="eb-visual-packet"><rect x="-9" y="-7" width="18" height="14" rx="3" /><animateMotion id="apipaReq" begin="0s;apipaFallback.end" dur="1.4s" fill="freeze" path={`M 84 ${Y} L 300 ${Y}`} /></g>
      ) : (
        <rect className="eb-visual-packet-static" x="181" y={Y - 7} width="18" height="14" rx="3" />
      )}
      <rect className="eb-visual-node is-target" x="8" y={Y - 26} width="88" height="52" rx="8" />
      <text className="eb-visual-node-label" x="52" y={Y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 16 }}>جهازك</text>
      {/* DHCP server that does NOT answer */}
      <rect className="eb-visual-node" x="284" y={Y - 26} width="88" height="52" rx="8" strokeDasharray="6 5" style={{ stroke: "var(--eb-muted)" }} />
      <text className="eb-visual-node-label" x="328" y={Y - 9} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>خادم</text>
      <text className="eb-visual-node-label" x="328" y={Y + 11} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>DHCP</text>
      {/* the "no response" mark is HIDDEN until the request reaches the server (begins on apipaReq.end) */}
      <g data-noresp="1" opacity={reducedMotion ? 1 : 0}>
        <circle className="eb-visual-pin" cx="328" cy={Y - 38} r="12" />
        <path d={`M 323 ${Y - 43} l 10 10 M 333 ${Y - 43} l -10 10`} fill="none" style={{ stroke: "var(--eb-surface)", strokeWidth: 3 }} />
        <text className="eb-visual-node-label" x="328" y={Y + 48} textAnchor="middle" style={{ fontSize: 15, fill: "var(--eb-danger-tx)" }}>لا استجابة</text>
        {/* the no-response flash appears then RESETS to 0 (no fill=freeze), so it does not linger into the next request */}
        {!reducedMotion && <animate id="apipaNoResp" attributeName="opacity" begin="apipaReq.end" dur="1.4s" values="0;1;1;0" keyTimes="0;0.15;0.85;1" />}
      </g>
      {/* the APIPA fallback address is HIDDEN until the request has failed — revealed only after the no-response stage,
          never glowing from time zero. Reduced motion shows it statically. */}
      <g data-fallback="1" opacity={reducedMotion ? 1 : 0}>
        <text className="eb-visual-node-label" x="8" y={Y + 48} textAnchor="start" style={{ fontSize: 15 }}>يختار لنفسه عنوانًا:</text>
        <rect data-apipa="1" className="eb-visual-octet is-host" x="8" y={Y + 58} width="146" height="32" rx="6" style={{ strokeWidth: 2.5 }} />
        <text className="eb-visual-token is-octet" x="81" y={Y + 74} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 17 }}>169.254.10.7</text>
        {!reducedMotion && <animate id="apipaFallback" attributeName="opacity" begin="apipaNoResp.end" dur="2.4s" values="0;1;1;0" keyTimes="0;0.1;0.92;1" />}
      </g>
      <text className="eb-visual-caption-svg" x="190" y="180" textAnchor="middle" style={{ fontSize: 14 }}>حل مؤقت، يعمل داخل الشبكة المحلية فقط</text>
    </svg>
  );
}
