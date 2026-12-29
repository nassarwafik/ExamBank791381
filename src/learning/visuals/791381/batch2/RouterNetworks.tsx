import type { LearningVisualProps } from "../../types";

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

export default function RouterNetworks({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 246"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {/* visible network links (topology), two-way */}
      <path className="eb-visual-link is-strong" fill="none" d={`M ${ROUTER.x} 90 V 62 m -6 8 l 6 -8 l 6 8 M ${ROUTER.x - 6} 82 l 6 8 l 6 -8`} />
      <path className="eb-visual-link is-strong" fill="none" d="M 104 169 L 150 142 m -10 0 h 10 l -4 9 M 114 169 h -10 l 4 -9" />
      <path className="eb-visual-link is-strong" fill="none" d="M 276 169 L 230 142 m 10 0 h -10 l 4 9 M 266 169 h 10 l -4 -9" />
      {/* the single continuous forwarding route (Network 1 → Router → Internet); invisible, drives the packet */}
      <path id="rt-route" className="eb-visual-route" fill="none" d={ROUTE_D} />
      {!reducedMotion ? (
        <g className="eb-visual-packet"><rect x="-9" y="-8" width="18" height="16" rx="3" />
          <animateMotion dur="3.4s" repeatCount="indefinite"><mpath href="#rt-route" /></animateMotion>
        </g>
      ) : (
        <rect className="eb-visual-packet-static" x="118" y="148" width="18" height="16" rx="3" />
      )}
      <rect className="eb-visual-cloud" x={NET.x - 56} y={NET.y - 26} width="112" height="50" rx="25" style={{ fill: "var(--eb-info-tx)" }} />
      <text className="eb-visual-hub-label" x={NET.x} y={NET.y - 1} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 17 }}>الإنترنت</text>
      <rect className="eb-visual-router" x={ROUTER.x - 38} y={ROUTER.y - 26} width="76" height="52" rx="8" />
      <text className="eb-visual-node-label is-inverse" x={ROUTER.x} y={ROUTER.y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 17 }}>Router</text>
      {/* two different local networks */}
      {[{ n: SW1, l: "شبكة 1" }, { n: SW2, l: "شبكة 2" }].map((s, i) => (
        <g key={i}>
          <rect className="eb-visual-switch-box" x={s.n.x - 38} y={s.n.y - 22} width="76" height="42" rx="7" />
          <text className="eb-visual-node-label is-inverse" x={s.n.x} y={s.n.y - 1} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 16 }}>Switch</text>
          <text className="eb-visual-caption-svg" x={s.n.x} y={s.n.y + 40} textAnchor="middle" style={{ fontSize: 14 }}>{s.l}</text>
        </g>
      ))}
    </svg>
  );
}
