import type { LearningVisualProps } from "../../types";

/**
 * «الاتصالات الآمنة» (Book 791381, PDF 112) — the page defines security as TWO things together: (1) protecting the
 * data (encryption) AND (2) verifying the identity of the other party. The visual has both pillars: the data crosses
 * a protected/encrypted channel, and the receiver carries an identity-verification check. The two pillars are shown
 * TOGETHER (both begin at 0s) — neither is a chronological consequence of the other; the book states no order, only
 * that security requires both. Reduced motion ⇒ a still frame with both pillars shown. No certificate/key mechanics.
 */
const Y = 62;
export default function SecureTwoPillars({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 190"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {/* pillar 1 — protected/encrypted channel band */}
      <text className="eb-visual-node-label" x="190" y="26" textAnchor="middle" style={{ fontSize: 15 }}>قناة مشفّرة</text>
      <rect data-encrypted="1" className="eb-visual-seg is-v4" x="76" y={Y - 20} width="228" height="40" rx="6" style={{ strokeWidth: 2.5 }} />
      {/* TWO PILLARS shown TOGETHER — NOT a protocol sequence. The book (PDF112) defines security as protecting the
          data AND verifying the other party's identity, both at once; it does not say the data is sent first and the
          identity checked afterward. So the data crosses the encrypted channel while the identity check runs — both
          begin at 0s, neither is a consequence of the other. Reduced motion shows both pillars statically. */}
      {!reducedMotion ? (
        <g className="eb-visual-packet"><rect x="-9" y="-7" width="18" height="14" rx="3" /><animateMotion id="secData" begin="0s" dur="2.6s" repeatCount="indefinite" path={`M 78 ${Y} L 302 ${Y}`} /></g>
      ) : (
        <rect className="eb-visual-packet-static" x="126" y={Y - 7} width="18" height="14" rx="3" />
      )}
      {/* lock in the middle of the channel */}
      <path d={`M 183 ${Y - 2} v -5 a 7 7 0 0 1 14 0 v 5`} fill="none" style={{ stroke: "var(--eb-primary)", strokeWidth: 3 }} />
      <rect className="eb-visual-router" x="178" y={Y - 3} width="24" height="16" rx="3" />
      {([["المرسِل", 48], ["المستقبِل", 332]] as const).map(([l, x]) => (
        <g key={l}>
          <rect className="eb-visual-node" x={x - 42} y={Y - 26} width="84" height="52" rx="8" />
          <text className="eb-visual-node-label" x={x} y={Y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 16 }}>{l}</text>
        </g>
      ))}
      {/* pillar 2 — identity-verification check on the receiver */}
      <g data-identity="1">
        <line className="eb-visual-link is-strong" x1="332" y1={Y + 26} x2="332" y2="106" />
        <path className="eb-visual-node is-target" d="M 332 100 l 20 8 v 14 a 20 23 0 0 1 -20 23 a 20 23 0 0 1 -20 -23 v -14 Z" style={{ stroke: "var(--eb-success-tx)" }} />
        <path d="M 323 122 l 7 8 l 12 -15" fill="none" style={{ stroke: "var(--eb-success-tx)", strokeWidth: 4 }} />
        <text className="eb-visual-node-label" x="294" y="124" textAnchor="end" dominantBaseline="central" style={{ fontSize: 15 }}>التحقق من الهوية</text>
      </g>
      {!reducedMotion && (
        <circle data-identity-anim="1" cx="332" cy="122" r="28" fill="none" opacity="0" style={{ stroke: "var(--eb-success-tx)", strokeWidth: 3 }}>
          <animate id="secCheck" attributeName="opacity" begin="0s" dur="2.6s" repeatCount="indefinite" values="0;1;1;0" keyTimes="0;0.3;0.7;1" />
        </circle>
      )}
      <text className="eb-visual-caption-svg" x="190" y="178" textAnchor="middle" style={{ fontSize: 14 }}>الأمان = تشفير البيانات + التحقق من هوية الطرف الآخر</text>
    </svg>
  );
}
