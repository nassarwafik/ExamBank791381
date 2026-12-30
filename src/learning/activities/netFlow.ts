// NET4 (docs/enterprise-net4-simulators.md) — `simulation / net-flow / v1`: the data of «تتبّع الرزمة», one message followed through a
// small network, step by step. Course-agnostic: the network, the steps and every word come from the block's `config`; nothing here
// runs a protocol. It is a TEACHING drawing, not Cisco IOS: `scenarios` are written by the author and checked by `netFlowProblems`
// (the author's test), which holds what a machine can hold: every hop follows a link, addresses change only where they may.

export const NET_FLOW_KINDS = ["pc", "laptop", "phone", "server", "switch", "hub", "router", "ap", "cloud"] as const;
export type NetFlowKind = (typeof NET_FLOW_KINDS)[number];
/** x is 0–360 and y 0–`height`: the centre of the device in the drawing's own units (360 wide, so its words stay readable on a phone). */
export interface NetFlowNode { id: string; kind: NetFlowKind; label: string; sub?: string[]; x: number; y: number }
export interface NetFlowLink { a: string; b: string; aPort?: string; bPort?: string; label?: string; kind?: "trunk" | "wifi" | "down" }
export interface NetFlowZone { label: string; x: number; y: number; w: number; h: number }
/** One field of the message: its name, its value and whether THIS step changed it (said in a word, not by colour alone). */
export interface NetFlowField { name: string; value: string; changed?: true }
export interface NetFlowAsk { question: string; options: string[]; answer: number; why: string }
export interface NetFlowTable { title: string; headers: string[]; rows: string[][]; /** the row that matters now */ mark?: number }
export interface NetFlowStep {
  /** where the message is before the step, and where it goes (several: a broadcast or a flood; none: a decision inside `at`) */
  at: string; to?: string[];
  message?: string; fields?: NetFlowField[];
  /** what happens, and why */
  note: string;
  table?: NetFlowTable;
  /** asked before the step is shown, when the learner chose «توقّع» */
  ask?: NetFlowAsk;
  end?: "delivered" | "dropped";
}
/** A scenario that ends in a fault carries its repair: what is seen, why, the commands that mend it and how to check. */
export interface NetFlowRepair { symptom: string; cause: string; commands: string[]; check: string }
export interface NetFlowScenario { id: string; label: string; steps: NetFlowStep[]; repair?: NetFlowRepair }
export interface NetFlowConfig {
  height: number; nodes: NetFlowNode[]; links: NetFlowLink[]; zones?: NetFlowZone[];
  scenarios: NetFlowScenario[]; challenge?: NetFlowAsk;
  /** one sentence on what the drawing leaves out */ limits?: string;
}

const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const texts = (v: unknown): v is string[] => Array.isArray(v) && v.every(x => typeof x === "string");
const badAsk = (v: unknown) => !obj(v) || typeof v.question !== "string" || !texts(v.options) || v.options.length < 2 || typeof v.why !== "string"
  || !Number.isInteger(v.answer) || (v.answer as number) < 0 || (v.answer as number) >= v.options.length;

/** The config as data, or null when a part the player needs is missing (the player then says so instead of drawing half a network). */
export function readNetFlow(config: unknown): NetFlowConfig | null {
  if (!obj(config) || typeof config.height !== "number" || !Array.isArray(config.nodes) || !Array.isArray(config.links) || !Array.isArray(config.scenarios) || !config.scenarios.length) return null;
  const ids = new Set<unknown>();
  for (const n of config.nodes) {
    if (!obj(n) || typeof n.id !== "string" || typeof n.label !== "string" || typeof n.x !== "number" || typeof n.y !== "number" || !(NET_FLOW_KINDS as readonly unknown[]).includes(n.kind) || (n.sub !== undefined && !texts(n.sub))) return null;
    ids.add(n.id);
  }
  for (const l of config.links) if (!obj(l) || !ids.has(l.a) || !ids.has(l.b)) return null;
  for (const s of config.scenarios) {
    if (!obj(s) || typeof s.id !== "string" || typeof s.label !== "string" || !Array.isArray(s.steps) || !s.steps.length) return null;
    for (const t of s.steps) {
      if (!obj(t) || !ids.has(t.at) || typeof t.note !== "string" || (t.to !== undefined && (!texts(t.to) || !t.to.every(x => ids.has(x)))) || (t.ask !== undefined && badAsk(t.ask))) return null;
      if (t.fields !== undefined && !(Array.isArray(t.fields) && t.fields.every(f => obj(f) && typeof f.name === "string" && typeof f.value === "string"))) return null;
      if (t.table !== undefined && !(obj(t.table) && typeof t.table.title === "string" && texts(t.table.headers) && Array.isArray(t.table.rows) && t.table.rows.every(texts))) return null;
    }
    if (s.repair !== undefined && !(obj(s.repair) && texts(s.repair.commands) && [s.repair.symptom, s.repair.cause, s.repair.check].every(x => typeof x === "string"))) return null;
  }
  if (config.challenge !== undefined && badAsk(config.challenge)) return null;
  return config as unknown as NetFlowConfig;
}

