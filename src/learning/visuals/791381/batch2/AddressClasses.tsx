import type { LearningVisualProps } from "../../types";

/**
 * «فئات العناوين» (Book 791381, PDF 35) — the class is decided by the FIRST octet only: A = 1–126, B = 128–191,
 * C = 192–223. A number line holds the three class bands, each with its whole range written under it (the boundary
 * numbers sit too close to be ticks). The page's own solved example 172.20.5.9 points at its place in band B. Motion: the
 * pointer bobs over that place. Reduced motion ⇒ the pointer stands still.
 */
const X0 = 14, W = 352, Y = 92, H = 40, MAX = 223;
const px = (v: number) => X0 + (v / MAX) * W;
const BANDS = [
  { a: 1, b: 126, label: "A", cls: "is-a", fill: "var(--eb-primary)" },
  { a: 128, b: 191, label: "B", cls: "is-b", fill: "var(--eb-info-tx)" },
  { a: 192, b: 223, label: "C", cls: "is-c", fill: "var(--eb-success-tx)" },
];

export default function AddressClasses({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 186"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-caption-svg" x="190" y="20" textAnchor="middle" style={{ fontSize: 14 }}>ننظر إلى الرقم الأول من اليسار فقط</text>
      {/* the example address: its first octet stands over its place on the line */}
      <text className="eb-visual-token" x={px(172) + 16} y="54" textAnchor="end" style={{ fontSize: 17 }}>172</text>
      <text className="eb-visual-token" x={px(172) + 17} y="54" textAnchor="start" style={{ fontSize: 14, fill: "var(--eb-muted)" }}>.20.5.9</text>
      <path className={"eb-visual-dot" + (reducedMotion ? "" : " eb-visual-pin-anim")} d={`M ${px(172)} ${Y - 4} l -9 -18 h 18 Z`} />
      {BANDS.map((bd, i) => {
        const x = px(bd.a), w = px(bd.b) - px(bd.a);
        return (
          <g key={i}>
            <rect className={"eb-visual-band " + bd.cls} x={x} y={Y} width={w} height={H} rx="5" style={{ fill: bd.fill }} />
            <text className="eb-visual-band-label" x={x + w / 2} y={Y + H / 2} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 18 }}>{bd.label}</text>
            <text className="eb-visual-tick" x={x + w / 2} y={Y + H + 20} textAnchor="middle" style={{ fontSize: 13, fill: "var(--eb-text)" }}>{`${bd.a}–${bd.b}`}</text>
          </g>
        );
      })}
      <text className="eb-visual-caption-svg" x="190" y="177" textAnchor="middle" style={{ fontSize: 13 }}>172 بين 128 و 191، إذًا الفئة B</text>
    </svg>
  );
}
