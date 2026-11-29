import { extrasOf, sceneOf, type DsFrame, type DsObj, type DsStep, type DsTrace, type DsVal } from "./ds";
import { chainCellAt, chainEndAt, chainLabelAt, chainLabelKey, chainLayout, queueItemAt, queueLayout, rowArrowAt, rowArrowKey, rowLayout, rowNameAt, rowValueAt, stackItemAt, stackLayout, treeLayout, type RowMark } from "./dsLayout";

// CE4a (docs/enterprise-csharp-editor-review-ce.md §4) — «FLIP by data»: WHERE a part of a drawing was one step before, for the
// player's motion. Pure: no React, no DOM, no timers. The drawings' own layout functions (DsDraw.tsx) give each part's place in BOTH
// steps; a part whose place changed slides from the old one to the new one (useStepTweens.ts). The drawing itself is always drawn in
// its NEW state — a tween is only an offset that runs back to zero, so it can never change what the step shows.
// What moves (the rest of the catalogue is CE4b / CE4c):
//   • M2  — an index arrow (i, j, mid …) over an array or a string goes to its new cell; a name that leaves an arrow for another
//           goes alone;
//   • M4  — a queue's head leaves: the items behind it slide to the head (the leaving head is the existing animation); a stack's
//           push / pop: the items under the top slide down / up. Both ways: a step back over a leaving head slides them back;
//   • M7  — a name under a chain cell (p = p.GetNext()) goes to its new cell.
// CE4b (§9) adds:
//   • M1  — two cells of an array that exchanged their values (a sorting swap): each value goes to the other cell, one over the
//           top and one under, so they cross;
//   • M5  — the cells of a chain that stayed slide to their new place (a cell put in the middle pushes the rest on; a cell taken
//           out lets them close up), the chain's end with them; a name under a cell moves only by what its own cell did not;
//   • M6  — a cell whose Next now refers to another cell: its arrow is drawn out again;
//   • M9  — a new cell of a binary tree comes out of its parent, its edge with it;
//   • M12 — a method called: its frame comes in on top of the call stack (a method that returns leaves as a fading frame,
//           drawn by DsTraceView from frameLeft below).
// CE4c (§10) adds:
//   • M3  — a value copied from one cell of an array to another (a[j + 1] = a[j], insertion sort): it travels from its cell — only
//           when the line that ran says so (an assignment from the same array) and exactly one cell held that value;
//   • M8  — a cell taken out of a chain falls away (a fading copy drawn by ChainDrawing from chainGone below);
//   • M10 — the cells of a tree that moved to another column or level slide there; an edge whose ends moved fades in again;
//   • M13 — the variable that took the value a method returned drops into place from the frame that returned it;
//   • M14 — any other variable whose value changed, or that just appeared: its value rises into its box.
// And every move has its sentence (motionSentences): what moved, in words — read by a screen reader, shown by the player, and
// there even when nothing slides (reduced motion, the motion switched off).
// Nothing is guessed: a part is followed only when it is surely the same part (the same object id; the same names on an arrow; a
// stack / queue item only when its value is the one it was); a name drawn twice in one step is ambiguous and does not move; a
// change of the number of chains (each chain is its own drawing) moves no name; more than TWEEN_MAX parts → nothing moves.

/** One part's motion: `move` (the default) slides it from (dx, dy) to its place — over an `arc` when given (its middle `arc` px
 *  higher; a negative arc passes under); `grow` draws an arrow out from its start; `enter` brings a new part in from (dx, dy), small and
 *  transparent; `fade` brings a new line in. Every kind ends at the part's own place, whole and opaque: the still drawing. */
export type TweenKind = "move" | "grow" | "enter" | "fade" | "rise";
export type Tween = { k: string; dx: number; dy: number; kind?: Exclude<TweenKind, "move">; arc?: number };
export const TWEEN_MAX = 60;
const EPS = 0.5;

/** The scene a step draws (the static fields name structures too — V11), exactly as DsTraceView builds it. */
export function stepScene(step: DsStep, cfg: DsTrace) {
  const frames: DsFrame[] = step.statics?.length
    ? [{ name: "static", vars: step.statics.flatMap(t => t.vars.map(([n, v]): [string, DsVal] => [t.name + "." + n, v])) }, ...step.frames] : step.frames;
  return { scene: sceneOf(frames, step.objs, cfg.pointers), extra: extrasOf(step, cfg.pointers, cfg.digits) };
}

