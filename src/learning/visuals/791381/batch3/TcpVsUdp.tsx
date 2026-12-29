import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Frame, Group, Wire, Link, Msg, Show, Txt } from "../../kit";

/**
 * «TCP و UDP» (Book 791381, PDF 84) — TCP is reliable: it confirms the data arrived complete and in order (suited to
 * web, mail, files); UDP is fast with no confirmation (suited to live streaming and games). Two rows: TCP sends a packet,
 * then receives an acknowledgement back; UDP fires packets one way. Motion shows each flow. Reduced motion ⇒ still packets.
 */
export default function TcpVsUdp({ reducedMotion, ...svg }: LearningVisualProps) {
  const ends = (y: number) => [["المرسِل", 43], ["المستقبِل", 337]].map(([l, x]) => (
    <g key={l}>
      <Cell c="node" x={+x - 38} y={y - 30} w={76} h={60} s={15}>{l}</Cell>
    </g>
  ));
  const head = (top: number, name: string, ar: string, fit: string) => (
    <>
      <Txt c="row-label" x={8} y={top} textAnchor="start" s={18}>{name}</Txt>
      <Txt x={372} y={top} textAnchor="end" s={15}>{ar}</Txt>
      <Txt c="caption-svg" x={372} y={top + 99} textAnchor="end" s={14}>{fit}</Txt>
    </>
  );
  const box = <Msg w={16} h={12} r={2} />;
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 250">
      {head(18, "TCP", "موثوق: يتأكّد من الوصول", "مناسب: الويب، البريد، الملفات")}
      <Base c="caption-svg" x={190} y={43} s={13}>بيانات</Base>
      <Link d="M 81 54 H 297 m -9 -5 l 9 5 l -9 5" />
      <Link d="M 299 76 H 83 m 9 -5 l -9 5 l 9 5" />
      <Base c="caption-svg" x={190} y={98} s={13}>تأكيد الوصول ACK</Base>
      <Wire c="divider" x1={4} y1={126} x2={376} y2={126} />
      {head(146, "UDP", "سريع: بلا تأكيد", "مناسب: بث مباشر، ألعاب")}
      <Base c="caption-svg" x={190} y={180} s={13}>بيانات</Base>
      <Link d="M 81 193 H 297 m -9 -5 l 9 5 l -9 5" />
      {!reducedMotion ? (
        <>
          {/* TCP is SEQUENCED (send → receive → acknowledge): the data travels the FULL leg first; the ACK begins
              only when the data animation ENDS (tcpData.end); the next data waits for the ACK to end (tcpAck.end). */}
          <Group data-mt="tcp-data" c="packet" opacity="0"><Show begin="0s;tcpAck.end" dur="1.8s" />{box}<animateMotion id="tcpData" begin="0s;tcpAck.end" dur="1.8s" path="M 76 54 L 304 54" /></Group>
          <Group data-mt="tcp-ack" c="dot is-response" opacity="0"><Show begin="tcpData.end" dur="1.8s" /><circle r={7} /><animateMotion id="tcpAck" begin="tcpData.end" dur="1.8s" path="M 304 76 L 76 76" /></Group>
          {/* UDP: fast, independent, no acknowledgement */}
          {["0s", "0.6s", "1.2s"].map(b => <Group key={b} data-mt="udp" c="packet" opacity="0"><Show begin={b} />{box}<animateMotion dur="1.8s" begin={b} repeatCount="indefinite" path="M 76 193 L 304 193" /></Group>)}
        </>
      ) : (
        <>
          <Box c="packet-static" x={130} y={48} w={16} h={12} r={2} />
          <circle className="eb-visual-dot is-response" cx={236} cy={76} r={7} />
          {[116, 182, 248].map(x => <Box key={x} c="packet-static" x={x} y={187} w={16} h={12} r={2} />)}
        </>
      )}
      {ends(65)}
      {ends(193)}
    </Frame>
  );
}
