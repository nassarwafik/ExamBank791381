import type { LearningVisualProps } from "../../types";

/**
 * «من السادس عشر إلى الثنائي» (Book 791381, PDF 20) — each Hex symbol becomes 4 binary digits (a nibble). Faithful
 * example A23F → 1010 0010 0011 1111, kept left-to-right in the same order. Motion: a soft highlight travels group
 * by group over the nibbles, conveying the one-to-four expansion. Reduced motion ⇒ groups shown solid.
 */
const GROUPS = [
  { hex: "A", bits: "1010" },
  { hex: "2", bits: "0010" },
  { hex: "3", bits: "0011" },
  { hex: "F", bits: "1111" },
];
const X0 = 6, GW = 84, GAP = 10.7, BW = 20;

export default function HexToBinary({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 164"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {GROUPS.map((g, i) => {
        const x = X0 + i * (GW + GAP), cx = x + GW / 2;
        return (
          <g key={i}>
            <rect className="eb-visual-hex-cell" x={cx - 24} y="8" width="48" height="42" rx="7" />
            <text className="eb-visual-hex-label" x={cx} y="29" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 21 }}>{g.hex}</text>
            {/* one symbol → four bits */}
            <path className="eb-visual-link is-strong" d={`M ${cx} 54 V 82 m -6 -8 l 6 8 l 6 -8`} fill="none" />
            {g.bits.split("").map((b, j) => (
              <g key={j}>
                <rect className={"eb-visual-bit" + (b === "1" ? " is-on" : "") + (reducedMotion ? "" : " eb-visual-glow-anim")} x={x + j * (BW + 1.33)} y="90" width={BW} height="38" rx="4"
                  style={reducedMotion ? undefined : { animationDelay: `${i * 0.5}s` }} />
                <text className={"eb-visual-bit-label" + (b === "1" ? " is-on" : "")} x={x + j * (BW + 1.33) + BW / 2} y="109" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 17 }}>{b}</text>
              </g>
            ))}
          </g>
        );
      })}
      <text className="eb-visual-caption-svg" x="190" y="154" textAnchor="middle" style={{ fontSize: 14 }}>كل رمز Hex يصبح أربعة بتات</text>
    </svg>
  );
}
