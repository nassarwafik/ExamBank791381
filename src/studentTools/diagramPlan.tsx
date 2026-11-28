// DG12 «مخطط مبنى إداري» (docs/enterprise-diagram-editor-design.md §24) — how a building's plan is drawn: a room (its floor and its
// thick walls), and each piece (a door, a window, a desk, a chair…) as a small original drawing in its own box. Plain SVG with its paint
// written on each element (no CSS, no ids, no clip paths), on white paper, so a picture saved as PNG or SVG is what the learner sees.

import type { ReactNode } from "react";
import { DIAGRAM_COLORS, isTurn, type FurniturePiece } from "./diagramCatalog";
import { FONT_FAMILY, PLAN_LABEL_GAP, SMALL, SMALL_LINE, measureText, textDir, type NodeBox } from "./diagramLayout";

const INK = "#1f2937";
/** A room's floor (a warm light beige), the building's corridor (lighter), and the walls' thickness. */
export const FLOOR = "#fbf1e7", CORRIDOR = "#f8f5f0", WALL = 7;
const WOOD = "#e3bf8f", WOOD_DARK = "#9a6b3c", SEAT = "#4b5563", SEAT_DARK = "#1f2937", BLUE = "#60a5fa", BLUE_DARK = "#1e40af";
const GLASS = "#cfeaf8", LEAF = "#22a34a", LEAF_DARK = "#15803d", POT = "#d6a46a", METAL = "#94a3b8", BOX = "#d9a066", BINDER = "#2563eb";

/** A label on a white patch with a dark border («الاستقبال», «المدخل الرئيسي», a room's name). */
function Label({ lines, cx, top }: { lines: readonly string[]; cx: number; top: number }) {
  if (!lines.some(Boolean)) return null;
  const w = Math.max(...lines.map(l => measureText(l, SMALL, true))) + 20, h = lines.length * SMALL_LINE + 8;
  return (
    <g>
      <rect x={cx - w / 2} y={top} width={w} height={h} rx={7} fill="#ffffff" stroke={INK} strokeWidth={1.3} />
      {lines.map((l, i) => (
        <text key={i} x={cx} y={top + 4 + SMALL_LINE / 2 + i * SMALL_LINE} fontFamily={FONT_FAMILY} fontSize={SMALL} fontWeight={600} fill={INK}
          textAnchor="middle" dominantBaseline="central" direction={textDir(l)}>{l}</text>
      ))}
    </g>
  );
}

/** A room, or the building itself: the floor, then the walls drawn inside its box (so two rooms side by side share one wall line). */
export function RoomShape({ b }: { b: NodeBox }) {
  const building = b.node.type === "building";
  const floor = b.node.color === "none" ? (building ? CORRIDOR : FLOOR) : DIAGRAM_COLORS[b.node.color].fill;
  const half = WALL / 2;
  return <>
    <rect x={b.x + half} y={b.y + half} width={b.w - WALL} height={b.h - WALL} fill={floor} stroke={INK} strokeWidth={building ? WALL + 2 : WALL} strokeLinejoin="miter" />
    <Label lines={b.title} cx={b.x + b.w / 2} top={b.y + WALL + 6} />
  </>;
}

/** An office chair seen from the front: its back, its seat and its foot. */
const Chair = ({ x, y, w = 26, fill = SEAT }: { x: number; y: number; w?: number; fill?: string }) => <g>
  <rect x={x + 3} y={y} width={w - 6} height={w * 0.75} rx={5} fill={fill} stroke={SEAT_DARK} strokeWidth={1} />
  <rect x={x} y={y + w * 0.7} width={w} height={w * 0.28} rx={3} fill={fill} stroke={SEAT_DARK} strokeWidth={1} />
  <path d={`M${x + w / 2},${y + w} V${y + w * 1.25} M${x + 3},${y + w * 1.3} H${x + w - 3}`} stroke={SEAT_DARK} strokeWidth={2} strokeLinecap="round" />
