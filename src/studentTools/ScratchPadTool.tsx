import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { ScratchPadToolV1 } from "./studentToolsSpec";
import { backgroundOf, download } from "./drawingExport";
import {
  COLORS, FILL_ALPHA, FILL_OPACITIES, NO_FILL, fillAlphaOf, fillable, filledWith, insideFilled, reordered, type Layer, SMART_MIN_SIZE, arrowHeadOn, headedLine, croppedImage, recognizeShape, uncroppedImage, IMAGE_MAX_BYTES, rotatedImage, INK, PAPERS, SCALE_MAX_SIDE, SCALE_MIN_SIDE, TEXT_LINE, WIDTHS, boardPicture, boundsOf, itemsInLasso, onImageLoaded, readImageFile,
  scaledBy, clampZoom, drawItem, drawItems, fitView, hits, isRtlText, isShape, measureText, paperStyle,
  pictureName, textSize, toWorld, zoomAt,
  type BoardItem, type BoardTool, type ItemKind, type Paper, type Pt, type View
} from "./scratchBoard";

// Phase T5 — the student's scratch paper: notes and, when the teacher allowed it, a pen. Nothing here is stored on the server, sent or
// graded: it lives in this component for the attempt (the dock keeps an opened tool mounted) and is gone when the page is left — said on
// the panel itself.
//
// Whiteboard (owner request: «اجعل المسودة متطورة كتابيا مثل Microsoft Whiteboard … واسمح بحفظ ما اكتب للحاسوب ك png»):
//   • the panel can fill the screen (the dock's «ملء الشاشة»), and the board then fills it;
//   • pen (with the pressure of a stylus), highlighter, eraser, stroke eraser, line, arrow, rectangle, ellipse; colours and widths;
//   • an endless board: move it (the hand, the middle mouse button, the wheel, or two fingers) and zoom (Ctrl + wheel, pinch, − / +);
//   • writing with a stylus on a touch screen: once a stylus is seen, a finger moves the board instead of drawing (palm rejection),
//     and the stylus's eraser end erases whole strokes;
//   • text on the board: «نص» then a click opens a box where the click was (Arabic from its right edge, Latin from its left); a click
//     elsewhere or Esc places it; a click on a text with «نص» edits it, and emptying it removes it; pressing on a text and dragging
//     moves it (one undo step);
//   • «تحديد» (V): a click selects a stroke, shape or text (Shift adds / removes), a drag on empty board draws a free-hand lasso (it takes what
//     is mostly inside it); a drag
//     on the selection (anywhere inside its frame) moves it (one undo step); Delete removes it, a colour or width recolours / resizes it, the arrow keys nudge it,
//     Ctrl+A selects everything, Esc clears the selection;
//   • copy / paste of the selection (on this board only, never the system clipboard): «نسخ» / «لصق» / «تكرار», Ctrl+C / Ctrl+X /
//     Ctrl+V / Ctrl+D — a paste lands a little lower and to the side each time, and is selected;
//   • «تكبير المحدد» / «تصغير المحدد» (or + / −): the selection grows or shrinks about its centre, lines and texts with it;
//   • a picture on the board: Ctrl+V of an image copied on this device (the paste event, read only when the learner pastes), a picture
//     file dropped on the board, or «إدراج صورة». It is read here, scaled down if large, and never sent; it is then selected, to move,
//     resize, copy or delete like any item, and it is in the saved PNG;
//   • «تدوير الصورة» turns the selected pictures a quarter clockwise; «قص الصورة» (one picture selected): a rectangle dragged over it
//     keeps only that part (Esc leaves without cropping); «استعادة الصورة كاملة» shows the selected cropped pictures whole again, the
//     part that was shown staying in place. Each is one undo step; the picture itself is kept whole, so nothing is lost;
//   • «أشكال ذكية»: with it on, a line, arrow, circle, ellipse, rectangle, square, triangle or four-sided shape drawn by hand with the
//     pen becomes a clean one when the pen is lifted (writing and anything not clearly a shape stays as written). An arrow is drawn in
//     one stroke (the shaft, then its head at the tip), or as a line and then a «V» at one of its ends; a «V» at the other end of an
//     arrow just drawn makes it double-headed. Undo gives back the stroke as it was drawn, a second undo removes it;
//   • «تعبئة الأشكال»: a fill colour (or «بلا تعبئة») for closed shapes — every rectangle, ellipse, circle, triangle or four-sided
//     shape drawn next (with its tool or as a smart shape) is filled with it, see-through so what is under it still shows; with
//     shapes selected, it fills or empties them (one undo step). A click anywhere inside a filled shape selects it;
//   • «شفافية التعبئة»: how see-through that fill is — «تعبئة كاملة (غير شفافة)» down to «شفافية 80٪» (the default stays the
//     65 % see-through tint); for the shapes drawn next, and with filled shapes selected, for them (one undo step);
//   • «إلى الأمام» / «إلى الخلف» (Ctrl+] / Ctrl+[): the selection one layer up or down, past the next item; «إلى المقدمة» /
//     «إلى المؤخرة» (Ctrl+Shift+] / Ctrl+Shift+[): above or below everything. One undo step each; the selection stays. A reorder that
//     would take an item across a partial-eraser mark touching it (bringing back what was erased) is refused and said;
//   • undo / redo (Ctrl+Z / Ctrl+Y), paper (plain, grid, lines, dots);
//   • «حفظ PNG»: the drawing saved as a picture to THIS computer's downloads — never sent anywhere.

const MAX_NOTES = 20000;
const MAX_STROKES = 2000;
const MAX_POINTS = 6000;
const MAX_HISTORY = 200;

