import { extrasOf, sceneOf, type DsFrame, type DsStep, type DsTrace, type DsVal } from "./ds";
import { chainLabelAt, chainLabelKey, chainLayout, queueItemAt, queueLayout, rowArrowAt, rowArrowKey, rowLayout, rowNameAt, stackItemAt, stackLayout, type RowMark } from "./dsLayout";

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
// Nothing is guessed: a part is followed only when it is surely the same part (the same object id; the same names on an arrow; a
// stack / queue item only when its value is the one it was); a name drawn twice in one step is ambiguous and does not move; a
// change of the number of chains (each chain is its own drawing) moves no name; more than TWEEN_MAX parts → nothing moves.

export type Tween = { k: string; dx: number; dy: number };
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

/** The names under the cells of every chain a step draws. */
function chainPlaces(step: DsStep, cfg: DsTrace): { count: number; names: Places } {
  const { scene } = stepScene(step, cfg);
  const names: Places = new Map();
  scene.chains.forEach((c, ci) => {
    const l = chainLayout(c.nodes.map(n => n.v));
    c.nodes.forEach((n, i) => n.labels.forEach((lab, k) => put(names, tweenTag.chain(ci) + ":l:" + chainLabelKey(lab), chainLabelAt(l, i, k))));
  });
  return { count: scene.chains.length, names };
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

  // M7 — names under chain cells (only while the chains are the same drawings)
  const ca = chainPlaces(a, cfg), cb = chainPlaces(b, cfg);
  if (ca.count === cb.count) {
    for (const [k, to] of cb.names) {
      const from = ca.names.get(k);
      if (to && from) push(moved(from, to, k));
    }
  }

  return out.length > TWEEN_MAX ? [] : out;
}