export const linkBetween = (cfg: NetFlowConfig, a: string, b: string): NetFlowLink | undefined =>
  cfg.links.find(l => (l.a === a && l.b === b) || (l.a === b && l.b === a));

/** The message as it is at step `i`: a step that writes no fields keeps the last ones, no longer «changed». */
export function messageAt(steps: readonly NetFlowStep[], i: number): { message?: string; fields: NetFlowField[] } {
  for (let k = i; k >= 0; k--) if (steps[k].fields) return { message: steps[k].message, fields: k === i ? steps[k].fields! : steps[k].fields!.map(({ name, value }) => ({ name, value })) };
  return { message: steps[i]?.message, fields: [] };
}

const fieldOf = (s: NetFlowStep, name: string) => s.fields?.find(f => f.name === name)?.value;
/** The names of the fields whose rules are checked. A step may use others. */
export const FIELD = { srcMac: "Source MAC", dstMac: "Destination MAC", srcIp: "Source IP", dstIp: "Destination IP", ttl: "TTL" } as const;

/** What is wrong with a written flow (the author's check; the player never runs it). Empty = nothing a machine can see. */
export function netFlowProblems(cfg: NetFlowConfig): string[] {
  const out: string[] = [];
  const kind = new Map(cfg.nodes.map(n => [n.id, n.kind]));
  const seen = new Set<string>();
  for (const n of cfg.nodes) {
    if (seen.has(n.id)) out.push("device twice: " + n.id);
    seen.add(n.id);
    if (n.x < 34 || n.x > 326 || n.y < 20 || n.y > cfg.height - 20) out.push("device outside the drawing: " + n.id);
  }
  for (const s of cfg.scenarios) {
    const where = (i: number) => `${s.id} step ${i + 1}`;
    s.steps.forEach((t, i) => {
      for (const to of t.to ?? []) {
        const l = linkBetween(cfg, t.at, to);
        if (!l) out.push(`${where(i)}: no link ${t.at} – ${to}`);
        else if (l.kind === "down") out.push(`${where(i)}: crosses a cut link ${t.at} – ${to}`);
      }
      if (t.table && t.table.rows.some(r => r.length !== t.table!.headers.length)) out.push(`${where(i)}: a table row of another width`);
      if (t.table?.mark !== undefined && !t.table.rows[t.table.mark]) out.push(`${where(i)}: marks a row that is not there`);
      if (t.end && i !== s.steps.length - 1) out.push(`${where(i)}: ends before the last step`);
      const prev = s.steps.slice(0, i).reverse().find(p => p.fields);
      if (t.fields && prev && prev.message === t.message) {
        for (const f of t.fields) {
          const was = fieldOf(prev, f.name);
          if ((was !== undefined && was !== f.value) !== !!f.changed) out.push(`${where(i)}: «${f.name}» ${f.changed ? "is marked changed but is not" : "changed without being marked"}`);
          const rewrites = kind.get(t.at) === "router";
          if (f.changed && !rewrites && Object.values(FIELD).includes(f.name as never)) out.push(`${where(i)}: only a router changes «${f.name}», not ${t.at}`);
        }
        const ttl = Number(fieldOf(t, FIELD.ttl)), old = Number(fieldOf(prev, FIELD.ttl));
        if (fieldOf(t, FIELD.ttl) !== undefined && fieldOf(prev, FIELD.ttl) !== undefined && ttl !== old && ttl !== old - 1) out.push(`${where(i)}: TTL ${old} to ${ttl}`);
      }
    });
    if (!s.steps[s.steps.length - 1].end) out.push(s.id + ": the last step says neither delivered nor dropped");
  }
  return out;
}
