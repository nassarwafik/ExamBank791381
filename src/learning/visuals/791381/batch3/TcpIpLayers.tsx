import type { LearningVisualProps } from "../../types";

/**
 * «طبقات TCP/IP الأربع» (Book 791381, PDF 82) — the TCP/IP model's four layers, numbered by the book top→bottom as
 * 4 Application, 3 Transport, 2 Internet, 1 Link, with the page's Arabic names. Motion: a data unit travels DOWN beside the
 * stack 4 → 3 → 2 → 1 (the direction data takes as it is sent), along a downward arrow named «إرسال». Reduced motion ⇒ the
 * unit rests at the Application layer.
 */
const LAYERS = [
  { n: 4, en: "Application", ar: "التطبيق" },
  { n: 3, en: "Transport", ar: "النقل" },
  { n: 2, en: "Internet", ar: "الإنترنت" },
  { n: 1, en: "Link", ar: "الربط" },
];
const X = 62, W = 312, H = 44, GAP = 8, Y0 = 6;
export default function TcpIpLayers({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  const yOf = (i: number) => Y0 + i * (H + GAP);
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 212"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {LAYERS.map((l, i) => (
        <g key={l.en}>
          <rect className="eb-visual-seg is-v4" x={X} y={yOf(i)} width={W} height={H} rx="7" />
          <text className="eb-visual-token" x={X + 14} y={yOf(i) + H / 2} textAnchor="start" dominantBaseline="central" style={{ fontSize: 17 }}>{l.n}. {l.en}</text>
          <text className="eb-visual-node-label" x={X + W - 14} y={yOf(i) + H / 2} textAnchor="end" dominantBaseline="central" style={{ fontSize: 16 }}>{l.ar}</text>
        </g>
      ))}
      {/* the sending direction, and the data unit going down it */}
      <text className="eb-visual-caption-svg" x="28" y="20" textAnchor="middle" style={{ fontSize: 14 }}>إرسال</text>
      <path className="eb-visual-link is-strong" fill="none" d={`M 28 30 V ${yOf(3) + H - 2} m -7 -10 l 7 10 l 7 -10`} />
      {!reducedMotion ? (
        <g className="eb-visual-packet">
          <rect x="-9" y="-9" width="18" height="18" rx="3" />
          <animateMotion dur="4.8s" repeatCount="indefinite" path={`M 28 38 L 28 ${yOf(3) + H / 2}`} />
        </g>
      ) : (
        <rect className="eb-visual-packet-static" x="19" y="32" width="18" height="18" rx="3" />
      )}
    </svg>
  );
}
