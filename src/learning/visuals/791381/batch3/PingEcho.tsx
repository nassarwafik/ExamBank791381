import type { LearningVisualProps } from "../../types";

/**
 * «أمر ping» (Book 791381, PDF 93) — ping sends an ICMP echo REQUEST to a destination and waits for an echo REPLY;
 * the round trip measures the reach and the time to arrive (زمن الوصول). Motion TEACHES the round trip: a request packet
 * travels out to the destination, then a reply travels back. Reduced motion ⇒ still packets on each leg. No fabricated
 * command output — only the concept.
 */
export default function PingEcho({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  const node = (x: number, label: string) => (
    <g>
      <rect className="eb-visual-node" x={x - 40} y="44" width="80" height="72" rx="8" />
      <text className="eb-visual-node-label" x={x} y="80" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 16 }}>{label}</text>
    </g>
  );
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 168"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-row-label" x="190" y="22" textAnchor="middle" style={{ fontSize: 17 }}>ping</text>
      {/* request leg (top) and reply leg (bottom), each with its own direction */}
      <text className="eb-visual-caption-svg" x="190" y="48" textAnchor="middle" style={{ fontSize: 14 }}>طلب Echo Request</text>
      <path className="eb-visual-link is-strong" fill="none" d="M 88 62 H 290 m -10 -6 l 10 6 l -10 6" />
      <path className="eb-visual-link is-strong" fill="none" d="M 292 98 H 90 m 10 -6 l -10 6 l 10 6" />
      <text className="eb-visual-caption-svg" x="190" y="122" textAnchor="middle" style={{ fontSize: 14 }}>رد Echo Reply</text>
      {!reducedMotion ? (
        // Sequenced round trip: the request travels the FULL leg first; the reply begins only when the request
        // animation ENDS (pingReq.end), i.e. after it reaches the destination; the next request waits for the reply
        // to end (pingRep.end). Each packet is shown only while it travels: REQUEST → ARRIVAL → REPLY, repeating.
        <>
          <g data-mt="request" className="eb-visual-packet" opacity="0"><set attributeName="opacity" to="1" begin="0s;pingRep.end" dur="1.4s" /><rect x="-9" y="-7" width="18" height="14" rx="3" /><animateMotion id="pingReq" begin="0s;pingRep.end" dur="1.4s" path="M 88 62 L 296 62" /></g>
          <g data-mt="reply" className="eb-visual-dot is-response" opacity="0"><set attributeName="opacity" to="1" begin="pingReq.end" dur="1.4s" /><circle r="7" /><animateMotion id="pingRep" begin="pingReq.end" dur="1.4s" path="M 292 98 L 84 98" /></g>
        </>
      ) : (
        <>
          <rect className="eb-visual-packet-static" x="140" y="55" width="18" height="14" rx="3" />
          <circle className="eb-visual-dot is-response" cx="230" cy="98" r="7" />
        </>
      )}
      {node(46, "جهازك")}
      {node(334, "الوجهة")}
      <text className="eb-visual-caption-svg" x="190" y="156" textAnchor="middle" style={{ fontSize: 13.5 }}>زمن الوصول = من إرسال الطلب حتى عودة الرد</text>
    </svg>
  );
}
