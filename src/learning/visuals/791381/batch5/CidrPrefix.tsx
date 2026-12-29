import type { LearningVisualProps } from "../../types";

/**
 * «ما هو CIDR؟» (Book 791381, PDF 41) — CIDR writes the subnet mask as the number of NETWORK bits after the "/": /8, /16,
 * /24 give 1, 2, 3 whole network octets (the remaining octets are «جهاز», the unit's own word). Motion TEACHES the prefix
 * GROWING: the highlight steps /8 → /16 → /24. Reduced motion ⇒ the three rows. Book scope only: whole octets, no VLSM.
 */
const ROWS = [
  { p: 8, net: 1, mask: "255.0.0.0" },
  { p: 16, net: 2, mask: "255.255.0.0" },
  { p: 24, net: 3, mask: "255.255.255.0" },
];
const octX = (o: number) => 60 + o * 50;
export default function CidrPrefix({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 214"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>‏العنوان = 32 بت = أربعة أقسام، في كل قسم 8 بتات</text>
      <text className="eb-visual-caption-svg" x="160" y="42" textAnchor="middle">‏أقسام العنوان</text>
      <text className="eb-visual-caption-svg" x="316" y="42" textAnchor="middle">‏القناع</text>
      {ROWS.map((r, i) => {
        const y = 52 + i * 46;
        return (
          <g key={r.p} data-cidr={r.p}>
            <text className="eb-visual-prefix" x="30" y={y + 12} textAnchor="middle" style={{ fontSize: 16 }}>/{r.p}</text>
            <text className="eb-visual-meta" x="30" y={y + 29} textAnchor="middle" style={{ fontSize: 12 }}>{r.p} بت</text>
            {[0, 1, 2, 3].map(o => (
              <g key={o}>
                <rect className={"eb-visual-octet " + (o < r.net ? "is-network" : "is-host")} x={octX(o)} y={y} width="47" height="30" rx="4" />
                <text className="eb-visual-node-label" x={octX(o) + 23.5} y={y + 15} textAnchor="middle" dominantBaseline="central">{o < r.net ? "شبكة" : "جهاز"}</text>
              </g>
            ))}
            <text className="eb-visual-token" data-mask={r.p} x="316" y={y + 15} textAnchor="middle" dominantBaseline="central">{r.mask}</text>
            {/* the growing-prefix highlight, chained in sequence /8 → /16 → /24 */}
            {!reducedMotion && (
              <rect data-grow={r.p} x={octX(0) - 3} y={y - 3} width={r.net * 50 + 3} height="36" rx="6" fill="none" stroke="var(--eb-primary-strong)" strokeWidth="3" opacity="0">
                <animate id={`cidr${r.p}`} attributeName="opacity"
                  begin={i === 0 ? "0s;cidr24.end" : `cidr${ROWS[i - 1].p}.end`} dur="1.1s" values="0;1;1;0" keyTimes="0;0.2;0.8;1" />
              </rect>
            )}
          </g>
        );
      })}
      <text className="eb-visual-caption-svg" x="190" y="202" textAnchor="middle">‏الرقم بعد الشرطة المائلة هو عدد بتات الشبكة</text>
    </svg>
  );
}
