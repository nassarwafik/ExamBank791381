// NET4 — every «تتبّع الرزمة» of book 791381: the network holds, every hop follows a cable, addresses change only where they may, each
// flow has a case that arrives and a fault that is repaired, and the words fit the drawing.
import { describe, expect, it } from "vitest";
import { netFlowProblems, readNetFlow, type NetFlowConfig, type NetFlowNode } from "../../activities/netFlow";
import { NET4_A } from "./extra/net4a";
import { NET4_B } from "./extra/net4b";
import { NET7 } from "./extra/net7";
import { enrich } from "./extra/enrich";
import m09 from "./modules/m09";

const blocks = [...NET4_A, ...NET4_B].flatMap(x => x.blocks.map(b => ({ page: x.page, b }))) as { page: string; b: { id: string; simulationType: string; config: unknown; fallback: { text: string } } }[];
const flows = blocks.filter(x => x.b.simulationType === "net-flow");
/** «الشبكة المطلوبة» of m29 and m30: the fault ends with where to look, so it carries no repair commands and no challenge. */
const targets = NET7.flatMap(x => x.blocks).filter(b => b.type === "simulation") as unknown as { id: string; config: unknown }[];

// The boxes of every word in the drawing, computed as NetFlowActivity's Drawing places them (its constants are pinned below).
type Word = { text: string; x1: number; x2: number; y1: number; y2: number; link?: number };
const HALF = { w: 32, h: 15 };
const word = (text: string, x: number, y: number, size: number, em: number, link?: number): Word => ({ text, x1: x - (text.length * size * em) / 2, x2: x + (text.length * size * em) / 2, y1: y - size * 0.75, y2: y + size * 0.2, link });
function wordsOf(cfg: NetFlowConfig): Word[] {
  const at = new Map(cfg.nodes.map(n => [n.id, n])), out: Word[] = [];
  for (const z of cfg.zones ?? []) out.push(word(z.label, z.x + z.w / 2, z.y + 13, 11, 0.6));
  for (const n of cfg.nodes) {
    out.push({ text: n.label, x1: n.x - HALF.w, x2: n.x + HALF.w, y1: n.y - HALF.h, y2: n.y + HALF.h });
    n.sub?.forEach((s, i) => out.push(word(s, n.x, n.y + HALF.h + 12 + i * 12, 10.5, 0.6)));
  }
  cfg.links.forEach((l, i) => {
    const a = at.get(l.a)!, b = at.get(l.b)!, d = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / d, uy = (b.y - a.y) / d, steep = Math.abs(uy) > 0.7;
    const edge = Math.min(Math.abs(ux) > 0.001 ? HALF.w / Math.abs(ux) : 1e9, Math.abs(uy) > 0.001 ? HALF.h / Math.abs(uy) : 1e9);
    const port = (n: NetFlowNode, dir: 1 | -1, t: string) => out.push(word(t, n.x + dir * ux * (edge + Math.max(17, t.length * 3 + 4)) + (steep ? 18 : 0), n.y + dir * uy * (edge + 9) + (steep ? 4 : -5), 10, 0.6, i));
    if (l.aPort) port(a, 1, l.aPort);
    if (l.bPort) port(b, -1, l.bPort);
    if (l.label) out.push(word(l.label, (a.x + b.x) / 2 - (steep ? 26 : 0), (a.y + b.y) / 2 + (steep ? 4 : 14), 10, 0.6, i));
  });
  return out;
}
/** Words on words, words outside the drawing, and cables through words (a cable may touch its own port's name). */
function crowded(cfg: NetFlowConfig): string[] {
  const w = wordsOf(cfg), out: string[] = [], at = new Map(cfg.nodes.map(n => [n.id, n]));
  w.forEach((p, i) => {
    if (p.x1 < 0 || p.x2 > 360 || p.y1 < 0 || p.y2 > cfg.height) out.push(p.text + " outside");
    for (const q of w.slice(i + 1)) if (Math.min(p.x2, q.x2) - Math.max(p.x1, q.x1) > 1 && Math.min(p.y2, q.y2) - Math.max(p.y1, q.y1) > 1) out.push(p.text + " on " + q.text);
  });
  cfg.links.forEach((l, i) => {
    const a = at.get(l.a)!, b = at.get(l.b)!;
    for (const p of w) {
      if (p.link === i || p.text === a.label || p.text === b.label) continue;
      for (let k = 0; k <= 400; k++) {
        const x = a.x + ((b.x - a.x) * k) / 400, y = a.y + ((b.y - a.y) * k) / 400;
        if (x > p.x1 && x < p.x2 && y > p.y1 && y < p.y2) { out.push(`cable ${l.a}–${l.b} through ${p.text}`); break; }
      }
    }
  });
  return out;
}

