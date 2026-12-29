import type { LearningVisualProps } from "../../types";

/**
 * «استخدامات MAC Address» (Book 791381, PDF 65) — inside a local network the frame is delivered by MAC address: the
 * Switch uses it to send the data to the intended device. Faithful: a frame that carries «إلى B4:11:C2:07:9E:31» leaves
 * PC1, passes the Switch, and is delivered to PC2, whose network card has that same address. Motion: the frame travels
 * PC1 → Switch → PC2. Reduced motion ⇒ the frame rests between the Switch and PC2.
 */
const MAC1 = "A0:02:AF:2D:10:22", MAC2 = "B4:11:C2:07:9E:31";
const Y = 82;
export default function MacFrameDelivery({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  const pc = (x: number, label: string, tag: string, target: boolean) => (
    <g>
      <rect className={"eb-visual-node" + (target ? " is-target" : "")} x={x - 42} y={Y - 30} width="84" height="60" rx="8" />
      <text className="eb-visual-node-label" x={x} y={Y - 11} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 16 }}>{label}</text>
      <text className="eb-visual-caption-svg" x={x} y={Y + 12} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 13 }}>{tag}</text>
    </g>
  );
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 188"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <path className="eb-visual-link is-strong" fill="none" d={`M 90 ${Y} H 150 m -9 -5 l 9 5 l -9 5`} />
      <path className="eb-visual-link is-strong" fill="none" d={`M 190 ${Y} H 286 m -9 -5 l 9 5 l -9 5`} />
      {!reducedMotion ? (
        <g className="eb-visual-packet"><rect x="-12" y="-9" width="24" height="18" rx="3" /><animateMotion dur="3.4s" repeatCount="indefinite" keyPoints="0;1;1" keyTimes="0;0.85;1" calcMode="linear" path={`M 76 ${Y} L 304 ${Y}`} /></g>
      ) : (
        <rect className="eb-visual-packet-static" x="242" y={Y - 9} width="24" height="18" rx="3" />
      )}
      {/* each network card's address stands above its own computer */}
      <text className="eb-visual-caption-svg" x="6" y="18" textAnchor="start" style={{ fontSize: 13 }}>MAC</text>
      <text className="eb-visual-token" x="6" y="40" textAnchor="start" style={{ fontSize: 14 }}>{MAC1}</text>
      <text className="eb-visual-caption-svg" x="374" y="18" textAnchor="end" style={{ fontSize: 13 }}>MAC</text>
      <text className="eb-visual-token" x="374" y="40" textAnchor="end" style={{ fontSize: 14 }}>{MAC2}</text>
      {pc(48, "PC1", "المرسِل", false)}
      {pc(332, "PC2", "المستقبِل", true)}
      <rect className="eb-visual-switch-box" x="152" y={Y - 26} width="76" height="52" rx="8" />
      <text className="eb-visual-node-label is-inverse" x="190" y={Y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 16 }}>Switch</text>
      {/* what the frame carries, opened up */}
      <rect className="eb-visual-seg is-v4" x="6" y="132" width="368" height="46" rx="8" />
      <text className="eb-visual-caption-svg" x="364" y="155" textAnchor="end" dominantBaseline="central" style={{ fontSize: 14 }}>الإطار يحمل MAC الهدف</text>
      <text className="eb-visual-token" x="16" y="155" textAnchor="start" dominantBaseline="central" style={{ fontSize: 15 }}>{MAC2}</text>
    </svg>
  );
}
