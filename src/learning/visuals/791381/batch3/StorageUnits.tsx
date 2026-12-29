import type { LearningVisualProps } from "../../types";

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
export default function StorageUnits({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  const h = (i: number) => 30 + i * 23, cx = (i: number) => X0 + i * P + BW / 2;
  const stops = STEPS.map((_, i) => `${cx(i)} ${BASE - h(i) - 10}`);
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 256"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <line className="eb-visual-axis" x1="2" y1={BASE} x2="378" y2={BASE} />
      {STEPS.map((s, i) => (
        <g key={s.u}>
          <rect className="eb-visual-band is-a" x={X0 + i * P} y={BASE - h(i)} width={BW} height={h(i)} rx="4" />
          <text className="eb-visual-token is-inverse" x={cx(i)} y={BASE - h(i) + 20} textAnchor="middle" style={{ fontSize: 17 }}>{s.u}</text>
          <text className="eb-visual-node-label" x={cx(i)} y={BASE + 19} textAnchor="middle" style={{ fontSize: 13.5 }}>{s.ar}</text>
          <text className="eb-visual-token" x={cx(i)} y={BASE + 48} textAnchor="middle" style={{ fontSize: i ? 16 : 14 }}>{s.note[0]}</text>
          <text className="eb-visual-caption-svg" x={cx(i)} y={BASE + 67} textAnchor="middle" style={{ fontSize: 13 }}>{s.note[1]}</text>
        </g>
      ))}
      <line className="eb-visual-link" x1="4" y1={BASE + 29} x2="376" y2={BASE + 29} />
      {/* climbing marker */}
      {!reducedMotion ? (
        <g className="eb-visual-packet">
          <rect x="-7" y="-7" width="14" height="14" rx="3" />
          <animateMotion dur="6s" repeatCount="indefinite" calcMode="discrete" values={stops.map(s => s.replace(" ", ",")).join(";")} />
        </g>
      ) : (
        <rect className="eb-visual-packet-static" x={cx(0) - 7} y={BASE - h(0) - 17} width="14" height="14" rx="3" />
      )}
    </svg>
  );
}
