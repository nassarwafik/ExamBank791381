import type { LearningVisualProps } from "../../types";
import { Base, Cell, Frame } from "../../kit";

/**
 * «تحويل من الثنائي للعشري» (Book 791381, PDF 16) — the "boxes" method: place each binary digit under its weight
 * (128…1) and add only the weights whose bit is 1. Faithful example 01111011 → 64+32+16+8+2+1 = 123. A weight that is
 * added is bold with a thick box; a weight that is not is struck out. Motion: the lit boxes glow in reading order
 * (left→right), conveying "add the on-boxes". Reduced motion ⇒ lit boxes shown solid.
 */
const WEIGHTS = [128, 64, 32, 16, 8, 4, 2, 1];
const BITS = [0, 1, 1, 1, 1, 0, 1, 1]; // 01111011 = 123
const X0 = 9, CW = 40, GAP = 6, Y = 40, H = 46;

export default function BinaryToDecimal({ reducedMotion, ...svg }: LearningVisualProps) {
  let order = 0;
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 156">
      {WEIGHTS.map((w, i) => {
        const x = X0 + i * (CW + GAP);
        const on = BITS[i] === 1;
        const glow = on && !reducedMotion ? " eb-visual-glow-anim" : "";
        const delay = on ? order++ * 0.35 : 0;
        return (
          <g key={i}>
            <Base c="weight" x={x + CW / 2} y={Y - 12}
              s={15} style={{ fontWeight: on ? 700 : 500, fill: on ? "var(--eb-text-heading)" : undefined, textDecoration: on ? undefined : "line-through" }}>{w}</Base>
            <Cell c={"bit" + (on ? " is-on" : "") + glow} x={x} y={Y} w={CW} h={H} r={6}
              style={{ strokeWidth: on ? 2.5 : undefined, animationDelay: glow ? `${delay}s` : undefined }} t={"bit-label" + (on ? " is-on" : "")} s={19}>{BITS[i]}</Cell>
          </g>
        );
      })}
      <Base c="caption-svg" x={190} y={112} s={13.5}>نجمع القيم التي تحتها 1 فقط</Base>
      <Base c="sum" x={190} y={140} s={17}>64 + 32 + 16 + 8 + 2 + 1 = 123</Base>
    </Frame>
  );
}
