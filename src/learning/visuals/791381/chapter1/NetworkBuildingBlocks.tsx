import type { LearningVisualProps } from "../../types";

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

export default function NetworkBuildingBlocks({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg
      className={"eb-visual" + (className ? " " + className : "")}
      viewBox="0 0 380 222" role="img" aria-label={ariaLabel}
      xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet"
    >
      {/* the network bar the foundations carry */}
      <rect className="eb-visual-hub" x="12" y="14" width="356" height="46" rx="10" />
      <text className="eb-visual-hub-label" x="190" y="37" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 17 }}>شبكة تعمل</text>

      {/* three foundation pillars */}
      {PILLARS.map((p, i) => (
        <g key={i}>
          <rect className={"eb-visual-pillar" + (reducedMotion ? "" : " eb-visual-pillar-anim")} x={p.x} y="72" width={PW} height="126" rx="8"
            style={reducedMotion ? undefined : { animationDelay: `${i * 0.6}s` }} />
          {p.lines.map((l, k) => <text key={k} className="eb-visual-pillar-label" x={p.x + PW / 2} y={100 + k * 20} textAnchor="middle" style={{ fontSize: 15 }}>{l}</text>)}
          {p.eg.map((l, k) => <text key={k} className="eb-visual-caption-svg" x={p.x + PW / 2} y={154 + k * 20} textAnchor="middle" style={{ fontSize: 13 }}>{l}</text>)}
        </g>
      ))}

      {/* ground line */}
      <line className="eb-visual-ground" x1="12" y1="208" x2="368" y2="208" />
    </svg>
  );
}