/** The keys of the drawings' parts (written by DsTraceView as each drawing's `tag`, then by the drawing on its parts). */
export const tweenTag = {
  stack: (id: number) => "s" + id,
  queue: (id: number) => "q" + id,
  row: (id: number) => "r" + id,
  text: (name: string) => "t" + name,
  chain: (index: number) => "c" + index,
  tree: (index: number) => "b" + index,
  /** a frame of the call stack (V2: frames[0] is the method the run started in) */
  frame: (index: number) => "f" + index,
  /** CE4c: the value box of a variable of frame `index` */
  value: (index: number, name: string) => "f" + index + ":x:" + name,
};

type Places = Map<string, { x: number; y: number } | null>;   // null: the key appears twice — ambiguous
const put = (m: Places, k: string, p: { x: number; y: number }) => m.set(k, m.has(k) ? null : p);

/** The index arrows and their names of every array / List / set and string a step draws. */
function markPlaces(step: DsStep, cfg: DsTrace): { arrows: Places; names: Places; arrowNames: Map<string, string[]> } {
  const { scene, extra } = stepScene(step, cfg);
  const arrows: Places = new Map(), names: Places = new Map(), arrowNames = new Map<string, string[]>();
  const add = (tag: string, kind: "array" | "set" | "string", items: string[], marks: RowMark[]) => {
    const l = rowLayout(kind, items, marks);
    for (const [at, list] of l.byCell) {
      const k = tag + ":a:" + rowArrowKey(list);
      put(arrows, k, rowArrowAt(l, at));
      arrowNames.set(k, list.map(m => tag + ":n:" + m.name));
      list.forEach((m, j) => put(names, tag + ":n:" + m.name, rowNameAt(l, at, j)));
    }
  };
  for (const r of scene.rows) add(tweenTag.row(r.id), r.k, r.items, r.marks);
  for (const t of extra.texts) add(tweenTag.text(t.name), "string", t.chars, t.marks);
  return { arrows, names, arrowNames };
}

/** The cells, their names (with the cell each is under) and the end of every chain a step draws. */
function chainPlaces(step: DsStep, cfg: DsTrace) {
  const { scene } = stepScene(step, cfg);
  const names: Places = new Map(), cells: Places = new Map(), ends: Places = new Map(), under = new Map<string, string>();
  scene.chains.forEach((c, ci) => {
    const tag = tweenTag.chain(ci), l = chainLayout(c.nodes.map(n => n.v));
    put(ends, tag + ":end:" + c.end, chainEndAt(l));
    c.nodes.forEach((n, i) => {
      put(cells, tag + ":n" + n.id, chainCellAt(l, i));
      n.labels.forEach((lab, k) => { const key = tag + ":l:" + chainLabelKey(lab); put(names, key, chainLabelAt(l, i, k)); under.set(key, tag + ":n" + n.id); });
    });
  });
  return { count: scene.chains.length, names, cells, ends, under };
}

/** The item now at i was at i + shift: ONE item removed at the head (a pop, a queue's leaving head) → +1; ONE added at the head (a
 *  push, or a step back over a leaving head) → -1; anything else (an item put at a queue's tail, a rebuilt structure) → 0. */
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
const headShift = (a: string[], b: string[]) => (b.length === a.length - 1 && same(b, a.slice(1)) ? 1 : b.length === a.length + 1 && same(b.slice(1), a) ? -1 : 0);

const moved = (from: { x: number; y: number }, to: { x: number; y: number }, k: string): Tween | null => {
  const dx = from.x - to.x, dy = from.y - to.y;
  return Math.abs(dx) > EPS || Math.abs(dy) > EPS ? { k, dx, dy } : null;
};

