import type { LearningVisualProps } from "../../types";

/**
 * «عنوان خاص وعنوان عام» (Book 791381, PDF 30) — private addresses (192.168.1.x) live inside the local network only. The
 * router stands on the border and faces the internet with ONE public address (203.0.113.7, a documentation address), and
 * the page's public example 8.8.8.8 belongs to a server on the internet. Motion: a packet goes from a computer through the
 * router to that server. Reduced motion ⇒ the packet rests between the router and the internet.
 */
const HOSTS = [{ y: 62, ip: "192.168.1.5" }, { y: 108, ip: "192.168.1.6" }, { y: 154, ip: "192.168.1.20" }];
const Y = 108, RX = 196;   // the router, on the border

export default function PrivatePublicIp({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 194"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {/* the local network, with its title above the first computer */}
      <rect className="eb-visual-zone" x="4" y="6" width="136" height="180" rx="12" />
      <text className="eb-visual-zone-label" x="72" y="28" textAnchor="middle" style={{ fontSize: 13 }}>شبكة محلية — خاصة</text>
      {/* the internet, with the public server inside it */}
      <rect className="eb-visual-seg is-v6" x="280" y="38" width="96" height="140" rx="22" />
      <text className="eb-visual-node-label" x="328" y="62" textAnchor="middle" style={{ fontSize: 15 }}>الإنترنت</text>
      {HOSTS.map((h, i) => <line key={i} className="eb-visual-link" x1="122" y1={h.y} x2={RX} y2={Y} />)}
      <path className="eb-visual-link is-strong" fill="none" d={`M ${RX} ${Y} H 289 m -9 -5 l 9 5 l -9 5`} />
      {!reducedMotion ? (
        <g className="eb-visual-packet"><rect x="-9" y="-8" width="18" height="16" rx="3" />
          <animateMotion dur="3.4s" repeatCount="indefinite" path={`M 118 ${HOSTS[0].y} L ${RX} ${Y} L 296 ${Y}`} />
        </g>
      ) : <rect className="eb-visual-packet-static" x="246" y={Y - 8} width="18" height="16" rx="3" />}
      {HOSTS.map((h, i) => (
        <g key={"h" + i}>
          <rect className="eb-visual-node" x="12" y={h.y - 18} width="120" height="36" rx="7" />
          <text className="eb-visual-token" x="72" y={h.y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>{h.ip}</text>
        </g>
      ))}
      <rect className="eb-visual-router" x={RX - 32} y={Y - 24} width="64" height="48" rx="8" />
      <text className="eb-visual-node-label is-inverse" x={RX} y={Y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 16 }}>راوتر</text>
      <text className="eb-visual-token" x="210" y={Y + 45} textAnchor="middle" style={{ fontSize: 14 }}>203.0.113.7</text>
      <text className="eb-visual-caption-svg" x="210" y={Y + 64} textAnchor="middle" style={{ fontSize: 13 }}>عنوانه العام</text>
      <rect className="eb-visual-node is-target" x="292" y={Y - 28} width="72" height="56" rx="8" />
      <text className="eb-visual-caption-svg" x="328" y={Y - 11} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 13 }}>سيرفر</text>
      <text className="eb-visual-token" x="328" y={Y + 11} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>8.8.8.8</text>
      <text className="eb-visual-caption-svg" x="328" y={Y + 53} textAnchor="middle" style={{ fontSize: 13 }}>عنوان عام</text>
    </svg>
  );
}
