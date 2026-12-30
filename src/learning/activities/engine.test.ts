// Phase 3A — activity ENGINE: registry resolution + the no-op event sink. Pure logic, no DOM.
import { describe, it, expect } from "vitest";
import {
  createActivityRegistry, productionActivityRegistry, noopActivityEventSink, ActivityRegistryError,
  type LearningActivityEvent, type ActivityComponent,
} from "./engine";
import type { SimulationBlock } from "../content/types";
import { simBlock, animBlock, unsupportedVersionBlock, unregisteredBlock } from "./activityFixtures";

const nullComponent: ActivityComponent = () => null;
const noop = async () => ({ default: nullComponent });

describe("production activity registry is an EXACT allowlist (3B, 3E, Units 4–6, Units 7–8, Batch 3, Batch 4, Batch 5 and Batch 8 renderers, 899371 P6, 899371 P11, AUTO-A1, AUTO-A3, AUTO-A10, DS-A1, DS-A3, HW-A1)", () => {
  it("registers ONLY the twenty-seven allowlisted renderers: network-scope, ipv4-octets, cidr-network-host, gateway-flow, hub-switch-router-flow, network-topologies, cable-comparison, mac-address-anatomy, message-delivery, broadcast-address, osi-layers, network-domains, tcp-handshake, cli-terminal, ipv6-compress, network-lab, csharp-trace, csharp-scene, automaton-trace, automaton-design, machine-design, ds-trace, ds-lab, ds-growth, ds-figure, ds-solution, hw-part-3d (all v1)", () => {
    expect(productionActivityRegistry.list()).toEqual([
      { kind: "interactive-diagram", key: "network-scope", versions: [1] },
      { kind: "interactive-diagram", key: "ipv4-octets", versions: [1] },
      { kind: "interactive-diagram", key: "cidr-network-host", versions: [1] },
      { kind: "animation", key: "gateway-flow", versions: [1] },
      { kind: "simulation", key: "hub-switch-router-flow", versions: [1] },
      { kind: "interactive-diagram", key: "network-topologies", versions: [1] },
      { kind: "interactive-diagram", key: "cable-comparison", versions: [1] },
      { kind: "interactive-diagram", key: "mac-address-anatomy", versions: [1] },
      { kind: "simulation", key: "message-delivery", versions: [1] },
      { kind: "interactive-diagram", key: "broadcast-address", versions: [1] },
      { kind: "interactive-diagram", key: "osi-layers", versions: [1] },
      { kind: "interactive-diagram", key: "network-domains", versions: [1] },
      { kind: "interactive-diagram", key: "tcp-handshake", versions: [1] },
      { kind: "simulation", key: "cli-terminal", versions: [1] },
      { kind: "simulation", key: "ipv6-compress", versions: [1] },
      { kind: "simulation", key: "network-lab", versions: [1] },        // 791381s Phase 8B-2 — the server-judged network lab
      { kind: "simulation", key: "csharp-trace", versions: [1] },       // 899371 P6 — the C# tracer (recorded steps, data only)
      { kind: "animation", key: "csharp-scene", versions: [1] },        // 899371 P11 — the animated scene engine (scenes are data)
      { kind: "simulation", key: "automaton-trace", versions: [1] },    // AUTO-A1 — the automaton tracer (DFA / NFA / PDA / TM, data only)
      { kind: "simulation", key: "automaton-design", versions: [1] },   // AUTO-A3 — «صمّم الآلة» (the server judges the machine)
      { kind: "simulation", key: "machine-design", versions: [1] },     // AUTO-A10 — «صمّم الآلة» for a push-down automaton / Turing machine (the server judges it on every word up to a length)
      { kind: "simulation", key: "automaton-lab-start", versions: [1] }, // AUTO-B2 — «ابنِها في مختبر الآلات» (opens the book's lab on the task's empty machine; nothing judged)
      { kind: "simulation", key: "automaton-build", versions: [1] },     // EDU-05 — «نبني الآلة معًا» (a DFA built step by step; nothing marked)
      { kind: "interactive-diagram", key: "machine-figure", versions: [1] }, // EDU-12 — an exam's machine drawing as data (never run)
      { kind: "simulation", key: "network-build", versions: [1] },      // «ابنِ الشبكة» — the learner builds the network; the server judges it goal by goal
      { kind: "simulation", key: "ds-trace", versions: [1] },           // DS-A1 — a program on a data structure, step by step (recorded steps, data only)
      { kind: "simulation", key: "ds-lab", versions: [1] },             // DS-A1 — the data-structure lab (stack / queue / chain / binary tree)
      { kind: "simulation", key: "ds-growth", versions: [1] },          // DS2 — the operations programs performed for growing n (data only)
      { kind: "interactive-diagram", key: "ds-figure", versions: [1] }, // DS-A1 — a drawing of the structures written as data
      { kind: "guided", key: "ds-solution", versions: [1] },            // DS-A3 — the «الحل» button and its solution window
      { kind: "guided", key: "write-reasoning", versions: [1] },        // EDU-10 — «اكتب تعليلك أولًا» (the learner writes before the solution; nothing judged, stored or sent)
      { kind: "guided", key: "staged-help", versions: [1] }, // EDU-11 — help before the answer, one stage at a time (nothing kept or sent)
      { kind: "guided", key: "flashcards", versions: [1] },  // SNET4 — recall cards: a self-check (nothing judged, kept or sent)
      { kind: "interactive-diagram", key: "hw-part-3d", versions: [1] }, // HW-A1 — a computer part as a 3D model to explore (791283)
      { kind: "simulation", key: "sql-editor", versions: [1] },         // WL — the SQL editor on the training database (883589W)
      { kind: "simulation", key: "xml-editor", versions: [1] },         // WL — the XML editor: well-formedness, tree, table
      { kind: "simulation", key: "web-editor", versions: [1] },         // WL — the HTML + CSS editor with a sandboxed preview
      { kind: "simulation", key: "regex-tester", versions: [1] },       // WL-V — «محاكي Regex»
      { kind: "simulation", key: "net-flow", versions: [1] },           // NET4 — «تتبّع الرزمة»
      { kind: "simulation", key: "subnet-lab", versions: [1] },         // NET4 — «مختبر الشبكات الفرعية»
    ]);
    expect(productionActivityRegistry.size).toBe(40);   // + flashcards/v1 (SNET4); + net-flow/v1 and subnet-lab/v1 (NET4), + ds-growth/v1 (DS2);   // + staged-help/v1 (EDU-11), + machine-figure/v1 (EDU-12), + automaton-build/v1 (EDU-05), + write-reasoning/v1 (EDU-10), 32 since «ابنِها في مختبر الآلات» (AUTO-B2)
    expect(productionActivityRegistry.has("interactive-diagram", "network-scope")).toBe(true);
    expect(productionActivityRegistry.has("interactive-diagram", "ipv4-octets")).toBe(true);
  });
  it("registers exactly TWENTY-ONE simulations (hub-switch-router-flow, message-delivery, cli-terminal, ipv6-compress, network-lab, csharp-trace, automaton-trace, automaton-design, machine-design, automaton-lab-start, automaton-build, network-build, ds-trace, ds-lab, ds-growth, sql-editor, xml-editor, web-editor, regex-tester, net-flow, subnet-lab) and TWO animations (gateway-flow, csharp-scene); no VLAN renderer", () => {
    expect(productionActivityRegistry.list().filter(e => e.kind === "simulation").map(e => e.key)).toEqual(["hub-switch-router-flow", "message-delivery", "cli-terminal", "ipv6-compress", "network-lab", "csharp-trace", "automaton-trace", "automaton-design", "machine-design", "automaton-lab-start", "automaton-build", "network-build", "ds-trace", "ds-lab", "ds-growth", "sql-editor", "xml-editor", "web-editor", "regex-tester", "net-flow", "subnet-lab"]);
    expect(productionActivityRegistry.list().filter(e => e.kind === "animation").map(e => e.key)).toEqual(["gateway-flow", "csharp-scene"]);
    expect(productionActivityRegistry.resolve(simBlock)).toBeUndefined();   // the synthetic "vlan" simulation has no renderer
    expect(productionActivityRegistry.has("simulation", "vlan")).toBe(false);
    expect(productionActivityRegistry.has("simulation", "cli-terminal")).toBe(true);
  });
});

