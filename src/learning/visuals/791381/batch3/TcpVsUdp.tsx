import type { LearningVisualProps } from "../../types";

/**
 * «TCP و UDP» (Book 791381, PDF 84) — TCP is reliable: it confirms the data arrived complete and in order (suited to
 * web, mail, files); UDP is fast with no confirmation (suited to live streaming and games). Two rows: TCP sends a packet,
 * then receives an acknowledgement back; UDP fires packets one way. Motion shows each flow. Reduced motion ⇒ still packets.
 */
export default function TcpVsUdp({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  const ends = (y: number) => [["المرسِل", 43], ["المستقبِل", 337]].map(([l, x]) => (
    <g key={l}>
      <rect className="eb-visual-node" x={+x - 38} y={y - 30} width="76" height="60" rx="8" />
      <text className="eb-visual-node-label" x={x} y={y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>{l}</text>
    </g>
  ));
  const head = (top: number, name: string, ar: string, fit: string) => (
    <>
      <text className="eb-visual-row-label" x="8" y={top} textAnchor="start" style={{ fontSize: 18 }}>{name}</text>
      <text className="eb-visual-node-label" x="372" y={top} textAnchor="end" style={{ fontSize: 15 }}>{ar}</text>
      <text className="eb-visual-caption-svg" x="372" y={top + 99} textAnchor="end" style={{ fontSize: 14 }}>{fit}</text>
    </>
  );
  const box = <rect x="-8" y="-6" width="16" height="12" rx="2" />;
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 250"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {head(18, "TCP", "موثوق: يتأكّد من الوصول", "مناسب: الويب، البريد، الملفات")}
      <text className="eb-visual-caption-svg" x="190" y="43" textAnchor="middle" style={{ fontSize: 13 }}>بيانات</text>
      <path className="eb-visual-link is-strong" fill="none" d="M 81 54 H 297 m -9 -5 l 9 5 l -9 5" />
      <path className="eb-visual-link is-strong" fill="none" d="M 299 76 H 83 m 9 -5 l -9 5 l 9 5" />
      <text className="eb-visual-caption-svg" x="190" y="98" textAnchor="middle" style={{ fontSize: 13 }}>تأكيد الوصول ACK</text>
      <line className="eb-visual-divider" x1="4" y1="126" x2="376" y2="126" />
      {head(146, "UDP", "سريع: بلا تأكيد", "مناسب: بث مباشر، ألعاب")}
      <text className="eb-visual-caption-svg" x="190" y="180" textAnchor="middle" style={{ fontSize: 13 }}>بيانات</text>
      <path className="eb-visual-link is-strong" fill="none" d="M 81 193 H 297 m -9 -5 l 9 5 l -9 5" />
      {!reducedMotion ? (
        <>
          {/* TCP is SEQUENCED (send → receive → acknowledge): the data travels the FULL leg first; the ACK begins
              only when the data animation ENDS (tcpData.end); the next data waits for the ACK to end (tcpAck.end). */}
          <g data-mt="tcp-data" className="eb-visual-packet" opacity="0"><set attributeName="opacity" to="1" begin="0s;tcpAck.end" dur="1.8s" />{box}<animateMotion id="tcpData" begin="0s;tcpAck.end" dur="1.8s" path="M 76 54 L 304 54" /></g>
          <g data-mt="tcp-ack" className="eb-visual-dot is-response" opacity="0"><set attributeName="opacity" to="1" begin="tcpData.end" dur="1.8s" /><circle r="7" /><animateMotion id="tcpAck" begin="tcpData.end" dur="1.8s" path="M 304 76 L 76 76" /></g>
          {/* UDP: fast, independent, no acknowledgement */}
          {["0s", "0.6s", "1.2s"].map(b => <g key={b} data-mt="udp" className="eb-visual-packet" opacity="0"><set attributeName="opacity" to="1" begin={b} />{box}<animateMotion dur="1.8s" begin={b} repeatCount="indefinite" path="M 76 193 L 304 193" /></g>)}
        </>
      ) : (
        <>
          <rect className="eb-visual-packet-static" x="130" y="48" width="16" height="12" rx="2" />
          <circle className="eb-visual-dot is-response" cx="236" cy="76" r="7" />
          {[116, 182, 248].map(x => <rect key={x} className="eb-visual-packet-static" x={x} y="187" width="16" height="12" rx="2" />)}
        </>
      )}
      {ends(65)}
      {ends(193)}
    </svg>
  );
}
