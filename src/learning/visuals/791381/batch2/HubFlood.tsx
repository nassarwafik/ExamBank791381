import type { LearningVisualProps } from "../../types";

/**
 * «جهاز Hub» (Book 791381, PDF 50) — a hub sends incoming data to EVERY port; only the intended device uses it, the
 * others ignore it (المرسل ثم Hub ثم جهاز يستعملها وجهازان يتجاهلانها). Motion is causal: one frame goes from the sender PC1 to
 * the hub, and only then a copy leaves on each of the three ports at once. Reduced motion ⇒ a frame shown on every link.
 */
const PORTS = [
  { y: 36, name: "PC2", use: false },
  { y: 106, name: "PC3", use: true },
  { y: 176, name: "PC4", use: false },
];
const HUB = { x: 158, y: 106 }, PX = 264;   // PX = left edge of the receivers
/** an arrow from (x1,y1) to (x2,y2) */
const arrow = (x1: number, y1: number, x2: number, y2: number) => {
  const a = Math.atan2(y2 - y1, x2 - x1), h = (s: number) => `${x2 - 10 * Math.cos(a + s)} ${y2 - 10 * Math.sin(a + s)}`;
  return `M ${x1} ${y1} L ${x2} ${y2} M ${h(0.5)} L ${x2} ${y2} L ${h(-0.5)}`;
};

export default function HubFlood({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  const frame = <rect x="-9" y="-7" width="18" height="14" rx="3" />;
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 212"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <path className="eb-visual-link is-strong" fill="none" d={arrow(76, HUB.y, HUB.x - 34, HUB.y)} />
      {PORTS.map((p, i) => <path key={"l" + i} className="eb-visual-link is-strong" fill="none" d={arrow(HUB.x, HUB.y, PX - 2, p.y)} />)}
      {!reducedMotion ? (
        <>
          <g className="eb-visual-packet is-flood" opacity="0"><set attributeName="opacity" to="1" begin="0s;hbOut0.end" dur="1.1s" />{frame}<animateMotion id="hbIn" begin="0s;hbOut0.end" dur="1.1s" path={`M 76 ${HUB.y} L ${HUB.x} ${HUB.y}`} /></g>
          {PORTS.map((p, i) => (
            <g key={"pk" + i} className="eb-visual-packet is-flood" opacity="0">
              <set attributeName="opacity" to="1" begin="hbIn.end" dur="1.5s" />
              {frame}<animateMotion id={`hbOut${i}`} begin="hbIn.end" dur="1.5s" path={`M ${HUB.x} ${HUB.y} L ${PX} ${p.y}`} />
            </g>
          ))}
        </>
      ) : PORTS.map((p, i) => <rect key={"sk" + i} className="eb-visual-packet-static" x={(HUB.x + 30 + PX) / 2 - 9} y={HUB.y + (p.y - HUB.y) * 0.64 - 7} width="18" height="14" rx="3" />)}
      <rect className="eb-visual-node" x="6" y={HUB.y - 26} width="70" height="52" rx="8" />
      <text className="eb-visual-node-label" x="41" y={HUB.y - 9} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>PC1</text>
      <text className="eb-visual-caption-svg" x="41" y={HUB.y + 11} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 13 }}>المرسِل</text>
      <rect className="eb-visual-hub-box" x={HUB.x - 32} y={HUB.y - 28} width="64" height="56" rx="8" />
      <text className="eb-visual-node-label is-inverse" x={HUB.x} y={HUB.y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 17 }}>Hub</text>
      {PORTS.map((p, i) => (
        <g key={"p" + i}>
          <rect className={"eb-visual-node" + (p.use ? " is-target" : "")} x={PX} y={p.y - 26} width="110" height="52" rx="8" />
          <text className="eb-visual-node-label" x={PX + 55} y={p.y - 9} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>{p.name}</text>
          <text className="eb-visual-caption-svg" x={PX + 55} y={p.y + 11} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 13 }}>{p.use ? "تصله ويستعملها" : "تصله ويتجاهلها"}</text>
        </g>
      ))}
    </svg>
  );
}
