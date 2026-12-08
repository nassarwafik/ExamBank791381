/**
 * The scratch pad's whiteboard engine (owner request: «اجعل المسودة متطورة كتابيا مثل Microsoft Whiteboard … واسمح بحفظ ما اكتب
 * للحاسوب ك png»). Pure drawing and geometry: no React, no network, no storage. Everything is kept in WORLD units (CSS pixels at
 * zoom 1); the view (pan + zoom) only decides what part of that world the canvas shows, so moving or zooming never changes a stroke.
 */

export type BoardTool = "select" | "pen" | "highlighter" | "eraser" | "strokeEraser" | "line" | "arrow" | "rect" | "ellipse" | "text" | "pan";
export type ItemKind = "pen" | "highlighter" | "eraser" | "line" | "arrow" | "rect" | "ellipse" | "text" | "image" | "polygon";
/** x, y in world units; p = pen pressure 0..1, or -1 when the device reports none (mouse, finger). */
export type Pt = [number, number, number];
/** A text item: `points[0]` is where it starts (its top, and its right edge in Arabic / its left edge in Latin), `size` its letters'
 *  height in world units, `tw` its widest line as measured when written, `font` the family it was written in. */
export type BoardItem = { kind: ItemKind; color: string; width: number; points: Pt[]; text?: string; size?: number; tw?: number; font?: string;
  /** An image: its picture as a data: URL (read on this device; never sent). `points` are its top-left and bottom-right corners
   *  as shown (after turning and cropping). */
  src?: string;
  /** An image's quarter turns clockwise (0–3; none = 0). */
  rot?: number;
  /** The part of an image's picture that is shown, as fractions of the picture before turning: [x, y, width, height]; none = all. */
  crop?: [number, number, number, number];
  /** An arrow with a head at both ends (none = a head at its end only). */
  both?: boolean;
  /** A closed shape's fill colour (a `COLORS` id; none = not filled), painted see-through so what lies under it still shows. */
  fill?: string;
  /** How opaque that fill is, one of `FILL_OPACITIES` (none = `FILL_ALPHA`, the see-through tint); 1 = a full, opaque fill. */
  fillAlpha?: number };
export type View = { x: number; y: number; zoom: number };
export type Paper = "plain" | "grid" | "lines" | "dots";

/** The theme's own text colour (dark on light, light on dark), resolved when drawn. */
export const INK = "ink";
export const COLORS: readonly { id: string; label: string }[] = [
  { id: INK, label: "لون الكتابة" }, { id: "#2563eb", label: "أزرق" }, { id: "#dc2626", label: "أحمر" },
  { id: "#16a34a", label: "أخضر" }, { id: "#ea580c", label: "برتقالي" }, { id: "#9333ea", label: "بنفسجي" }, { id: "#facc15", label: "أصفر" }
];
export const WIDTHS: readonly { id: number; label: string }[] = [{ id: 2, label: "رفيع" }, { id: 4, label: "متوسط" }, { id: 8, label: "عريض" }];
export const PAPERS: readonly { id: Paper; label: string }[] = [
  { id: "plain", label: "ورقة بيضاء" }, { id: "grid", label: "مربعات" }, { id: "lines", label: "أسطر" }, { id: "dots", label: "نقاط" }
];
export const ZOOM_MIN = 0.25;
export const ZOOM_MAX = 4;
export const GRID = 28;
const HIGHLIGHT_DEFAULT = "#facc15";
/** «بلا تعبئة»: a closed shape drawn or recoloured with this is left unfilled. */
export const NO_FILL = "";
/** How opaque a fill is: a tint, so writing, lines and pictures under or inside the shape stay readable. */
export const FILL_ALPHA = 0.35;
/** «شفافية التعبئة»: how see-through a fill is, as its opacity — from a full, opaque fill to a light tint. */
export const FILL_OPACITIES: readonly { id: number; label: string }[] = [
  { id: 1, label: "تعبئة كاملة (غير شفافة)" }, { id: 0.75, label: "شفافية 25٪" }, { id: 0.5, label: "شفافية 50٪" },
  { id: FILL_ALPHA, label: "شفافية 65٪" }, { id: 0.2, label: "شفافية 80٪" }
];
const isFillOpacity = (a: unknown): a is number => FILL_OPACITIES.some(o => o.id === a);
/** The opacity a shape's fill is painted with (anything but one of `FILL_OPACITIES` = the default tint). */
export const fillAlphaOf = (it: BoardItem) => (isFillOpacity(it.fillAlpha) ? it.fillAlpha : FILL_ALPHA);
/** Can this kind be filled? Only closed shapes: a rectangle, an ellipse / circle, a triangle or a four-sided shape. */
export const fillable = (k: ItemKind) => k === "rect" || k === "ellipse" || k === "polygon";
/** The item filled with `fill` at opacity `alpha` (none = unfilled; the default tint is not written down); an item that cannot be
 *  filled is returned unchanged. */
export function filledWith(it: BoardItem, fill: string, alpha: number = FILL_ALPHA): BoardItem {
  if (!fillable(it.kind)) return it;
  const next = { ...it };
  if (fill === NO_FILL) { delete next.fill; delete next.fillAlpha; return next; }
  next.fill = fill;
  if (isFillOpacity(alpha) && alpha !== FILL_ALPHA) next.fillAlpha = alpha; else delete next.fillAlpha;
  return next;
}

