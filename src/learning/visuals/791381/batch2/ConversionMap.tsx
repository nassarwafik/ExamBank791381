import type { LearningVisualProps } from "../../types";

/**
 * «خلاصة التحويلات» (Book 791381, PDF 23) — the four methods the page lists, as one map: every conversion starts or ends
 * at the binary system, so binary stands at the top with a two-way arrow to decimal (the boxes) and a two-way arrow to Hex
 * (groups of 4 bits). There is no direct method between decimal and Hex: that side is dashed and says «نمرّ عبر الثنائي».
 * Motion: a dot goes decimal → binary → Hex and back, never along the dashed side. Reduced motion ⇒ the arrows alone.
 */
const BIN = { x: 190, y: 44 }, DEC = { x: 52, y: 172 }, HEX = { x: 328, y: 172 };
const NODES = [{ ...BIN, label: "ثنائي" }, { ...DEC, label: "عشري" }, { ...HEX, label: "Hex" }];
/** a two-way arrow between the edges of two circles of radius 40 */
const both = (p: { x: number; y: number }, q: { x: number; y: number }) => {
  const t = Math.atan2(q.y - p.y, q.x - p.x), c = Math.cos(t), s = Math.sin(t);
  const head = (x: number, y: number, a: number) => [0.5, -0.5].map(k => `M ${x} ${y} L ${x - 10 * Math.cos(a + k)} ${y - 10 * Math.sin(a + k)}`).join(" ");
  const [x1, y1, x2, y2] = [p.x + 42 * c, p.y + 42 * s, q.x - 42 * c, q.y - 42 * s];
  return `M ${x1} ${y1} L ${x2} ${y2} ${head(x2, y2, t)} ${head(x1, y1, t + Math.PI)}`;
};

export default function ConversionMap({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  const note = (x: number, y: number, lines: string[], anchor: "start" | "middle" | "end") => lines.map((l, k) => (
    <text key={l} className="eb-visual-caption-svg" x={x} y={y + k * 18} textAnchor={anchor} style={{ fontSize: 13.5 }}>{l}</text>
  ));
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 220"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <path className="eb-visual-link is-strong" fill="none" d={both(DEC, BIN)} />
      <path className="eb-visual-link is-strong" fill="none" d={both(HEX, BIN)} />
      <line className="eb-visual-ring" x1={DEC.x + 42} y1={DEC.y} x2={HEX.x - 42} y2={HEX.y} style={{ stroke: "var(--eb-muted)" }} />
      {note(100, 84, ["الصناديق", "وجمع القيم"], "end")}
      {note(280, 84, ["كل رمز", "4 بتات"], "start")}
      {note(190, 158, ["نمرّ عبر الثنائي"], "middle")}
      {/* the dot goes through binary, there and back, under the circles */}
      {!reducedMotion && (
        <circle className="eb-visual-dot" r="6">
          <animateMotion dur="6s" repeatCount="indefinite" path={`M ${DEC.x} ${DEC.y} L ${BIN.x} ${BIN.y} L ${HEX.x} ${HEX.y} L ${BIN.x} ${BIN.y} Z`} />
        </circle>
      )}
      {NODES.map((n, i) => (
        <g key={i}>
          <circle className="eb-visual-hub" cx={n.x} cy={n.y} r="40" />
          <text className="eb-visual-hub-label" x={n.x} y={n.y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 17 }}>{n.label}</text>
        </g>
      ))}
    </svg>
  );
}
