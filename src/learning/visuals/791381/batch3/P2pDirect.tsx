import type { LearningVisualProps } from "../../types";

/**
 * «الشبكة المباشرة P2P» (Book 791381, PDF 58) — the ONLY concept this page teaches: two devices communicate DIRECTLY,
 * node-to-node, with NO intermediate device between them (the page's own names: جهاز 1 و جهاز 2, a direct cable). The other
 * topologies belong to later pages. Motion: one packet travels straight from one device to the other and back along the
 * single cable. Reduced motion ⇒ a still packet resting on the cable.
 */
export default function P2pDirect({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  const device = (x: number, label: string) => (
    <g>
      <rect className="eb-visual-node" x={x - 46} y="42" width="92" height="60" rx="8" />
      <text className="eb-visual-node-label" x={x} y="72" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 17 }}>{label}</text>
    </g>
  );
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 140"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-row-label" x="190" y="24" textAnchor="middle" style={{ fontSize: 18 }}>P2P</text>
      {/* the single DIRECT link, two-way */}
      <path className="eb-visual-link is-strong" fill="none" d="M 100 72 H 280 m -10 -6 l 10 6 l -10 6 M 110 66 l -10 6 l 10 6" />
      <text className="eb-visual-caption-svg" x="190" y="54" textAnchor="middle" style={{ fontSize: 14 }}>كابل مباشر</text>
      {/* the packet travels straight between the two devices — nothing sits in the middle */}
      {!reducedMotion ? (
        <g className="eb-visual-packet"><rect x="-10" y="-8" width="20" height="16" rx="3" />
          <animateMotion dur="3s" repeatCount="indefinite" keyPoints="0;1;0" keyTimes="0;0.5;1" calcMode="linear" path="M 84 72 L 296 72" />
        </g>
      ) : (
        <rect className="eb-visual-packet-static" x="180" y="64" width="20" height="16" rx="3" />
      )}
      {device(50, "جهاز 1")}
      {device(330, "جهاز 2")}
      <text className="eb-visual-caption-svg" x="190" y="128" textAnchor="middle" style={{ fontSize: 14 }}>لا يوجد جهاز وسيط بينهما</text>
    </svg>
  );
}