/** Text size for a width choice (رفيع / متوسط / عريض → 19 / 26 / 40). */
export const textSize = (width: number) => 12 + width * 3.5;
export const TEXT_LINE = 1.3;
/** Right to left when the first letter is Arabic / Hebrew, or when there is no letter yet (the app writes Arabic). */
export function isRtlText(s: string): boolean {
  const m = s.match(/[A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF]|[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/);
  return !m || /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/.test(m[0]);
}
const textLines = (it: BoardItem) => (it.text ?? "").split("\n");
/** The box a text item covers, in world units. */
export function textBox(it: BoardItem): Box {
  const size = it.size ?? textSize(it.width), [x, y] = it.points[0] ?? [0, 0];
  const lines = textLines(it), tw = it.tw ?? Math.max(...lines.map(l => l.length)) * size * 0.55;
  const rtl = isRtlText(it.text ?? "");
  return { minX: rtl ? x - tw : x, maxX: rtl ? x : x + tw, minY: y, maxY: y + lines.length * size * TEXT_LINE };
}
let measurer: CanvasRenderingContext2D | null | undefined;
/** The widest line's width (world units) of this text in this font; an estimate where the browser cannot measure. */
export function measureText(text: string, size: number, font: string): number {
  if (measurer === undefined) { try { measurer = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null; } catch { measurer = null; } }
  const lines = text.split("\n");
  if (!measurer || typeof measurer.measureText !== "function") return Math.max(...lines.map(l => l.length)) * size * 0.55;
  measurer.font = size + "px " + font;
  return Math.max(...lines.map(l => measurer!.measureText(l).width));
}

// ── images ──
const images = new Map<string, HTMLImageElement>();
const imageListeners = new Set<() => void>();
/** The decoded picture of an image item (null until it has loaded; the board is told to repaint when it does). */
export function imageOf(src: string): HTMLImageElement | null {
  if (typeof Image === "undefined") return null;
  let img = images.get(src);
  if (!img) {
    img = new Image();
    img.onload = () => imageListeners.forEach(f => f());
    img.src = src;
    images.set(src, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}
/** Called whenever a picture finishes loading (to repaint). Returns the unsubscribe. */
export function onImageLoaded(f: () => void): () => void { imageListeners.add(f); return () => { imageListeners.delete(f); }; }
/** Waits (at most `ms`) for every picture of these items to be ready — before the board is saved as PNG. */
export async function imagesReady(items: readonly BoardItem[], ms = 4000): Promise<void> {
  const pending = items.filter(it => it.kind === "image" && it.src).map(it => { imageOf(it.src!); return images.get(it.src!); })
    .filter((img): img is HTMLImageElement => !!img && !(img.complete && img.naturalWidth > 0));
  if (!pending.length) return;
  await Promise.race([Promise.all(pending.map(img => img.decode().catch(() => undefined))), new Promise(res => setTimeout(res, ms))]);
}
export const IMAGE_MAX_BYTES = 15 * 1024 * 1024;   // a file larger than this is refused
const IMAGE_MAX_SIDE = 1600;                        // a larger picture is scaled down when it is read (memory)
/**
 * Reads an image file chosen, dropped or pasted on THIS device into a data: URL with its size, scaled down to at most 1600 px a side.
 * Rejects what is not a picture the browser can decode. Nothing is sent anywhere.
 */
export async function readImageFile(file: File): Promise<{ src: string; w: number; h: number }> {
  if (!file.type.startsWith("image/")) throw new Error("not an image");
  const original = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsDataURL(file); });
  const img = new Image();
  img.src = original;
  await img.decode();
  let w = img.naturalWidth, h = img.naturalHeight;
  if (!w || !h) throw new Error("empty image");
  if (Math.max(w, h) <= IMAGE_MAX_SIDE) return { src: original, w, h };
  const k = IMAGE_MAX_SIDE / Math.max(w, h);
  w = Math.round(w * k); h = Math.round(h * k);
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) return { src: original, w: img.naturalWidth, h: img.naturalHeight };
  ctx.drawImage(img, 0, 0, w, h);
  return { src: c.toDataURL(file.type === "image/jpeg" ? "image/jpeg" : "image/png", 0.92), w, h };
}

export const isShape = (k: ItemKind) => k === "line" || k === "arrow" || k === "rect" || k === "ellipse";
export const clampZoom = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));

/** The width the item is painted with (a highlighter is broad, an eraser broader). */
export function paintWidth(it: Pick<BoardItem, "kind" | "width">): number {
  return it.kind === "highlighter" ? it.width * 4 : it.kind === "eraser" ? Math.max(16, it.width * 5) : it.width;
}

const colorOf = (it: BoardItem, ink: string) =>
  it.color === INK ? (it.kind === "highlighter" ? HIGHLIGHT_DEFAULT : ink) : it.color;

/** Screen (CSS px inside the canvas) → world. */
export const toWorld = (v: View, cx: number, cy: number): [number, number] => [v.x + cx / v.zoom, v.y + cy / v.zoom];

/** The view zoomed by `factor` keeping the world point under (cx, cy) where it is. */
export function zoomAt(v: View, factor: number, cx: number, cy: number): View {
  const zoom = clampZoom(v.zoom * factor);
  const [wx, wy] = toWorld(v, cx, cy);
  return { x: wx - cx / zoom, y: wy - cy / zoom, zoom };
}

function ellipsePoints(a: Pt, b: Pt, n = 48): [number, number][] {
  const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2, rx = Math.abs(b[0] - a[0]) / 2, ry = Math.abs(b[1] - a[1]) / 2;
  return Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) * Math.PI * 2; return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)] as [number, number]; });
}

