import type { LearningVisualProps } from "../../types";
import { Base, Box, Frame, Group, Line, Msg } from "../../kit";

/**
 * «وحدات التخزين» (Book 791381, PDF 72) — the storage ladder from smallest to largest with the book's exact ratios:
 * 1 بايت = 8 بت، ثم كل وحدة = 1024 من التي تحتها (KB, MB, GB, TB). A rising staircase makes "each step is bigger"
 * concrete; what one unit holds stands on two lines under its step. Motion: a marker jumps from step to step. Reduced motion
 * ⇒ the marker rests on the first step.
 */
const STEPS = [
  { u: "Bit", ar: "بت", note: ["0 أو 1", ""] },
  { u: "Byte", ar: "بايت", note: ["8", "بت"] },
  { u: "KB", ar: "كيلوبايت", note: ["1024", "بايت"] },
  { u: "MB", ar: "ميجابايت", note: ["1024", "كيلوبايت"] },
  { u: "GB", ar: "جيجابايت", note: ["1024", "ميجابايت"] },
  { u: "TB", ar: "تيرابايت", note: ["1024", "جيجابايت"] },
];
const X0 = 4, BW = 58, P = 62.8, BASE = 178;
export default function StorageUnits({ reducedMotion, ...svg }: LearningVisualProps) {
  const h = (i: number) => 30 + i * 23, cx = (i: number) => X0 + i * P + BW / 2;
  const stops = STEPS.map((_, i) => `${cx(i)} ${BASE - h(i) - 10}`);
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 256">
      <Line c="axis" x1={2} y1={BASE} x2={378} y2={BASE} />
      {STEPS.map((s, i) => (
        <g key={s.u}>
          <Box c="band is-a" x={X0 + i * P} y={BASE - h(i)} w={BW} h={h(i)} r={4} />
          <Base c="token is-inverse" x={cx(i)} y={BASE - h(i) + 20} s={17}>{s.u}</Base>
          <Base x={cx(i)} y={BASE + 19} s={13.5}>{s.ar}</Base>
          <Base c="token" x={cx(i)} y={BASE + 48} s={i ? 16 : 14}>{s.note[0]}</Base>
          <Base c="caption-svg" x={cx(i)} y={BASE + 67} s={13}>{s.note[1]}</Base>
        </g>
      ))}
      <Line c="link" x1={4} y1={BASE + 29} x2={376} y2={BASE + 29} />
      {/* climbing marker */}
      {!reducedMotion ? (
        <Group c="packet">
          <Msg w={14} />
          <animateMotion dur="6s" repeatCount="indefinite" calcMode="discrete" values={stops.map(s => s.replace(" ", ",")).join(";")} />
        </Group>
      ) : (
        <Box c="packet-static" x={cx(0) - 7} y={BASE - h(0) - 17} w={14} h={14} r={3} />
      )}
    </Frame>
  );
}
