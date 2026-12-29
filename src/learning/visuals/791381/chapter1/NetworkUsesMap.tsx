import type { LearningVisualProps } from "../../types";
import { Frame, Wire, Mid } from "../../kit";

/**
 * «استخدامات الشبكة» (Book 791381, PDF 9) — a concept map: the four uses radiate from one network hub
 * (مشاركة الملفات، الإنترنت، التواصل، التعاون). Helps the student see the network as ONE center enabling many uses.
 * Reduced motion ⇒ no staggered pulse (the spokes render fully, statically).
 */
const USES = [
  { x: 62, y: 48, label: "ملفات" },
  { x: 318, y: 48, label: "إنترنت" },
  { x: 62, y: 192, label: "تواصل" },
  { x: 318, y: 192, label: "تعاون" },
];
const HUB = { x: 190, y: 120 };

export default function NetworkUsesMap({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 240">
      {USES.map((u, i) => (
        <Wire key={"sp" + i} x1={HUB.x} y1={HUB.y} x2={u.x} y2={u.y} />
      ))}
      {/* uses (leaf nodes): an opaque ground so the spoke never shows through a breathing circle */}
      {USES.map((u, i) => (
        <g key={"u" + i}>
          <circle className="eb-visual-node" cx={u.x} cy={u.y} r={35} />
          <circle className={"eb-visual-leaf" + (reducedMotion ? "" : " eb-visual-leaf-anim")} cx={u.x} cy={u.y} r={38}
            style={reducedMotion ? undefined : { animationDelay: `${i * 0.4}s` }} />
          <Mid c="leaf-label" x={u.x} y={u.y} s={16}>{u.label}</Mid>
        </g>
      ))}
      {/* central network hub */}
      <circle className="eb-visual-hub" cx={HUB.x} cy={HUB.y} r={42} />
      <Mid c="hub-label" x={HUB.x} y={HUB.y} s={17}>شبكة</Mid>
    </Frame>
  );
}
