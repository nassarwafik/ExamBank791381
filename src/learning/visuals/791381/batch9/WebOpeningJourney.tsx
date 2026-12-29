import type { LearningVisualProps } from "../../types";

/**
 * «سيناريو تكاملي: فتح موقع» (Book 791381, PDF 261) — the four stages in the printed order, from top to bottom with
 * arrows: DNS, ARP, TCP Handshake, HTTP/HTTPS; each one with the question it answers. Motion: each stage appears
 * after the previous one (one-shot, freeze). Still frame: the whole journey.
 */
/** An arrowhead whose tip is at (x, y), pointing right and turned by `deg`. */
const tip = (x: number, y: number, deg = 0, tone = "var(--eb-primary)") => (
  <path d="M0 0l-10 -5.5v11z" transform={`translate(${x} ${y}) rotate(${deg})`} style={{ fill: tone }} />
);
const STAGES: [string, string, string][] = [
  ["DNS", "UDP 53", "‏ما عنوان IP للموقع؟"],
  ["ARP", "Broadcast", "‏ما عنوان MAC للبوابة؟"],
  ["TCP Handshake", "SYN · SYN-ACK · ACK", "هل الخادم مستعدّ؟"],
  ["HTTP/HTTPS", "GET · 80/443", "أعطني الصفحة"],
];
export default function WebOpeningJourney({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 240"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {STAGES.map(([title, note, ask], i) => {
        const y = 4 + i * 62;
        return (
          <g key={title} data-stage={title} opacity={reducedMotion ? 1 : 0}>
            {!reducedMotion && <animate id={`j${i}`} attributeName="opacity" from="0" to="1" dur="0.6s" begin={i === 0 ? "0.3s" : `j${i - 1}.end`} fill="freeze" />}
            {i > 0 && <line className="eb-visual-link is-strong" x1="180" y1={y - 16} x2="180" y2={y - 9} />}
            {i > 0 && tip(180, y - 1, 90)}
            <rect className={"eb-visual-seg " + (i % 2 ? "is-v6" : "is-v4")} x="4" y={y} width="352" height="46" rx="8" />
            <circle className="eb-visual-router" cx="27" cy={y + 23} r="14" />
            <text className="eb-visual-node-label is-inverse" x="27" y={y + 23} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>{i + 1}</text>
            <text className="eb-visual-node-label" x="50" y={y + 15} dominantBaseline="central" style={{ fontSize: 14 }}>{title}</text>
            <text className="eb-visual-caption-svg" x="50" y={y + 33} dominantBaseline="central">{note}</text>
            <text className="eb-visual-node-label" x="346" y={y + 23} textAnchor="end" dominantBaseline="central">{ask}</text>
          </g>
        );
      })}
    </svg>
  );
}
