import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Frame, Wire } from "../../kit";

/**
 * «احتياجات بناء شبكة» (Book 791381, PDF 12) — three foundations build a working network: البنية التحتية،
 * عناوين IP، وبروتوكول الاتصال. Three pillars, each with the page's own example, carry a «شبكة تعمل» bar on top.
 * Read from the right; each pillar rises in turn. Reduced motion ⇒ all pillars stand still.
 */
const PILLARS = [
  { x: 256, lines: ["بنية تحتية"], eg: ["راوتر، سويتش", "كابلات"] },
  { x: 138, lines: ["عناوين IP"], eg: ["رقم خاص", "لكل جهاز"] },
  { x: 20, lines: ["بروتوكول", "اتصال"], eg: ["TCP/IP"] },
];
const PW = 104;

export default function NetworkBuildingBlocks({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 222">
      {/* the network bar the foundations carry */}
      <Cell c="hub" x={12} y={14} w={356} h={46} r={10} t="hub-label" s={17}>شبكة تعمل</Cell>

      {/* three foundation pillars */}
      {PILLARS.map((p, i) => (
        <g key={i}>
          <Box c={"pillar" + (reducedMotion ? "" : " eb-visual-pillar-anim")} x={p.x} y={72} w={PW} h={126}
            style={reducedMotion ? undefined : { animationDelay: `${i * 0.6}s` }} />
          {p.lines.map((l, k) => <Base key={k} c="pillar-label" x={p.x + PW / 2} y={100 + k * 20} s={15}>{l}</Base>)}
          {p.eg.map((l, k) => <Base key={k} c="caption-svg" x={p.x + PW / 2} y={154 + k * 20} s={13}>{l}</Base>)}
        </g>
      ))}

      {/* ground line */}
      <Wire c="ground" x1={12} y1={208} x2={368} y2={208} />
    </Frame>
  );
}
