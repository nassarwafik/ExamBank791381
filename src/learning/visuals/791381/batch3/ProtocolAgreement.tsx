import type { LearningVisualProps } from "../../types";

/**
 * «أهم البروتوكولات — الفكرة» (Book 791381, PDF 87) — this page introduces only the IDEA of a protocol: a set of
 * agreed rules (a shared language) that two devices both follow so they understand each other; every network service
 * has a protocol with a clear job. The specific protocol NAMES are taught on later pages and are deliberately NOT shown
 * here. Motion: a message travels from device 1 through the shared rules to device 2. Below, the generic job categories the
 * page mentions (نقل/تصفح/بريد/أمان). Reduced motion ⇒ still.
 */
const JOBS = ["نقل", "تصفّح", "بريد", "أمان"];
export default function ProtocolAgreement({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  const device = (x: number, label: string) => (
    <g>
      <rect className="eb-visual-node" x={x - 40} y="10" width="80" height="60" rx="8" />
      <text className="eb-visual-node-label" x={x} y="40" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 16 }}>{label}</text>
    </g>
  );
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 190"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <path className="eb-visual-link is-strong" fill="none" d="M 88 40 H 118 m -9 -5 l 9 5 l -9 5" />
      <path className="eb-visual-link is-strong" fill="none" d="M 260 40 H 290 m -9 -5 l 9 5 l -9 5" />
      {!reducedMotion ? (
        <g className="eb-visual-packet"><rect x="-9" y="-7" width="18" height="14" rx="3" /><animateMotion dur="3.4s" repeatCount="indefinite" path="M 74 40 L 306 40" /></g>
      ) : (
        <rect className="eb-visual-packet-static" x="90" y="33" width="18" height="14" rx="3" />
      )}
      {/* the shared agreed-rules band in the middle (the protocol) */}
      <rect className="eb-visual-seg is-v4" x="120" y="10" width="140" height="60" rx="9" style={{ strokeWidth: 2.5 }} />
      <text className="eb-visual-node-label" x="190" y="30" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 17 }}>بروتوكول</text>
      <text className="eb-visual-caption-svg" x="190" y="54" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>قواعد متّفق عليها</text>
      {device(46, "جهاز 1")}
      {device(334, "جهاز 2")}
      <text className="eb-visual-caption-svg" x="190" y="96" textAnchor="middle" style={{ fontSize: 14 }}>يفهم كلٌّ منهما الآخر لأنهما يتّبعان القواعد نفسها</text>
      <line className="eb-visual-divider" x1="6" y1="110" x2="374" y2="110" />
      {/* generic job categories the page mentions — NOT specific protocol names */}
      <text className="eb-visual-caption-svg" x="374" y="132" textAnchor="end" style={{ fontSize: 14 }}>لكل خدمة بروتوكول بمهمة واضحة:</text>
      {JOBS.map((j, i) => (
        <g key={j}>
          <rect className="eb-visual-node" x={290 - i * 95} y="144" width="84" height="36" rx="7" />
          <text className="eb-visual-node-label" x={332 - i * 95} y="162" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>{j}</text>
        </g>
      ))}
    </svg>
  );
}
