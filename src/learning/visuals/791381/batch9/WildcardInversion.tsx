import type { LearningVisualProps } from "../../types";
import { Cell, Fade, Frame, Wire, Mid, Start, Tip } from "../../kit";

/**
 * «قناع البدل Wildcard» (Book 791381, PDF 243) — 255.255.255.0 becomes 0.0.0.255, octet by octet, by the rule 255 −
 * octet; the subtraction of each octet is written between the two rows. Motion: each octet is worked out after the
 * previous one (one-shot, freeze). Still frame: both rows and all four subtractions.
 */
const MASK = ["255", "255", "255", "0"];
const WILD = ["0", "0", "0", "255"];
const cell = (x: number, y: number, v: string, cls: string) => (
  <>
    <Cell c={"octet " + cls} x={x} y={y} w={64} h={36} r={6} t="token is-octet" s={17}>{v}</Cell>
  </>
);
export default function WildcardInversion({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 162">
      <Mid c="caption-svg" x={180} y={10} s={13}>القاعدة لكل خانة: 255 ناقص خانة القناع</Mid>
      <Start x={4} y={44}>Mask</Start>
      <Start x={4} y={138}>Wildcard</Start>
      {MASK.map((v, i) => {
        const x = 76 + i * 70.5;
        return <g key={i} data-mask={v}>{cell(x, 26, v, "is-network")}</g>;
      })}
      {WILD.map((v, i) => {
        const x = 76 + i * 70.5;
        return (
          <g key={i} data-wildcard={v} opacity={reducedMotion ? 1 : 0}>
            {!reducedMotion && <Fade id={`wc${i}`} from="0" to="1" dur="0.6s" begin={i === 0 ? "0.4s" : `wc${i - 1}.end`} fill="freeze" />}
            <Mid c="mask-cell" x={x + 32} y={80} s={11}>{`255 − ${MASK[i]}`}</Mid>
            <Wire x1={x + 32} y1={91} x2={x + 32} y2={106} />
            <Tip x={x + 32} y={116} deg={90} />
            {cell(x, 120, v, "is-host")}
          </g>
        );
      })}
    </Frame>
  );
}
