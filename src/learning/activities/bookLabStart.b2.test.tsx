// @vitest-environment happy-dom
// AUTO-B2 (docs/enterprise-automata-lab-a4.md §36; owner decision 2026-12-11) — the book's content, after the analysis of B1:
//   • «ابنِها في مختبر الآلات» (simulation / automaton-lab-start / v1) on the four pages that ask to build a machine and show none: one
//     button that opens the book's lab on an EMPTY machine of the task's kind and alphabet; a machine the learner is building in the
//     lab is never replaced by it — it stays, and the empty one is offered; never in an exam;
//   • the two everyday systems of unit 2 (the parking gate, the turnstile) are also simulators the learner can run — added at the end
//     of their pages, so no block of the book changes its id.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import AutomatonLabStartActivity from "./AutomatonLabStartActivity";
import { LAB_START_KEY, readLabStartConfig } from "./automatonLabStart";
import { readAutomatonConfig, runAutomaton, splitWord } from "./automaton";
import { productionActivityRegistry, type LearningActivityEvent } from "./engine";
import type { SimulationBlock } from "../content/types";
import StudentToolDock from "../../studentTools/StudentToolDock";
import AutomataLabTool from "../../studentTools/AutomataLabTool";
import { courseStudentTools } from "../../studentTools/courseTools";
import { addState, initialDraft, nothingBuilt, startDraft } from "../../studentTools/automataLab";
import { provideLabOpener, type LabStart } from "../../studentTools/automataLabHandoff";
import { ASSESSMENT_ACTIVITY_POLICY } from "../../assessmentActivityPolicy";

const MODULES = import.meta.glob("../content/899271/modules/*.ts", { eager: true }) as Record<string, { default: unknown }>;
type Page = { id: string; blocks: (SimulationBlock & { visualId?: string })[] };
/** Every page of the course, in the book's order. */
function pages(): Page[] {
  const out: Page[] = [];
  const walk = (node: unknown) => {
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (!node || typeof node !== "object") return;
    const o = node as Record<string, unknown>;
    // EDU-07: a page's short check (`…-q01`) has an id of its own and stands after its simulators; checks.edu07.test.ts covers it
    if (Array.isArray(o.blocks) && typeof o.id === "string") { const p = o as unknown as Page; out.push({ ...p, blocks: p.blocks.filter(b => !b.id.endsWith("-q01")) }); return; }
    for (const v of Object.values(o)) if (v && typeof v === "object") walk(v);
  };
  for (const file of Object.keys(MODULES).sort()) walk(MODULES[file].default);
  return out;
}
const PAGES = pages();
const page = (id: string) => PAGES.find(p => p.id === "899271-" + id)!;
const STARTS = PAGES.flatMap(p => p.blocks.filter(b => b.type === "simulation" && b.simulationType === LAB_START_KEY).map(b => ({ page: p, block: b })));

