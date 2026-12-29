import type { LearningVisualProps } from "../../types";

/**
 * «أمثلة اختصار IPv6» (Book 791381, PDF 167) — the page's three examples, character for character. In the full
 * address the zeros that go away are struck through (leading zeros of a group, and the run of all-zero groups that
 * becomes "::", once). Motion: each short form is revealed under its full form, one after another (one-shot). Still
 * frame: all pairs complete.
 */
/** In `full`, the brackets (never drawn) hold the zeros that the short form drops. */
const PAIRS = [
  { full: "2001:[0]db8:[0000:0000:0000:]ff00:[00]42:8329", short: "2001:db8::ff00:42:8329" },
  { full: "fe80:[0000:0000:0000:0]202:b3ff:fe1e:8329", short: "fe80::202:b3ff:fe1e:8329" },
  { full: "2a00:8640:[0000:0000:0]200:23ff:fe10:8329", short: "2a00:8640::200:23ff:fe10:8329" },
];
const GONE = { fill: "var(--eb-danger-tx)", textDecoration: "line-through" };
export default function Ipv6Compression({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 208"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-caption-svg" x="180" y="10" textAnchor="middle" dominantBaseline="central">
        الأصفار <tspan style={GONE}>المشطوبة</tspan> تُحذف، والمقاطع الصفرية تصبح <tspan style={{ fontWeight: 700, fill: "var(--eb-success-tx)" }}>::</tspan> مرة واحدة
      </text>
      {PAIRS.map((p, i) => {
        const y = 24 + i * 62;
        return (
          <g key={i}>
            <rect className="eb-visual-seg" x="4" y={y} width="352" height="56" rx="7" />
            <text className="eb-visual-token" data-full={i} x="180" y={y + 15} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 13.5, fill: "var(--eb-text)", fontWeight: 400 }}>
              {p.full.split(/[[\]]/).map((s, k) => k % 2 ? <tspan key={k} style={GONE}>{s}</tspan> : s)}
            </text>
            <path d={`M 174 ${y + 25} h 12 l -6 6 z`} style={{ fill: "var(--eb-muted)" }} />
            <text className="eb-visual-token" data-short={i} x="180" y={y + 42} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14.5 }} opacity={reducedMotion ? 1 : 0}>
              {p.short.split("::")[0]}<tspan style={{ fill: "var(--eb-success-tx)" }}>::</tspan>{p.short.split("::")[1]}
              {!reducedMotion && <animate id={`shortReveal${i}`} attributeName="opacity" begin={i === 0 ? "0.5s" : `shortReveal${i - 1}.end`} dur="0.7s" values="0;1" fill="freeze" />}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