describe("Phase 3A — createActivityRegistry resolution", () => {
  const reg = createActivityRegistry([
    { kind: "simulation", key: "vlan", versions: [1, 2], load: noop, capabilities: { fullscreen: true } },
    { kind: "animation", key: "packet-flow", versions: [1], load: noop },
  ]);

  it("resolves an exact {kind, key, version} match", () => {
    expect(reg.resolve(simBlock)?.kind).toBe("simulation");
    expect(reg.resolve(animBlock)?.key).toBe("packet-flow");
  });
  it("returns undefined when the key is registered but the version is unsupported", () => {
    expect(reg.resolve(unsupportedVersionBlock)).toBeUndefined(); // vlan v99 not in [1,2]
  });
  it("returns undefined for an unregistered key", () => {
    expect(reg.resolve(unregisteredBlock)).toBeUndefined();
  });
  it("never resolves across families (same key, different kind)", () => {
    // a SIMULATION block whose key is 'packet-flow' (only an ANIMATION renderer owns that key) → no match
    const crossed: SimulationBlock = { id: "x", type: "simulation", origin: "teacher-enrichment", simulationType: "packet-flow", version: 1, title: "t" };
    expect(reg.resolve(crossed)).toBeUndefined();
  });
  it("free-form keys that contain spaces, quotes or JSON punctuation resolve exactly (no delimiter collision)", () => {
    const weird = createActivityRegistry([
      { kind: "simulation", key: 'a b"c]', versions: [1], load: noop },
      { kind: "simulation", key: "a", versions: [1], load: noop },
    ]);
    const block: SimulationBlock = { id: "w", type: "simulation", origin: "teacher-enrichment", simulationType: 'a b"c]', version: 1, title: "t" };
    expect(weird.resolve(block)?.key).toBe('a b"c]');
    expect(weird.resolve({ ...block, simulationType: "a" })?.key).toBe("a");
    expect(weird.resolve({ ...block, simulationType: "a b" })).toBeUndefined();
  });
  it("exposes diagnostics (has / list / size) without importing any component", () => {
    expect(reg.size).toBe(2);
    expect(reg.has("simulation", "vlan")).toBe(true);
    expect(reg.has("simulation", "nope")).toBe(false);
    expect(reg.list()).toEqual([
      { kind: "simulation", key: "vlan", versions: [1, 2] },
      { kind: "animation", key: "packet-flow", versions: [1] },
    ]);
  });
});