/** The parts that move from step `a` to step `b` (any two steps of one trace; the player asks only for one move of its walk). */
export function tweensOf(a: DsStep, b: DsStep, cfg: DsTrace): Tween[] {
  const out: Tween[] = [];
  const push = (t: Tween | null) => { if (t) out.push(t); };

  // M2 — index arrows; an arrow that keeps its names moves whole, otherwise each of its names goes alone
  const ma = markPlaces(a, cfg), mb = markPlaces(b, cfg);
  const carried = new Set<string>();
  for (const [k, to] of mb.arrows) {
    const from = ma.arrows.get(k);
    if (!to || from === undefined) continue;
    for (const n of mb.arrowNames.get(k) ?? []) carried.add(n);
    if (from) push(moved(from, to, k));
  }
  for (const [k, to] of mb.names) {
    const from = ma.names.get(k);
    if (!to || !from || carried.has(k)) continue;
    push(moved(from, to, k));
  }

  // M4 — a stack / queue whose head entered or left: the items that stayed slide (each only if it is the value it was)
  const sa = stepScene(a, cfg).scene, sb = stepScene(b, cfg).scene;
  for (const [kind, list, before] of [["stack", sb.stacks, sa.stacks], ["queue", sb.queues, sa.queues]] as const) {
    for (const box of list) {
      const was = before.find(x => x.id === box.id);
      const shift = was ? headShift(was.items, box.items) : 0;
      if (!was || !shift) continue;
      const tag = kind === "stack" ? tweenTag.stack(box.id) : tweenTag.queue(box.id);
      const la = kind === "stack" ? stackLayout(was.items) : queueLayout(was.items), lb = kind === "stack" ? stackLayout(box.items) : queueLayout(box.items);
      box.items.forEach((v, i) => {
        const j = i + shift;
        if (j < 0 || j >= was.items.length || was.items[j] !== v) return;
        const from = kind === "stack" ? stackItemAt(la as ReturnType<typeof stackLayout>, j) : queueItemAt(la as ReturnType<typeof queueLayout>, j);
        const to = kind === "stack" ? stackItemAt(lb as ReturnType<typeof stackLayout>, i) : queueItemAt(lb as ReturnType<typeof queueLayout>, i);
        push(moved(from, to, tag + ":i" + i));
      });
    }
  }

  // M1 — a sorting swap: exactly two cells of the same array exchanged their values; each value crosses to the other cell
  for (const r of sb.rows) {
    const was = sa.rows.find(x => x.id === r.id);
    if (!was) continue;
    const la = rowLayout(was.k, was.items, was.marks), lb = rowLayout(r.k, r.items, r.marks), tag = tweenTag.row(r.id);
    const cp = copyOf(was.items, r.items, r.labels.map(l => l.name), cfg.lines[b.line - 1]);   // M3
    if (cp) { const t = moved(rowValueAt(la, cp[1]), rowValueAt(lb, cp[0]), tag + ":v" + cp[0]); if (t) push({ ...t, arc: SWAP_ARC }); }
    const sw = swapOf(was.items, r.items);
    if (!sw) continue;
    const [p, q] = sw;
    const tp = moved(rowValueAt(la, q), rowValueAt(lb, p), tag + ":v" + p), tq = moved(rowValueAt(la, p), rowValueAt(lb, q), tag + ":v" + q);
    if (tp) push({ ...tp, arc: SWAP_ARC });          // the value going left passes over the top…
    if (tq) push({ ...tq, arc: -SWAP_ARC });         // …the one going right under the bottom
  }

  // M5 / M7 — chains (only while the chains are the same drawings): the cells that stayed slide, the end with them; a name moves
  // by what its own cell did not (it is drawn inside the cell it is under)
  const ca = chainPlaces(a, cfg), cb = chainPlaces(b, cfg);
  if (ca.count === cb.count) {
    const cellMoves = new Map<string, Tween>();
    for (const [k, to] of cb.cells) {
      const from = ca.cells.get(k), t = to && from ? moved(from, to, k) : null;
      if (t) { cellMoves.set(k, t); push(t); }
    }
    for (const [k, to] of cb.ends) { const from = ca.ends.get(k); if (to && from) push(moved(from, to, k.replace(/:end:.*$/, ":end"))); }
    for (const [k, to] of cb.names) {
      const from = ca.names.get(k);
      if (!to || !from) continue;
      const cell = cellMoves.get(cb.under.get(k) ?? "");
      push(moved({ x: from.x - (cell?.dx ?? 0), y: from.y - (cell?.dy ?? 0) }, to, k));
    }
  }

  // M6 — a cell whose Next changed: its arrow (in the chain it is drawn in now) is drawn out again
  const nodesA = new Map(a.objs.filter(o => o.k === "node").map(o => [o.id, o as Extract<DsObj, { k: "node" }>]));
  sb.chains.forEach((c, ci) => c.nodes.forEach(n => {
    const now = b.objs.find(o => o.id === n.id), before = nodesA.get(n.id);
    if (now?.k === "node" && before && before.next !== now.next) push({ k: tweenTag.chain(ci) + ":e" + n.id, dx: 0, dy: 0, kind: "grow" });
  }));

  // M9 — a new tree cell comes out of its parent (where the parent is drawn now), its edge fading in;
  // M10 — a cell that was drawn in the same tree moves to its new column / level; an edge whose ends moved fades in again
  const hadBin = new Set(a.objs.filter(o => o.k === "bin").map(o => o.id));
  const sameTrees = sa.trees.length === sb.trees.length;
  sb.trees.forEach((t, ti) => {
    const l = treeLayout(t.nodes.map(n => n.v), t.nodes), byId = new Map(t.nodes.map(n => [n.id, n]));
    const old = sameTrees ? sa.trees[ti] : undefined, la = old ? treeLayout(old.nodes.map(n => n.v), old.nodes) : null;
    const wasAt = new Map((old?.nodes ?? []).map(n => [n.id, n]));
    const slid = new Set<number>(), faded = new Set<number>();
    for (const n of t.nodes) {
      const before = wasAt.get(n.id);
      if (!before || !la) continue;
      const from = la.at(before), to = l.at(n), tw = moved({ x: from.cx, y: from.cy }, { x: to.cx, y: to.cy }, tweenTag.tree(ti) + ":n" + n.id);
      if (tw) { push(tw); slid.add(n.id); }
    }
    for (const n of t.nodes) {
      const parent = n.parent === null ? undefined : byId.get(n.parent);
      if (hadBin.has(n.id) || !parent || !hadBin.has(parent.id)) continue;
      const from = l.at(parent), to = l.at(n);
      push({ k: tweenTag.tree(ti) + ":n" + n.id, dx: from.cx - to.cx, dy: from.cy - to.cy, kind: "enter" });
      push({ k: tweenTag.tree(ti) + ":e" + n.id, dx: 0, dy: 0, kind: "fade" });
      faded.add(n.id);
    }
    for (const n of t.nodes) {
      if (n.parent === null || faded.has(n.id) || !(slid.has(n.id) || slid.has(n.parent))) continue;
      push({ k: tweenTag.tree(ti) + ":e" + n.id, dx: 0, dy: 0, kind: "fade" });
    }
  });

  // M12 — a method called: its frame comes in on top
  if (calledFrom(a, b)) push({ k: tweenTag.frame(b.frames.length - 1), dx: 0, dy: -FRAME_DROP, kind: "enter" });

  // M13 / M14 — the variables whose value changed in a frame that stayed: the one that took a returned value drops in from the
  // frame that returned it, any other rises into its box
  const back = frameLeft(a, b), took = back ? tookReturn(a, b, back.ret) : null;
  b.frames.forEach((f, i) => {
    if (a.frames[i]?.name !== f.name) return;
    const before = new Map(a.frames[i].vars.map(([n, v]) => [n, JSON.stringify(v)]));
    for (const [name, v] of f.vars) {
      if (before.get(name) === JSON.stringify(v)) continue;   // unchanged; a variable that just appeared (int r = …) comes in too
      const fromReturn = took === name && i === b.frames.length - 1;
      push({ k: tweenTag.value(i, name), dx: 0, dy: fromReturn ? -RETURN_DROP : VALUE_RISE, kind: "rise" });
    }
  });

  return out.length > TWEEN_MAX ? [] : out;
}

