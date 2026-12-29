import type { LearningVisualProps } from "../../types";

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
export default function ArpAssociation({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  const node = (p: { x: number; y: number }, label: string) => (
    <g>
      <rect className="eb-visual-node" x={p.x - 42} y={p.y - 30} width="84" height="60" rx="8" />
      <text className="eb-visual-node-label" x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 16 }}>{label}</text>
    </g>
  );
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 210"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-caption-svg" x="190" y="18" textAnchor="middle" style={{ fontSize: 14 }}>من صاحب هذا العنوان؟</text>
      <text className="eb-visual-token" x="190" y="38" textAnchor="middle" style={{ fontSize: 14 }}>{IP}</text>
      <path className="eb-visual-link is-strong" fill="none" d="M 90 56 H 286 m -9 -5 l 9 5 l -9 5" />
      <path className="eb-visual-link is-strong" fill="none" d="M 290 92 H 94 m 9 -5 l -9 5 l 9 5" />
      <text className="eb-visual-caption-svg" x="190" y="118" textAnchor="middle" style={{ fontSize: 14 }}>أنا، وهذا عنوان MAC الخاص بي</text>
      {!reducedMotion ? (
        // Sequenced: the "who has this IP?" query travels the FULL leg to the neighbour; the MAC response begins only
        // when the query animation ENDS (arpQuery.end); the next query waits for the response to end. A packet is shown
        // only while it travels, so the response can never appear before the query is received.
        <>
          <g data-mt="query" className="eb-visual-packet" opacity="0"><set attributeName="opacity" to="1" begin="0s;arpReply.end" dur="1.5s" /><rect x="-9" y="-7" width="18" height="14" rx="3" /><animateMotion id="arpQuery" begin="0s;arpReply.end" dur="1.5s" path="M 90 56 L 290 56" /></g>
          <g data-mt="reply" className="eb-visual-dot is-response" opacity="0"><set attributeName="opacity" to="1" begin="arpQuery.end" dur="1.5s" /><circle r="7" /><animateMotion id="arpReply" begin="arpQuery.end" dur="1.5s" path="M 290 92 L 90 92" /></g>
        </>
      ) : (
        <>
          <rect className="eb-visual-packet-static" x="150" y="49" width="18" height="14" rx="3" />
          <circle className="eb-visual-dot is-response" cx="220" cy="92" r="7" />
        </>
      )}
      {node(A, "جهازك")}
      {node(B, "الجار")}
      {/* the learned IP / MAC association (what arp -a shows) */}
      <text className="eb-visual-caption-svg" x="372" y="150" textAnchor="end" style={{ fontSize: 13.5 }}>ما تعلّمه جهازك، ويعرضه الأمر arp -a</text>
      <rect className="eb-visual-seg is-v4" x="6" y="160" width="368" height="44" rx="8" />
      <line className="eb-visual-link" x1="160" y1="160" x2="160" y2="204" />
      <text className="eb-visual-caption-svg" x="16" y="182" textAnchor="start" dominantBaseline="central" style={{ fontSize: 13 }}>IP</text>
      <text className="eb-visual-token" x="40" y="182" textAnchor="start" dominantBaseline="central" style={{ fontSize: 14 }}>{IP}</text>
      <text className="eb-visual-caption-svg" x="170" y="182" textAnchor="start" dominantBaseline="central" style={{ fontSize: 13 }}>MAC</text>
      <text className="eb-visual-token" x="208" y="182" textAnchor="start" dominantBaseline="central" style={{ fontSize: 14 }}>{MAC}</text>
    </svg>
  );
}