</g>;
/** A screen on its foot. */
const Screen = ({ x, y }: { x: number; y: number }) => <g>
  <rect x={x} y={y} width={26} height={17} rx={2} fill="#334155" stroke={SEAT_DARK} strokeWidth={1} />
  <rect x={x + 2.5} y={y + 2.5} width={21} height={11} rx={1} fill="#93c5fd" />
  <path d={`M${x + 13},${y + 17} V${y + 21} M${x + 8},${y + 21.5} H${x + 18}`} stroke={SEAT_DARK} strokeWidth={2} strokeLinecap="round" />
</g>;
/** A row of binders on a shelf (blue spines with a white label). */
const Binders = ({ x, y, n, h = 16 }: { x: number; y: number; n: number; h?: number }) => <g>
  {Array.from({ length: n }, (_, i) => <g key={i}><rect x={x + i * 6} y={y} width={5} height={h} fill={BINDER} stroke={BLUE_DARK} strokeWidth={0.6} /><rect x={x + i * 6 + 1} y={y + 3} width={3} height={3} fill="#fff" /></g>)}
</g>;
/** A cardboard box. */
const Box = ({ x, y, w = 20, h = 14 }: { x: number; y: number; w?: number; h?: number }) => <g>
  <rect x={x} y={y} width={w} height={h} fill={BOX} stroke="#8a5a2b" strokeWidth={0.9} /><path d={`M${x + w / 2 - 3},${y} V${y + 4} H${x + w / 2 + 3} V${y}`} fill="none" stroke="#8a5a2b" strokeWidth={0.8} />
</g>;
/** A small plant in its pot. */
const Plant = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => <g transform={`translate(${x},${y}) scale(${s})`}>
  <path d="M18,24 C10,20 4,14 3,6 C10,8 15,14 18,24 Z M18,24 C26,20 32,14 33,6 C26,8 21,14 18,24 Z M18,24 C14,15 14,6 18,0 C22,6 22,15 18,24 Z M18,24 C9,24 3,20 0,15 C8,14 14,18 18,24 Z M18,24 C27,24 33,20 36,15 C28,14 22,18 18,24 Z"
    fill={LEAF} stroke={LEAF_DARK} strokeWidth={0.9} strokeLinejoin="round" />
  <path d="M9,26 H27 L24,44 H12 Z" fill={POT} stroke={WOOD_DARK} strokeWidth={1} strokeLinejoin="round" /><rect x={8} y={24} width={20} height={4} rx={1} fill={POT} stroke={WOOD_DARK} strokeWidth={1} />
</g>;

