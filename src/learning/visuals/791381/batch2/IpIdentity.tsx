import type { LearningVisualProps } from "../../types";

/**
 * «ما هو عنوان IP؟» (Book 791381, PDF 25) — an IP is a unique address for each device, like a house address: without
 * it the message never reaches the right place. The message on the left says «إلى 192.168.1.5» and reaches the one device
 * that owns that address. Motion: the packet goes through the network to that device only. Reduced motion ⇒ packet on the way.
 */
const DEVICES = [
  { y: 38, ip: "192.168.1.5", target: true },
  { y: 112, ip: "192.168.1.6", target: false },
  { y: 186, ip: "192.168.1.7", target: false },
];
const HUB = { x: 170, y: 112 }, DX = 254;   // DX = left edge of the devices

export default function IpIdentity({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 224"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <line className="eb-visual-link is-strong" x1="100" y1={HUB.y} x2={HUB.x} y2={HUB.y} />
      {DEVICES.map((d, i) => (
        <line key={i} className={"eb-visual-link" + (d.target ? " is-strong" : "")} x1={HUB.x} y1={HUB.y} x2={DX} y2={d.y} strokeDasharray={d.target ? undefined : "4 5"} style={d.target ? undefined : { stroke: "var(--eb-muted)" }} />
      ))}
      {!reducedMotion ? (
        <g className="eb-visual-packet">
          <rect x="-9" y="-8" width="18" height="16" rx="3" />
          <animateMotion dur="3.2s" repeatCount="indefinite" keyPoints="0;1;1" keyTimes="0;0.8;1" calcMode="linear" path={`M 96 ${HUB.y} L ${HUB.x} ${HUB.y} L ${DX + 14} ${DEVICES[0].y - 12}`} />
        </g>
      ) : <rect className="eb-visual-packet-static" x="214" y="56" width="18" height="16" rx="3" />}
      {/* the message with its destination address */}
      <rect className="eb-visual-node is-target" x="6" y={HUB.y - 30} width="104" height="60" rx="8" />
      <text className="eb-visual-node-label" x="58" y={HUB.y - 12} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>رسالة إلى</text>
      <text className="eb-visual-token" x="58" y={HUB.y + 12} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>192.168.1.5</text>
      <circle className="eb-visual-hub" cx={HUB.x} cy={HUB.y} r="34" />
      <text className="eb-visual-hub-label" x={HUB.x} y={HUB.y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 16 }}>شبكة</text>
      {DEVICES.map((d, i) => (
        <g key={"d" + i}>
          <rect className={"eb-visual-node" + (d.target ? " is-target" : "")} x={DX} y={d.y - 28} width="120" height="56" rx="8" />
          <text className="eb-visual-token" x={DX + 60} y={d.y - 10} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>{d.ip}</text>
          <text className="eb-visual-caption-svg" x={DX + 60} y={d.y + 13} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 13 }}>{d.target ? "العنوان نفسه: تصله" : "عنوان آخر"}</text>
        </g>
      ))}
    </svg>
  );
}