const SWAP_ARC = 22, FRAME_DROP = 14, RETURN_DROP = 26, VALUE_RISE = 8;

/** M3: the cell p that took the value of cell q of the SAME array (p ≠ q), when the line that ran writes one cell of that array from
 *  another (a[j + 1] = a[j];) and exactly one other cell held that value before; otherwise null. Returns [p, q]. */
function copyOf(a: string[], b: string[], names: string[], line: string | undefined): [number, number] | null {
  if (a.length !== b.length || !line || !names.length) return null;
  const m = /([A-Za-z_][\w.]*)\s*\[[^\]]+\]\s*=\s*([A-Za-z_][\w.]*)\s*\[[^\]]+\]\s*;/.exec(line);
  if (!m || m[1] !== m[2] || !names.includes(m[1])) return null;
  const diff: number[] = [];
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff.push(i);
  if (diff.length !== 1) return null;
  const p = diff[0], sources = a.map((v, i) => (i !== p && v === b[p] ? i : -1)).filter(i => i >= 0);
  return sources.length === 1 ? [p, sources[0]] : null;
}

/** M13: the one variable of the frame returned to whose value changed to the returned value (int r = Fact(3);); null if none or many. */
function tookReturn(a: DsStep, b: DsStep, ret: string | undefined): string | null {
  if (ret === undefined) return null;
  const i = b.frames.length - 1, before = new Map(a.frames[i]?.vars ?? []);
  const got = b.frames[i].vars.filter(([n, v]) => v.t === "v" && v.s === ret && JSON.stringify(before.get(n)) !== JSON.stringify(v)).map(([n]) => n);
  return got.length === 1 ? got[0] : null;
}