/** The item as a polyline (for hit tests and bounds). */
export function outline(it: BoardItem): [number, number][] {
  const p = it.points;
  if (!p.length) return [];
  if (it.kind === "text") { const b = textBox(it); return [[b.minX, b.minY], [b.maxX, b.minY], [b.maxX, b.maxY], [b.minX, b.maxY], [b.minX, b.minY]]; }
  if (it.kind === "image") { const a = p[0], b = p[p.length - 1]; return [[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]], [a[0], a[1]]]; }
  if (it.kind === "polygon") return [...p, p[0]].map(q => [q[0], q[1]]);   // closed: its corners, back to the first
  if (!isShape(it.kind)) return p.map(q => [q[0], q[1]]);
  const a = p[0], b = p[p.length - 1];
  if (it.kind === "rect") return [[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]], [a[0], a[1]]];
  if (it.kind === "ellipse") return ellipsePoints(a, b);
  return [[a[0], a[1]], [b[0], b[1]]];
}

function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Does a stroke eraser of radius `r` at (x, y) touch this item? (A partial-eraser mark is never «touched».) */
export function hits(it: BoardItem, x: number, y: number, r: number): boolean {
  if (it.kind === "eraser") return false;
  if (it.kind === "text") { const b = textBox(it); return x >= b.minX - r && x <= b.maxX + r && y >= b.minY - r && y <= b.maxY + r; }
  if (it.kind === "image" && it.points.length) {
    const a = it.points[0], b = it.points[it.points.length - 1];
    return x >= Math.min(a[0], b[0]) - r && x <= Math.max(a[0], b[0]) + r && y >= Math.min(a[1], b[1]) - r && y <= Math.max(a[1], b[1]) + r;
  }
  const line = outline(it), reach = r + paintWidth(it) / 2;
  if (line.length === 1) return Math.hypot(x - line[0][0], y - line[0][1]) <= reach;
  for (let i = 1; i < line.length; i++) if (segDist(x, y, line[i - 1][0], line[i - 1][1], line[i][0], line[i][1]) <= reach) return true;
  return false;
}

/** Is (x, y) inside a filled closed shape? (A click there selects it; the stroke eraser still needs its outline, so rubbing out
 *  writing inside a filled shape never takes the shape with it.) */
export function insideFilled(it: BoardItem, x: number, y: number): boolean {
  return !!it.fill && fillable(it.kind) && it.points.length > 1 && insidePolygon(x, y, outline(it));
}

export type Box = { minX: number; minY: number; maxX: number; maxY: number };
/** The box around everything visible (erasers excluded), or null on an empty board. */
export function boundsOf(items: readonly BoardItem[]): Box | null {
  let b: Box | null = null;
  for (const it of items) {
    if (it.kind === "eraser") continue;
    const w = it.kind === "text" ? 2 : it.kind === "image" ? 0 : paintWidth(it) / 2 + (it.kind === "arrow" ? it.width * 4 : 0);
    for (const [x, y] of outline(it)) {
      if (!b) b = { minX: x - w, minY: y - w, maxX: x + w, maxY: y + w };
      else { b.minX = Math.min(b.minX, x - w); b.minY = Math.min(b.minY, y - w); b.maxX = Math.max(b.maxX, x + w); b.maxY = Math.max(b.maxY, y + w); }
    }
  }
  return b;
}

/** The item scaled by `k` about (cx, cy): its points, its line width and, for a text, its letters' size and measured width. */
export function scaledBy(it: BoardItem, k: number, cx: number, cy: number): BoardItem {
  const next: BoardItem = { ...it, width: Math.min(60, Math.max(0.5, it.width * k)), points: it.points.map(([x, y, p]) => [cx + (x - cx) * k, cy + (y - cy) * k, p] as Pt) };
  if (it.kind === "image") next.width = it.width;
  if (it.kind === "text") {
    const size = (it.size ?? textSize(it.width)) * k;
    next.width = it.width; next.size = size; next.tw = it.tw !== undefined ? it.tw * k : undefined;
  }
  return next;
}
export const SCALE_MIN_SIDE = 4;      // world units: a selection is never shrunk below this
export const SCALE_MAX_SIDE = 6000;   // …nor grown beyond this

/** The image turned a quarter clockwise about its centre: its box's width and height swap. */
export function rotatedImage(it: BoardItem): BoardItem {
  const a = it.points[0], b = it.points[it.points.length - 1];
  const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2, w = Math.abs(b[0] - a[0]), h = Math.abs(b[1] - a[1]);
  return { ...it, rot: ((it.rot ?? 0) + 1) % 4, points: [[cx - h / 2, cy - w / 2, -1], [cx + h / 2, cy + w / 2, -1]] };
}
export const CROP_MIN_SIDE = 4;   // world units: a crop smaller than this is refused
/**
 * The image cropped to the part inside `keep` (world units), or null when that part is too small or is the whole image.
 * The part kept is stored as fractions of the picture before turning, so a cropped image can still be turned, resized and
 * cropped again, and is drawn from the picture at its full resolution.
 */