type Icon = { tool: BoardTool; label: string; title: string; icon: ReactNode };
const svg = (d: ReactNode) => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;
const TOOLS: readonly Icon[] = [
  { tool: "select", label: "تحديد", title: "تحديد: انقر خطًا أو شكلًا أو نصًا، أو ارسم حولها خطًا حرًا (lasso) لتحديد عدة عناصر، ثم اسحبها لتحريكها (V)", icon: svg(<path d="M5 3l14 8-6 1.8L10.5 19z" />) },
  { tool: "pen", label: "قلم", title: "قلم (P)", icon: svg(<path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1z" />) },
  { tool: "highlighter", label: "قلم تمييز", title: "قلم تمييز (H)", icon: svg(<><path d="M9 15l-3 3h5l1-1" /><path d="M8 13l7-9 5 4-7 9z" /><path d="M4 21h16" /></>) },
  { tool: "eraser", label: "ممحاة", title: "ممحاة: تمسح ما تمرّ عليه (E)", icon: svg(<><path d="M7 21h12" /><path d="M5 15l9-10 6 6-8 9H8z" /><path d="M9.5 10l5.5 6" /></>) },
  { tool: "strokeEraser", label: "ممحاة الخطوط", title: "ممحاة الخطوط: تمسح الخط كله بلمسة (S)", icon: svg(<><path d="M3 17c3-6 6-6 9-2s6 2 9-4" /><path d="M5 5l14 14" /></>) },
  { tool: "line", label: "خط", title: "خط مستقيم (L)", icon: svg(<path d="M5 19L19 5" />) },
  { tool: "arrow", label: "سهم", title: "سهم (A)", icon: svg(<><path d="M5 19L19 5" /><path d="M10 5h9v9" /></>) },
  { tool: "rect", label: "مستطيل", title: "مستطيل (R)", icon: svg(<rect x="4" y="6" width="16" height="12" rx="1" />) },
  { tool: "ellipse", label: "شكل بيضاوي", title: "دائرة / شكل بيضاوي (O)", icon: svg(<ellipse cx="12" cy="12" rx="8.5" ry="6.5" />) },
  { tool: "text", label: "نص", title: "نص: انقر على اللوح واكتب، انقر نصًا لتعديله، أو اسحبه لتحريكه (T)", icon: svg(<><path d="M5 7V4h14v3" /><path d="M12 4v16" /><path d="M9 20h6" /></>) },
  { tool: "pan", label: "تحريك اللوح", title: "تحريك اللوح (أو اضغط مفتاح المسافة، أو زر الفأرة الأوسط)", icon: svg(<path d="M8 11V5.5a1.5 1.5 0 0 1 3 0V10m0-5.5a1.5 1.5 0 0 1 3 0V10m0-3.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L3.5 13a1.5 1.5 0 0 1 2.4-1.8L8 13.5" />) }
];
const KEYS: Record<string, BoardTool> = { p: "pen", h: "highlighter", e: "eraser", s: "strokeEraser", l: "line", a: "arrow", r: "rect", o: "ellipse", t: "text", v: "select" };
const SAID = { saving: "جارٍ حفظ الصورة…", saved: "حُفظت الصورة (PNG) في مجلد التنزيلات على هذا الحاسوب.", failed: "تعذّر حفظ الصورة في هذا المتصفح." } as const;

/** The committed strokes drawn once into an off-screen copy of the board (false when this browser cannot draw off screen). */
function paintCache(cache: HTMLCanvasElement, board: HTMLCanvasElement, items: readonly BoardItem[], view: View, dpr: number, ink: string): boolean {
  const ctx = cache.getContext?.("2d");
  if (!ctx) return false;
  cache.width = board.width; cache.height = board.height;
  const k = dpr * view.zoom;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cache.width, cache.height);
  ctx.setTransform(k, 0, 0, k, -view.x * k, -view.y * k);
  drawItems(ctx, items, ink);
  return true;
}

type Gesture =
  | { kind: "pan"; id: number; sx: number; sy: number; base: View }
  | { kind: "pinch"; dist: number; mid: [number, number]; base: View };
/** The text being written: a new one (index null) or the item at `index`, hidden from the board while it is edited. */
type TextEdit = { key: number; index: number | null; x: number; y: number; text: string; color: string; width: number };
/** Items being dragged: their indexes, the press point (CSS px) and how far they moved (world units). Under 4 px it is a click: a text
 *  pressed with «نص» (`edit`) is then opened for editing. */
type Move = { indices: number[]; sx: number; sy: number; dx: number; dy: number; moved: boolean; edit?: number };
/** A lasso being drawn (its path, world units); `add` keeps what was selected (Shift). */
type Lasso = { path: [number, number][]; add: boolean };
/** The rectangle being dragged over a picture to crop it (world units). */
type Crop = { index: number; x0: number; y0: number; x1: number; y1: number };
type Live = { id: number; item: BoardItem } | { id: number; erase: Set<number> } | { id: number; move: Move } | { id: number; lasso: Lasso } | { id: number; crop: Crop };
const DRAG_START = 4;
/** The item moved by (dx, dy). */
const movedBy = (it: BoardItem, dx: number, dy: number): BoardItem => ({ ...it, points: it.points.map(([x, y, p]) => [x + dx, y + dy, p] as Pt) });

function Drawing({ full }: { full: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const cacheRef = useRef<HTMLCanvasElement | null>(null);
  const [items, setItems] = useState<BoardItem[]>([]);
  const [past, setPast] = useState<BoardItem[][]>([]);
  const [future, setFuture] = useState<BoardItem[][]>([]);
  const [tool, setTool] = useState<BoardTool>("pen");
  const [color, setColor] = useState<string>(INK);
  const [width, setWidth] = useState(4);
  const [paper, setPaper] = useState<Paper>("plain");
  const [view, setView] = useState<View>({ x: 0, y: 0, zoom: 1 });
  const [size, setSize] = useState({ w: 640, h: 360 });
  const [dpr, setDpr] = useState(1);
  const [fill, setFill] = useState<string>(NO_FILL);   // «تعبئة الأشكال»: the fill of the closed shapes drawn next
  const [fillAlpha, setFillAlpha] = useState<number>(FILL_ALPHA);   // «شفافية التعبئة»: how opaque that fill is
  const fillPanelId = useId() + "-fill";
  const [fillOpen, setFillOpen] = useState(false);   // WB16: the «تعبئة» button shows the fill's colours and transparency
  const [smart, setSmart] = useState(false);   // «أشكال ذكية»: a shape drawn with the pen is redrawn clean
  const [fingerMoves, setFingerMoves] = useState(false);   // palm rejection: on once a stylus is seen (the learner may switch it)
  const [saveState, setSaveState] = useState<"" | keyof typeof SAID>("");
  const live = useRef<Live | null>(null);
  const gesture = useRef<Gesture | null>(null);
  const touches = useRef(new Map<number, [number, number]>());
  const spaceDown = useRef(false);
  const stylusSeen = useRef(false);
  const [edit, setEdit] = useState<TextEdit | null>(null);
  const [selected, setSelected] = useState<readonly number[]>([]);
  const selRef = useRef<readonly number[]>(selected);
  // the board's own clipboard: copies of the items, and how many times they were pasted (each paste lands a step further)
  const clip = useRef<{ items: BoardItem[]; pastes: number } | null>(null);
  const [hasClip, setHasClip] = useState(false);
  const pasted = useRef(false);   // a paste event handled this Ctrl+V (so the board's own paste does not run as well)
  const fileRef = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState("");
  const [loaded, setLoaded] = useState(0);   // bumped when a picture finishes loading: the board is drawn again
  useEffect(() => onImageLoaded(() => setLoaded(n => n + 1)), []);
  const editRef = useRef<TextEdit | null>(null);
  const editKey = useRef(0);
  const textRef = useRef<HTMLTextAreaElement>(null);
  // the pointer handlers read the latest board and view between renders
  const itemsRef = useRef(items);
  const viewRef = useRef(view);
  useLayoutEffect(() => { itemsRef.current = items; viewRef.current = view; selRef.current = selected; }, [items, view, selected]);
  // «قص الصورة»: the picture being cropped (its index), until a rectangle is dragged over it, Esc, or the selection changes
  const [cropping, setCropping] = useState<number | null>(null);
  const cropRef = useRef<number | null>(null);
  const endCrop = () => { if (cropRef.current !== null) { cropRef.current = null; setCropping(null); } };
  const select = (next: readonly number[]) => {
    if (cropRef.current !== null && !(next.length === 1 && next[0] === cropRef.current)) endCrop();
    selRef.current = next; setSelected(next);
  };

  const fontOf = () => (canvasRef.current && typeof getComputedStyle === "function" ? getComputedStyle(canvasRef.current).fontFamily : "") || "sans-serif";
  const inkColor = () => (canvasRef.current && typeof getComputedStyle === "function" ? getComputedStyle(canvasRef.current).color : "") || "#000";

  // the board follows its box's size (the panel, or the whole screen), drawn at the screen's pixel density
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const measure = () => {
      const w = Math.round(box.clientWidth), h = Math.round(box.clientHeight);
      if (w > 0 && h > 0) setSize(s => (s.w === w && s.h === h ? s : { w, h }));
      setDpr(Math.min(3, Math.max(1, (typeof window !== "undefined" && window.devicePixelRatio) || 1)));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  }, []);

  /** Draws the committed strokes into the cache (once per change), then shows cache + the stroke being drawn. */
  const present = useCallback(() => {
    const c = canvasRef.current, ctx = c?.getContext?.("2d");
    if (!c || !ctx) return;
    const v = viewRef.current, ink = inkColor();
    const l = live.current;
    const hidden = editRef.current?.index ?? -1;
    const dragged = l && "move" in l && l.move.moved ? l.move.indices : [];
    const shown = itemsRef.current.filter((_, i) => i !== hidden && !dragged.includes(i) && !(l && "erase" in l && l.erase.has(i)));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    const cache = cacheRef.current;
    const k = dpr * v.zoom;
    if (cache && !(l && ("erase" in l || ("move" in l && l.move.moved)))) ctx.drawImage(cache, 0, 0);
    else { ctx.setTransform(k, 0, 0, k, -v.x * k, -v.y * k); drawItems(ctx, shown, ink); }
    if (l && "item" in l) { ctx.setTransform(k, 0, 0, k, -v.x * k, -v.y * k); drawItem(ctx, l.item, ink); }
    ctx.setTransform(k, 0, 0, k, -v.x * k, -v.y * k);
    const m = l && "move" in l && l.move.moved ? l.move : null;
    if (m) for (const i of m.indices) { const it = itemsRef.current[i]; if (it) drawItem(ctx, movedBy(it, m.dx, m.dy), ink); }
    // the selection: a dashed frame round each selected item and round them all (on screen only — never in the saved picture)
    const sel = selRef.current.map(i => itemsRef.current[i]).filter(Boolean).map(it => (m ? movedBy(it, m.dx, m.dy) : it));
    const accent = (typeof getComputedStyle === "function" && getComputedStyle(c).getPropertyValue("--stt-select").trim()) || "#2563eb";
    ctx.save();
    ctx.lineWidth = 1 / v.zoom; ctx.strokeStyle = accent; ctx.setLineDash([4 / v.zoom, 3 / v.zoom]);
    const pad = 4 / v.zoom;
    for (const it of sel) { const b = boundsOf([it]); if (b) ctx.strokeRect(b.minX - pad, b.minY - pad, b.maxX - b.minX + pad * 2, b.maxY - b.minY + pad * 2); }
    const all = sel.length > 1 ? boundsOf(sel) : null;
    if (all) { ctx.setLineDash([]); ctx.lineWidth = 1.5 / v.zoom; ctx.strokeRect(all.minX - pad * 2, all.minY - pad * 2, all.maxX - all.minX + pad * 4, all.maxY - all.minY + pad * 4); }
    if (l && "crop" in l) {   // outside the part kept: dimmed
      const it = itemsRef.current[l.crop.index], b = it ? boundsOf([it]) : null;
      if (b) {   // only on the picture: the part kept is where the rectangle and the picture meet
        const x0 = Math.max(b.minX, Math.min(l.crop.x0, l.crop.x1)), x1 = Math.min(b.maxX, Math.max(l.crop.x0, l.crop.x1));
        const y0 = Math.max(b.minY, Math.min(l.crop.y0, l.crop.y1)), y1 = Math.min(b.maxY, Math.max(l.crop.y0, l.crop.y1));
        ctx.beginPath(); ctx.rect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY);
        if (x1 > x0 && y1 > y0) ctx.rect(x0, y0, x1 - x0, y1 - y0);
        ctx.globalAlpha = 0.45; ctx.fillStyle = "#000"; ctx.fill("evenodd"); ctx.globalAlpha = 1;
        if (x1 > x0 && y1 > y0) { ctx.setLineDash([]); ctx.lineWidth = 1.5 / v.zoom; ctx.strokeStyle = accent; ctx.strokeRect(x0, y0, x1 - x0, y1 - y0); }
      }
    }
    if (l && "lasso" in l && l.lasso.path.length > 1) {
      const path = l.lasso.path;
      ctx.beginPath();
      ctx.moveTo(path[0][0], path[0][1]);
      for (const [x, y] of path.slice(1)) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.globalAlpha = 0.08; ctx.fillStyle = accent; ctx.fill();
      ctx.globalAlpha = 1; ctx.setLineDash([5 / v.zoom, 4 / v.zoom]); ctx.lineWidth = 1.2 / v.zoom; ctx.stroke();
    }
    ctx.restore();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }, [dpr]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    if (!cacheRef.current && typeof document !== "undefined") cacheRef.current = document.createElement("canvas");
    const hidden = edit?.index ?? -1;
    if (cacheRef.current && !paintCache(cacheRef.current, c, hidden < 0 ? items : items.filter((_, i) => i !== hidden), view, dpr, inkColor())) cacheRef.current = null;
    present();
  }, [items, view, size, dpr, present, edit?.index, selected, loaded]);

  /** A new board state, one undo step. The selection is cleared (its indexes would no longer be right) unless `keep` is given. */
  const commit = (next: BoardItem[], keep?: readonly number[]) => {
    select(keep ?? []);
    setPast(p => [...p, itemsRef.current].slice(-MAX_HISTORY));
    setFuture([]);
    setItems(next);
  };
  const undo = () => { if (!past.length) return; select([]); setFuture(f => [items, ...f]); setItems(past[past.length - 1]); setPast(p => p.slice(0, -1)); };
  const redo = () => { if (!future.length) return; select([]); setPast(p => [...p, items]); setItems(future[0]); setFuture(f => f.slice(1)); };
  const clear = () => { if (items.length) commit([]); };

  // ── text ──
  const openEdit = (next: TextEdit | null) => { editRef.current = next; setEdit(next); };
  /** Places the text being written (if it is still the one open): a new text is added, an edited one replaced, an emptied one removed. */
  const placeText = (key?: number) => {
    const ed = editRef.current;
    if (!ed || (key !== undefined && ed.key !== key)) return;
    openEdit(null);
    const text = ed.text.replace(/\s+$/, ""), list = itemsRef.current;
    const before = ed.index !== null ? list[ed.index] : undefined;
    if (!text) { if (before) commit(list.filter((_, i) => i !== ed.index)); return; }
    const font = before?.font || fontOf(), size = textSize(ed.width);
    const item: BoardItem = { kind: "text", color: ed.color, width: ed.width, points: [[ed.x, ed.y, -1]], text, size, tw: measureText(text, size, font), font };
    if (before) {
      if (before.text === text && before.color === ed.color && before.width === ed.width) return;
      commit(list.map((it, i) => (i === ed.index ? item : it)));
    } else if (list.length < MAX_STROKES) commit([...list, item]);
  };
  /** The topmost text under a world point (−1 when none). */
  const textAt = (wx: number, wy: number) => {
    const list = itemsRef.current, r = 4 / viewRef.current.zoom;
    for (let i = list.length - 1; i >= 0; i--) if (list[i].kind === "text" && hits(list[i], wx, wy, r)) return i;
    return -1;
  };
  /** The topmost stroke, shape or text under a world point (−1 when none; a partial-eraser mark is never picked). */
  const itemAt = (wx: number, wy: number) => {
    const list = itemsRef.current, r = 6 / viewRef.current.zoom;
    for (let i = list.length - 1; i >= 0; i--) if (hits(list[i], wx, wy, r) || insideFilled(list[i], wx, wy)) return i;
    return -1;
  };
  /** Opens the text box: on the text at `index`, or a new one at (wx, wy). */
  const startText = (wx: number, wy: number, index = -1) => {
    placeText();
    const list = itemsRef.current;
    editKey.current += 1;
    const it = index >= 0 ? list[index] : null;
    openEdit(it ? { key: editKey.current, index, x: it.points[0][0], y: it.points[0][1], text: it.text ?? "", color: it.color, width: it.width }
      : { key: editKey.current, index: null, x: wx, y: wy - textSize(width) * TEXT_LINE / 2, text: "", color, width });
  };
  useEffect(() => { if (edit) textRef.current?.focus(); }, [edit?.key]);   // eslint-disable-line react-hooks/exhaustive-deps
  // ── selection ──
  const removeSelected = () => { const sel = selRef.current; if (sel.length) commit(itemsRef.current.filter((_, i) => !sel.includes(i))); };
  const nudgeSelected = (dx: number, dy: number) => {
    const sel = selRef.current;
    if (sel.length) commit(itemsRef.current.map((it, i) => (sel.includes(i) ? movedBy(it, dx, dy) : it)), sel);
  };
  /** A colour or a width chosen with a selection: applied to the selected items (one undo step); a text keeps its place and font. */
  const restyleSelected = (change: { color?: string; width?: number }) => {
    const sel = selRef.current;
    if (!sel.length || tool !== "select") return;
    commit(itemsRef.current.map((it, i) => {
      if (!sel.includes(i) || it.kind === "eraser" || it.kind === "image") return it;
      const next = { ...it, ...change };
      if (it.kind === "text" && change.width !== undefined) { next.size = textSize(change.width); next.tw = measureText(it.text ?? "", next.size, it.font || fontOf()); }
      return next;
    }), sel);
  };
  const PASTE_STEP = 20;   // world units between successive pastes
  const copySelected = (cut = false) => {
    const sel = selRef.current, list = itemsRef.current;
    if (!sel.length) return false;
    clip.current = { items: sel.map(i => movedBy(list[i], 0, 0)), pastes: cut ? -1 : 0 };   // a cut pastes back in place first
    setHasClip(true);
    if (cut) removeSelected();
    return true;
  };
  const paste = () => {
    const c = clip.current, list = itemsRef.current;
    if (!c || !c.items.length || list.length + c.items.length > MAX_STROKES) return;
    c.pastes += 1;
    const d = c.pastes * PASTE_STEP;
    if (tool !== "select") { placeText(); setTool("select"); }
    commit([...list, ...c.items.map(it => movedBy(it, d, d))], c.items.map((_, k) => list.length + k));
  };
  const duplicate = () => { if (copySelected()) paste(); };
  /** Puts a picture file on the board, centred on (wx, wy) or on the middle of what is shown, at most 480 × 360 on screen; selected. */
  const insertImage = async (file: File, at?: [number, number]) => {
    if (!file.type.startsWith("image/")) { setNotice("هذا الملف ليس صورة."); return; }
    if (file.size > IMAGE_MAX_BYTES) { setNotice("الصورة أكبر من 15 ميغابايت."); return; }
    if (itemsRef.current.length >= MAX_STROKES) return;
    setSaveState(""); setNotice("جارٍ إدراج الصورة…");
    let pic: { src: string; w: number; h: number };
    try { pic = await readImageFile(file); } catch { setNotice("تعذّر قراءة الصورة في هذا المتصفح."); return; }
    const v = viewRef.current, k = Math.min(1, 480 / v.zoom / pic.w, 360 / v.zoom / pic.h), w = pic.w * k, h = pic.h * k;
    const [cx, cy] = at ?? toWorld(v, size.w / 2, size.h / 2);
    const list = itemsRef.current;
    placeText();
    setTool("select");
    commit([...list, { kind: "image", color: INK, width: 1, points: [[cx - w / 2, cy - h / 2, -1], [cx + w / 2, cy + h / 2, -1]], src: pic.src }], [list.length]);
    setNotice("أُدرجت الصورة: اسحبها لتحريكها، وكبّرها أو صغّرها أو دوّرها أو قصّها من أزرار المحدد.");
  };
  const imageFiles = (data: DataTransfer | null) => [...(data?.files ?? [])].filter(f => f.type.startsWith("image/"));
  /** Ctrl+V: a picture copied on this device wins; otherwise the board's own copy. Never in the notes or the text box. */
  const onPaste = (e: React.ClipboardEvent) => {
    if ((e.target as HTMLElement).closest("textarea, input, select")) return;
    const files = imageFiles(e.clipboardData);
    if (files.length) { e.preventDefault(); pasted.current = true; void insertImage(files[0]); return; }
    if (clip.current) { e.preventDefault(); pasted.current = true; paste(); }
  };
  const onDragOver = (e: React.DragEvent) => { if ([...(e.dataTransfer?.types ?? [])].includes("Files")) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; } };
  const onDrop = (e: React.DragEvent) => {
    const files = imageFiles(e.dataTransfer);
    if (!files.length) return;
    e.preventDefault();
    const [x, y] = local(e);
    void insertImage(files[0], Number.isFinite(x) && Number.isFinite(y) ? toWorld(viewRef.current, x, y) : undefined);   // no position: the middle
  };
  /** The selection scaled by `k` about its centre (one undo step); refused when it would become tiny or huge. */
  const scaleSelected = (k: number) => {
    const sel = selRef.current, list = itemsRef.current;
    const b = boundsOf(sel.map(i => list[i]).filter(Boolean));
    if (!sel.length || !b) return;
    const side = Math.max(b.maxX - b.minX, b.maxY - b.minY) * k;
    if (side < SCALE_MIN_SIDE || side > SCALE_MAX_SIDE) return;
    const cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2;
    commit(list.map((it, i) => (sel.includes(i) && it.kind !== "eraser" ? scaledBy(it, k, cx, cy) : it)), sel);
  };
  const selectedImages = () => selRef.current.filter(i => itemsRef.current[i]?.kind === "image");
  /** The selected pictures turned a quarter clockwise, each about its centre (one undo step). */
  const rotateSelected = () => {
    const turn = selectedImages();
    if (!turn.length) return;
    commit(itemsRef.current.map((it, i) => (turn.includes(i) ? rotatedImage(it) : it)), selRef.current);
  };
  /** The selection moved one layer, or to the front / back (one undo step; it stays selected). */
  const layerSelected = (how: Layer) => {
    const sel = selRef.current;
    if (!sel.length) return;
    const r = reordered(itemsRef.current, sel, how);
    setSaveState("");
    if (r === "erased") { setNotice("لا يمكن تغيير ترتيبه: الممحاة مرّت عليه، وتغيير الترتيب يُظهر ما مُسح منه أو يمسح غيره."); return; }
    if (!r) { setNotice(how === "front" || how === "forward" ? "المحدد في المقدمة." : "المحدد في المؤخرة."); return; }
    commit(r.items, r.selected);
    setNotice("");
  };
  /** «استعادة الصورة كاملة»: the selected cropped pictures shown whole again (one undo step). */
  const uncropSelected = () => {
    const sel = selRef.current, list = itemsRef.current;
    const whole = sel.filter(i => list[i]?.kind === "image" && list[i].crop);
    if (!whole.length) return;
    endCrop();
    commit(list.map((it, i) => (whole.includes(i) ? uncroppedImage(it) ?? it : it)), sel);
    setSaveState(""); setNotice(whole.length > 1 ? "أُعيدت الصور كاملة." : "أُعيدت الصورة كاملة.");
  };
  /** «قص الصورة»: with one picture selected, the next rectangle dragged keeps only the part of it inside; pressed again, it stops. */
  const toggleCrop = () => {
    if (cropRef.current !== null) { endCrop(); setNotice(""); return; }
    const sel = selRef.current;
    if (sel.length !== 1 || itemsRef.current[sel[0]]?.kind !== "image") return;
    cropRef.current = sel[0]; setCropping(sel[0]);
    setSaveState(""); setNotice("اسحب مستطيلًا على الجزء الذي تريد إبقاءه من الصورة (Esc للإلغاء).");
  };
  const chooseTool = (t: BoardTool) => { endCrop(); if (t !== "select") select([]); if (t !== "text") placeText(); if (canvasRef.current) canvasRef.current.style.cursor = ""; setTool(t); };
  const chooseColor = (c: string) => { setColor(c); if (editRef.current) openEdit({ ...editRef.current, color: c }); restyleSelected({ color: c }); };
  /** A fill chosen: the closed shapes drawn next get it; with a selection, its closed shapes are filled with it (one undo step). */
  const chooseFill = (f: string) => {
    setFill(f); setSaveState("");
    const sel = selRef.current, list = itemsRef.current;
    if (tool === "select" && sel.length) {
      const shapes = sel.filter(i => list[i] && fillable(list[i].kind));
      if (!shapes.length) { setNotice("التعبئة للأشكال المغلقة فقط: المستطيل والدائرة والمثلث والشكل الرباعي."); return; }
      if (shapes.every(i => (list[i].fill ?? NO_FILL) === f && (f === NO_FILL || fillAlphaOf(list[i]) === fillAlpha))) return;
      commit(list.map((it, i) => (shapes.includes(i) ? filledWith(it, f, fillAlpha) : it)), sel);
      setNotice("");
      return;
    }
    setNotice(f === NO_FILL ? "" : "تعبئة الأشكال: كل مستطيل أو دائرة أو مثلث أو شكل رباعي ترسمه بعد الآن يُلوَّن من داخله؛ أو حدّد شكلًا لتلوينه.");
  };
  /** A fill opacity chosen: the fills drawn next get it; with filled shapes selected, their fills take it (one undo step). */
  const chooseFillAlpha = (a: number) => {
    setFillAlpha(a); setSaveState("");
    const sel = selRef.current, list = itemsRef.current;
    if (tool === "select" && sel.length) {
      const filled = sel.filter(i => list[i] && fillable(list[i].kind) && list[i].fill);
      if (!filled.length) { setNotice("الشفافية لتعبئة الأشكال: لوّن الشكل المحدد بلون تعبئة أولًا."); return; }
      if (filled.every(i => fillAlphaOf(list[i]) === a)) return;
      commit(list.map((it, i) => (filled.includes(i) ? filledWith(it, it.fill as string, a) : it)), sel);
      setNotice("");
      return;
    }
    setNotice(fill === NO_FILL ? "شفافية التعبئة: اختر لون تعبئة لتُرسم به الأشكال المغلقة بهذه الشفافية." : "");
  };
  const chooseWidth = (w: number) => { setWidth(w); if (editRef.current) openEdit({ ...editRef.current, width: w }); restyleSelected({ width: w }); };

  const local = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = canvasRef.current?.getBoundingClientRect();
    return [e.clientX - (r?.left ?? 0), e.clientY - (r?.top ?? 0)];
  };
  const pressureOf = (e: PointerEvent | React.PointerEvent) => (e.pointerType === "pen" ? (e.pressure > 0 ? e.pressure : 0.5) : -1);
  const kindOf = (t: BoardTool): ItemKind => (t === "pan" || t === "strokeEraser" || t === "select" ? "pen" : t);

  const eraseAt = (l: { erase: Set<number> }, cx: number, cy: number) => {
    const v = viewRef.current, [wx, wy] = toWorld(v, cx, cy), r = 10 / v.zoom;
    itemsRef.current.forEach((it, i) => { if (!l.erase.has(i) && hits(it, wx, wy, r)) l.erase.add(i); });
  };
  const startPinch = () => {
    const pts = [...touches.current.values()];
    if (pts.length < 2) return;
    const [a, b] = pts;
    gesture.current = { kind: "pinch", dist: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], base: viewRef.current };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (tool !== "text") e.currentTarget.focus?.({ preventScroll: true });   // so Ctrl+V / the keys reach the board
    const [cx, cy] = local(e);
    const isTouch = e.pointerType === "touch";
    if (e.pointerType === "pen" && !stylusSeen.current) { stylusSeen.current = true; setFingerMoves(true); }
    if (isTouch) {
      touches.current.set(e.pointerId, [cx, cy]);
      if (touches.current.size >= 2) {   // two fingers: move / zoom the board, and the stroke a first finger began is dropped
        if (live.current && "item" in live.current && touches.current.has(live.current.id)) live.current = null;
        startPinch(); present(); return;
      }
    }
    const eraserEnd = e.pointerType === "pen" && (e.buttons & 32) !== 0;   // the stylus's eraser end
    const panning = e.button === 1 || (!eraserEnd && (tool === "pan" || spaceDown.current || (isTouch && fingerMoves)));
    if (!panning && e.button !== 0 && !eraserEnd) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    if (panning) { gesture.current = { kind: "pan", id: e.pointerId, sx: cx, sy: cy, base: viewRef.current }; e.preventDefault(); return; }
    if (eraserEnd || tool === "strokeEraser") { const l = { id: e.pointerId, erase: new Set<number>() }; live.current = l; eraseAt(l, cx, cy); present(); return; }
    if (tool === "text") {
      e.preventDefault();
      const [tx, ty] = toWorld(viewRef.current, cx, cy), index = textAt(tx, ty);
      if (index < 0) { startText(tx, ty); return; }
      // a text still open is placed first: this press only finishes it (the board's order may change when it is placed)
      if (editRef.current) { placeText(); return; }
      // on a text: a drag moves it, a click (released without moving) edits it — decided on release
      live.current = { id: e.pointerId, move: { indices: [index], sx: cx, sy: cy, dx: 0, dy: 0, moved: false, edit: index } };
      return;
    }
    if (tool === "select" && cropRef.current !== null) {
      e.preventDefault();
      const [wx, wy] = toWorld(viewRef.current, cx, cy);
      live.current = { id: e.pointerId, crop: { index: cropRef.current, x0: wx, y0: wy, x1: wx, y1: wy } };
      present();
      return;
    }
    if (tool === "select") {
      e.preventDefault();
      const [wx, wy] = toWorld(viewRef.current, cx, cy), index = itemAt(wx, wy), sel = selRef.current;
      // a press anywhere inside the selection's frame (also between the lines of an outline) moves the selection
      const frame = !e.shiftKey && index < 0 && sel.length ? boundsOf(sel.map(i => itemsRef.current[i]).filter(Boolean)) : null;
      const pad = 8 / viewRef.current.zoom;
      if (frame && wx >= frame.minX - pad && wx <= frame.maxX + pad && wy >= frame.minY - pad && wy <= frame.maxY + pad) {
        live.current = { id: e.pointerId, move: { indices: [...sel], sx: cx, sy: cy, dx: 0, dy: 0, moved: false } };
        return;
      }
      if (index < 0) {   // empty board: a free-hand lasso (Shift keeps what is selected)
        if (!e.shiftKey) select([]);
        live.current = { id: e.pointerId, lasso: { path: [[wx, wy]], add: e.shiftKey } };
        present();
        return;
      }
      if (e.shiftKey) { select(sel.includes(index) ? sel.filter(i => i !== index) : [...sel, index]); present(); return; }
      const moving = sel.includes(index) ? sel : [index];
      if (!sel.includes(index)) select(moving);
      live.current = { id: e.pointerId, move: { indices: [...moving], sx: cx, sy: cy, dx: 0, dy: 0, moved: false } };
      present();
      return;
    }
    if (itemsRef.current.length >= MAX_STROKES) return;
    const [wx, wy] = toWorld(viewRef.current, cx, cy);
    const p: Pt = [wx, wy, pressureOf(e)];
    const drawn: BoardItem = { kind: kindOf(tool), color, width, points: isShape(kindOf(tool)) ? [p, p] : [p] };
    live.current = { id: e.pointerId, item: filledWith(drawn, fill, fillAlpha) };
    present();
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const [cx, cy] = local(e);
    if (touches.current.has(e.pointerId)) touches.current.set(e.pointerId, [cx, cy]);
    const g = gesture.current;
    if (g?.kind === "pinch") {
      const pts = [...touches.current.values()];
      if (pts.length < 2) return;
      const [a, b] = pts, dist = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, mid: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const zoom = clampZoom(g.base.zoom * dist / g.dist);
      const [wx, wy] = toWorld(g.base, g.mid[0], g.mid[1]);
      setView({ x: wx - mid[0] / zoom, y: wy - mid[1] / zoom, zoom });
      return;
    }
    if (g?.kind === "pan" && g.id === e.pointerId) {
      setView({ ...g.base, x: g.base.x - (cx - g.sx) / g.base.zoom, y: g.base.y - (cy - g.sy) / g.base.zoom });
      return;
    }
    const l = live.current;
    if (!l || l.id !== e.pointerId) {
      // with «نص», the pointer over a text shows that it can be moved
      if (!l && (tool === "text" || tool === "select") && e.currentTarget.style) {
        const [wx, wy] = toWorld(viewRef.current, cx, cy);
        e.currentTarget.style.cursor = (tool === "text" ? textAt(wx, wy) : itemAt(wx, wy)) >= 0 ? "move" : "";
      }
      return;
    }
    if ("crop" in l) { [l.crop.x1, l.crop.y1] = toWorld(viewRef.current, cx, cy); present(); return; }
    if ("lasso" in l) {
      const path = l.lasso.path, z = viewRef.current.zoom;
      const events: (PointerEvent | React.PointerEvent)[] = (e.nativeEvent as PointerEvent).getCoalescedEvents?.() ?? [];
      for (const ev of events.length ? events : [e]) {
        const [x, y] = local(ev), [wx, wy] = toWorld(viewRef.current, x, y), last = path[path.length - 1];
        if (path.length < MAX_POINTS && Math.hypot(wx - last[0], wy - last[1]) >= 2 / z) path.push([wx, wy]);
      }
      present();
      return;
    }
    if ("move" in l) {
      const m = l.move, z = viewRef.current.zoom;
      if (!m.moved && Math.hypot(cx - m.sx, cy - m.sy) < DRAG_START) return;
      m.moved = true; m.dx = (cx - m.sx) / z; m.dy = (cy - m.sy) / z;
      present();
      return;
    }
    // every sample the device reported since the last frame (a fast stylus gives several): a smoother line
    const events: (PointerEvent | React.PointerEvent)[] = (e.nativeEvent as PointerEvent).getCoalescedEvents?.() ?? [];
    const samples = events.length ? events : [e];
    if ("erase" in l) { for (const s of samples) { const [x, y] = local(s); eraseAt(l, x, y); } present(); return; }
    const pts = l.item.points, v = viewRef.current;
    for (const s of samples) {
      const [x, y] = local(s), [wx, wy] = toWorld(v, x, y), p: Pt = [wx, wy, pressureOf(s)];
      if (isShape(l.item.kind)) { pts[1] = p; continue; }
      const last = pts[pts.length - 1];
      if (pts.length >= MAX_POINTS || Math.hypot(wx - last[0], wy - last[1]) < 0.6 / v.zoom) continue;
      pts.push(p);
    }
    present();
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    touches.current.delete(e.pointerId);
    const g = gesture.current;
    if (g?.kind === "pinch") { if (touches.current.size < 2) gesture.current = null; return; }
    if (g?.kind === "pan" && g.id === e.pointerId) { gesture.current = null; return; }
    const l = live.current;
    if (!l || l.id !== e.pointerId) return;
    live.current = null;
    if ("erase" in l) { if (l.erase.size) commit(itemsRef.current.filter((_, i) => !l.erase.has(i))); else present(); return; }
    if ("crop" in l) {
      const { index, x0, y0, x1, y1 } = l.crop, list = itemsRef.current, it = list[index];
      const next = it?.kind === "image" ? croppedImage(it, { minX: x0, minY: y0, maxX: x1, maxY: y1 }) : null;
      if (!next) { setNotice("اسحب مستطيلًا داخل الصورة على الجزء الذي تريد إبقاءه (Esc للإلغاء)."); present(); return; }
      endCrop();
      commit(list.map((x, i) => (i === index ? next : x)), [index]);
      setNotice("قُصّت الصورة. «استعادة الصورة كاملة» يعيدها كما كانت في أي وقت.");
      return;
    }
    if ("lasso" in l) {
      const caught = itemsInLasso(itemsRef.current, l.lasso.path);
      select(l.lasso.add ? [...new Set([...selRef.current, ...caught])] : caught);
      present();
      return;
    }
    if ("move" in l) {
      const m = l.move, list = itemsRef.current;
      if (m.moved && (m.dx || m.dy)) { commit(list.map((x, i) => (m.indices.includes(i) ? movedBy(x, m.dx, m.dy) : x)), tool === "select" ? m.indices : undefined); return; }
      present();
      const it = m.edit !== undefined ? list[m.edit] : undefined;
      if (it) startText(it.points[0][0], it.points[0][1], m.edit);
      return;
    }
    // a head («V») drawn at one end of the line just drawn: that line becomes an arrow; at the other end of an arrow just drawn, a
    // double-headed arrow (two undo steps, as below)
    const last = itemsRef.current[itemsRef.current.length - 1];
    const headed = smart && l.item.kind === "pen" && last ? arrowHeadOn(last, l.item.points) : null;
    if (headed) {
      const before = itemsRef.current, drawn = [...before, l.item].slice(-MAX_STROKES);
      select([]);
      setPast(p => [...p, before, drawn].slice(-MAX_HISTORY));
      setFuture([]);
      setItems([...before.slice(0, -1), headedLine(last, headed)]);
      setSaveState(""); setNotice((last.kind === "arrow" ? "أصبح السهم ذا رأسين" : "أصبح الخط سهمًا") + ". «تراجع» يعيده كما رسمته.");
      return;
    }
    const shape = smart && l.item.kind === "pen" ? recognizeShape(l.item.points, SMART_MIN_SIZE / viewRef.current.zoom) : null;
    if (shape) {
      // two undo steps: the stroke as drawn, then the clean shape in its place (so «تراجع» gives back what was drawn)
      const before = itemsRef.current, drawn = [...before, l.item].slice(-MAX_STROKES);
      select([]);
      setPast(p => [...p, before, drawn].slice(-MAX_HISTORY));
      setFuture([]);
      setItems([...drawn.slice(0, -1), filledWith({ kind: shape.kind, color: l.item.color, width: l.item.width, points: shape.points }, fill, fillAlpha)]);
      setSaveState(""); setNotice("أصبح رسمك " + shape.name + ". «تراجع» يعيده كما رسمته.");
      return;
    }
    commit([...itemsRef.current, l.item].slice(-MAX_STROKES));
  };
  const onPointerCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    touches.current.delete(e.pointerId);
    if (gesture.current?.kind === "pinch" ? touches.current.size < 2 : gesture.current?.id === e.pointerId) gesture.current = null;
    if (live.current?.id === e.pointerId) { live.current = null; present(); }
  };

  // the wheel moves the board; Ctrl + wheel (or a touchpad's pinch) zooms where the pointer is
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const [cx, cy] = local(e);
      if (e.ctrlKey || e.metaKey) setView(v => zoomAt(v, Math.exp(-e.deltaY * 0.0025), cx, cy));
      else setView(v => ({ ...v, x: v.x + e.deltaX / v.zoom, y: v.y + e.deltaY / v.zoom }));
    };
    c.addEventListener("wheel", onWheel, { passive: false });
    return () => c.removeEventListener("wheel", onWheel);
  }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).closest("textarea, input, select")) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if ((e.ctrlKey || e.metaKey) && k === "y") { e.preventDefault(); redo(); return; }
    if ((e.ctrlKey || e.metaKey) && (k === "c" || k === "x") && selRef.current.length) { e.preventDefault(); copySelected(k === "x"); return; }
    if ((e.ctrlKey || e.metaKey) && k === "v") {
      // the browser's paste event follows this key (with a picture copied on this device, if any); if none comes, the board's own copy
      pasted.current = false;
      if (clip.current) setTimeout(() => { if (!pasted.current) paste(); }, 0);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && k === "d" && selRef.current.length) { e.preventDefault(); duplicate(); return; }
    if ((e.ctrlKey || e.metaKey) && (e.code === "BracketRight" || e.code === "BracketLeft") && selRef.current.length) {
      e.preventDefault();
      layerSelected(e.code === "BracketRight" ? (e.shiftKey ? "front" : "forward") : (e.shiftKey ? "back" : "backward"));
      return;
    }
    if ((e.ctrlKey || e.metaKey) && k === "a") { e.preventDefault(); chooseTool("select"); select(itemsRef.current.flatMap((it, i) => (it.kind === "eraser" ? [] : [i]))); return; }
    if (cropRef.current !== null && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); endCrop(); setNotice(""); return; }
    if (selRef.current.length) {
      if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); removeSelected(); return; }
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); select([]); return; }
      if (!e.ctrlKey && !e.metaKey && (e.key === "+" || e.key === "=")) { e.preventDefault(); scaleSelected(1.25); return; }
      if (!e.ctrlKey && !e.metaKey && e.key === "-") { e.preventDefault(); scaleSelected(0.8); return; }
      const step = e.shiftKey ? 10 : 1, arrows: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (arrows[e.key]) { e.preventDefault(); nudgeSelected(arrows[e.key][0] / viewRef.current.zoom, arrows[e.key][1] / viewRef.current.zoom); return; }
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === " ") { spaceDown.current = true; e.preventDefault(); return; }
    if (KEYS[k]) chooseTool(KEYS[k]);
  };
  const onKeyUp = (e: React.KeyboardEvent) => { if (e.key === " ") spaceDown.current = false; };

  const zoomBy = (f: number) => setView(v => zoomAt(v, f, size.w / 2, size.h / 2));
  const save = async () => {
    const c = canvasRef.current;
    if (!c || !boundsOf(items)) return;
    setSaveState("saving");
    try {
      const png = await boardPicture(items, { ink: inkColor(), background: backgroundOf(c), paper });
      if (!png) { setSaveState("failed"); return; }
      download(png, pictureName());
      setSaveState("saved");
    } catch { setSaveState("failed"); }
  };

  const shapeTool = tool !== "pan" && tool !== "eraser" && tool !== "strokeEraser";
  const fillTool = tool === "select" || tool === "pen" || tool === "rect" || tool === "ellipse";
  const empty = !items.length;
  return (
    <div className={"stt-draw stt-board" + (full ? " is-full" : "")} onKeyDown={onKeyDown} onKeyUp={onKeyUp} onPaste={onPaste} onDragOver={onDragOver} onDrop={onDrop}>
      <div className="stt-board-bar" role="toolbar" aria-label="أدوات الرسم"
        onMouseDown={e => { if (editRef.current && (e.target as HTMLElement).closest(".stt-swatch, .stt-width")) e.preventDefault(); }}>
        <div className="stt-board-group" role="group" aria-label="الأداة">
          {TOOLS.map(t => (
            <button key={t.tool} type="button" className={"stt-board-btn" + (tool === t.tool ? " is-on" : "")} aria-pressed={tool === t.tool}
              aria-label={t.label} title={t.title} onClick={() => chooseTool(t.tool)}>{t.icon}</button>
          ))}
        </div>
        <div className="stt-board-group" role="group" aria-label="اللون">
          {COLORS.map(c => (
            <button key={c.id} type="button" className={"stt-swatch" + (color === c.id ? " is-on" : "")} aria-pressed={color === c.id} aria-label={c.label} title={c.label}
              disabled={!shapeTool} onClick={() => chooseColor(c.id)} style={{ ["--swatch" as string]: c.id === INK ? "currentColor" : c.id }} />
          ))}
        </div>
        <div className="stt-board-group">
          <button type="button" className={"stt-board-btn stt-fill-toggle" + (fillOpen ? " is-on" : "")} aria-expanded={fillOpen} aria-controls={fillPanelId}
            aria-label="تعبئة" title="تعبئة الأشكال المغلقة بلون وشفافية تختارها" onClick={() => setFillOpen(o => !o)}>
            {svg(<><path d="M5 11l7-7 7 7-7 7z" /><path d="M5 11h14" /><path d="M20 15.5c0 1.2-.8 2-1.6 2s-1.6-.8-1.6-2c0-1 1.6-3 1.6-3s1.6 2 1.6 3z" /></>)}
            <span className="stt-board-text">تعبئة</span>
            <span className={"stt-fill-now" + (fill === NO_FILL ? " is-none" : "")} aria-hidden="true"
              style={{ ["--swatch" as string]: fill === INK ? "currentColor" : fill, ["--fill-alpha" as string]: String(fillAlpha) }} />
          </button>
        </div>
        {fillOpen && (
          <div className="stt-fill-panel" id={fillPanelId}>
            <div className="stt-board-group" role="group" aria-label="تعبئة الأشكال">
              <button type="button" className={"stt-swatch stt-fill is-none" + (fill === NO_FILL ? " is-on" : "")} aria-pressed={fill === NO_FILL} aria-label="بلا تعبئة"
                title="بلا تعبئة: الأشكال المغلقة تُرسم بخطها فقط" disabled={!fillTool} onClick={() => chooseFill(NO_FILL)} />
              {COLORS.map(c => (
                <button key={c.id} type="button" className={"stt-swatch stt-fill" + (fill === c.id ? " is-on" : "")} aria-pressed={fill === c.id} aria-label={"تعبئة " + c.label}
                  title={"تعبئة الأشكال المغلقة: " + c.label} disabled={!fillTool} onClick={() => chooseFill(c.id)}
                  style={{ ["--swatch" as string]: c.id === INK ? "currentColor" : c.id, ["--fill-alpha" as string]: String(fillAlpha) }} />
              ))}
              <label className="stt-board-select">
                <span className="stt-sr">شفافية التعبئة</span>
                <select value={String(fillAlpha)} onChange={e => chooseFillAlpha(Number(e.target.value))} disabled={!fillTool} aria-label="شفافية التعبئة"
                  title="شفافية التعبئة: تعبئة كاملة غير شفافة، أو شفافة بدرجة تختارها (حدّد شكلًا ملوّنًا لتغيير شفافيته)">
                  {FILL_OPACITIES.map(o => <option key={o.id} value={String(o.id)}>{o.label}</option>)}
                </select>
              </label>
            </div>
            {fillTool
              ? <p className="stt-fill-hint">ارسم مستطيلًا أو شكلًا بيضاويًا (أو شكلًا ذكيًا بالقلم) فيُلوَّن من داخله، أو حدّد شكلًا مرسومًا لتلوينه.</p>
              : <p className="stt-fill-hint" data-testid="scratch-fill-hint">التعبئة مع «مستطيل» أو «شكل بيضاوي» أو «قلم» أو «تحديد».{" "}
                  <button type="button" className="stt-board-btn stt-fill-go" onClick={() => chooseTool("rect")}>ارسم مستطيلًا</button></p>}
          </div>
        )}
        <div className="stt-board-group" role="group" aria-label="سُمك الخط">
          {WIDTHS.map(w => (
            <button key={w.id} type="button" className={"stt-board-btn stt-width" + (width === w.id ? " is-on" : "")} aria-pressed={width === w.id} aria-label={w.label} title={w.label}
              onClick={() => chooseWidth(w.id)}><span style={{ width: 4 + w.id * 1.5, height: 4 + w.id * 1.5 }} /></button>
          ))}
        </div>
        <div className="stt-board-group" role="group" aria-label="العناصر المحددة">
          <button type="button" className="stt-board-btn" onClick={() => fileRef.current?.click()} aria-label="إدراج صورة" title="إدراج صورة من هذا الحاسوب (أو الصق صورة بـ Ctrl+V، أو اسحبها إلى اللوح)">{svg(<><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="10" r="1.8" /><path d="M21 16l-5-5-8 8" /></>)}</button>
          <input ref={fileRef} type="file" accept="image/*" hidden data-testid="scratch-image-file" onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void insertImage(f); }} />
          <button type="button" className="stt-board-btn" onClick={() => copySelected()} disabled={!selected.length} aria-label="نسخ" title="نسخ المحدد (Ctrl+C)">{svg(<><rect x="8" y="8" width="12" height="12" rx="1.5" /><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8" /></>)}</button>
          <button type="button" className="stt-board-btn" onClick={paste} disabled={!hasClip} aria-label="لصق" title="لصق (Ctrl+V)">{svg(<><path d="M9 4h6v3H9z" /><path d="M15 5.5h2.5A1.5 1.5 0 0 1 19 7v12.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5V7a1.5 1.5 0 0 1 1.5-1.5H9" /></>)}</button>
          <button type="button" className="stt-board-btn" onClick={duplicate} disabled={!selected.length} aria-label="تكرار" title="تكرار المحدد (Ctrl+D)">{svg(<><rect x="4" y="4" width="11" height="11" rx="1.5" /><rect x="9" y="9" width="11" height="11" rx="1.5" /><path d="M14.5 12.5v4m-2-2h4" /></>)}</button>
          <button type="button" className="stt-board-btn" onClick={() => scaleSelected(1.25)} disabled={!selected.length} aria-label="تكبير المحدد" title="تكبير المحدد (+)">{svg(<><path d="M4 9V4h5" /><path d="M4 4l6 6" /><path d="M20 15v5h-5" /><path d="M20 20l-6-6" /></>)}</button>
          <button type="button" className="stt-board-btn" onClick={() => scaleSelected(0.8)} disabled={!selected.length} aria-label="تصغير المحدد" title="تصغير المحدد (−)">{svg(<><path d="M10 5v5H5" /><path d="M10 10L4 4" /><path d="M14 19v-5h5" /><path d="M14 14l6 6" /></>)}</button>
          <button type="button" className="stt-board-btn" onClick={() => layerSelected("forward")} disabled={!selected.length} aria-label="إلى الأمام" title="إلى الأمام: طبقة واحدة فوق (Ctrl+])">{svg(<><rect x="4" y="4" width="11" height="11" rx="1.5" /><rect x="9" y="9" width="11" height="11" rx="1.5" fill="currentColor" /></>)}</button>
          <button type="button" className="stt-board-btn" onClick={() => layerSelected("backward")} disabled={!selected.length} aria-label="إلى الخلف" title="إلى الخلف: طبقة واحدة تحت (Ctrl+[)">{svg(<><path d="M5.5 4h8a1.5 1.5 0 0 1 1.5 1.5V9H9v6H5.5A1.5 1.5 0 0 1 4 13.5v-8A1.5 1.5 0 0 1 5.5 4z" fill="currentColor" /><rect x="9" y="9" width="11" height="11" rx="1.5" /></>)}</button>
          <button type="button" className="stt-board-btn" onClick={() => layerSelected("front")} disabled={!selected.length} aria-label="إلى المقدمة" title="إلى المقدمة: فوق كل شيء (Ctrl+Shift+])">{svg(<><path d="M12 15V4m-4 4l4-4 4 4" /><path d="M4 20h16" /><path d="M4 17h16" /></>)}</button>
          <button type="button" className="stt-board-btn" onClick={() => layerSelected("back")} disabled={!selected.length} aria-label="إلى المؤخرة" title="إلى المؤخرة: تحت كل شيء (Ctrl+Shift+[)">{svg(<><path d="M12 4v11m-4-4l4 4 4-4" /><path d="M4 20h16" /><path d="M4 17h16" /></>)}</button>
          <button type="button" className="stt-board-btn" onClick={rotateSelected} disabled={!selected.some(i => items[i]?.kind === "image")} aria-label="تدوير الصورة" title="تدوير الصورة المحددة ربع دورة مع عقارب الساعة">{svg(<><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></>)}</button>
          <button type="button" className={"stt-board-btn" + (cropping !== null ? " is-on" : "")} onClick={toggleCrop} aria-pressed={cropping !== null}
            disabled={cropping === null && !(selected.length === 1 && items[selected[0]]?.kind === "image")} aria-label="قص الصورة" title="قص الصورة المحددة: اسحب مستطيلًا على الجزء الذي تريد إبقاءه">{svg(<><path d="M7 3v14h14" /><path d="M3 7h14v14" /></>)}</button>
          <button type="button" className="stt-board-btn" onClick={uncropSelected} disabled={!selected.some(i => items[i]?.kind === "image" && items[i].crop)}
            aria-label="استعادة الصورة كاملة" title="استعادة الصورة المقصوصة كاملة">{svg(<><path d="M7 3v14h14" strokeDasharray="2.5 2" /><path d="M3 7h14v14" strokeDasharray="2.5 2" /><path d="M10 14l4-4m0 0h-3m3 0v3" /></>)}</button>
        </div>
        <div className="stt-board-group" role="group" aria-label="التحرير">
          <button type="button" className="stt-board-btn" onClick={undo} disabled={!past.length} aria-label="تراجع" title="تراجع (Ctrl+Z)">{svg(<><path d="M9 14L4 9l5-5" /><path d="M4 9h11a5 5 0 0 1 0 10h-3" /></>)}</button>
          <button type="button" className="stt-board-btn" onClick={redo} disabled={!future.length} aria-label="إعادة" title="إعادة (Ctrl+Y)">{svg(<><path d="M15 14l5-5-5-5" /><path d="M20 9H9a5 5 0 0 0 0 10h3" /></>)}</button>
          <button type="button" className="stt-board-btn" onClick={removeSelected} disabled={!selected.length} aria-label="حذف المحدد" title="حذف المحدد (Delete)">{svg(<><path d="M4 4l16 16" /><rect x="5" y="5" width="14" height="14" rx="1" strokeDasharray="3 2.5" /></>)}</button>
          <button type="button" className="stt-board-btn" onClick={clear} disabled={empty} aria-label="مسح الرسم" title="مسح الرسم كله">{svg(<><path d="M4 7h16" /><path d="M9 7V4h6v3" /><path d="M6 7l1 13h10l1-13" /></>)}</button>
        </div>
        <div className="stt-board-group" role="group" aria-label="التكبير">
          <button type="button" className="stt-board-btn" onClick={() => zoomBy(1 / 1.25)} disabled={view.zoom <= 0.26} aria-label="تصغير" title="تصغير (Ctrl + عجلة الفأرة)">−</button>
          <button type="button" className="stt-board-btn stt-zoom" onClick={() => setView(v => ({ ...v, zoom: 1 }))} aria-label="الحجم الفعلي 100٪" title="الحجم الفعلي" data-testid="scratch-zoom">{Math.round(view.zoom * 100)}٪</button>
          <button type="button" className="stt-board-btn" onClick={() => zoomBy(1.25)} disabled={view.zoom >= 3.99} aria-label="تكبير" title="تكبير (Ctrl + عجلة الفأرة)">+</button>
          <button type="button" className="stt-board-btn" onClick={() => setView(fitView(items, size.w, size.h))} disabled={empty} aria-label="عرض الرسم كله" title="عرض الرسم كله">{svg(<><path d="M4 9V4h5" /><path d="M20 9V4h-5" /><path d="M4 15v5h5" /><path d="M20 15v5h-5" /></>)}</button>
        </div>
        <div className="stt-board-group">
          <label className="stt-board-select">
            <span className="stt-sr">الورقة</span>
            <select value={paper} onChange={e => setPaper(e.target.value as Paper)} aria-label="الورقة" title="خلفية الورقة">
              {PAPERS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </label>
          <button type="button" className={"stt-board-btn stt-board-text" + (smart ? " is-on" : "")} aria-pressed={smart}
            onClick={() => {
              const on = !smart;
              setSmart(on); setSaveState("");
              setNotice(on ? "الأشكال الذكية: ارسم بالقلم خطًا أو سهمًا أو دائرة أو مستطيلًا أو مثلثًا، فيصبح شكلًا مرتبًا." : "");
              if (on && tool !== "pen") chooseTool("pen");
            }}
            title="أشكال ذكية: ما ترسمه بالقلم من خط أو سهم أو دائرة أو مستطيل أو مثلث يصبح شكلًا مرتبًا؛ ارسم رأسًا (V) عند طرف خط أو سهم لتضيف رأسًا («تراجع» يعيد رسمك كما هو)">أشكال ذكية</button>
          <button type="button" className={"stt-board-btn stt-board-text" + (fingerMoves ? " is-on" : "")} aria-pressed={fingerMoves} onClick={() => setFingerMoves(f => !f)}
            title="عند الكتابة بقلم إلكتروني: الإصبع يحرّك اللوح ولا يرسم (تجاهل راحة اليد)">الإصبع يحرّك</button>
          <button type="button" className="stt-btn is-primary stt-board-save" onClick={save} disabled={empty || saveState === "saving"} data-testid="scratch-save">حفظ PNG</button>
        </div>
      </div>
      <div ref={boxRef} className="stt-board-box">
        <canvas ref={canvasRef} className={"stt-canvas stt-board-canvas is-" + tool} width={Math.round(size.w * dpr)} height={Math.round(size.h * dpr)} data-testid="scratch-canvas"
          style={paperStyle(paper, view)} tabIndex={0}
          aria-label="لوح رسم حر: اكتب وارسم بالقلم الإلكتروني أو الفأرة أو الإصبع (لا يُرسل)" role="img"
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel} onLostPointerCapture={onPointerCancel}
          onContextMenu={e => e.preventDefault()} />
        {edit && (() => {
          const rtl = isRtlText(edit.text), fs = textSize(edit.width) * view.zoom, left = (edit.x - view.x) * view.zoom;
          return (
            <textarea key={edit.key} ref={textRef} className="stt-board-textbox" dir={rtl ? "rtl" : "ltr"} aria-label="نص على اللوح" value={edit.text} spellCheck={false}
              rows={Math.max(1, edit.text.split("\n").length)} maxLength={2000}
              style={{ top: (edit.y - view.y) * view.zoom, ...(rtl ? { right: size.w - left } : { left }), fontSize: fs, lineHeight: TEXT_LINE,
                color: edit.color === INK ? undefined : edit.color, fontFamily: "inherit" }}
              onChange={e => { const ed = editRef.current; if (ed) openEdit({ ...ed, text: e.target.value }); }}
              onBlur={() => placeText(edit.key)}
              onKeyDown={e => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); placeText(); canvasRef.current?.focus(); } }} />
          );
        })()}
      </div>
      <p className="stt-hint stt-board-foot">
        {selected.length > 0 && <span data-testid="scratch-selection">محدد: {selected.length} — اسحبه لتحريكه، + / − لتكبيره أو تصغيره، Ctrl+C / Ctrl+V للنسخ واللصق، Delete لحذفه. </span>}
        <span data-testid="scratch-strokes">{items.length ? "عدد الخطوط: " + items.length : "ارسم بالقلم الإلكتروني أو الفأرة أو الإصبع. Ctrl + العجلة للتكبير، وإصبعان أو المسافة للتحريك."}</span>
        <span role="status">{saveState ? " — " + SAID[saveState] : notice ? " — " + notice : ""}</span>
      </p>
    </div>
  );
}

