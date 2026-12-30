/// <reference types="node" />
// Phase 3A — activity ENGINE security & UX guards (source + CSS assertions).
// The engine must never execute code that comes from content: no eval / new Function, and no dynamic import of a
// path taken from data — a renderer is reached ONLY through a statically-authored `load` thunk in a TRUSTED
// registry that ships EMPTY in production. Source files must be plain text (ZERO U+0000 bytes) so GitHub diffs
// them as code. CSS is stubbed under Vitest's transform, so the stylesheet is read from disk.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "fs";
import { fileURLToPath } from "url";
import { productionActivityRegistry } from "./engine";

const here = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
const read = (rel: string) => readFileSync(here(rel), "utf8");
// Scan CODE, not prose: strip block + line comments so the engine's own explanatory text (which necessarily
// mentions eval / new Function / import( to say it forbids them) can't trip these guards.
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/[^\n]*/g, "$1");
const engine = stripComments(read("./engine.ts"));
const host = stripComments(read("./LearningActivityHost.tsx"));
const boundary = stripComments(read("./LearningActivityBoundary.tsx"));
const fallback = stripComments(read("./ActivityFallback.tsx"));
const guided = stripComments(read("./GuidedActivity.tsx"));
const scope = stripComments(read("./NetworkScopeDiagram.tsx"));
const octets = stripComments(read("./IPv4OctetsDiagram.tsx"));
const cidr = stripComments(read("./CidrNetworkHostDiagram.tsx"));
const gateway = stripComments(read("./GatewayFlowAnimation.tsx"));
const devices = stripComments(read("./HubSwitchRouterFlow.tsx"));
const topo = stripComments(read("./NetworkTopologiesExplorer.tsx"));
const builtins = stripComments(read("./builtins.ts"));
const css = read("./activities.css");

const sources = { engine, host, boundary, fallback, guided, builtins, scope, octets, cidr, gateway, devices, topo };