export function croppedImage(it: BoardItem, keep: Box): BoardItem | null {
  const a = it.points[0], b = it.points[it.points.length - 1];
  const box = { minX: Math.min(a[0], b[0]), minY: Math.min(a[1], b[1]), maxX: Math.max(a[0], b[0]), maxY: Math.max(a[1], b[1]) };
  const x0 = Math.max(box.minX, Math.min(keep.minX, keep.maxX)), x1 = Math.min(box.maxX, Math.max(keep.minX, keep.maxX));
  const y0 = Math.max(box.minY, Math.min(keep.minY, keep.maxY)), y1 = Math.min(box.maxY, Math.max(keep.minY, keep.maxY));
  if (x1 - x0 < CROP_MIN_SIDE || y1 - y0 < CROP_MIN_SIDE) return null;
  const w = box.maxX - box.minX, h = box.maxY - box.minY;
  if (x0 - box.minX < 0.01 && y0 - box.minY < 0.01 && box.maxX - x1 < 0.01 && box.maxY - y1 < 0.01) return null;
  // a point of the shown box (u, v ∈ 0..1) back to the shown part of the picture, undoing each clockwise quarter turn
  const turns = (((it.rot ?? 0) % 4) + 4) % 4;
  const back = (u: number, v: number): [number, number] => { let s = u, t = v; for (let i = 0; i < turns; i++) [s, t] = [t, 1 - s]; return [s, t]; };
  const p = back((x0 - box.minX) / w, (y0 - box.minY) / h), q = back((x1 - box.minX) / w, (y1 - box.minY) / h);
  const [cx, cy, cw, ch] = it.crop ?? [0, 0, 1, 1];
  const s0 = Math.min(p[0], q[0]), s1 = Math.max(p[0], q[0]), t0 = Math.min(p[1], q[1]), t1 = Math.max(p[1], q[1]);
  return { ...it, crop: [cx + s0 * cw, cy + t0 * ch, (s1 - s0) * cw, (t1 - t0) * ch], points: [[x0, y0, -1], [x1, y1, -1]] };
}

/**
 * The cropped image shown whole again (null when it is not cropped): at the same scale, and with the part that was shown staying
 * where it was, so the picture grows round it.
 */
export function uncroppedImage(it: BoardItem): BoardItem | null {
  if (!it.crop) return null;
  const [cx, cy, cw, ch] = it.crop;
  if (!(cw > 0 && ch > 0)) return null;
  const a = it.points[0], b = it.points[it.points.length - 1];
  const w = Math.abs(b[0] - a[0]), h = Math.abs(b[1] - a[1]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  const turns = (((it.rot ?? 0) % 4) + 4) % 4, side = turns % 2 === 1;
  // the whole picture's size, upright (before its turns), at the scale the part is shown
  const fw = (side ? h : w) / cw, fh = (side ? w : h) / ch;
  // from the part's centre to the picture's centre, upright, then turned as the picture is (a clockwise quarter: (x, y) → (−y, x))
  let dx = (0.5 - (cx + cw / 2)) * fw, dy = (0.5 - (cy + ch / 2)) * fh;
  for (let i = 0; i < turns; i++) [dx, dy] = [-dy, dx];
  const W = side ? fh : fw, H = side ? fw : fh, ox = mx + dx, oy = my + dy;
  const next: BoardItem = { ...it, points: [[ox - W / 2, oy - H / 2, -1], [ox + W / 2, oy + H / 2, -1]] };
  delete next.crop;
  return next;
}

// ── smart shapes («أشكال ذكية»): a shape drawn by hand, recognised and drawn clean ──
export type SmartShape = { kind: "line" | "arrow" | "rect" | "ellipse" | "polygon"; points: Pt[]; name: string };
type XY = [number, number];
const pathLength = (p: readonly XY[]) => p.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);
/** The corners kept by Ramer–Douglas–Peucker: points farther than `eps` from the line between the kept ones. */
function simplify(p: readonly XY[], eps: number): XY[] {
  if (p.length < 3) return [...p];
  let far = 0, at = 0;
  for (let i = 1; i < p.length - 1; i++) { const d = segDist(p[i][0], p[i][1], p[0][0], p[0][1], p[p.length - 1][0], p[p.length - 1][1]); if (d > far) { far = d; at = i; } }
  if (far <= eps) return [p[0], p[p.length - 1]];
  return [...simplify(p.slice(0, at + 1), eps).slice(0, -1), ...simplify(p.slice(at), eps)];
}
/** The mean distance of the points to a closed polygon's sides. */
function polygonFit(p: readonly XY[], corners: readonly XY[]): number {
  let sum = 0;
  for (const [x, y] of p) {
    let best = Infinity;
    for (let i = 0; i < corners.length; i++) { const a = corners[i], b = corners[(i + 1) % corners.length]; best = Math.min(best, segDist(x, y, a[0], a[1], b[0], b[1])); }
    sum += best;
  }
  return sum / p.length;
}
/** The end of a straight stroke from `s` to `e`, levelled or made upright when it is within 6° of it. */
function levelled(s: XY, e: XY): XY {
  const deg = Math.abs(((Math.atan2(e[1] - s[1], e[0] - s[0]) * 180) / Math.PI) % 180);
  if (Math.min(deg, 180 - deg) < 6) return [e[0], s[1]];
  if (Math.abs(deg - 90) < 6) return [s[0], e[1]];
  return e;
}
/**
 * Is `head` an arrow's head at `tip`, for a shaft that comes from `from`? Measured against the head's own size (its reach from the
 * tip): it starts at the tip, reaches out to both sides of the shaft (its two barbs), lies behind the tip (a «<» opening the other
 * way is no head), and is small beside the shaft.
 */