export default function ScratchPadTool({ config, full = false }: { config: ScratchPadToolV1; full?: boolean }) {
  const id = useId();
  const [notes, setNotes] = useState("");
  const [notesInFull, setNotesInFull] = useState(false);
  const showNotes = !full || !config.drawing || notesInFull;
  return (
    <div className={"stt-scratch" + (full && config.drawing ? " is-full" : "")} data-testid="tool-scratchPad">
      <p className="stt-hint" role="note">مسودة لك وحدك: لا تُحفظ ولا تُرسل ولا تُصحّح، وتُمسح عند مغادرة صفحة الامتحان (إلا ما تحفظه أنت صورةً على حاسوبك). اكتب إجابتك في مكانها من السؤال.</p>
      {full && config.drawing && (
        <button type="button" className="stt-btn stt-notes-toggle" aria-pressed={notesInFull} onClick={() => setNotesInFull(v => !v)}>{notesInFull ? "إخفاء الملاحظات" : "إظهار الملاحظات"}</button>
      )}
      <div className="stt-notes-box" hidden={!showNotes}>
        <label className="stt-label" htmlFor={id + "-notes"}>ملاحظات</label>
        <textarea id={id + "-notes"} className="stt-input stt-notes" dir="auto" maxLength={MAX_NOTES} value={notes} onChange={e => setNotes(e.target.value)} rows={full || config.drawing ? 3 : 6} spellCheck={false} />
      </div>
      {config.drawing && <Drawing full={full} />}
    </div>
  );
}