/** The piece's drawing, in its own box (`w` × `h`, its size in the catalog) with its top-left corner at x, y. */
function pieceArt(p: FurniturePiece, w: number, h: number): ReactNode {
  switch (p) {
    case "door": return <>   {/* in the top wall, opening down: the gap in the wall, the leaf, and the arc it sweeps */}
      <rect x={0} y={-1} width={w} height={WALL + 2} fill={FLOOR} />
      <path d={`M2,${WALL / 2} V${h - 2}`} stroke={INK} strokeWidth={2.4} strokeLinecap="round" />
      <path d={`M2,${h - 2} A${h - 2 - WALL / 2},${h - 2 - WALL / 2} 0 0 0 ${w - 2},${WALL / 2}`} fill="none" stroke={INK} strokeWidth={1.2} />
      <path d={`M0,0 V${WALL} M${w},0 V${WALL}`} stroke={INK} strokeWidth={2} />
    </>;
    case "entrance": return <>   {/* a glass double door standing open, its step under it */}
      <rect x={0} y={h - 12} width={w} height={12} fill="#e5e7eb" stroke={METAL} strokeWidth={1} />
      <path d={`M${w / 4},${h - 12} V${h} M${w / 2},${h - 12} V${h} M${(3 * w) / 4},${h - 12} V${h}`} stroke={METAL} strokeWidth={0.8} />
      <path d={`M6,${h - 12} V16 Q6,4 ${w / 2 - 2},4 V${h - 12} Z`} fill={GLASS} stroke="#1e3a5f" strokeWidth={1.4} strokeLinejoin="round" />
      <path d={`M${w - 6},${h - 12} V16 Q${w - 6},4 ${w / 2 + 2},4 V${h - 12} Z`} fill={GLASS} stroke="#1e3a5f" strokeWidth={1.4} strokeLinejoin="round" />
      <path d={`M${w / 2 - 7},${h / 2 - 6} V${h / 2 + 4} M${w / 2 + 7},${h / 2 - 6} V${h / 2 + 4}`} stroke="#1e3a5f" strokeWidth={2} strokeLinecap="round" />
    </>;
    case "windowH": case "windowV": return <>
      <rect x={0} y={0} width={w} height={h} fill={GLASS} stroke={INK} strokeWidth={1.2} />
      {p === "windowH" ? <path d={`M2,${h / 2} H${w - 2}`} stroke="#0369a1" strokeWidth={1} /> : <path d={`M${w / 2},2 V${h - 2}`} stroke="#0369a1" strokeWidth={1} />}
    </>;
    case "desk": return <>   {/* the chair behind the desk, the screen on it, two chairs in front of it */}
      <rect x={w / 2 - 15} y={0} width={30} height={26} rx={7} fill={SEAT} stroke={SEAT_DARK} strokeWidth={1} />
      <Screen x={w - 42} y={10} />
      <rect x={4} y={30} width={w - 8} height={9} rx={2} fill={WOOD} stroke={WOOD_DARK} strokeWidth={1.2} />
      <path d={`M10,39 V${h - 4} M${w - 10},39 V${h - 4}`} stroke={WOOD_DARK} strokeWidth={3} strokeLinecap="round" />
      <Chair x={w / 2 - 34} y={h - 34} w={24} /><Chair x={w / 2 + 10} y={h - 34} w={24} />
    </>;
    case "chair": return <>   {/* seen from above, facing down: its back at the top */}
      <rect x={3} y={6} width={w - 6} height={h - 9} rx={6} fill={SEAT} stroke={SEAT_DARK} strokeWidth={1.2} />
      <rect x={2} y={1} width={w - 4} height={8} rx={4} fill={SEAT_DARK} />
    </>;
    case "reception": return <>   {/* the chair and the screen behind a curved counter */}
      <rect x={w / 2 - 14} y={0} width={28} height={24} rx={7} fill={SEAT} stroke={SEAT_DARK} strokeWidth={1} />
      <Screen x={w / 2 - 44} y={8} />
      <path d={`M4,30 Q${w / 2},14 ${w - 4},30 L${w - 8},${h - 2} Q${w / 2},${h - 14} 8,${h - 2} Z`} fill="#c98a4b" stroke="#7c4a1e" strokeWidth={1.4} strokeLinejoin="round" />
      <path d={`M4,30 Q${w / 2},14 ${w - 4},30 L${w - 5},36 Q${w / 2},20 5,36 Z`} fill="#f3e3cf" stroke="#7c4a1e" strokeWidth={1.2} strokeLinejoin="round" />
    </>;
    case "meeting": {   // a long table, chairs along both sides (one each 40 px or so) and one at each end, seen from above
      const n = Math.max(1, Math.round((w - 40) / 40));
      return <>
      {Array.from({ length: n }, (_, i) => 20 + ((w - 40) * (i + 0.5)) / n).map(cx => <g key={cx}><rect x={cx - 10} y={2} width={20} height={16} rx={5} fill={SEAT} /><rect x={cx - 10} y={h - 18} width={20} height={16} rx={5} fill={SEAT} /></g>)}
      <rect x={2} y={h / 2 - 10} width={16} height={20} rx={5} fill={SEAT} /><rect x={w - 18} y={h / 2 - 10} width={16} height={20} rx={5} fill={SEAT} />
      <rect x={14} y={14} width={w - 28} height={h - 28} rx={Math.min(w - 28, h - 28) / 2} fill={WOOD} stroke={WOOD_DARK} strokeWidth={1.4} />
    </>;
    }
    case "waiting": {   // seats joined on one bar (one each 36 px or so)
      const n = Math.max(1, Math.round((w - 4) / 36)), sw = (w - 4) / n;
      return <>
      {Array.from({ length: n }, (_, i) => <g key={i}>
        <rect x={2 + i * sw + 1} y={2} width={sw - 2} height={h - 24} rx={7} fill={BLUE} stroke={BLUE_DARK} strokeWidth={1.1} />
        <rect x={2 + i * sw} y={h - 24} width={sw} height={10} rx={4} fill={BLUE} stroke={BLUE_DARK} strokeWidth={1.1} />
      </g>)}
      <path d={`M8,${h - 14} V${h - 2} M${w - 8},${h - 14} V${h - 2} M8,${h - 6} H${w - 8}`} stroke={SEAT_DARK} strokeWidth={2} strokeLinecap="round" />
    </>;
    }
    case "coffee": return <>
      <rect x={2} y={h / 2 - 4} width={w - 4} height={7} rx={2} fill={WOOD} stroke={WOOD_DARK} strokeWidth={1.2} />
      <path d={`M8,${h / 2 + 3} V${h - 2} M${w - 8},${h / 2 + 3} V${h - 2}`} stroke={WOOD_DARK} strokeWidth={2.4} strokeLinecap="round" />
    </>;
    case "cabinet": return <>   {/* binders on two shelves, two doors under them */}
      <rect x={1} y={1} width={w - 2} height={h - 2} rx={2} fill="#d6a96c" stroke={WOOD_DARK} strokeWidth={1.4} />
      <rect x={5} y={5} width={w - 10} height={h / 2 - 6} fill="#f3e3cf" stroke={WOOD_DARK} strokeWidth={0.8} />
      <path d={`M5,${h / 4 + 1} H${w - 5}`} stroke={WOOD_DARK} strokeWidth={1} />
      <Binders x={7} y={7} n={Math.floor((w - 14) / 6)} h={h / 4 - 7} /><Binders x={7} y={h / 4 + 3} n={Math.floor((w - 14) / 6)} h={h / 4 - 7} />
      <path d={`M${w / 2},${h / 2 + 2} V${h - 5} M5,${h / 2 + 2} H${w - 5}`} stroke={WOOD_DARK} strokeWidth={1} />
      <path d={`M${w / 2 - 4},${(3 * h) / 4 - 3} V${(3 * h) / 4 + 3} M${w / 2 + 4},${(3 * h) / 4 - 3} V${(3 * h) / 4 + 3}`} stroke={WOOD_DARK} strokeWidth={1.6} strokeLinecap="round" />
    </>;
    case "shelves": {   // a metal shelf unit: a shelf each 25 px, a bay each 60 px, boxes and binders taking turns on them
      const rows = Math.max(1, Math.floor((h - 4) / 25)), bays = Math.max(1, Math.round(w / 60)), bw = (w - 6) / bays, rh = (h - 4) / rows;
      const items: ReactNode[] = [];
      for (let r = 0; r < rows; r++) for (let c = 0; c < bays; c++) {
        const x0 = 3 + c * bw + 5, base = 2 + (r + 1) * rh - 2, room = bw - 10, ih = Math.min(16, rh - 8);
        if (ih < 4) continue;
        if ((r + c) % 2 === 0) items.push(<Binders key={r + "-" + c} x={x0} y={base - ih} n={Math.max(1, Math.floor(room / 6))} h={ih} />);
        else items.push(<g key={r + "-" + c}>{Array.from({ length: Math.max(1, Math.floor(room / 22)) }, (_, i) => <Box key={i} x={x0 + i * 22} y={base - Math.min(14, ih)} w={20} h={Math.min(14, ih)} />)}</g>);
      }
      return <>
        {items}
        {Array.from({ length: rows }, (_, r) => <path key={r} d={`M2,${2 + (r + 1) * rh} H${w - 2}`} stroke={METAL} strokeWidth={3} />)}
        {Array.from({ length: bays + 1 }, (_, c) => <path key={"c" + c} d={`M${3 + c * bw},2 V${h}`} stroke={METAL} strokeWidth={3} />)}
      </>;
    }
    case "plant": { const k = Math.min(w / 36, h / 44); return <Plant x={(w - 36 * k) / 2} y={h - 44 * k} s={k} />; }
    // ── DG17 ──
    case "bed": {   // seen from above, its head at the top: the frame, the mattress, a pillow each 50 px or so, the blanket over the rest
      const pillows = w >= 100 ? 2 : 1, pw = (w - 14 - (pillows - 1) * 6) / pillows;
      return <>
        <rect x={1} y={1} width={w - 2} height={h - 2} rx={4} fill={WOOD} stroke={WOOD_DARK} strokeWidth={1.4} />
        <rect x={5} y={5} width={w - 10} height={h - 10} rx={3} fill="#ffffff" stroke="#94a3b8" strokeWidth={1} />
        {Array.from({ length: pillows }, (_, i) => <rect key={i} x={7 + i * (pw + 6)} y={8} width={pw} height={Math.min(22, h * 0.2)} rx={6} fill="#f1f5f9" stroke="#94a3b8" strokeWidth={1} />)}
        <path d={`M5,${h * 0.36} H${w - 5} V${h - 5} H5 Z`} fill="#818cf8" stroke="#4f46e5" strokeWidth={1.1} />
        <path d={`M5,${h * 0.36 + 9} H${w - 5}`} stroke="#c7d2fe" strokeWidth={3} />
      </>;
    }
    // ── DG13 ──
    case "wall": return <rect x={0} y={0} width={w} height={h} fill={INK} />;
    case "sofa": return <>   {/* a sofa seen from the front: its back, two seat cushions, its arms */}
      <rect x={6} y={2} width={w - 12} height={h * 0.5} rx={8} fill="#a78bfa" stroke="#5b21b6" strokeWidth={1.2} />
      <rect x={6} y={h * 0.45} width={(w - 12) / 2} height={h * 0.32} rx={5} fill="#c4b5fd" stroke="#5b21b6" strokeWidth={1.1} />
      <rect x={w / 2} y={h * 0.45} width={(w - 12) / 2} height={h * 0.32} rx={5} fill="#c4b5fd" stroke="#5b21b6" strokeWidth={1.1} />
      <rect x={0} y={h * 0.3} width={10} height={h * 0.55} rx={4} fill="#a78bfa" stroke="#5b21b6" strokeWidth={1.2} />
      <rect x={w - 10} y={h * 0.3} width={10} height={h * 0.55} rx={4} fill="#a78bfa" stroke="#5b21b6" strokeWidth={1.2} />
      <path d={`M12,${h * 0.85} V${h - 1} M${w - 12},${h * 0.85} V${h - 1}`} stroke={SEAT_DARK} strokeWidth={2.4} strokeLinecap="round" />
    </>;
    case "printer": return <>   {/* a sheet going in at the top, the body, a sheet coming out */}
      <rect x={w / 2 - 11} y={1} width={22} height={12} fill="#fff" stroke={INK} strokeWidth={1.1} />
      <rect x={3} y={11} width={w - 6} height={h - 20} rx={4} fill="#cbd5e1" stroke={INK} strokeWidth={1.3} />
      <circle cx={w - 10} cy={18} r={2} fill="#16a34a" />
      <rect x={w / 2 - 11} y={h - 13} width={22} height={12} fill="#fff" stroke={INK} strokeWidth={1.1} />
    </>;
    case "stairs": {   // seen from above: a tread each 12 px or so, and the arrow of the way up
      const n = Math.max(3, Math.round((h - 4) / 12)), step = (h - 4) / n;
      return <>
        <rect x={1} y={1} width={w - 2} height={h - 2} fill="#f1f5f9" stroke={INK} strokeWidth={1.6} />
        {Array.from({ length: n - 1 }, (_, i) => <path key={i} d={`M1,${2 + (i + 1) * step} H${w - 1}`} stroke={INK} strokeWidth={1} />)}
        <path d={`M${w / 2},${h - 8} V10 M${w / 2 - 6},18 L${w / 2},10 L${w / 2 + 6},18`} fill="none" stroke="#2563eb" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      </>;
    }
    case "elevator": return <>   {/* the shaft with its car crossed, and the up / down arrows */}
      <rect x={1} y={1} width={w - 2} height={h - 2} fill="#e2e8f0" stroke={INK} strokeWidth={1.8} />
      <path d={`M7,7 L${w - 7},${h - 7} M${w - 7},7 L7,${h - 7}`} stroke={METAL} strokeWidth={1.2} />
      <rect x={w / 2 - 13} y={h / 2 - 15} width={26} height={30} rx={4} fill="#fff" stroke={INK} strokeWidth={1.1} />
      <path d={`M${w / 2 - 5},${h / 2 - 3} L${w / 2},${h / 2 - 10} L${w / 2 + 5},${h / 2 - 3} Z M${w / 2 - 5},${h / 2 + 3} L${w / 2},${h / 2 + 10} L${w / 2 + 5},${h / 2 + 3} Z`} fill="#2563eb" />
    </>;
    case "toilet": return <>   {/* seen from above: the cistern against the wall, the bowl */}
      <rect x={4} y={1} width={w - 8} height={12} rx={3} fill="#fff" stroke={INK} strokeWidth={1.3} />
      <ellipse cx={w / 2} cy={13 + (h - 15) / 2} rx={w / 2 - 4} ry={(h - 15) / 2} fill="#fff" stroke={INK} strokeWidth={1.3} />
      <ellipse cx={w / 2} cy={15 + (h - 15) / 2} rx={w / 2 - 10} ry={(h - 15) / 2 - 6} fill="#e0f2fe" stroke={INK} strokeWidth={0.9} />
    </>;
    case "sink": return <>   {/* seen from above: the basin in its counter, the tap */}
      <rect x={1} y={1} width={w - 2} height={h - 2} rx={4} fill="#fff" stroke={INK} strokeWidth={1.3} />
      <ellipse cx={w / 2} cy={h / 2 + 3} rx={w / 2 - 8} ry={h / 2 - 8} fill="#e0f2fe" stroke={INK} strokeWidth={1} />
      <path d={`M${w / 2},3 V${h / 2 - 4}`} stroke={METAL} strokeWidth={3} strokeLinecap="round" />
    </>;
    case "hedge": {   // a row of round bushes
      const n = Math.max(1, Math.round(w / 24)), step = w / n;
      return <>{Array.from({ length: n }, (_, i) => {
        const cx = step * i + step / 2;
        return <g key={i}><circle cx={cx} cy={h / 2 + 2} r={Math.min(step, h) / 2 + 1} fill={LEAF} stroke={LEAF_DARK} strokeWidth={1} />
          <circle cx={cx - 3} cy={h / 2 - 2} r={3} fill="#4ade80" /></g>;
      })}</>;
    }
  }
}