function isArrowHead(head: readonly XY[], from: XY, tip: XY): boolean {
  const shaft = Math.hypot(tip[0] - from[0], tip[1] - from[1]);
  if (head.length < 2 || shaft <= 0) return false;
  const ux = (tip[0] - from[0]) / shaft, uy = (tip[1] - from[1]) / shaft;
  let left = 0, right = 0, reach = 0, nearest = Infinity, ahead = -Infinity;
  for (const [x, y] of head) {
    const dx = x - tip[0], dy = y - tip[1], d = Math.hypot(dx, dy), side = ux * dy - uy * dx;
    left = Math.max(left, side); right = Math.min(right, side); reach = Math.max(reach, d); nearest = Math.min(nearest, d);
    ahead = Math.max(ahead, dx * ux + dy * uy);
  }
  return reach >= 0.04 * shaft && reach <= 0.45 * shaft && nearest <= Math.max(0.4 * reach, 0.05 * shaft)
    && ahead <= 0.3 * reach && left >= 0.2 * reach && -right >= 0.2 * reach;
}
/**
 * A head drawn as its own stroke (a «V» or «^») at one end of a straight line or of an arrow: which end, or null. A line becomes an
 * arrow pointing to that end; an arrow given a head at its other end (its start) becomes a double-headed arrow. A head at the end an
 * arrow already points to, or on a double-headed arrow, is none.
 */
export function arrowHeadOn(line: BoardItem, stroke: readonly Pt[]): "end" | "start" | null {
  const arrow = line.kind === "arrow";
  if ((line.kind !== "line" && !(arrow && !line.both)) || line.points.length < 2 || stroke.length < 2) return null;
  const a: XY = [line.points[0][0], line.points[0][1]], b: XY = [line.points[line.points.length - 1][0], line.points[line.points.length - 1][1]];
  const head: XY[] = stroke.map(q => [q[0], q[1]]);
  if (!arrow && isArrowHead(head, a, b)) return "end";
  if (isArrowHead(head, b, a)) return "start";
  return null;
}
/** The line made an arrow pointing to the end its head was drawn at; an arrow given a head at its start, a double-headed arrow. */
export function headedLine(line: BoardItem, at: "end" | "start"): BoardItem {
  const a = line.points[0], b = line.points[line.points.length - 1];
  if (line.kind === "arrow") return { ...line, both: true };
  return { ...line, kind: "arrow", points: at === "end" ? [a, b] : [b, a] };
}
export const SMART_MIN_SIZE = 40;   // world units at 100 %: smaller marks stay as written (a dot, a letter)
/**
 * What shape a hand-drawn stroke is, if it is clearly one: a straight line (snapped to level / upright when within 6°), an arrow
 * (a straight shaft, then its head drawn at the tip without lifting the pen), a circle or
 * ellipse, a rectangle or square, a triangle, or another four-sided shape. Null when it is not clearly a shape (writing, a curve,
 * a scribble, an open stroke, or a mark smaller than `minSize`): it then stays as it was written.
 */
export function recognizeShape(stroke: readonly Pt[], minSize = SMART_MIN_SIZE): SmartShape | null {
  const p: XY[] = stroke.map(q => [q[0], q[1]]);
  if (p.length < 5) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of p) { minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y); }
  const w = maxX - minX, h = maxY - minY, diag = Math.hypot(w, h);
  if (diag < minSize) return null;
  // the length measured on points a little apart, so a shaky hand does not make the stroke look longer than it is
  const step = diag / 15, sparse: XY[] = [p[0]];
  for (const q of p.slice(1)) if (Math.hypot(q[0] - sparse[sparse.length - 1][0], q[1] - sparse[sparse.length - 1][1]) >= step) sparse.push(q);
  sparse.push(p[p.length - 1]);
  const len = pathLength(sparse);
  if (len <= 0) return null;
  const s = p[0], e = p[p.length - 1], chord = Math.hypot(e[0] - s[0], e[1] - s[1]);
  const pt = (x: number, y: number): Pt => [x, y, -1];
  // an arrow in one stroke: a straight shaft to its tip (where the stroke first gets as far from the start as it ever does: a head
  // drawn out and back passes the tip again), then the head drawn round the tip
  const dist = p.map(([x, y]) => Math.hypot(x - s[0], y - s[1])), far = Math.max(...dist);
  let tipAt = dist.findIndex(d => d >= 0.98 * far);
  while (tipAt + 1 < p.length && dist[tipAt + 1] > dist[tipAt]) tipAt++;
  if (far >= 0.8 * diag && tipAt < p.length - 2) {
    const tip = p[tipAt], shaftPath = p.slice(0, tipAt + 1);
    const straight = Math.max(...shaftPath.map(([x, y]) => segDist(x, y, s[0], s[1], tip[0], tip[1]))) <= 0.06 * far;
    if (straight && isArrowHead(p.slice(tipAt + 1), s, tip)) {
      const [ex, ey] = levelled(s, tip);
      return { kind: "arrow", points: [pt(s[0], s[1]), pt(ex, ey)], name: "سهم" };
    }
  }
  // a straight line: the stroke is barely longer than the distance it covers, and never strays from it
  if (chord >= 0.85 * len && Math.max(...p.map(([x, y]) => segDist(x, y, s[0], s[1], e[0], e[1]))) <= 0.06 * chord) {
    const [ex, ey] = levelled(s, e);
    return { kind: "line", points: [pt(s[0], s[1]), pt(ex, ey)], name: "خط مستقيم" };
  }
  // the other shapes are closed: the stroke ends near where it began, and goes round once
  if (chord > Math.max(0.22 * diag, 0.12 * len) || len < 2 * Math.max(w, h)) return null;
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, rx = w / 2, ry = h / 2;
  if (rx < minSize / 4 || ry < minSize / 4) return null;   // a closed stroke as thin as a line: not a shape
  const ellipseErr = p.reduce((sum, [x, y]) => sum + Math.abs(Math.hypot((x - cx) / rx, (y - cy) / ry) - 1), 0) / p.length;
  const rectErr = p.reduce((sum, [x, y]) => sum + Math.min(x - minX, maxX - x, y - minY, maxY - y), 0) / p.length / diag;
  let corners = simplify(p, 0.07 * diag);
  if (corners.length > 2 && Math.hypot(corners[0][0] - corners[corners.length - 1][0], corners[0][1] - corners[corners.length - 1][1]) < 0.2 * diag) corners = corners.slice(0, -1);
  // where the stroke began in the middle of a side, that start is no corner
  if (corners.length > 3) {
    const a = corners[corners.length - 1], b = corners[0], c = corners[1];
    if (segDist(b[0], b[1], a[0], a[1], c[0], c[1]) < 0.07 * diag) corners = corners.slice(1);
  }
  const polyErr = corners.length >= 3 ? polygonFit(p, corners) / diag : Infinity;
  const square = (a: number, b: number) => Math.abs(a - b) <= 0.12 * Math.max(a, b);
  const boxed = (kind: "rect" | "ellipse", name: string, round: string): SmartShape => {
    if (!square(w, h)) return { kind, points: [pt(minX, minY), pt(maxX, maxY)], name };
    const r = (w + h) / 4;   // nearly as wide as tall: a circle / a square
    return { kind, points: [pt(cx - r, cy - r), pt(cx + r, cy + r)], name: round };
  };
  // five to eight corners fitted much more closely than an ellipse (a pentagon, a hexagon): not recognised with certainty, so it stays
  // as written rather than becoming the wrong shape
  const ellipseDist = ellipseErr * (rx + ry) / 2 / diag;
  if (corners.length >= 5 && corners.length <= 8 && polyErr < 0.65 * ellipseDist) return null;
  if (ellipseErr < 0.09) return boxed("ellipse", "شكل بيضاوي", "دائرة");
  if (corners.length === 3 && polyErr < 0.04) return { kind: "polygon", points: corners.map(([x, y]) => pt(x, y)), name: "مثلث" };
  if (rectErr < 0.035) return boxed("rect", "مستطيل", "مربع");
  if (corners.length === 4 && polyErr < 0.04) return { kind: "polygon", points: corners.map(([x, y]) => pt(x, y)), name: "شكل رباعي" };
  if (ellipseErr < 0.14 && corners.length > 4) return boxed("ellipse", "شكل بيضاوي", "دائرة");
  return null;
}

