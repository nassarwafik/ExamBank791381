import type { LearningVisualProps } from "../../types";

/**
 * «Collision Domain — Hub مقابل Switch» (Book 791381, PDF 98–99) — a Hub puts all attached devices in ONE shared
 * collision domain (two devices sending at once collide), while a Switch gives EACH port its own separate collision
 * domain (independent flows never collide). Motion TEACHES it: on the Hub side two packets converge on the shared
 * hub and collide (burst); on the Switch side two independent flows cross the switch on separate paths with NO
 * collision. Reduced motion ⇒ a still frame with the packets parked and the burst shown statically on the hub only.
 */
const HUB = { x: 93, y: 114 };
const SW = { x: 287, y: 114 };
const at = (cx: number) => [[-54, 56], [54, 56], [-54, 172], [54, 172]].map(([dx, y]) => ({ x: cx + dx, y }));
const HUB_DEV = at(HUB.x), SW_DEV = at(SW.x);
export default function CollisionDomains({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  const node = (p: { x: number; y: number }, k: number) => (
    <g key={k}>
      <rect className="eb-visual-node" x={p.x - 26} y={p.y - 16} width="52" height="32" rx="6" />
      <text className="eb-visual-node-label" x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>{`PC${k + 1}`}</text>
    </g>
  );
  const link = (p: { x: number; y: number }, c: { x: number; y: number }, k: number) => <line key={k} className="eb-visual-link is-strong" x1={p.x} y1={p.y} x2={c.x} y2={c.y} />;
  const sq = <rect x="-7" y="-7" width="14" height="14" rx="3" />;
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 260"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {/* ── HUB panel: ONE shared collision domain ── */}
      <text className="eb-visual-row-label" x={HUB.x} y="18" textAnchor="middle" style={{ fontSize: 17 }}>Hub</text>
      <g data-domain="shared"><rect className="eb-visual-zone" x="4" y="28" width="178" height="172" rx="14" style={{ stroke: "var(--eb-danger)", strokeWidth: 2.5 }} /></g>
      {HUB_DEV.map((p, i) => link(p, HUB, i))}
      {/* two senders transmit AT ONCE → both reach the hub → ONLY THEN the collision burst → next pair (bounded cycle).
          hubA/hubB share begin+dur so they start and arrive together; the burst begins on their arrival (hubA.end); the
          next pair waits for the burst to finish (begin lists hubCollision.end). fill=freeze parks each packet on the hub
          during the burst. */}
      {!reducedMotion ? HUB_DEV.slice(0, 2).map((p, i) => (
        <g key={i} className="eb-visual-packet">{sq}<animateMotion id={i ? "hubB" : "hubA"} begin="0s;hubCollision.end" dur="1.4s" fill="freeze" path={`M ${p.x} ${p.y} L ${HUB.x} ${HUB.y}`} /></g>
      )) : [-1, 1].map(s => <rect key={s} className="eb-visual-packet-static" x={HUB.x + s * 31 - 7} y={HUB.y - 41} width="14" height="14" rx="3" />)}
      {HUB_DEV.map(node)}
      <rect className="eb-visual-hub-box" x={HUB.x - 27} y={HUB.y - 17} width="54" height="34" rx="7" />
      <text className="eb-visual-node-label is-inverse" x={HUB.x} y={HUB.y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 16 }}>Hub</text>
      {/* the burst is hidden until the packets arrive; still (reduced) frame keeps it visible on the hub */}
      <g data-collision="1" opacity={reducedMotion ? 1 : 0}>
        <path className="eb-visual-pin" d={`M${HUB.x} ${HUB.y - 53} l5 11 12 -6 -5 12 11 5 -11 5 5 12 -12 -6 -5 11 -5 -11 -12 6 5 -12 -11 -5 11 -5 -5 -12 12 6 z`} />
        <text className="eb-visual-node-label" x={HUB.x} y={HUB.y + 40} textAnchor="middle" style={{ fontSize: 15, fill: "var(--eb-danger-tx)" }}>تصادم</text>
        {!reducedMotion && <animate id="hubCollision" attributeName="opacity" begin="hubA.end" dur="1.2s" values="0;1;1;0" keyTimes="0;0.1;0.85;1" />}
      </g>
      <text className="eb-visual-node-label" x={HUB.x} y="224" textAnchor="middle" style={{ fontSize: 15 }}>مجال تصادم واحد</text>
      <text className="eb-visual-caption-svg" x={HUB.x} y="246" textAnchor="middle" style={{ fontSize: 14 }}>يشترك فيه الجميع</text>

      {/* ── SWITCH panel: each port is its OWN collision domain ── */}
      <text className="eb-visual-row-label" x={SW.x} y="18" textAnchor="middle" style={{ fontSize: 17 }}>Switch</text>
      {SW_DEV.map((p, i) => <g key={i} data-domain="port"><rect className="eb-visual-zone" x={p.x - 35} y={i < 2 ? 28 : 130} width="70" height="70" rx="12" style={{ strokeWidth: 2 }} /></g>)}
      {SW_DEV.map((p, i) => link(p, SW, i))}
      {/* two INDEPENDENT flows cross the switch at the same time — no collision */}
      {!reducedMotion ? (
        <>
          <g data-flow="1" className="eb-visual-packet">{sq}<animateMotion dur="3s" repeatCount="indefinite" path={`M ${SW_DEV[0].x} ${SW_DEV[0].y} L ${SW.x} ${SW.y} L ${SW_DEV[3].x} ${SW_DEV[3].y}`} /></g>
          <g data-flow="1" className="eb-visual-dot is-response"><circle r="7" /><animateMotion dur="3s" repeatCount="indefinite" path={`M ${SW_DEV[1].x} ${SW_DEV[1].y} L ${SW.x} ${SW.y} L ${SW_DEV[2].x} ${SW_DEV[2].y}`} /></g>
        </>
      ) : (
        <>
          <rect data-flow="1" className="eb-visual-packet-static" x={SW.x - 38} y={SW.y - 41} width="14" height="14" rx="3" />
          <circle data-flow="1" className="eb-visual-dot is-response" cx={SW.x + 31} cy={SW.y - 34} r="7" />
        </>
      )}
      {SW_DEV.map(node)}
      <rect className="eb-visual-switch-box" x={SW.x - 32} y={SW.y - 17} width="64" height="34" rx="7" />
      <text className="eb-visual-node-label is-inverse" x={SW.x} y={SW.y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 16 }}>Switch</text>
      <text className="eb-visual-node-label" x={SW.x} y="224" textAnchor="middle" style={{ fontSize: 15 }}>مجال لكل منفذ</text>
      <text className="eb-visual-caption-svg" x={SW.x} y="246" textAnchor="middle" style={{ fontSize: 14 }}>لا تصادم بين المنافذ</text>
    </svg>
  );
}
