import type { LearningVisualProps } from "../../types";
import { Frame, Mid, Stroke } from "../../kit";

/**
 * «إدارة الشبكة وصيانتها» (Book 791381, PDF 13) — the four ongoing management areas as a maintenance CYCLE:
 * التكوين والإدارة ثم أمان الشبكة ثم خدمات الشبكة ثم الاختبار والصيانة. Four areas on a ring with an arrow head between each two;
 * a dot goes around the ring in the arrows' direction to convey "ongoing". Reduced motion ⇒ the arrows alone.
 */
const CX = 190, CY = 136, R = 94;
const AREAS = [
  { a: -90, lines: ["التكوين", "والإدارة"] },
  { a: 0, lines: ["أمان", "الشبكة"] },
  { a: 90, lines: ["خدمات", "الشبكة"] },
  { a: 180, lines: ["الاختبار", "والصيانة"] },
];
const pt = (deg: number) => ({ x: CX + R * Math.cos((deg * Math.PI) / 180), y: CY + R * Math.sin((deg * Math.PI) / 180) });

export default function NetworkManagementCycle({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 272">
      {/* the cycle ring — a <path>, because a dot cannot follow a <circle> */}
      <Stroke id="mc-ring" c="ring" d={`M ${CX} ${CY - R} A ${R} ${R} 0 0 1 ${CX} ${CY + R} A ${R} ${R} 0 0 1 ${CX} ${CY - R}`} />
      {[-45, 45, 135, 225].map(a => (
        <path key={a} className="eb-visual-dot" d="M 9 0 L -7 -8 L -7 8 Z" transform={`translate(${pt(a).x} ${pt(a).y}) rotate(${a + 90})`} />
      ))}
      <Mid c="hub-label eb-visual-center-label" x={CX} y={CY} style={{ fill: "var(--eb-text-heading)", fontSize: 16 }}>إدارة الشبكة</Mid>
      {/* traveling highlight around the ring, under the four areas */}
      {!reducedMotion && (
        <circle className="eb-visual-dot" r={7}>
          <animateMotion dur="8s" repeatCount="indefinite"><mpath href="#mc-ring" /></animateMotion>
        </circle>
      )}
      {AREAS.map((ar, i) => {
        const p = pt(ar.a);
        return (
          <g key={"a" + i}>
            <circle className="eb-visual-area" cx={p.x} cy={p.y} r={36} />
            {ar.lines.map((l, k) => <Mid key={k} c="area-label" x={p.x} y={p.y - 9 + k * 18} s={13.5}>{l}</Mid>)}
          </g>
        );
      })}
    </Frame>
  );
}
