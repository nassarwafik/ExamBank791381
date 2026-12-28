// EDU-04 — the few marks the course's figures are drawn with, so a figure is its data and not repeated markup. Arabic runs right to left, anything
// else left to right. The classes are visuals.css's (light and dark).
type Mark = Record<string, string | number | undefined>;
const V = "eb-visual-";

/** Centred words: `kind` is the text class (token, zone-label, row-label, part-label, meta); a token takes its size. */
export const say = (kind: string, x: number, y: number, words: string, size?: number, mark?: Mark) =>
  <text key={x + "," + y} className={V + kind} x={x} y={y} textAnchor="middle" direction={/[\u0600-\u06ff]/.test(words) ? undefined : "ltr"} style={size ? { fontSize: size } : undefined} {...mark}>{words}</text>;
/** A line or an outline. */
export const line = (d: string, kind = "link is-strong", mark?: Mark) => <path key={d} className={V + kind} d={d} fill={kind.startsWith("link") ? "none" : undefined} fillRule="evenodd" {...mark} />;
/** A cell holding one letter. */
export const cell = (x: number, y: number, w: number, letter: string, kind = "", mark?: Mark) =>
  <g key={x + "," + y} {...mark}><rect className={V + "seg " + kind} x={x} y={y} width={w} height="36" rx="5" />{say("token", x + w / 2, y + 24, letter, 17)}</g>;
/** A rounded frame with its name at the top. */
export const frame = (x: number, y: number, w: number, h: number, name: string, kind = "") =>
  <g key={name}><rect className={V + "zone " + kind} x={x} y={y} width={w} height={h} rx="14" />{say("zone-label", x + w / 2, y + 20, name)}</g>;
/** A state; an accepting one has two circles. */
export const state = (x: number, y: number, q: string, accept?: boolean) =>
  <g key={x + "," + y}><circle className={V + "node" + (accept ? " is-target" : "")} cx={x} cy={y} r="21" />{accept && <circle className={V + "node"} cx={x} cy={y} r="16" />}{say("node-label", x, y + 5, q, undefined, { "data-state": q })}</g>;
/** An arrow between two points. */
export const arrow = (x1: number, y1: number, x2: number, y2: number) => {
  const d = Math.hypot(x2 - x1, y2 - y1), u = ((x2 - x1) / d) * 8, v = ((y2 - y1) / d) * 8;
  return line(`M${x1} ${y1}L${x2} ${y2}M${x2 - u + v / 2} ${y2 - v - u / 2}L${x2} ${y2}L${x2 - u - v / 2} ${y2 - v + u / 2}`);
};
export const circle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
/** A set in a Venn figure. */
export const ring = (cx: number, cy: number, rx: number, ry: number, kind = "") => <ellipse key={cx + "," + rx} className={V + "zone " + kind} cx={cx} cy={cy} rx={rx} ry={ry} />;
/** The two states of a gate from daily life: what moves it each way, and what leaves each as it is. */
export const gate = (names: string[], moves: string[], stays: string[] = []) => <>
  {arrow(20, 110, 68, 110)}
  {names.map((n, i) => <g key={i}>
    <circle className={V + "node" + (i ? " is-target" : "")} cx={110 + i * 160} cy="110" r="40" />{say("node-label", 110 + i * 160, 115, n)}
    {stays[i] && line(`M${96 + i * 160} 72C${80 + i * 160} 30 ${140 + i * 160} 30 ${124 + i * 160} 72`, "link")}{stays[i] && say("meta", 110 + i * 160, 28, stays[i])}
    {line(i ? "M240 136Q190 170 140 136M151 135L139 135L147 145" : "M140 84Q190 50 240 84M229 85L241 85L233 75")}{say("part-label", 190, 56 + i * 118, moves[i])}
  </g>)}
</>;
