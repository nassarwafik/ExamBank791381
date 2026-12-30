// NET4 — every «تتبّع الرزمة» of book 791381: the network holds, every hop follows a cable, addresses change only where they may, each
// flow has a case that arrives and a fault that is repaired, and the words fit the drawing.
import { describe, expect, it } from "vitest";
import { netFlowProblems, readNetFlow } from "../../activities/netFlow";
import { NET4_A } from "./extra/net4a";
import { NET4_B } from "./extra/net4b";
import { enrich } from "./extra/enrich";
import m09 from "./modules/m09";

const blocks = [...NET4_A, ...NET4_B].flatMap(x => x.blocks.map(b => ({ page: x.page, b }))) as { page: string; b: { id: string; simulationType: string; config: unknown; fallback: { text: string } } }[];
const flows = blocks.filter(x => x.b.simulationType === "net-flow");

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
  it("throws on a page or a block that is not there", () => {
    expect(() => enrich(m09, [{ page: "791381-m09-l09-p99", blocks: [] }])).toThrow(/no page/);
    expect(() => enrich(m09, [{ page: "791381-m09-l01-p04", after: "nope", blocks: [] }])).toThrow(/no block/);
  });
});