/** Does the box touch / overlap another? */
export const boxesMeet = (a: Box, b: Box) => a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
export type Layer = "forward" | "backward" | "front" | "back";
/**
 * The selected items moved forward / backward one layer (past the next visible item), or to the front / back of everything (one
 * reorder; the selection stays on them). Partial-eraser marks keep their places in the stack: the visible items are reordered in the
 * places they hold. A reorder that would take an item across an eraser mark touching it — so that the part it erased would come back,
 * or the mark would erase what it never touched — is refused ("erased"); null when nothing would change.
 */
export function reordered(items: readonly BoardItem[], sel: readonly number[], how: Layer): { items: BoardItem[]; selected: number[] } | "erased" | null {
  const slots = items.flatMap((it, i) => (it.kind === "eraser" ? [] : [i]));   // the places the visible items hold
  const picked = new Set(sel.filter(i => items[i] && items[i].kind !== "eraser"));
  if (!picked.size) return null;
  let order = [...slots];
  if (how === "front") order = [...slots.filter(i => !picked.has(i)), ...slots.filter(i => picked.has(i))];
  else if (how === "back") order = [...slots.filter(i => picked.has(i)), ...slots.filter(i => !picked.has(i))];
  else if (how === "forward") { for (let k = order.length - 2; k >= 0; k--) if (picked.has(order[k]) && !picked.has(order[k + 1])) [order[k], order[k + 1]] = [order[k + 1], order[k]]; }
  else for (let k = 1; k < order.length; k++) if (picked.has(order[k]) && !picked.has(order[k - 1])) [order[k], order[k - 1]] = [order[k - 1], order[k]];
  if (order.every((i, k) => i === slots[k])) return null;
  const at = new Map<number, number>();   // old index → new index
  order.forEach((i, k) => at.set(i, slots[k]));
  const erasers = items.flatMap((it, i) => (it.kind === "eraser" ? [i] : []));
  for (const [from, to] of at) {
    if (from === to) continue;
    const box = boundsOf([items[from]]);
    for (const e of erasers) {
      const eb = boundsOf([{ ...items[e], kind: "pen", width: paintWidth(items[e]) }]);
      if ((from < e) !== (to < e) && box && eb && boxesMeet(box, eb)) return "erased";
    }
  }
  const next = items.slice();
  for (const [from, to] of at) next[to] = items[from];
  return { items: next, selected: [...picked].map(i => at.get(i)!).sort((x, y) => x - y) };
}

