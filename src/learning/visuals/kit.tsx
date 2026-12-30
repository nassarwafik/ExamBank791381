import type { CSSProperties, ReactNode, SVGProps } from "react";
import type { LearningVisualProps } from "./types";

/**
 * The parts every drawing of the networking book repeats (docs/enterprise-net3-visuals.md §«الحجم»): the drawing's frame, a centred label,
 * a label on its baseline and a rounded box. They only write the SVG attributes once, so the drawings stay within their size budget;
 * they hold no text and no content. `c` is a class of visuals.css without its `eb-visual-` prefix (a label's own class, a strong link by default),
 * `s` a font size and `f` a colour token of the theme.
 */
const cls = (c?: string) => (c === undefined ? undefined : "eb-visual-" + c);
const fill = (f?: string) => (f === undefined ? undefined : { fill: `var(--eb-${f})` });

type FrameProps = Omit<LearningVisualProps, "reducedMotion"> & { reducedMotion?: boolean } & Pick<SVGProps<SVGSVGElement>, "viewBox" | "preserveAspectRatio" | "children">;
/** The drawing's root. A still drawing passes its props as they are, so `reducedMotion` is dropped here. */
export const Frame = ({ ariaLabel, className, reducedMotion: _still, ...rest }: FrameProps) =>
  <svg className={"eb-visual" + (className ? " " + className : "")} aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" role="img" {...rest} />;

type LabelProps = Omit<SVGProps<SVGTextElement>, "className" | "style"> & { c?: string; s?: number; f?: string; style?: CSSProperties };
/** Text centred on (x, y) in both directions. */
export const Mid = (p: LabelProps) => <Base dominantBaseline="central" {...p} />;
/** Text centred on x, standing on the baseline y. */
export const Base = (p: LabelProps) => <Txt textAnchor="middle" {...p} />;
/** The heading at the top of a 380-wide drawing. */
export const Title = ({ children }: { children: ReactNode }) => <Base x={190} y={20} s={14.5}>{children}</Base>;
/** Text that starts (left side) at x, centred on y. */
export const Start = (p: LabelProps) => <Txt dominantBaseline="central" {...p} />;
/** Text that ends (right side) at x, centred on y. */
export const End = (p: LabelProps) => <Txt textAnchor="end" dominantBaseline="central" {...p} />;
export const Txt = ({ c = "node-label", s, f, style, ...rest }: LabelProps) =>
  <text className={cls(c)} style={{ fontSize: s, ...fill(f), ...style }} {...rest} />;

type BoxProps = Omit<SVGProps<SVGRectElement>, "className" | "width" | "height" | "rx"> & { c?: string; w: number; h: number; r?: number; f?: string; style?: CSSProperties };
export const Box = ({ c, w, h, r = 8, f, ...rest }: BoxProps) => <rect className={cls(c)} width={w} height={h} rx={r} style={fill(f)} {...rest} />;
/** A box with one label in its middle; `t` is the label's class, `s` its font size. */
export const Cell = ({ t, s, children, ...box }: BoxProps & { t?: string; s?: number }) => (
  <><Box {...box} /><Mid c={t} x={+box.x! + box.w / 2} y={+box.y! + box.h / 2} s={s}>{children}</Mid></>
);
/** A message on the move: a small box centred on the origin, so its path is the path of its middle. */
export const Msg = ({ w = 18, h = 14, r = 3 }: { w?: number; h?: number; r?: number }) => <Box x={-w / 2} y={-h / 2} w={w} h={h} r={r} />;
export const Group = ({ c, ...rest }: Omit<SVGProps<SVGGElement>, "className"> & { c: string }) => <g className={cls(c)} {...rest} />;

type LineProps = Omit<SVGProps<SVGLineElement>, "className"> & { c?: string };
export const Wire = ({ c = "link is-strong", ...rest }: LineProps) => <line className={cls(c)} {...rest} />;
/** A path that is only a stroke, never filled. */
export const Stroke = ({ c, ...rest }: Omit<SVGProps<SVGPathElement>, "className" | "fill"> & { c?: string }) => <path className={cls(c)} fill="none" {...rest} />;
/** A link drawn as a path (an arrow, or a bent line). */
export const Link = (p: SVGProps<SVGPathElement>) => <Stroke c="link is-strong" {...p} />;

/** Motion steps on opacity: shown while the step lasts, or faded through `values`. */
export const Show = (p: SVGProps<SVGSetElement>) => <set attributeName="opacity" to="1" {...p} />;
export const Fade = (p: SVGProps<SVGAnimateElement>) => <animate attributeName="opacity" {...p} />;

/** An arrowhead whose tip is at (x, y), pointing right and turned by `deg`. */
export const Tip = ({ x, y, deg = 0, tone = "var(--eb-primary)" }: { x: number; y: number; deg?: number; tone?: string }) =>
  <path d="M0 0l-10 -5.5v11z" transform={`translate(${x} ${y}) rotate(${deg})`} style={{ fill: tone }} />;
/** An arrow from (x1, y1) to (x2, y2); `size` is the length of its head's strokes. */
export const Arrow = ({ x1, y1, x2, y2, size = 10 }: { x1: number; y1: number; x2: number; y2: number; size?: number }) => {
  const a = Math.atan2(y2 - y1, x2 - x1), h = (s: number) => `${x2 - size * Math.cos(a + s)} ${y2 - size * Math.sin(a + s)}`;
  return <Link d={`M ${x1} ${y1} L ${x2} ${y2} M ${h(0.5)} L ${x2} ${y2} L ${h(-0.5)}`} />;
};