/** M8: per chain drawing of b, the cells of the same chain in a that are in NO chain of b (taken out), where they were drawn, and
 *  where that chain's end was drawn (`end`: the drawing stays wide enough while the end slides back). Only while the chains are the
 *  same drawings. */
export type GoneCell = { key: number; v: string; x: number; end: number };
export function chainGone(a: DsStep, b: DsStep, cfg: DsTrace): Map<number, GoneCell[]> {
  const out = new Map<number, GoneCell[]>();
  const sa = stepScene(a, cfg).scene, sb = stepScene(b, cfg).scene;
  if (sa.chains.length !== sb.chains.length) return out;
  const still = new Set(sb.chains.flatMap(c => c.nodes.map(n => n.id)));
  sa.chains.forEach((c, ci) => {
    const l = chainLayout(c.nodes.map(n => n.v));
    const gone = c.nodes.map((n, i) => ({ key: n.id, v: n.v, x: chainCellAt(l, i).x, end: chainEndAt(l).x })).filter(g => !still.has(g.key));
    if (gone.length) out.set(ci, gone);
  });
  return out;
}

/** M1: the two cells (p < q) of one array that exchanged their values — and nothing else changed; otherwise null. */
function swapOf(a: string[], b: string[]): [number, number] | null {
  if (a.length !== b.length) return null;
  const diff: number[] = [];
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { diff.push(i); if (diff.length > 2) return null; }
  if (diff.length !== 2) return null;
  const [p, q] = diff;
  return a[p] === b[q] && a[q] === b[p] ? [p, q] : null;
}

/** b is a: the same frames, and one method more on top (a call). */
const calledFrom = (a: DsStep, b: DsStep) => b.frames.length === a.frames.length + 1 && a.frames.every((f, i) => b.frames[i].name === f.name);

/** M12: the method that returned from a to b (b is a with its top frame gone), with the value it returned (recorded on a). */
export function frameLeft(a: DsStep, b: DsStep): { name: string; ret?: string } | null {
  if (!calledFrom(b, a)) return null;
  const top = a.frames[a.frames.length - 1];
  return { name: top.name, ...(a.ret !== undefined ? { ret: a.ret } : {}) };
}

/** What moved from a to b, in words (one sentence each): the same changes the motion shows, said — so a screen reader, and anyone
 *  who switched the motion off, gets them too. Only what is certain; the order is the drawings' order. */
