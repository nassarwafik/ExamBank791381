import type { LearningVisualProps } from "../../types";
import { Base, Cell, Frame, Link } from "../../kit";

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

export default function HexToBinary({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 164">
      {GROUPS.map((g, i) => {
        const x = X0 + i * (GW + GAP), cx = x + GW / 2;
        return (
          <g key={i}>
            <Cell c="hex-cell" x={cx - 24} y={8} w={48} h={42} r={7} t="hex-label" s={21}>{g.hex}</Cell>
            {/* one symbol → four bits */}
            <Link d={`M ${cx} 54 V 82 m -6 -8 l 6 8 l 6 -8`} />
            {g.bits.split("").map((b, j) => (
              <g key={j}>
                <Cell c={"bit" + (b === "1" ? " is-on" : "") + (reducedMotion ? "" : " eb-visual-glow-anim")} x={x + j * (BW + 1.33)} y={90} w={BW} h={38} r={4}
                  style={reducedMotion ? undefined : { animationDelay: `${i * 0.5}s` }} t={"bit-label" + (b === "1" ? " is-on" : "")} s={17}>{b}</Cell>
              </g>
            ))}
          </g>
        );
      })}
      <Base c="caption-svg" x={190} y={154} s={14}>كل رمز Hex يصبح أربعة بتات</Base>
    </Frame>
  );
}
