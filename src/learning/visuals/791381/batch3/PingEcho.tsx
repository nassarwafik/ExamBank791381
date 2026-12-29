import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Frame, Group, Link, Msg, Show } from "../../kit";

/**
 * «أمر ping» (Book 791381, PDF 93) — ping sends an ICMP echo REQUEST to a destination and waits for an echo REPLY;
 * the round trip measures the reach and the time to arrive (زمن الوصول). Motion TEACHES the round trip: a request packet
 * travels out to the destination, then a reply travels back. Reduced motion ⇒ still packets on each leg. No fabricated
 * command output — only the concept.
 */
export default function PingEcho({ reducedMotion, ...svg }: LearningVisualProps) {
  const node = (x: number, label: string) => (
    <g>
      <Cell c="node" x={x - 40} y={44} w={80} h={72} s={16}>{label}</Cell>
    </g>
  );
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 168">
      <Base c="row-label" x={190} y={22} s={17}>ping</Base>
      {/* request leg (top) and reply leg (bottom), each with its own direction */}
      <Base c="caption-svg" x={190} y={48} s={14}>طلب Echo Request</Base>
      <Link d="M 88 62 H 290 m -10 -6 l 10 6 l -10 6" />
      <Link d="M 292 98 H 90 m 10 -6 l -10 6 l 10 6" />
      <Base c="caption-svg" x={190} y={122} s={14}>رد Echo Reply</Base>
      {!reducedMotion ? (
        // Sequenced round trip: the request travels the FULL leg first; the reply begins only when the request
        // animation ENDS (pingReq.end), i.e. after it reaches the destination; the next request waits for the reply
        // to end (pingRep.end). Each packet is shown only while it travels: REQUEST → ARRIVAL → REPLY, repeating.
        <>
          <Group data-mt="request" c="packet" opacity="0"><Show begin="0s;pingRep.end" dur="1.4s" /><Msg /><animateMotion id="pingReq" begin="0s;pingRep.end" dur="1.4s" path="M 88 62 L 296 62" /></Group>
          <Group data-mt="reply" c="dot is-response" opacity="0"><Show begin="pingReq.end" dur="1.4s" /><circle r={7} /><animateMotion id="pingRep" begin="pingReq.end" dur="1.4s" path="M 292 98 L 84 98" /></Group>
        </>
      ) : (
        <>
          <Box c="packet-static" x={140} y={55} w={18} h={14} r={3} />
          <circle className="eb-visual-dot is-response" cx={230} cy={98} r={7} />
        </>
      )}
      {node(46, "جهازك")}
      {node(334, "الوجهة")}
      <Base c="caption-svg" x={190} y={156} s={13.5}>زمن الوصول = من إرسال الطلب حتى عودة الرد</Base>
    </Frame>
  );
}
