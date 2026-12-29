import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Frame, Group, Link, Msg, Stroke } from "../../kit";

/**
 * «جهاز Router» (Book 791381, PDF 54) — a router connects DIFFERENT networks and forwards traffic between them and to
 * the internet, choosing the right path. Faithful to the page: الإنترنت، ثم Router، ثم Switch شبكة 1 و Switch شبكة 2.
 *
 * Motion: ONE packet follows a single CONTINUOUS route that teaches the forwarding direction —
 *   Switch / Network 1  →  Router  →  Internet
 * looped as one clean sequence (never the reverse, never two independent repeats), under the boxes. The arrow heads show
 * that every link works both ways. Reduced motion ⇒ a correct still frame with the packet on its way out of Network 1.
 */
const ROUTER = { x: 190, y: 118 };
const NET = { x: 190, y: 36 };
const SW1 = { x: 70, y: 192 };
const SW2 = { x: 310, y: 192 };
const ROUTE_D = `M ${SW1.x + 20} ${SW1.y - 14} L ${ROUTER.x} ${ROUTER.y} L ${NET.x} ${NET.y + 20}`;

export default function RouterNetworks({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 246">
      {/* visible network links (topology), two-way */}
      <Link d={`M ${ROUTER.x} 90 V 62 m -6 8 l 6 -8 l 6 8 M ${ROUTER.x - 6} 82 l 6 8 l 6 -8`} />
      <Link d="M 104 169 L 150 142 m -10 0 h 10 l -4 9 M 114 169 h -10 l 4 -9" />
      <Link d="M 276 169 L 230 142 m 10 0 h -10 l 4 9 M 266 169 h 10 l -4 -9" />
      {/* the single continuous forwarding route (Network 1 → Router → Internet); invisible, drives the packet */}
      <Stroke id="rt-route" c="route" d={ROUTE_D} />
      {!reducedMotion ? (
        <Group c="packet"><Msg h={16} />
          <animateMotion dur="3.4s" repeatCount="indefinite"><mpath href="#rt-route" /></animateMotion>
        </Group>
      ) : (
        <Box c="packet-static" x={118} y={148} w={18} h={16} r={3} />
      )}
      <Cell c="cloud" x={NET.x - 56} y={NET.y - 26} w={112} h={50} r={25} style={{ fill: "var(--eb-info-tx)" }} t="hub-label" s={17}>الإنترنت</Cell>
      <Cell c="router" x={ROUTER.x - 38} y={ROUTER.y - 26} w={76} h={52} t="node-label is-inverse" s={17}>Router</Cell>
      {/* two different local networks */}
      {[{ n: SW1, l: "شبكة 1" }, { n: SW2, l: "شبكة 2" }].map((s, i) => (
        <g key={i}>
          <Cell c="switch-box" x={s.n.x - 38} y={s.n.y - 22} w={76} h={42} r={7} t="node-label is-inverse" s={16}>Switch</Cell>
          <Base c="caption-svg" x={s.n.x} y={s.n.y + 40} s={14}>{s.l}</Base>
        </g>
      ))}
    </Frame>
  );
}
