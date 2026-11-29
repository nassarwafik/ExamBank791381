// CE4a (docs/enterprise-csharp-editor-review-ce.md §4.3) — the GEOMETRY of the course's drawings (DsDraw.tsx), as pure functions:
// the stack, the queue, the row (array / List / set / string) and the chain draw from these very numbers, and dsTransitions.ts reads
// them to know where a part was one step before (the player's motion). No React, no DOM. Moved here unchanged from the drawings
// (the markup of every drawing is the same as before — pinned in dsTransitions.ce4a.test.ts).

const MONO = 8.2;                     // the width of one monospace character at the drawings' 14px
export const textW = (s: string) => [...s].length * MONO;
type Label = { name: string; top?: boolean };

export function stackLayout(items: string[]) {
  const cw = Math.max(64, ...items.map(v => textW(v) + 24)), ch = 30, pad = 6;
  const rows = Math.max(items.length, 1);
  const w = cw + 2 * pad + 78, top = 26, h = top + rows * ch + pad + 26;
  return { cw, ch, pad, rows, w, top, h, x: 8 };
}
/** Where a stack's item `i` (0 = the head) is drawn: the top-left of its cell. */
export const stackItemAt = (l: ReturnType<typeof stackLayout>, i: number) => ({ x: l.x + l.pad, y: l.top + i * l.ch });

export function queueLayout(items: string[]) {
  const ws = items.map(v => Math.max(42, textW(v) + 20));
  const inner = items.length ? ws.reduce((a, b) => a + b, 0) : 96;
  const x0 = 44, top = 24, ch = 34, w = x0 + inner + 12 + 44, h = top + ch + 44;
  const xs = ws.map((_, i) => x0 + 6 + ws.slice(0, i).reduce((a, b) => a + b, 0));
  return { ws, inner, x0, top, ch, w, h, xs };
}
/** Where a queue's item `i` (0 = the head) is drawn: the left of its cell. */
export const queueItemAt = (l: ReturnType<typeof queueLayout>, i: number) => ({ x: l.xs[i], y: l.top });

export type RowMark = { name: string; at: number; top?: boolean };
export function rowLayout(kind: "array" | "set" | "string", items: string[], marks: RowMark[] | undefined) {
  const ws = items.map(v => Math.max(40, textW(v) + 18));
  const cellW = (i: number) => ws[i] ?? 40;
  const x0 = 12 + (kind === "set" ? 12 : 0);
  const xs = ws.map((_, i) => x0 + ws.slice(0, i).reduce((a, b) => a + b, 0));
  const inner = items.length ? ws.reduce((a, b) => a + b, 0) : 70;
  const byCell = new Map<number, RowMark[]>();
  for (const m of marks ?? []) byCell.set(m.at, [...(byCell.get(m.at) ?? []), m]);
  const maxMarks = Math.max(0, ...[...byCell.values()].map(l => l.length));
  const top = 22 + (maxMarks ? 22 + maxMarks * 15 : 0), ch = 32;
  const mx = (at: number) => (at < items.length ? xs[at] + cellW(at) / 2 : x0 + inner + 18);
  return { ws, cellW, x0, xs, inner, byCell, maxMarks, top, ch, mx };
}
/** The key of one index arrow: the names it carries, in their order (an arrow that keeps the same names is the same arrow). */
export const rowArrowKey = (list: RowMark[]) => list.map(m => m.name).join(",");
/** Where an index arrow (over cell `at`) and its k-th name are drawn. */
export const rowArrowAt = (l: ReturnType<typeof rowLayout>, at: number) => ({ x: l.mx(at), y: l.top });
export const rowNameAt = (l: ReturnType<typeof rowLayout>, at: number, k: number) => ({ x: l.mx(at), y: l.top - 22 - k * 15 });
/** CE4b: where the value of cell `i` is drawn (its text's anchor: the middle of the cell). */
export const rowValueAt = (l: ReturnType<typeof rowLayout>, i: number) => ({ x: l.xs[i] + l.cellW(i) / 2, y: l.top + l.ch / 2 + 5 });

export function chainLayout(values: string[]) {
  const ws = values.map(v => Math.max(40, textW(v) + 18));
  const NEXT = 20, GAP = 30, top = 12, ch = 34;
  const xs = ws.map((_, i) => 10 + ws.slice(0, i).reduce((a, b) => a + b + NEXT + GAP, 0));
  const x = 10 + ws.reduce((a, b) => a + b + NEXT + GAP, 0);
  return { ws, NEXT, GAP, top, ch, xs, x };
}
/** The key of a name under a chain cell (a name of a method below the running one — `top: false` — is another name). */
export const chainLabelKey = (l: Label) => l.name + (l.top === false ? "~" : "");
/** CE4b: where cell `i` of a chain is drawn (the left of its box), and the chain's end («null», «→ x», «↺ x»). */
export const chainCellAt = (l: ReturnType<typeof chainLayout>, i: number) => ({ x: l.xs[i], y: l.top });
export const chainEndAt = (l: ReturnType<typeof chainLayout>) => ({ x: l.x, y: l.top + l.ch / 2 + 5 });
/** Where the k-th name under cell `i` is drawn (its pointer arrow, for the first name, sits just above it). */
export const chainLabelAt = (l: ReturnType<typeof chainLayout>, i: number, k: number) => ({ x: l.xs[i] + l.ws[i] / 2, y: l.top + l.ch + 36 + k * 16 });

/** CE4b: a binary tree — in-order columns (`x`), one row per level (`depth`); `levels` leaves room for the level names. */
export type TreePlace = { x: number; depth: number };
export function treeLayout(values: string[], places: TreePlace[], levels?: boolean) {
  const widest = Math.max(22, ...values.map(v => textW(v) + 14));
  const R = Math.max(19, widest / 2), DX = Math.max(46, R * 2 + 10), DY = 62, left = (levels ? 74 : 16) + R, top = 26 + R;
  const cols = Math.max(1, ...places.map(c => c.x + 1)), rows = Math.max(1, ...places.map(c => c.depth + 1));
  const w = left + (cols - 1) * DX + R + 18, h = top + (rows - 1) * DY + R + 28;
  const at = (c: TreePlace) => ({ cx: left + c.x * DX, cy: top + c.depth * DY });
  return { R, DX, DY, left, top, cols, rows, w, h, at };
}