describe("NET4 — the flows of book 791381", () => {
  it("are 18 flows and 2 subnet labs with ids of their own page", () => {
    expect([flows.length, blocks.length]).toEqual([18, 20]);
    for (const { page, b } of blocks) expect("791381-" + b.id).toMatch(new RegExp("^" + page + "-k\\d\\d$"));
  });
  it.each(flows.map(f => [f.b.id, f.b.config] as const))("%s has nothing wrong a machine can see", (id, config) => {
    const cfg = readNetFlow(config)!;
    expect(cfg).not.toBeNull();
    expect(netFlowProblems(cfg)).toEqual([]);
    expect(cfg.scenarios.some(s => s.steps[s.steps.length - 1].end === "delivered")).toBe(true);
    // the TCP hand-shake compares TCP with UDP: a lost segment is the lesson itself, not a fault to mend by commands
    expect(cfg.scenarios.some(s => s.repair)).toBe(id !== "m13-l03-p02-k01");
    for (const s of cfg.scenarios) if (s.repair) expect([s.id, s.steps[s.steps.length - 1].end]).toEqual([s.id, "dropped"]);
    expect(cfg.scenarios.some(s => s.steps.some(t => t.ask))).toBe(true);
    expect(cfg.challenge).toBeDefined();
    expect(cfg.limits).toBeTruthy();
  });
  it("does not always put the right answer in the same place", () => {
    const at = flows.flatMap(f => readNetFlow(f.b.config)!.scenarios.flatMap(s => s.steps.flatMap(t => (t.ask ? [t.ask.answer] : []))));
    expect(at.filter(x => x === 0).length).toBeGreaterThan(at.length * 0.2);
    expect(at.filter(x => x === 0).length).toBeLessThan(at.length * 0.6);
  });
  it.each(targets.map(f => [f.id, f.config] as const))("%s, a target network, has nothing wrong a machine can see and no word on another", (_id, config) => {
    const cfg = readNetFlow(config)!;
    expect(cfg).not.toBeNull();
    expect(netFlowProblems(cfg)).toEqual([]);
    expect(crowded(cfg)).toEqual([]);
    expect(cfg.scenarios[0].steps.at(-1)!.end).toBe("delivered");
    const bad = cfg.scenarios.at(-1)!;
    expect([bad.id, bad.label.startsWith("خلل: "), bad.repair]).toEqual(["bad", true, undefined]);
    expect(bad.steps.some(t => t.ask)).toBe(true);
    for (const s of cfg.scenarios) expect([s.id, s.steps.length >= 3 && s.steps.length <= 6]).toEqual([s.id, true]);
    expect(cfg.limits).toBeTruthy();
  });
  it("the target networks do not always put the right answer in the same place", () => {
    expect(targets).toHaveLength(15);
    const at = targets.flatMap(f => readNetFlow(f.config)!.scenarios.flatMap(s => s.steps.flatMap(t => (t.ask ? [t.ask.answer] : []))));
    for (const i of [0, 1]) expect(at.filter(x => x === i).length).toBeGreaterThan(at.length * 0.2);
    for (const i of [0, 1, 2]) expect(at.filter(x => x === i).length).toBeLessThan(at.length * 0.65);
  });
  it("the geometry above is the drawing's own", async () => {
    const src = (await import("../../activities/NetFlowActivity.tsx?raw")).default as string;
    for (const line of ["const HALF = { w: 32, h: 15 };", "dir * ux * (edge + Math.max(17, name.length * 3 + 4)) + (Math.abs(uy) > 0.7 ? 18 : 0)", "dir * uy * (edge + 9) + (Math.abs(uy) > 0.7 ? 4 : -5)", "y={n.y + HALF.h + 12 + i * 12}", "y={z.y + 13}", "(a.x + b.x) / 2 - (Math.abs(uy) > 0.7 ? 26 : 0)", "(a.y + b.y) / 2 + (Math.abs(uy) > 0.7 ? 4 : 14)"]) expect(src).toContain(line);
  });
  it("throws on a page or a block that is not there", () => {
    expect(() => enrich(m09, [{ page: "791381-m09-l09-p99", blocks: [] }])).toThrow(/no page/);
    expect(() => enrich(m09, [{ page: "791381-m09-l01-p04", after: "nope", blocks: [] }])).toThrow(/no block/);
  });
});