describe("Phase 3A — registry ownership of {kind, key, version} is unique (fail fast at construction)", () => {
  const vlan = (versions: number[]) => ({ kind: "simulation" as const, key: "vlan", versions, load: noop });

  it("rejects duplicate exact ownership", () => {
    expect(() => createActivityRegistry([vlan([1]), vlan([1])])).toThrow(ActivityRegistryError);
  });
  it("rejects overlapping version sets ([1,2] + [2,3] → v2 ambiguous) and names the collision", () => {
    let caught: unknown;
    try { createActivityRegistry([vlan([1, 2]), vlan([2, 3])]); } catch (e) { caught = e; }
    expect(caught).toBeInstanceOf(ActivityRegistryError);
    const err = caught as ActivityRegistryError;
    expect(err.kind).toBe("simulation");
    expect(err.key).toBe("vlan");
    expect(err.version).toBe(2);
    expect(err.message).toContain('"vlan"');
  });
  it("accepts DISJOINT version sets for the same kind+key and resolves each version to its owner", () => {
    const v12: ActivityComponent = () => null;
    const v3: ActivityComponent = () => null;
    const reg = createActivityRegistry([
      { kind: "simulation", key: "vlan", versions: [1, 2], component: v12 },
      { kind: "simulation", key: "vlan", versions: [3], component: v3 },
    ]);
    const block = (version: number): SimulationBlock => ({ id: "b", type: "simulation", origin: "teacher-enrichment", simulationType: "vlan", version, title: "t" });
    expect(reg.resolve(block(1))?.component).toBe(v12);
    expect(reg.resolve(block(2))?.component).toBe(v12);
    expect(reg.resolve(block(3))?.component).toBe(v3);
    expect(reg.resolve(block(4))).toBeUndefined();
    expect(reg.size).toBe(2);
  });
  it("different keys and different families are unaffected by each other's versions", () => {
    expect(() => createActivityRegistry([
      vlan([1]),
      { kind: "simulation", key: "subnet", versions: [1], load: noop },     // same family, other key
      { kind: "animation", key: "vlan", versions: [1], load: noop },        // same key, other family
    ])).not.toThrow();
  });
});

describe("Phase 3A — no-op event sink", () => {
  it("accepts every event shape and discards it (no throw, no return, no persistence)", () => {
    const events: LearningActivityEvent[] = [
      { type: "ready", activityId: "a", kind: "simulation", key: "vlan" },
      { type: "interaction", activityId: "a", name: "tick", detail: { n: 1 } },
      { type: "fullscreen", activityId: "a", open: true },
      { type: "reset", activityId: "a" },
      { type: "replayed", activityId: "a" },
      { type: "error", activityId: "a", message: "boom" },
    ];
    for (const e of events) expect(noopActivityEventSink(e)).toBeUndefined();
  });
});