const pointer = (fine: boolean) => vi.stubGlobal("matchMedia", vi.fn((q: string) => ({ matches: fine && q === "(pointer: fine)", media: q, addEventListener() {}, removeEventListener() {} })));
let withdraw: (() => void) | null = null;
beforeEach(() => { pointer(false); });
afterEach(() => { cleanup(); withdraw?.(); withdraw = null; vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const block = (config: unknown, id = "ls1"): SimulationBlock => ({ id, type: "simulation", origin: "teacher-enrichment", simulationType: LAB_START_KEY, version: 1, title: "ابنِها في مختبر الآلات",
  capabilities: { interactive: true }, config: config as Record<string, unknown> });
const props = (b: SimulationBlock, emit: (e: LearningActivityEvent) => void = () => {}) => ({ block: b, courseId: "899271", reducedMotion: true, fullscreen: false, commands: { reset: 0, replay: 0 }, emit });
const BUILD = "ابنِها في مختبر الآلات";
const FROM_TASK = "مختبر فارغ لمسألة الكتاب: ابنِ آلتك هنا وجرّبها على كلماتك. ما تبنيه لا يُرسل ولا يُصحَّح؛ احفظه ملفًّا إن أردت الرجوع إليه.";
const tools = courseStudentTools("899271");
const labStates = (panel: HTMLElement) => [...panel.querySelectorAll(".learning-autodesign-statename")].map(e => e.textContent);
const kindChecked = (panel: HTMLElement, name: string) => (within(panel).getByRole("radio", { name }) as HTMLInputElement).checked;
const alphabetOf = (panel: HTMLElement) => (within(panel).getByLabelText("الأبجدية Σ") as HTMLInputElement).value;
const PDA_AB = { machine: "PDA", alphabet: ["a", "b"] }, TM_UNARY = { machine: "TM", alphabet: ["1", "#"] };

describe("B2 — the block's data", () => {
  it("reads a kind and an alphabet, and nothing else", () => {
    const alphabet = ["a", "b"];
    const cfg = readLabStartConfig({ machine: "PDA", alphabet })!;
    expect(cfg).toEqual({ machine: "PDA", alphabet: ["a", "b"] });
    expect(cfg.alphabet).not.toBe(alphabet);
    expect(readLabStartConfig({ machine: "TM", alphabet: ["1", "#"] })).toEqual({ machine: "TM", alphabet: ["1", "#"] });
    for (const bad of [null, undefined, "PDA", [], ["PDA"], {}, { machine: "PDA" }, { alphabet: ["a"] }, { machine: "pda", alphabet: ["a"] }, { machine: "FSM", alphabet: ["a"] },
      { machine: "PDA", alphabet: [] }, { machine: "PDA", alphabet: "ab" }, { machine: "PDA", alphabet: ["a", "a"] }, { machine: "PDA", alphabet: ["ab"] }, { machine: "PDA", alphabet: [""] },
      { machine: "PDA", alphabet: [" "] }, { machine: "PDA", alphabet: ["ε"] }, { machine: "PDA", alphabet: ["λ"] }, { machine: "PDA", alphabet: ["a", 1] }, { machine: "PDA", alphabet: ["<"] },
      { machine: "PDA", alphabet: "abcdefghijklm".split("") }, { machine: "PDA", alphabet: ["a"], reference: {} }, { machine: "PDA", alphabet: ["a"], task: "x" }]) {
      expect(readLabStartConfig(bad), JSON.stringify(bad)).toBeNull();
    }
    expect(readLabStartConfig({ machine: "DFA", alphabet: "abcdefghijkl".split("") })!.alphabet.length).toBe(12);
  });
  it("the lab's empty machine of a task: that kind, that alphabet, one state — or none when the alphabet is not one the lab edits", () => {
    const alphabet = ["1", "#"];
    const d = startDraft("TM", alphabet)!;
    expect(d).toEqual({ ...initialDraft("TM"), alphabet: ["1", "#"] });
    expect(d.alphabet).not.toBe(alphabet);
    expect([d.states, d.start, d.accept, d.tm, d.pda, d.cells]).toEqual([["q0"], "q0", [], [], [], {}]);
    for (const bad of [[], ["a", "a"], ["ab"], [""], ["ε"], ["⏊"], ["∆"], ["├"], [" "], ["a", 1], "abcdefghijklm".split("")]) expect(startDraft("PDA", bad), JSON.stringify(bad)).toBeNull();
    expect(startDraft("FSM" as never, ["a"])).toBeNull();
    expect(startDraft("DFA", "ab" as never)).toBeNull();
  });
  it("«nothing built yet» is one state with no accepting state and no transition — whatever its alphabet", () => {
    expect(nothingBuilt(initialDraft("DFA"))).toBe(true);
    expect(nothingBuilt(startDraft("TM", ["1", "#"])!)).toBe(true);
    const d = initialDraft("DFA");
    expect(nothingBuilt(addState(d))).toBe(false);
    expect(nothingBuilt({ ...d, accept: ["q0"] })).toBe(false);
    expect(nothingBuilt({ ...d, cells: { "q0|a": ["q0"] } })).toBe(false);
    expect(nothingBuilt({ ...d, cells: { "q0|a": [] } })).toBe(true);
    expect(nothingBuilt({ ...d, kind: "PDA", pda: [{ from: "q0", read: "a", top: "⏊", op: "push", write: "S", to: "q0" }] })).toBe(false);
    expect(nothingBuilt({ ...d, kind: "TM", tm: [{ from: "q0", read: "a", write: "a", move: "R", to: "q0" }] })).toBe(false);
  });
  it("the engine registers the block for the book — and no exam may carry it", () => {
    const entry = productionActivityRegistry.resolve(block(PDA_AB));
    expect(entry).toMatchObject({ kind: "simulation", key: "automaton-lab-start" });
    expect(entry!.capabilities).toEqual({ interactive: true });
    expect(productionActivityRegistry.resolve({ ...block(PDA_AB), version: 2 })).toBeUndefined();
    expect(ASSESSMENT_ACTIVITY_POLICY.some(e => e.key === LAB_START_KEY)).toBe(false);
  });
});

describe("B2 — the book: the pages that ask to build a machine and show none", () => {
  it("five links on the four pages, each the LAST of its page (no block of the book changes its id), each with the task's kind and alphabet", () => {
    expect(STARTS.map(s => [s.block.id, (s.block.config as { machine: string }).machine, (s.block.config as { alphabet: string[] }).alphabet.join("")])).toEqual([
      ["m03-l01-p01-b04", "DFA", "ab"],
      ["m08-l03-p01-b04", "PDA", "ab"],
      ["m10-l05-p01-b07", "TM", "1#"],
      ["m10-l05-p01-b08", "TM", "ab"],
      ["m11-l01-p03-b03", "TM", "1#"],
    ]);
    for (const { page: p, block: b } of STARTS) {
      const after = p.blocks.slice(p.blocks.indexOf(b) + 1);
      // EDU-09 — the only thing that may follow is the note of the question's source, added after the last block (the ids below stay)
      expect(after.every((x, i) => x.simulationType === LAB_START_KEY || (i === after.length - 1 && x.title === "من أين هذا السؤال؟")), b.id).toBe(true);
      expect(p.blocks.map(x => x.id), b.id).toEqual(p.blocks.map((_, i) => b.id.slice(0, -2) + String(i + 1).padStart(2, "0")));
      expect([b.origin, b.version, b.capabilities], b.id).toEqual(["teacher-enrichment", 1, { interactive: true }]);
      expect(b.fallback?.text, b.id).toContain("مختبر الآلات");
      expect(typeof b.description === "string" && b.description.length > 0, b.id).toBe(true);
    }
  });
  it("every link reads, the book's lab allows its kind, and the lab makes the empty machine of it", () => {
    const kinds = (tools!.tools.find(t => t.id === "automataLab") as { kinds: string[] }).kinds;
    for (const { block: b } of STARTS) {
      const cfg = readLabStartConfig(b.config);
      expect(cfg, b.id).not.toBeNull();
      expect(kinds, b.id).toContain(cfg!.machine);
      expect(startDraft(cfg!.machine, cfg!.alphabet), b.id).toEqual({ ...initialDraft(cfg!.machine), alphabet: cfg!.alphabet });
      expect(productionActivityRegistry.resolve(b), b.id).toBeDefined();
    }
  });
  it("no page of the book that already shows a simulator or a design exercise got a link", () => {
    for (const { page: p } of STARTS) expect(p.blocks.some(b => b.type === "simulation" && b.simulationType !== LAB_START_KEY), p.id).toBe(false);
  });
});

describe("B2 — the book: the two everyday systems of unit 2 as simulators", () => {
  const accepts = (b: SimulationBlock, w: string) => { const m = readAutomatonConfig(b.config)!.machine, split = splitWord(m, w); if (!split.ok) throw new Error("not a word of the machine: " + w); return runAutomaton(m, split.symbols).verdict === "accept"; };
  it("the parking gate: after its drawing, at the end of the page; one press per symbol; open after an odd number of presses", () => {
    const p = page("m02-l01-p01"), sim = p.blocks[p.blocks.length - 1];
    expect(p.blocks.map(b => b.id)).toEqual(["b01", "b02", "b03", "b04", "b05", "b06", "b07", "b08"].map(x => "m02-l01-p01-" + x));
    expect([p.blocks[6].type, p.blocks[6].visualId]).toEqual(["visual", "899271/u02/parking-gate"]);
    expect([sim.id, sim.simulationType, sim.origin]).toEqual(["m02-l01-p01-b08", "automaton-trace", "teacher-enrichment"]);
    const cfg = readAutomatonConfig(sim.config)!;
    expect([cfg.machine.kind, cfg.machine.states, cfg.machine.alphabet, cfg.machine.start, cfg.machine.accept, cfg.machine.stateLabels]).toEqual(["DFA", ["q0", "q1"], ["1"], "q0", ["q1"], { q0: "مغلقة", q1: "مفتوحة" }]);
    expect(cfg.words).toEqual(["1", "11", "111", ""]);
    for (let n = 0; n <= 9; n++) expect(accepts(sim, "1".repeat(n)), String(n)).toBe(n % 2 === 1);
  });
  it("the turnstile: at the end of its page (the drawing and the summary keep their ids); unlocked exactly after a word that ends with the card", () => {
    const p = page("m02-l01-p02"), sim = p.blocks[p.blocks.length - 1];
    expect(p.blocks.map(b => b.id)).toEqual(["b01", "b02", "b03", "b04", "b05", "b06", "b07", "b08", "b09"].map(x => "m02-l01-p02-" + x));
    expect([p.blocks[6].type, p.blocks[6].visualId, p.blocks[7].type]).toEqual(["visual", "899271/u02/turnstile", "callout"]);
    expect([sim.id, sim.simulationType, sim.origin]).toEqual(["m02-l01-p02-b09", "automaton-trace", "teacher-enrichment"]);
    const cfg = readAutomatonConfig(sim.config)!;
    expect([cfg.machine.kind, cfg.machine.states, cfg.machine.alphabet, cfg.machine.start, cfg.machine.accept, cfg.machine.stateLabels]).toEqual(["DFA", ["q0", "q1"], ["b", "d"], "q0", ["q1"], { q0: "مقفلة", q1: "غير مقفلة" }]);
    const words = ["", "b", "d", "bd", "db", "bb", "dd", "bdb", "bbd", "dbdb", "bdbd", "ddddb"];
    for (const w of words) expect(accepts(sim, w), w).toBe(w.endsWith("b"));
    // the two loops the page names: «دفع» while locked, «بطاقة» while unlocked
    const t = (cfg.machine as { transitions: { from: string; symbol: string; to: string }[] }).transitions.map(x => x.from + x.symbol + x.to).sort();
    expect(t).toEqual(["q0bq1", "q0dq0", "q1bq1", "q1dq0"]);
  });
});

describe("B2 — «ابنِها في مختبر الآلات» on a page", () => {
  it("no lab on the page, a lab that does not allow the kind, or an opener of the other hand-overs only: a note, never a button that does nothing", () => {
    const off = () => { expect(screen.queryByRole("button")).toBeNull(); expect(screen.getByTestId("automaton-lab-start-off").textContent).toContain("«مختبر الآلات» من شريط أدوات الكتاب"); };
    render(<AutomatonLabStartActivity {...props(block(PDA_AB))} />);
    off();
    expect(screen.getByTestId("automaton-lab-start-off").textContent).toContain("أوتومات مكدّس، Σ = {a, b}");
    cleanup();
    withdraw = provideLabOpener({ kinds: ["DFA", "NFA"], open: () => {}, openStart: () => {} });
    render(<AutomatonLabStartActivity {...props(block(PDA_AB))} />);
    off();
    cleanup(); withdraw();
    withdraw = provideLabOpener({ kinds: ["PDA"], open: () => {}, openMachine: () => {} });
    render(<AutomatonLabStartActivity {...props(block(PDA_AB))} />);
    off();
  });
  it("a lab that allows the kind: the button hands the task's kind and alphabet — nothing else — and records the press", () => {
    const openStart = vi.fn<(s: LabStart) => void>(), events: LearningActivityEvent[] = [];
    withdraw = provideLabOpener({ kinds: ["PDA", "TM"], open: () => {}, openStart });
    render(<AutomatonLabStartActivity {...props(block(TM_UNARY, "m10-x"), e => events.push(e))} />);
    expect(screen.queryByTestId("automaton-lab-start-off")).toBeNull();
    expect(screen.getByTestId("automaton-lab-start").textContent).toContain("آلة تورنغ، Σ = {1, #}");
    expect(screen.getByTestId("automaton-lab-start").textContent).toContain("إن كانت في المختبر آلة تعمل عليها فستبقى كما هي");
    fireEvent.click(screen.getByRole("button", { name: BUILD }));
    expect(openStart.mock.calls).toEqual([[{ kind: "TM", alphabet: ["1", "#"] }]]);
    expect(events).toEqual([{ type: "interaction", activityId: "m10-x", name: "open-lab" }]);
    withdraw(); withdraw = null;
    cleanup();
    render(<AutomatonLabStartActivity {...props(block(TM_UNARY))} />);
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("a block that cannot be read: the note that it is unavailable, no button", () => {
    withdraw = provideLabOpener({ kinds: ["DFA", "NFA", "PDA", "TM"], open: () => {}, openStart: () => {} });
    render(<AutomatonLabStartActivity {...props(block({ machine: "PDA", alphabet: ["a", "a"] }))} />);
    expect(screen.getByRole("note").textContent).toBe("هذا النشاط التفاعلي غير متوفر حاليًا.");
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("B2 — the book's tool bar opens its lab for the task", () => {
  const two = () => render(<>
    <section data-testid="t-pda"><AutomatonLabStartActivity {...props(block(PDA_AB, "p"))} /></section>
    <section data-testid="t-tm"><AutomatonLabStartActivity {...props(block(TM_UNARY, "t"))} /></section>
    <StudentToolDock studentTools={tools} labHandoff />
  </>);
  const press = (id: string) => fireEvent.click(within(screen.getByTestId(id)).getByRole("button", { name: BUILD }));
  it("an empty lab becomes the task's empty machine: its kind, its alphabet, one state — and says what it is", async () => {
    two();
    press("t-pda");
    const panel = screen.getByTestId("tool-panel-automataLab");
    expect(panel.hidden).toBe(false);
    expect((await within(panel).findByTestId("alab-from-activity", {}, { timeout: 4000 })).textContent).toBe(FROM_TASK);
    expect([labStates(panel), kindChecked(panel, "أوتومات مكدّس"), alphabetOf(panel)]).toEqual([["q0"], true, "a, b"]);
    expect(within(panel).queryByTestId("alab-task-offer")).toBeNull();
    // nothing built yet: another task replaces it at once
    press("t-tm");
    expect([labStates(panel), kindChecked(panel, "آلة تورنغ"), alphabetOf(panel)]).toEqual([["q0"], true, "1, #"]);
    expect(within(panel).getByTestId("alab-from-activity").textContent).toBe(FROM_TASK);
    expect(within(panel).queryByTestId("alab-task-offer")).toBeNull();
  });
  it("a machine being built in the lab STAYS when the button is pressed again: the empty one is offered, and taken only by its own press", async () => {
    two();
    press("t-pda");
    const panel = screen.getByTestId("tool-panel-automataLab");
    await within(panel).findByTestId("alab-from-activity", {}, { timeout: 4000 });
    fireEvent.click(within(panel).getByRole("button", { name: /إضافة حالة/ }));
    fireEvent.click(within(panel).getByRole("button", { name: /إضافة حالة/ }));
    expect(labStates(panel)).toEqual(["q0", "q1", "q2"]);
    press("t-pda");                                                                      // back to the page, the same button again
    expect([labStates(panel), kindChecked(panel, "أوتومات مكدّس"), alphabetOf(panel)]).toEqual([["q0", "q1", "q2"], true, "a, b"]);
    expect(within(panel).queryByTestId("alab-from-activity")).toBeNull();
    const offer = within(panel).getByTestId("alab-task-offer");
    expect(offer.textContent).toContain("في المختبر آلة تعمل عليها، وبقيت كما هي.");
    expect(within(offer).getByRole("button").textContent).toBe("ابدأ آلة فارغة لمسألة الكتاب (أوتومات مكدّس، Σ = {a, b})");
    press("t-tm");                                                                       // another task: still nothing is lost
    expect([labStates(panel), kindChecked(panel, "أوتومات مكدّس"), alphabetOf(panel)]).toEqual([["q0", "q1", "q2"], true, "a, b"]);
    expect(within(within(panel).getByTestId("alab-task-offer")).getByRole("button").textContent).toBe("ابدأ آلة فارغة لمسألة الكتاب (آلة تورنغ، Σ = {1, #})");
    fireEvent.click(within(within(panel).getByTestId("alab-task-offer")).getByRole("button"));
    expect([labStates(panel), kindChecked(panel, "آلة تورنغ"), alphabetOf(panel)]).toEqual([["q0"], true, "1, #"]);
    expect(within(panel).queryByTestId("alab-task-offer")).toBeNull();
    expect(within(panel).getByTestId("alab-from-activity").textContent).toBe(FROM_TASK);
  });
  it("the offer goes when the learner starts anew in the lab itself", async () => {
    two();
    press("t-pda");
    const panel = screen.getByTestId("tool-panel-automataLab");
    await within(panel).findByTestId("alab-from-activity", {}, { timeout: 4000 });
    fireEvent.click(within(panel).getByRole("button", { name: /إضافة حالة/ }));
    press("t-tm");
    expect(within(panel).getByTestId("alab-task-offer")).toBeTruthy();
    fireEvent.click(within(panel).getByRole("button", { name: "آلة جديدة" }));
    expect(within(panel).queryByTestId("alab-task-offer")).toBeNull();
    expect(labStates(panel)).toEqual(["q0"]);
  });
  it("an exam page's tool bar (no hand-over) gives the block no button, whatever lab it holds", () => {
    render(<><AutomatonLabStartActivity {...props(block(PDA_AB))} /><StudentToolDock studentTools={tools} /></>);
    expect(screen.queryByRole("button", { name: BUILD })).toBeNull();
    expect(screen.getByTestId("automaton-lab-start-off")).toBeTruthy();
  });
  it("the lab takes a task only of a kind it allows and of an alphabet it edits: otherwise it stays as it was", () => {
    const cfg = { id: "automataLab" as const, kinds: ["DFA" as const] };
    render(<AutomataLabTool config={cfg} incoming={{ start: { kind: "TM", alphabet: ["a"] }, seq: 1 }} />);
    expect(screen.queryByTestId("alab-from-activity")).toBeNull();
    expect(alphabetOf(screen.getByTestId("tool-automataLab"))).toBe("a, b");
    cleanup();
    render(<AutomataLabTool config={cfg} incoming={{ start: { kind: "DFA", alphabet: ["a", "a"] }, seq: 1 }} />);
    expect(screen.queryByTestId("alab-from-activity")).toBeNull();
    expect(alphabetOf(screen.getByTestId("tool-automataLab"))).toBe("a, b");
    cleanup();
    const { rerender } = render(<AutomataLabTool config={cfg} />);
    fireEvent.click(screen.getByRole("button", { name: /إضافة حالة/ }));
    rerender(<AutomataLabTool config={cfg} incoming={{ start: { kind: "TM", alphabet: ["a"] }, seq: 1 }} />);
    expect(screen.queryByTestId("alab-task-offer")).toBeNull();
    expect(labStates(screen.getByTestId("tool-automataLab"))).toEqual(["q0", "q1"]);
    rerender(<AutomataLabTool config={cfg} incoming={{ start: { kind: "DFA", alphabet: ["0", "1"] }, seq: 2 }} />);
    expect(screen.getByTestId("alab-task-offer")).toBeTruthy();
    expect(labStates(screen.getByTestId("tool-automataLab"))).toEqual(["q0", "q1"]);
    // a simulator's machine arriving after the offer replaces the lab's machine (B1) — and the offer, now about nothing, goes
    const gate = readAutomatonConfig(page("m02-l01-p01").blocks[7].config)!;
    rerender(<AutomataLabTool config={cfg} incoming={{ book: { machine: gate.machine, words: gate.words }, seq: 3 }} />);
    expect(screen.queryByTestId("alab-task-offer")).toBeNull();
    expect(alphabetOf(screen.getByTestId("tool-automataLab"))).toBe("1");
    cleanup();
    render(<AutomataLabTool config={cfg} incoming={{ start: { kind: "DFA", alphabet: ["0", "1"] }, seq: 1 }} />);
    expect(screen.getByTestId("alab-from-activity").textContent).toBe(FROM_TASK);
    expect(alphabetOf(screen.getByTestId("tool-automataLab"))).toBe("0, 1");
  });
});