describe("Phase 3A — source files are plain text (ZERO U+0000 bytes)", () => {
  it("engine.ts and LearningActivityHost.tsx contain no NUL byte", () => {
    for (const f of ["./engine.ts", "./LearningActivityHost.tsx"]) {
      const bytes = readFileSync(here(f));
      expect(bytes.includes(0), f).toBe(false);
      expect(read(f).includes("\u0000"), f).toBe(false);
    }
  });
  it("no source file in the activities engine directory contains a NUL or other C0 control byte (except \\t \\n \\r)", () => {
    const dir = here("./");
    for (const name of readdirSync(dir)) {
      if (!/\.(ts|tsx|css)$/.test(name)) continue;
      const text = readFileSync(dir + name, "utf8");
      // eslint-disable-next-line no-control-regex
      expect(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(text), name).toBe(false);
    }
  });
  it("the registry index uses nested Maps — no delimiter/separator character joins kind and key", () => {
    expect(engine).toMatch(/new Map<ActivityBlockType, Map<string, RegisteredActivity\[\]>>/);
    expect(engine).not.toMatch(/kind\s*\+\s*["'`]/);   // no string concatenation of kind with a separator
  });
});

describe("Phase 3A — no code execution from content", () => {
  it("uses no eval / new Function anywhere in the engine", () => {
    for (const [name, src] of Object.entries(sources)) {
      expect(src, name).not.toMatch(/\beval\s*\(/);
      expect(src, name).not.toMatch(/new\s+Function\b/);
    }
  });

  it("never builds a dynamic import() from a DATA/variable path (only static string-literal code-split thunks)", () => {
    // A renderer is reached either through the registry\'s statically-authored `import("./Literal")` thunk or not at
    // all. Forbid `import(<variable>)` everywhere (that would be a data path); additionally the host/boundary/
    // fallback/guided reach renderers via the registry and hold NO import() at all.
    for (const [name, src] of Object.entries(sources)) {
      expect(src, name).not.toMatch(/import\s*\((?!\s*["'`])/);
    }
    for (const [name, src] of Object.entries({ host, boundary, fallback, guided })) {
      expect(src, name).not.toMatch(/[^a-zA-Z]import\s*\(/);
    }
  });

  it("never resolves a component by a NAME taken from content (no global component table)", () => {
    expect(host).not.toMatch(/window\s*\[/);
    expect(host).not.toMatch(/globalThis\s*\[/);
  });

  it("never dispatches a built-in by block TYPE alone — built-ins go through the exact-identity registry", () => {
    // no component table keyed by family (the only `[block.type]` lookups left are label maps, not components)
    expect(host).not.toMatch(/\bBUILTIN\b/);
    expect(host).not.toMatch(/Record<[^>]*ActivityBlock\["type"\][^>]*component/);
    expect(host).not.toMatch(/component\s*:\s*GuidedActivity/);
    // 13C-A: the built-in registry is an injectable prop (assessment context passes an EMPTY one); its default is the
    // exact-identity built-in registry and resolution still goes through `.resolve(block)` — never by block type.
    expect(host).toMatch(/builtins\s*=\s*builtinActivityRegistry\b/);
    expect(host).toContain("builtins.resolve(block) ?? registry.resolve(block)");
    expect(builtins).toContain("createActivityRegistry(");
    expect(builtins).toMatch(/kind:\s*GUIDED_REVEAL_IDENTITY\.kind/);
  });

  it("never uses raw HTML injection", () => {
    for (const [name, src] of Object.entries(sources)) expect(src, name).not.toContain("dangerouslySetInnerHTML");
  });
});

describe("production registry is an exact allowlist", () => {
  it("registers ONLY the exact twenty-five-entry allowlist (3B, 3E, Units 4–6, Units 7–8, Batch 3, Batch 4, Batch 5, Batch 8, Reader follow-up, 791381s 8B-2, 899371 P6, 899371 P11, AUTO-A1, AUTO-A3, AUTO-A10, DS-A1, DS-A3, HW-A1, EDU-05) — the single CLI renderer is the Batch-8 teaching simulator (no chunk loads at import time)", () => {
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
      { kind: "simulation", key: "ds-growth", versions: [1] },          // DS2 — the operations programs performed for growing n (recorded counts, data only)
      { kind: "interactive-diagram", key: "ds-figure", versions: [1] }, // DS-A1 — a drawing of the structures written as data
      { kind: "guided", key: "ds-solution", versions: [1] },            // DS-A3 — the «الحل» button and its solution window
      { kind: "guided", key: "write-reasoning", versions: [1] },        // EDU-10 — «اكتب تعليلك أولًا» (the learner writes before the solution; nothing judged, stored or sent)
      { kind: "guided", key: "staged-help", versions: [1] }, // EDU-11 — help before the answer, one stage at a time (nothing kept or sent)
      { kind: "guided", key: "flashcards", versions: [1] },  // SNET4 — recall cards: a self-check (nothing judged, kept or sent)
      { kind: "interactive-diagram", key: "hw-part-3d", versions: [1] }, // HW-A1 — a computer part as a 3D model to explore (791283)
      { kind: "simulation", key: "sql-editor", versions: [1] },         // WL — the SQL editor on the training database (883589W)
      { kind: "simulation", key: "xml-editor", versions: [1] },         // WL — the XML editor: well-formedness, tree, table
      { kind: "simulation", key: "web-editor", versions: [1] },         // WL — the HTML + CSS editor with a sandboxed preview
      { kind: "simulation", key: "regex-tester", versions: [1] },       // WL-V — «محاكي Regex» (own grammar, step budget, never RegExp on input)
      { kind: "simulation", key: "net-flow", versions: [1] },           // NET4 — «تتبّع الرزمة» (a written flow, data only; nothing run or marked)
      { kind: "simulation", key: "subnet-lab", versions: [1] },         // NET4 — «مختبر الشبكات الفرعية» (local practice)
    ]);
    expect(productionActivityRegistry.size).toBe(40);   // + flashcards/v1 (SNET4); + net-flow/v1 and subnet-lab/v1 (NET4), + ds-growth/v1 (DS2);   // + staged-help/v1 (EDU-11), + machine-figure/v1 (EDU-12), + automaton-build/v1 (EDU-05), + write-reasoning/v1 (EDU-10), 32 since «ابنِها في مختبر الآلات» (AUTO-B2)
    expect(productionActivityRegistry.list().filter(e => /cli/i.test(e.key)).map(e => e.key)).toEqual(["cli-terminal"]);
    expect(productionActivityRegistry.list().some(e => /vlan|subnet-calc/i.test(e.key))).toBe(false);
  });
  it("every Units 4–6, Units 7–8, Batch 3, Batch 4 and Batch 5 renderer is reached only through a static string-literal import thunk", () => {
    for (const name of ["CidrNetworkHostDiagram", "GatewayFlowAnimation", "HubSwitchRouterFlow", "NetworkTopologiesExplorer", "CableComparisonDiagram", "MacAddressAnatomy", "MessageDeliverySimulation", "BroadcastAddressBuilder", "OsiLayersExplorer", "NetworkDomainsExplorer", "TcpHandshakeStepper", "CSharpTraceActivity", "CSharpSceneActivity", "AutomatonTraceActivity", "DsTraceActivity", "DsLabActivity", "DsFigureActivity", "DsSolutionActivity", "HwPart3DActivity"]) expect(engine).toContain(`import("./${name}")`);
  });
  it("the ipv4-octets renderer is reached only through a static string-literal import thunk", () => {
    expect(engine).toContain('import("./IPv4OctetsDiagram")');
  });
  it("the Batch-8 CLI teaching simulator is reached only through a static string-literal import thunk (its own chunk)", () => {
    expect(engine).toContain('import("../cli/CliTerminalActivity")');
  });
  it("the Reader follow-up IPv6 compressor is reached only through a static string-literal import thunk (its own chunk)", () => {
    expect(engine).toContain('import("./Ipv6CompressSimulator")');
  });
  it("the three learning editors (WL) are reached only through static string-literal import thunks (a chunk each)", () => {
    for (const name of ["SqlEditorActivity", "XmlEditorActivity", "WebEditorActivity"]) expect(engine).toContain(`import("../webLab/${name}")`);
  });
});

describe("Phase 3E — ipv4-octets mobile & reduced-motion CSS contract", () => {
  const noSpaces = (s: string) => s.replace(/\s+/g, "");
  const rule = (selector: string) => { const i = css.indexOf(selector); return noSpaces(css.slice(i, css.indexOf("}", i))); };
  it("octet buttons meet the ≥44px touch target, the address row is LTR and wraps (no page overflow)", () => {
    expect(rule(".learning-octets-octet{")).toContain("min-height:44px");
    expect(rule(".learning-octets-row{")).toContain("direction:ltr");
    expect(rule(".learning-octets-row{")).toContain("flex-wrap:wrap");
    expect(css).not.toMatch(/\.learning-octets[^{]*\{[^}]*width:\s*\d{3,}px/);
  });
  it("shows a visible focus ring and disables the transition under reduced motion", () => {
    expect(rule(".learning-octets-octet:focus-visible")).toContain("outline:2px");
    expect(noSpaces(css)).toContain('.learning-octets[data-reduced-motion="true"].learning-octets-octet{transition:none');
  });
});

describe("Phase 3A — single live instance + shared focus utilities (no modal library)", () => {
  it("renders the live activity element exactly ONCE in the host (fullscreen promotes the same surface)", () => {
    // exactly one `<Comp ` element in the host source — never a second copy for fullscreen
    expect(host.match(/<Comp\b/g)?.length).toBe(1);
    expect(host).not.toContain("createPortal");
  });
  it("fullscreen reuses the shared useFocusTrap + usePrefersReducedMotion hooks; no third-party modal", () => {
    expect(host).toContain("../../ui/useFocusTrap");
    expect(host).toContain("usePrefersReducedMotion");
    expect(host).not.toMatch(/from ["'](react-modal|@radix-ui|@headlessui|@mui|focus-trap-react)/);
  });
});

describe("Phase 3A — mobile & reduced-motion CSS contract", () => {
  const noSpaces = (s: string) => s.replace(/\s+/g, "");
  const rule = (selector: string) => { const i = css.indexOf(selector); return noSpaces(css.slice(i, css.indexOf("}", i))); };
  it("shell controls and the guided reveal button meet the ≥44px touch target", () => {
    expect(rule(".learning-activity-ctl")).toContain("min-height:44px");
    expect(rule(".learning-activity-expand")).toContain("min-height:44px");
    expect(rule(".learning-guided-btn")).toContain("min-height:44px");
  });
  it("honors prefers-reduced-motion and disables the guided reveal animation under reduced motion", () => {
    expect(noSpaces(css)).toContain("prefers-reduced-motion:reduce");
    expect(noSpaces(css)).toContain('.learning-guided[data-reduced-motion="true"].learning-guided-step{animation:none');
  });
  it("fullscreen is a fixed overlay of the SAME host surface", () => {
    expect(rule(".learning-activity.is-fullscreen")).toContain("position:fixed");
  });
});