/** Is the point inside the closed polygon? (even-odd rule) */
export function insidePolygon(x: number, y: number, poly: readonly (readonly [number, number])[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** The item's outline with a point at least every `step` world units (so a long straight side counts as much as a curve). */
function samples(it: BoardItem, step = 6): [number, number][] {
  const line = outline(it);
  if (line.length < 2) return line;
  const out: [number, number][] = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], [bx, by] = line[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
  }
  return out;
}
/**
 * The items a free-hand lasso (its path, world units, closed back to its start) catches: every stroke, shape or text at least half of
 * whose outline lies inside the loop — a lasso that only grazes a neighbour does not take it. Partial-eraser marks are never selected.
 */
export function itemsInLasso(items: readonly BoardItem[], path: readonly (readonly [number, number])[]): number[] {
  if (path.length < 3) return [];
  const out: number[] = [];
  items.forEach((it, i) => {
    if (it.kind === "eraser") return;
    const pts = samples(it);
    if (pts.length && pts.filter(([x, y]) => insidePolygon(x, y, path)).length * 2 >= pts.length) out.push(i);
  });
  return out;
}

/** The view that shows the whole drawing in a w × h canvas (never above 100 %). */
export function fitView(items: readonly BoardItem[], w: number, h: number): View {
  const b = boundsOf(items);
  if (!b || w <= 0 || h <= 0) return { x: 0, y: 0, zoom: 1 };
  const pad = 24, bw = b.maxX - b.minX + pad * 2, bh = b.maxY - b.minY + pad * 2;
  const zoom = clampZoom(Math.min(1, w / bw, h / bh));
  return { x: (b.minX + b.maxX) / 2 - w / 2 / zoom, y: (b.minY + b.maxY) / 2 - h / 2 / zoom, zoom };
}

function inkPath(ctx: CanvasRenderingContext2D, it: BoardItem) {
  const p = it.points, base = paintWidth(it);
  const pressured = it.kind === "pen" && p.some(q => q[2] >= 0);
  if (p.length === 1) {
    ctx.beginPath();
    ctx.arc(p[0][0], p[0][1], (pressured ? base * (0.4 + Math.max(0, p[0][2]) * 1.2) : base) / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (!pressured) {
    // one smooth path through the midpoints: an even line, and a highlighter that does not darken where it crosses itself
    ctx.lineWidth = base;
    ctx.beginPath();
    ctx.moveTo(p[0][0], p[0][1]);
    for (let i = 1; i < p.length - 1; i++) ctx.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
    ctx.lineTo(p[p.length - 1][0], p[p.length - 1][1]);
    ctx.stroke();
    return;
  }
  // a pen with pressure: each piece as thick as the pen was pressed there
  let fx = p[0][0], fy = p[0][1];
  for (let i = 1; i < p.length; i++) {
    const last = i === p.length - 1;
    const tx = last ? p[i][0] : (p[i][0] + p[i + 1][0]) / 2, ty = last ? p[i][1] : (p[i][1] + p[i + 1][1]) / 2;
    const pr = Math.max(0, p[i][2]);
    ctx.lineWidth = base * (0.4 + pr * 1.2);
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.quadraticCurveTo(p[i][0], p[i][1], tx, ty);
    ctx.stroke();
    fx = tx; fy = ty;
  }
}

/** Fills the path just traced for a closed shape that has a fill (under its outline, at the fill's own opacity). */
function fillShape(ctx: CanvasRenderingContext2D, it: BoardItem, ink: string) {
  if (!it.fill || !fillable(it.kind)) return;
  ctx.save();
  ctx.globalAlpha = fillAlphaOf(it);
  ctx.fillStyle = it.fill === INK ? ink : it.fill;
  ctx.fill();
  ctx.restore();
}

/** Paints one item (the context already in world coordinates). */
export function drawItem(ctx: CanvasRenderingContext2D, it: BoardItem, ink: string) {
  if (!it.points.length) return;
  const color = colorOf(it, ink);
  ctx.save();
  ctx.globalCompositeOperation = it.kind === "eraser" ? "destination-out" : "source-over";
  ctx.globalAlpha = it.kind === "highlighter" ? 0.38 : 1;
  ctx.strokeStyle = color; ctx.fillStyle = color;
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.lineWidth = paintWidth(it);
  if (it.kind === "image") {
    const a = it.points[0], b = it.points[it.points.length - 1], img = it.src ? imageOf(it.src) : null;
    const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]), w = Math.abs(b[0] - a[0]), h = Math.abs(b[1] - a[1]);
    const turns = (((it.rot ?? 0) % 4) + 4) % 4, [fx, fy, fw, fh] = it.crop ?? [0, 0, 1, 1];
    if (img && img.naturalWidth > 0) {
      // turned about the box's centre; on its side, the picture's width runs along the box's height
      const dw = turns % 2 ? h : w, dh = turns % 2 ? w : h;
      ctx.translate(x + w / 2, y + h / 2);
      ctx.rotate(turns * Math.PI / 2);
      ctx.drawImage(img, fx * img.naturalWidth, fy * img.naturalHeight, fw * img.naturalWidth, fh * img.naturalHeight, -dw / 2, -dh / 2, dw, dh);
    } else if (img) ctx.drawImage(img, x, y, w, h);
    else { ctx.globalAlpha = 0.35; ctx.lineWidth = 1; ctx.setLineDash([6, 4]); ctx.strokeRect(x, y, w, h); }   // still loading
  } else if (it.kind === "text") {
    const size = it.size ?? textSize(it.width), rtl = isRtlText(it.text ?? ""), [x, y] = it.points[0];
    ctx.font = size + "px " + (it.font || "sans-serif");
    ctx.textBaseline = "top";
    ctx.direction = rtl ? "rtl" : "ltr";
    ctx.textAlign = rtl ? "right" : "left";
    textLines(it).forEach((line, i) => ctx.fillText(line, x, y + i * size * TEXT_LINE + size * (TEXT_LINE - 1) / 2));
  } else if (it.kind === "polygon") {   // straight sides, sharp corners
    ctx.beginPath();
    it.points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    fillShape(ctx, it, ink);
    ctx.stroke();
  } else if (!isShape(it.kind)) inkPath(ctx, it);
  else {
    const a = it.points[0], b = it.points[it.points.length - 1];
    ctx.beginPath();
    if (it.kind === "rect") ctx.rect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
    else if (it.kind === "ellipse") ctx.ellipse((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.abs(b[0] - a[0]) / 2, Math.abs(b[1] - a[1]) / 2, 0, 0, Math.PI * 2);
    else { ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
    fillShape(ctx, it, ink);
    ctx.stroke();
    if (it.kind === "arrow" && Math.hypot(b[0] - a[0], b[1] - a[1]) > 1) {
      const head = Math.max(10, it.width * 4);
      const headAt = (to: Pt, from: Pt) => {
        const ang = Math.atan2(to[1] - from[1], to[0] - from[0]);
        ctx.beginPath();
        ctx.moveTo(to[0] - head * Math.cos(ang - Math.PI / 7), to[1] - head * Math.sin(ang - Math.PI / 7));
        ctx.lineTo(to[0], to[1]);
        ctx.lineTo(to[0] - head * Math.cos(ang + Math.PI / 7), to[1] - head * Math.sin(ang + Math.PI / 7));
        ctx.stroke();
      };
      headAt(b, a);
      if (it.both) headAt(a, b);
    }
  }
  ctx.restore();
}

export function drawItems(ctx: CanvasRenderingContext2D, items: readonly BoardItem[], ink: string) {
  for (const it of items) drawItem(ctx, it, ink);
}

/** The paper's pattern over a world box (used for the saved picture; on screen the pattern is a CSS background). */
export function drawPaper(ctx: CanvasRenderingContext2D, paper: Paper, box: Box, color: string, zoom = 1) {
  if (paper === "plain") return;
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.strokeStyle = color; ctx.fillStyle = color;
  ctx.lineWidth = 1 / zoom;
  const x0 = Math.floor(box.minX / GRID) * GRID, y0 = Math.floor(box.minY / GRID) * GRID;
  ctx.beginPath();
  if (paper === "dots") {
    for (let x = x0; x <= box.maxX; x += GRID) for (let y = y0; y <= box.maxY; y += GRID) { ctx.moveTo(x + 1.4, y); ctx.arc(x, y, 1.4, 0, Math.PI * 2); }
    ctx.globalAlpha = 0.35;
    ctx.fill();
  } else {
    for (let y = y0; y <= box.maxY; y += GRID) { ctx.moveTo(box.minX, y); ctx.lineTo(box.maxX, y); }
    if (paper === "grid") for (let x = x0; x <= box.maxX; x += GRID) { ctx.moveTo(x, box.minY); ctx.lineTo(x, box.maxY); }
    ctx.stroke();
  }
  ctx.restore();
}

/** The CSS background that draws the paper under the canvas at this view (it moves and scales with the drawing). */
export function paperStyle(paper: Paper, v: View): Record<string, string> {
  if (paper === "plain") return {};
  const g = GRID * v.zoom, pos = (-v.x * v.zoom) + "px " + (-v.y * v.zoom) + "px";
  const c = "var(--stt-paper-line)";
  const image = paper === "dots" ? "radial-gradient(circle, " + c + " 1.4px, transparent 1.8px)"
    : paper === "lines" ? "linear-gradient(to bottom, " + c + " 1px, transparent 1px)"
    : "linear-gradient(to right, " + c + " 1px, transparent 1px), linear-gradient(to bottom, " + c + " 1px, transparent 1px)";
  return { backgroundImage: image, backgroundSize: g + "px " + g + "px", backgroundPosition: paper === "dots" ? (-v.x * v.zoom - g / 2) + "px " + (-v.y * v.zoom - g / 2) + "px" : pos };
}

const MAX_SIDE = 8000;   // a canvas side browsers accept everywhere

/**
 * The whole drawing as a PNG picture: its paper, its strokes, on the colour it is seen on, cropped to the drawing with a margin and at
 * twice its size (sharper on print). Null when the board is empty or the browser cannot make a picture.
 */
export async function boardPicture(items: readonly BoardItem[], opts: { ink: string; background: string; paper: Paper; margin?: number; scale?: number }): Promise<Blob | null> {
  const b = boundsOf(items);
  if (!b || typeof document === "undefined") return null;
  await imagesReady(items);
  const m = opts.margin ?? 32;
  const box = { minX: b.minX - m, minY: b.minY - m, maxX: b.maxX + m, maxY: b.maxY + m };
  const w = box.maxX - box.minX, h = box.maxY - box.minY;
  const scale = Math.max(0.25, Math.min(opts.scale ?? 2, MAX_SIDE / Math.max(w, h)));
  const make = () => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * scale)); c.height = Math.max(1, Math.round(h * scale)); return c; };
  const out = make(), layer = make();
  const octx = out.getContext("2d"), lctx = layer.getContext("2d");
  if (!octx || !lctx) return null;
  octx.fillStyle = opts.background;
  octx.fillRect(0, 0, out.width, out.height);
  octx.setTransform(scale, 0, 0, scale, -box.minX * scale, -box.minY * scale);
  drawPaper(octx, opts.paper, box, opts.ink);
  // the strokes on their own layer, so a partial eraser removes ink only, never the paper under it
  lctx.setTransform(scale, 0, 0, scale, -box.minX * scale, -box.minY * scale);
  drawItems(lctx, items, opts.ink);
  octx.setTransform(1, 0, 0, 1, 0, 0);
  octx.drawImage(layer, 0, 0);
  return new Promise<Blob | null>(res => { try { out.toBlob(res, "image/png"); } catch { res(null); } });
}

/** A file name for the saved picture: «scratch-2026-12-07-1430.png» (Latin letters: some browsers drop a non-Latin download name). */
export function pictureName(now = new Date()): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return "scratch-" + now.getFullYear() + "-" + two(now.getMonth() + 1) + "-" + two(now.getDate()) + "-" + two(now.getHours()) + two(now.getMinutes()) + ".png";
}