export function motionSentences(a: DsStep, b: DsStep, cfg: DsTrace): string[] {
  const out: string[] = [];
  const sa = stepScene(a, cfg).scene, sb = stepScene(b, cfg).scene;
  const called = (labels: { name: string }[], what: string) => (labels.length ? what + " " + labels.map(l => l.name).join("، ") : what);

  for (const [kind, list, before] of [["stack", sb.stacks, sa.stacks], ["queue", sb.queues, sa.queues]] as const) {
    for (const box of list) {
      const was = before.find(x => x.id === box.id);
      if (!was) continue;
      const name = called(box.labels, kind === "stack" ? "الراصّة" : "الدور"), shift = headShift(was.items, box.items);
      if (kind === "stack" && shift === -1) out.push("دُفع " + box.items[0] + " إلى قمة " + name + ".");
      else if (kind === "stack" && shift === 1) out.push("رُفع " + was.items[0] + " عن قمة " + name + ".");
      else if (shift === 1) out.push("خرج " + was.items[0] + " من رأس " + name + "، فتقدّم ما بعده.");
      else if (shift === -1) out.push("عاد " + box.items[0] + " إلى رأس " + name + ".");
      else if (box.items.length === was.items.length + 1 && same(box.items.slice(0, -1), was.items)) out.push("دخل " + box.items[box.items.length - 1] + " نهاية " + name + ".");
    }
  }
  for (const r of sb.rows) {
    const was = sa.rows.find(x => x.id === r.id);
    if (!was) continue;
    const name = r.labels.length ? r.labels.map(l => l.name).join("، ") : r.type;
    const cp = copyOf(was.items, r.items, r.labels.map(l => l.name), cfg.lines[b.line - 1]);
    if (cp) out.push("نُسخت قيمة الخانة " + cp[1] + " إلى الخانة " + cp[0] + " في " + name + ": " + r.items[cp[0]] + ".");
    const sw = swapOf(was.items, r.items);
    if (sw) out.push("تبادلت الخانتان " + sw[0] + " و" + sw[1] + " في " + name + " قيمتيهما: " + was.items[sw[0]] + " ↔ " + was.items[sw[1]] + ".");
    const at = new Map(was.marks.map(m => [m.name, m.at]));
    for (const m of r.marks) if (at.has(m.name) && at.get(m.name) !== m.at) out.push(m.name + " انتقل إلى الخانة " + m.at + " في " + name + ".");
  }
  const value = (s: { objs: DsObj[] }, id: number | null) => { const o = id === null ? undefined : s.objs.find(x => x.id === id); return o && (o.k === "node" || o.k === "bin") ? o.v : "null"; };
  const nodesA = new Map(a.objs.filter(o => o.k === "node").map(o => [o.id, o as Extract<DsObj, { k: "node" }>]));
  for (const o of b.objs) {
    if (o.k !== "node") continue;
    const before = nodesA.get(o.id);
    if (!before) out.push("أُنشئت خلية جديدة قيمتها " + o.v + ".");
    else if (before.next !== o.next) out.push("تحوّل سهم Next في الخلية " + o.v + " إلى " + (o.next === null ? "null" : "الخلية " + value(b, o.next)) + ".");
  }
  const cellOf = (scene: typeof sb) => {
    const m = new Map<string, string>();
    for (const c of scene.chains) for (const n of c.nodes) for (const l of n.labels) if (l.top !== false && !l.name.startsWith("#")) m.set(l.name, String(n.id));
    return m;
  };
  for (const [, gone] of chainGone(a, b, cfg)) for (const g of gone) out.push("خرجت الخلية " + g.v + " من السلسلة.");
  const was = cellOf(sa), now = cellOf(sb);
  for (const [name, id] of now) if (was.has(name) && was.get(name) !== id) out.push(name + " انتقل إلى الخلية " + value(b, Number(id)) + ".");
  const hadBin = new Set(a.objs.filter(o => o.k === "bin").map(o => o.id));
  for (const o of b.objs) {
    if (o.k !== "bin" || hadBin.has(o.id)) continue;
    const parent = b.objs.find(p => p.k === "bin" && (p.l === o.id || p.r === o.id)) as Extract<DsObj, { k: "bin" }> | undefined;
    out.push(parent && hadBin.has(parent.id) ? "أُضيفت " + o.v + " إلى الشجرة " + (parent.l === o.id ? "ابنًا أيسر" : "ابنًا أيمن") + " لـ " + parent.v + "." : "أُنشئت خلية شجرة جديدة قيمتها " + o.v + ".");
  }
  if (calledFrom(a, b)) out.push("استُدعيت " + b.frames[b.frames.length - 1].name + ".");
  const left = frameLeft(a, b);
  const took = left ? tookReturn(a, b, left.ret) : null;
  if (left) out.push("انتهت " + left.name + (left.ret !== undefined ? " وأعادت " + left.ret : "") + (took ? "، وأخذها " + took : "") + ".");
  return out;
}
