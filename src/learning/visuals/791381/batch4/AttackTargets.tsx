import type { LearningVisualProps } from "../../types";

/**
 * «القرصنة والهجمات على الشبكة» (Book 791381, PDF 108) — a purely conceptual map: a network attack may target any of
 * three things the book names — the user, the information/data, or the servers. This is NOT an attack-mechanics
 * diagram (no tools, commands or steps). Motion TEACHES the idea by sequentially sending a marker
 * from the central threat to each of the three possible targets. Reduced motion ⇒ a still frame of the three arrows.
 */
const TARGETS = [
  { x: 190, y: 34, label: "المستخدم", d: "M 190 92 V 64 m -6 9 l 6 -9 l 6 9", go: "M 190 118 L 190 44" },
  { x: 66, y: 188, label: "المعلومات", d: "M 158 138 L 118 157 M 129 158 L 118 157 L 125 148", go: "M 180 128 L 84 178" },
  { x: 314, y: 188, label: "الخوادم", d: "M 222 138 L 262 157 M 251 158 L 262 157 L 255 148", go: "M 200 128 L 296 178" },
];
export default function AttackTargets({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 222"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {TARGETS.map((t, i) => <path key={i} className="eb-visual-link is-strong" fill="none" d={t.d} style={{ stroke: "var(--eb-danger)" }} />)}
      {/* a marker reaches each target IN TURN — a bounded CHAIN (target0 → target1 → target2 → repeat), not three
          independent infinite loops that would overlap after the first cycle. Each leg begins on the previous leg's end;
          the first leg restarts only when the last leg ends; a marker is shown only during its own leg. */}
      {!reducedMotion && TARGETS.map((t, i) => {
        const begin = i === 0 ? "0s;at2.end" : `at${i - 1}.end`;
        return (
          <g key={"p" + i} className="eb-visual-packet" opacity="0">
            <set attributeName="opacity" to="1" begin={begin} dur="1.2s" />
            <rect x="-7" y="-7" width="14" height="14" rx="3" />
            <animateMotion id={`at${i}`} begin={begin} dur="1.2s" path={t.go} />
          </g>
        );
      })}
      {/* central threat indicator (conceptual, not an actor/tool) */}
      <path className="eb-visual-pin" d="M 190 88 L 226 148 H 154 Z" strokeLinejoin="round" style={{ stroke: "var(--eb-danger)", strokeWidth: 6 }} />
      <text className="eb-visual-node-label is-inverse" x="190" y="130" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 30, fontWeight: 700 }}>!</text>
      <text className="eb-visual-node-label" x="190" y="172" textAnchor="middle" style={{ fontSize: 16 }}>هجوم</text>
      {/* three possible target categories */}
      {TARGETS.map((t, i) => (
        <g key={i} data-target="1">
          <rect className="eb-visual-node is-target" x={t.x - 58} y={t.y - 24} width="116" height="48" rx="8" />
          <text className="eb-visual-node-label" x={t.x} y={t.y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 17 }}>{t.label}</text>
        </g>
      ))}
    </svg>
  );
}