/** A piece of the plan: its drawing in its stored size, turned the way it faces, and its label under it. DG13: a piece turned a quarter
 *  is drawn in its own shape (its width and height swapped back) and turned round its centre, so it fills the box it stands in. */
export function FurnitureShape({ b }: { b: NodeBox }) {
  const p = b.spec.piece!, bw = b.node.w, bh = b.node.h;
  const x = b.x + (b.w - bw) / 2, y = b.y;
  const turn = isTurn(b.node.text.turn) ? Number(b.node.text.turn) : 0;
  const across = turn === 90 || turn === 270;
  const w = across ? bh : bw, h = across ? bw : bh;   // the piece's own shape, before it is turned
  const at = `translate(${r1(x + (bw - w) / 2)},${r1(y + (bh - h) / 2)})`;
  return <>
    {b.node.color !== "none" && <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={6} fill={DIAGRAM_COLORS[b.node.color].fill} />}
    <g transform={at + (turn ? ` rotate(${turn},${r1(w / 2)},${r1(h / 2)})` : "")} strokeLinejoin="round">{pieceArt(p, w, h)}</g>
    <Label lines={b.title} cx={b.x + b.w / 2} top={y + bh + PLAN_LABEL_GAP} />
  </>;
}
const r1 = (v: number) => Math.round(v * 10) / 10;
