import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Fade, Frame, Group, Wire, Msg } from "../../kit";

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
export default function CollisionDomains({ reducedMotion, ...svg }: LearningVisualProps) {
  const node = (p: { x: number; y: number }, k: number) => (
    <g key={k}>
      <Cell c="node" x={p.x - 26} y={p.y - 16} w={52} h={32} r={6} s={15}>{`PC${k + 1}`}</Cell>
    </g>
  );
  const link = (p: { x: number; y: number }, c: { x: number; y: number }, k: number) => <Wire key={k} x1={p.x} y1={p.y} x2={c.x} y2={c.y} />;
  const sq = <Msg w={14} />;
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 260">
      {/* ── HUB panel: ONE shared collision domain ── */}
      <Base c="row-label" x={HUB.x} y={18} s={17}>Hub</Base>
      <g data-domain="shared"><Box c="zone" x={4} y={28} w={178} h={172} r={14} style={{ stroke: "var(--eb-danger)", strokeWidth: 2.5 }} /></g>
      {HUB_DEV.map((p, i) => link(p, HUB, i))}
      {/* two senders transmit AT ONCE → both reach the hub → ONLY THEN the collision burst → next pair (bounded cycle).
          hubA/hubB share begin+dur so they start and arrive together; the burst begins on their arrival (hubA.end); the
          next pair waits for the burst to finish (begin lists hubCollision.end). fill=freeze parks each packet on the hub
          during the burst. */}
      {!reducedMotion ? HUB_DEV.slice(0, 2).map((p, i) => (
        <Group key={i} c="packet">{sq}<animateMotion id={i ? "hubB" : "hubA"} begin="0s;hubCollision.end" dur="1.4s" fill="freeze" path={`M ${p.x} ${p.y} L ${HUB.x} ${HUB.y}`} /></Group>
      )) : [-1, 1].map(s => <Box key={s} c="packet-static" x={HUB.x + s * 31 - 7} y={HUB.y - 41} w={14} h={14} r={3} />)}
      {HUB_DEV.map(node)}
      <Cell c="hub-box" x={HUB.x - 27} y={HUB.y - 17} w={54} h={34} r={7} t="node-label is-inverse" s={16}>Hub</Cell>
      {/* the burst is hidden until the packets arrive; still (reduced) frame keeps it visible on the hub */}
      <g data-collision="1" opacity={reducedMotion ? 1 : 0}>
        <path className="eb-visual-pin" d={`M${HUB.x} ${HUB.y - 53} l5 11 12 -6 -5 12 11 5 -11 5 5 12 -12 -6 -5 11 -5 -11 -12 6 5 -12 -11 -5 11 -5 -5 -12 12 6 z`} />
        <Base x={HUB.x} y={HUB.y + 40} s={15} f="danger-tx">تصادم</Base>
        {!reducedMotion && <Fade id="hubCollision" begin="hubA.end" dur="1.2s" values="0;1;1;0" keyTimes="0;0.1;0.85;1" />}
      </g>
      <Base x={HUB.x} y={224} s={15}>مجال تصادم واحد</Base>
      <Base c="caption-svg" x={HUB.x} y={246} s={14}>يشترك فيه الجميع</Base>

      {/* ── SWITCH panel: each port is its OWN collision domain ── */}
      <Base c="row-label" x={SW.x} y={18} s={17}>Switch</Base>
      {SW_DEV.map((p, i) => <g key={i} data-domain="port"><Box c="zone" x={p.x - 35} y={i < 2 ? 28 : 130} w={70} h={70} r={12} style={{ strokeWidth: 2 }} /></g>)}
      {SW_DEV.map((p, i) => link(p, SW, i))}
      {/* two INDEPENDENT flows cross the switch at the same time — no collision */}
      {!reducedMotion ? (
        <>
          <Group data-flow="1" c="packet">{sq}<animateMotion dur="3s" repeatCount="indefinite" path={`M ${SW_DEV[0].x} ${SW_DEV[0].y} L ${SW.x} ${SW.y} L ${SW_DEV[3].x} ${SW_DEV[3].y}`} /></Group>
          <Group data-flow="1" c="dot is-response"><circle r={7} /><animateMotion dur="3s" repeatCount="indefinite" path={`M ${SW_DEV[1].x} ${SW_DEV[1].y} L ${SW.x} ${SW.y} L ${SW_DEV[2].x} ${SW_DEV[2].y}`} /></Group>
        </>
      ) : (
        <>
          <Box data-flow="1" c="packet-static" x={SW.x - 38} y={SW.y - 41} w={14} h={14} r={3} />
          <circle data-flow="1" className="eb-visual-dot is-response" cx={SW.x + 31} cy={SW.y - 34} r={7} />
        </>
      )}
      {SW_DEV.map(node)}
      <Cell c="switch-box" x={SW.x - 32} y={SW.y - 17} w={64} h={34} r={7} t="node-label is-inverse" s={16}>Switch</Cell>
      <Base x={SW.x} y={224} s={15}>مجال لكل منفذ</Base>
      <Base c="caption-svg" x={SW.x} y={246} s={14}>لا تصادم بين المنافذ</Base>
    </Frame>
  );
}
