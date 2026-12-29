import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Frame, Group, Wire, Link, Msg, Show, Txt } from "../../kit";

/**
 * «أمر arp» (Book 791381, PDF 97) — ARP associates an IP address with the MAC address of the device that holds it;
 * `arp -a` lists the IP / MAC pairs a device has learned on its network. Motion TEACHES the association forming: the
 * device asks "who has this IP?", the neighbour answers with its MAC, and the pair stands in the table below. Reduced
 * motion ⇒ still markers on both arrows. Addresses are illustrative examples (not captured command output).
 */
const A = { x: 48, y: 74 };
const B = { x: 332, y: 74 };
const IP = "192.168.1.20";
const MAC = "B4:11:C2:07:9E:31";
export default function ArpAssociation({ reducedMotion, ...svg }: LearningVisualProps) {
  const node = (p: { x: number; y: number }, label: string) => (
    <g>
      <Cell c="node" x={p.x - 42} y={p.y - 30} w={84} h={60} s={16}>{label}</Cell>
    </g>
  );
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 210">
      <Base c="caption-svg" x={190} y={18} s={14}>سؤال للجميع: من صاحب هذا العنوان؟</Base>
      <Base c="token" x={190} y={38} s={14}>{IP}</Base>
      <Link d="M 90 56 H 286 m -9 -5 l 9 5 l -9 5" />
      <Link d="M 290 92 H 94 m 9 -5 l -9 5 l 9 5" />
      <Base c="caption-svg" x={190} y={118} s={14}>أنا، وهذا عنوان MAC الخاص بي</Base>
      {!reducedMotion ? (
        // Sequenced: the "who has this IP?" query travels the FULL leg to the neighbour; the MAC response begins only
        // when the query animation ENDS (arpQuery.end); the next query waits for the response to end. A packet is shown
        // only while it travels, so the response can never appear before the query is received.
        <>
          <Group data-mt="query" c="packet" opacity="0"><Show begin="0s;arpReply.end" dur="1.5s" /><Msg /><animateMotion id="arpQuery" begin="0s;arpReply.end" dur="1.5s" path="M 90 56 L 290 56" /></Group>
          <Group data-mt="reply" c="dot is-response" opacity="0"><Show begin="arpQuery.end" dur="1.5s" /><circle r={7} /><animateMotion id="arpReply" begin="arpQuery.end" dur="1.5s" path="M 290 92 L 90 92" /></Group>
        </>
      ) : (
        <>
          <Box c="packet-static" x={150} y={49} w={18} h={14} r={3} />
          <circle className="eb-visual-dot is-response" cx={220} cy={92} r={7} />
        </>
      )}
      {node(A, "جهازك")}
      {node(B, "الجار")}
      {/* the learned IP / MAC association (what arp -a shows) */}
      <Txt c="caption-svg" x={372} y={150} textAnchor="end" s={13.5}>ما تعلّمه جهازك، ويعرضه الأمر arp -a</Txt>
      <Box c="seg is-v4" x={6} y={160} w={368} h={44} />
      <Wire c="link" x1={160} y1={160} x2={160} y2={204} />
      <Txt c="caption-svg" x={16} y={182} textAnchor="start" dominantBaseline="central" s={13}>IP</Txt>
      <Txt c="token" x={40} y={182} textAnchor="start" dominantBaseline="central" s={14}>{IP}</Txt>
      <Txt c="caption-svg" x={170} y={182} textAnchor="start" dominantBaseline="central" s={13}>MAC</Txt>
      <Txt c="token" x={208} y={182} textAnchor="start" dominantBaseline="central" s={14}>{MAC}</Txt>
    </Frame>
  );
}
