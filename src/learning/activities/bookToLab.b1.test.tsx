// @vitest-environment happy-dom
// AUTO-B1 (docs/enterprise-automata-lab-a4.md §35; owner request 2026-12-11) — from the book to «مختبر الآلات»:
//   • «افتح في مختبر الآلات» under EVERY simulator of the book («تتبّع الآلة خطوة بخطوة»): only where the page's tool bar holds a lab that
//     allows the machine's kind (a book; never an exam's tool bar); it hands the machine the simulator shows, the places of its drawing
//     and its example words; the lab opens its own copy and says so; the simulator never changes;
//   • every simulator of the course (93 since AUTO-B2 added the two everyday systems of unit 2, 103 since the worked examples of EDU-03) opens in the lab as the very machine it shows — none is changed on the way, none is refused;
//   • the same button in the push-down / Turing «صمّم الآلة» exercises (the learner's own machine, as the finite-automaton exercise).
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, act } from "@testing-library/react";
import AutomatonTraceActivity from "./AutomatonTraceActivity";
import MachineDesignActivity from "./MachineDesignActivity";
import { readAutomatonConfig, type Machine } from "./automaton";
import type { LearningActivityEvent } from "./engine";
import type { SimulationBlock } from "../content/types";
import StudentToolDock from "../../studentTools/StudentToolDock";
import AutomataLabTool from "../../studentTools/AutomataLabTool";
import { courseStudentTools } from "../../studentTools/courseTools";
import { checkDraft, type LabDraft } from "../../studentTools/automataLab";
import { bookDraft, bookWordsText } from "../../studentTools/automataLabFile";
import { provideLabOpener, type BookMachine } from "../../studentTools/automataLabHandoff";

const MODULES = import.meta.glob("../content/899271/modules/*.ts", { eager: true }) as Record<string, { default: unknown }>;
/** Every simulator block of the course, in the book's order. */
function simulators(): SimulationBlock[] {
  const out: SimulationBlock[] = [];
  const walk = (node: unknown) => {
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (!node || typeof node !== "object") return;
    const o = node as Record<string, unknown>;
    if (o.type === "simulation" && o.simulationType === "automaton-trace") out.push(o as unknown as SimulationBlock);
    for (const [k, v] of Object.entries(o)) if (k !== "config" && v && typeof v === "object") walk(v);
  };
  for (const file of Object.keys(MODULES).sort()) walk(MODULES[file].default);
  return out;
}
const ALL = simulators();
const machineOf = (b: SimulationBlock) => readAutomatonConfig(b.config)!.machine;
const first = (kind: Machine["kind"]) => ALL.find(b => machineOf(b).kind === kind)!;
/** A machine as its parts, whatever order they are listed in. */
const parts = (m: Machine) => [m.kind, m.states, m.alphabet, m.start, [...m.accept].sort(), m.transitions.map(t => JSON.stringify(t)).sort(),
  Object.entries(m.stateLabels).filter(([, l]) => l).sort(), m.kind === "TM" ? [m.blank, m.leftEnd ?? null] : m.kind === "PDA" ? [m.bottom] : []];

const pointer = (fine: boolean) => vi.stubGlobal("matchMedia", vi.fn((q: string) => ({ matches: fine && q === "(pointer: fine)", media: q, addEventListener() {}, removeEventListener() {} })));
let withdraw: (() => void) | null = null;
beforeEach(() => { pointer(false); });
afterEach(() => { cleanup(); withdraw?.(); withdraw = null; vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const props = (block: SimulationBlock, emit: (e: LearningActivityEvent) => void = () => {}) => ({ block, courseId: "899271", reducedMotion: true, fullscreen: false, commands: { reset: 0, replay: 0 }, emit });
const OPEN_LAB = "افتح في مختبر الآلات";
const toLab = () => screen.getByRole("button", { name: OPEN_LAB });
const tools = courseStudentTools("899271");
const labStates = (panel: HTMLElement) => [...panel.querySelectorAll(".learning-autodesign-statename")].map(e => e.textContent);

describe("B1 — the book's simulators", () => {
  it("the course has 104 simulators — 56 deterministic, 21 non-deterministic, 13 push-down, 14 Turing — and its tool bar's lab allows the four kinds", () => {
    const count = (k: string) => ALL.filter(b => machineOf(b).kind === k).length;
    expect([ALL.length, count("DFA"), count("NFA"), count("PDA"), count("TM")]).toEqual([104, 56, 21, 13, 14]);   // 91 / 49 before AUTO-B2 (the parking gate and the turnstile, m02-l01); 103 / 55 before EDU-04 (the star, m07-l02-p11)
    expect(tools!.tools.find(t => t.id === "automataLab")).toMatchObject({ kinds: ["DFA", "NFA", "PDA", "TM"] });
  });
  it("EVERY simulator opens in the lab as the very machine it shows: none refused, none changed on the way", () => {
    for (const b of ALL) {
      const cfg = readAutomatonConfig(b.config)!;
      const draft = bookDraft({ machine: cfg.machine, ...(cfg.layout ? { layout: cfg.layout } : {}), words: cfg.words });
      expect(draft, b.id).not.toBeNull();
      const again = checkDraft(draft!);
      expect(again.issues, b.id).toEqual([]);
      expect(parts(again.machine!), b.id).toEqual(parts(cfg.machine));
      expect(readAutomatonConfig({ automaton: again.raw }) && parts(readAutomatonConfig({ automaton: again.raw })!.machine), b.id).toEqual(parts(cfg.machine));
    }
  });
  it("the draft is the lab's own: nothing of the simulator's machine is shared with it", () => {
    const m = machineOf(first("NFA")), before = JSON.stringify(m);
    const d = bookDraft({ machine: m })!;
    d.states.push("zz"); d.accept.push("zz"); d.alphabet.push("z"); for (const k of Object.keys(d.cells)) d.cells[k].push("zz"); d.labels.zz = "x";
    expect(JSON.stringify(m)).toBe(before);
  });
  it("the places of the simulator's drawing come with it only when it gives every state a sound place", () => {
    const m = machineOf(first("DFA")), [a, b] = m.states;
    const all = Object.fromEntries(m.states.map((q, i) => [q, [i, 1] as [number, number]]));
    expect(bookDraft({ machine: m, layout: all })!.layout).toEqual(all);
    expect(bookDraft({ machine: m })!.layout).toBeUndefined();
    expect(bookDraft({ machine: m, layout: { [a]: [0, 0] } })!.layout).toBeUndefined();                                   // not every state
    expect(bookDraft({ machine: m, layout: { ...all, [b]: [0, 99] } })!.layout).toBeUndefined();                           // outside the grid
    expect(bookDraft({ machine: m, layout: { ...all, [b]: [0, Number.NaN] } })!.layout).toBeUndefined();
    const given = bookDraft({ machine: m, layout: all })!.layout!;
    given[a][0] = 7;
    expect(all[a][0]).toBe(0);                                                                                             // a copy
  });
  it("a machine the lab cannot edit as it is gives no draft (never one a little different)", () => {
    const pda = machineOf(first("PDA"));
    expect(bookDraft({ machine: { ...pda, bottom: "Z" } as Machine })).toBeNull();
    const dfa = machineOf(first("DFA"));
    expect(bookDraft({ machine: { ...dfa, states: [...dfa.states, "constructor"] } as Machine })).toBeNull();
  });
  it("the example words become the text of «كلمات كثيرة»: one a line, ε for the empty word, 40 at most", () => {
    expect(bookWordsText(["", "ab", "ba"])).toBe("ε\nab\nba");
    expect(bookWordsText(undefined)).toBe("");
    expect(bookWordsText(Array.from({ length: 60 }, (_, i) => "a".repeat(i + 1))).split("\n").length).toBe(40);
  });
});

describe("B1 — «افتح في مختبر الآلات» under a simulator", () => {
  it("no lab on the page: no button, and the simulator is as it was", () => {
    render(<AutomatonTraceActivity {...props(first("DFA"))} />);
    expect(screen.queryByRole("button", { name: OPEN_LAB })).toBeNull();
    expect(screen.queryByTestId("automaton-to-lab")).toBeNull();
    expect(document.querySelector("svg.learning-automaton-svg")).toBeTruthy();
  });
  it("a lab that allows the kind: the button hands the simulator's machine, its example words and its drawing's places, and records the press", () => {
    const openMachine = vi.fn<(b: BookMachine) => void>(), events: LearningActivityEvent[] = [];
    withdraw = provideLabOpener({ kinds: ["DFA"], open: () => {}, openMachine });
    const block = first("DFA"), cfg = readAutomatonConfig(block.config)!;
    render(<AutomatonTraceActivity {...props(block, e => events.push(e))} />);
    expect(screen.getByTestId("automaton-to-lab").textContent).toContain("المحاكاة هنا لا تتغيّر");
    fireEvent.click(toLab());
    expect(openMachine).toHaveBeenCalledTimes(1);
    const sent = openMachine.mock.calls[0][0];
    expect(parts(sent.machine)).toEqual(parts(cfg.machine));
    expect(sent.words).toEqual(cfg.words);
    expect("layout" in sent).toBe(cfg.layout !== undefined);
    expect(events).toEqual([{ type: "interaction", activityId: block.id, name: "open-lab" }]);
  });
  it("a simulator with its own layout hands it", () => {
    const openMachine = vi.fn<(b: BookMachine) => void>();
    withdraw = provideLabOpener({ kinds: ["DFA"], open: () => {}, openMachine });
    const src = first("DFA"), m = machineOf(src), layout = Object.fromEntries(m.states.map((q, i) => [q, [i, 2]]));
    render(<AutomatonTraceActivity {...props({ ...src, config: { ...(src.config as Record<string, unknown>), layout } })} />);
    fireEvent.click(toLab());
    expect(openMachine.mock.calls[0][0].layout).toEqual(layout);
  });
  it("a lab that does not allow the kind, an opener of the exercises only, or an opener withdrawn: no button", () => {
    withdraw = provideLabOpener({ kinds: ["DFA"], open: () => {}, openMachine: () => {} });
    render(<AutomatonTraceActivity {...props(first("TM"))} />);
    expect(screen.queryByRole("button", { name: OPEN_LAB })).toBeNull();
    cleanup(); withdraw();
    withdraw = provideLabOpener({ kinds: ["DFA"], open: () => {} });
    render(<AutomatonTraceActivity {...props(first("DFA"))} />);
    expect(screen.queryByRole("button", { name: OPEN_LAB })).toBeNull();
    cleanup(); withdraw();
    withdraw = provideLabOpener({ kinds: ["DFA"], open: () => {}, openMachine: () => {} });
    render(<AutomatonTraceActivity {...props(first("DFA"))} />);
    expect(toLab()).toBeTruthy();
    act(() => { withdraw?.(); });
    withdraw = null;
    expect(screen.queryByRole("button", { name: OPEN_LAB })).toBeNull();
  });
  it("a block that cannot be read: the note, no button", () => {
    withdraw = provideLabOpener({ kinds: ["DFA", "NFA", "PDA", "TM"], open: () => {}, openMachine: () => {} });
    render(<AutomatonTraceActivity {...props({ ...first("DFA"), config: { automaton: { kind: "DFA" } } })} />);
    expect(screen.getByRole("note").textContent).toContain("غير متوفر");
    expect(screen.queryByRole("button", { name: OPEN_LAB })).toBeNull();
  });
});

describe("B1 — the book's tool bar opens its lab with the simulator's machine", () => {
  for (const kind of ["DFA", "NFA", "PDA", "TM"] as const) {
    it("a " + kind + " simulator: the lab holds that machine and says it is a copy; its words wait in «كلمات كثيرة»", async () => {
      const block = first(kind), cfg = readAutomatonConfig(block.config)!;
      render(<><AutomatonTraceActivity {...props(block)} /><StudentToolDock studentTools={tools} labHandoff /></>);
      fireEvent.click(toLab());
      const panel = screen.getByTestId("tool-panel-automataLab");
      expect(panel.hidden).toBe(false);
      expect((await within(panel).findByTestId("alab-from-activity", {}, { timeout: 4000 })).textContent).toBe("فُتحت هنا نسخة من آلة المحاكاة في الكتاب. غيّرها وجرّب عليها ما تشاء: محاكاة الكتاب لا تتغيّر.");
      expect(labStates(panel)).toEqual(cfg.machine.states);
      expect((within(panel).getByLabelText("الأبجدية Σ") as HTMLInputElement).value).toBe(cfg.machine.alphabet.join(", "));
      expect((within(panel).getByLabelText(/^الكلمات/) as HTMLTextAreaElement).value).toBe(bookWordsText(cfg.words));
      // the lab's machine, read back through «احفظ ملف JSON» (a book's lab), is the simulator's machine
      let blob: Blob | null = null;
      vi.stubGlobal("URL", Object.assign(Object.create(URL), { createObjectURL: (b: Blob) => { blob = b; return "blob:x"; }, revokeObjectURL: () => {} }));
      vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
      fireEvent.click(within(panel).getByRole("button", { name: "احفظ ملف JSON" }));
      const file = JSON.parse(await blob!.text());
      expect(parts(readAutomatonConfig({ automaton: file.automaton })!.machine)).toEqual(parts(cfg.machine));
    });
  }
  it("what is changed in the lab does not change the simulator; a second simulator replaces the lab's machine and its words", async () => {
    const a = first("DFA"), b = ALL.filter(x => machineOf(x).kind === "NFA")[1];
    render(<><section data-testid="sim-a"><AutomatonTraceActivity {...props(a)} /></section><section data-testid="sim-b"><AutomatonTraceActivity {...props(b)} /></section><StudentToolDock studentTools={tools} labHandoff /></>);
    const simA = screen.getByTestId("sim-a"), before = simA.innerHTML;
    fireEvent.click(within(simA).getByRole("button", { name: OPEN_LAB }));
    const panel = screen.getByTestId("tool-panel-automataLab");
    await within(panel).findByTestId("alab-from-activity", {}, { timeout: 4000 });
    fireEvent.click(within(panel).getByRole("button", { name: /إضافة حالة/ }));
    expect(labStates(panel).length).toBe(machineOf(a).states.length + 1);
    expect(simA.innerHTML).toBe(before);
    expect(panel.contains(simA)).toBe(false);
    fireEvent.click(within(screen.getByTestId("sim-b")).getByRole("button", { name: OPEN_LAB }));
    expect(labStates(panel)).toEqual(machineOf(b).states);
    expect((within(panel).getByRole("radio", { name: "أوتومات منتهٍ غير حتمي" }) as HTMLInputElement).checked).toBe(true);
    expect((within(panel).getByLabelText(/^الكلمات/) as HTMLTextAreaElement).value).toBe(bookWordsText(readAutomatonConfig(b.config)!.words));
    expect(within(panel).getByTestId("alab-from-activity").textContent).toContain("آلة المحاكاة في الكتاب");
  });
  it("an exam page's tool bar (no hand-over) gives a simulator no button, whatever lab it holds", () => {
    render(<><AutomatonTraceActivity {...props(first("DFA"))} /><StudentToolDock studentTools={tools} /></>);
    expect(screen.queryByRole("button", { name: OPEN_LAB })).toBeNull();
  });
  it("the lab takes a book machine only of a kind it allows, and only one it can edit as it is", () => {
    const tm = machineOf(first("TM")), dfa = machineOf(first("DFA"));
    render(<AutomataLabTool config={{ id: "automataLab", kinds: ["DFA"] }} incoming={{ book: { machine: tm, words: ["a"] }, seq: 1 }} />);
    expect(screen.queryByTestId("alab-from-activity")).toBeNull();
    expect(labStates(screen.getByTestId("tool-automataLab"))).toEqual(["q0"]);
    expect((screen.getByLabelText(/^الكلمات/) as HTMLTextAreaElement).value).toBe("");
    cleanup();
    render(<AutomataLabTool config={{ id: "automataLab", kinds: ["DFA"] }} incoming={{ book: { machine: { ...dfa, states: [...dfa.states, "constructor"] } as Machine }, seq: 1 }} />);
    expect(screen.queryByTestId("alab-from-activity")).toBeNull();
    expect(labStates(screen.getByTestId("tool-automataLab"))).toEqual(["q0"]);
    cleanup();
    render(<AutomataLabTool config={{ id: "automataLab", kinds: ["DFA"] }} incoming={{ book: { machine: dfa, words: ["", "a"] }, seq: 1 }} />);
    expect(screen.getByTestId("alab-from-activity").textContent).toContain("آلة المحاكاة في الكتاب");
    expect(labStates(screen.getByTestId("tool-automataLab"))).toEqual(dfa.states);
    expect((screen.getByLabelText(/^الكلمات/) as HTMLTextAreaElement).value).toBe("ε\na");
  });
  it("a copy of the learner's own exercise machine keeps the words the learner wrote in the lab", async () => {
    const d: LabDraft = bookDraft({ machine: machineOf(first("DFA")) })!;
    const { rerender } = render(<AutomataLabTool config={{ id: "automataLab", kinds: ["DFA"] }} />);
    fireEvent.change(screen.getByLabelText(/^الكلمات/), { target: { value: "aab" } });
    rerender(<AutomataLabTool config={{ id: "automataLab", kinds: ["DFA"] }} incoming={{ draft: d, seq: 1 }} />);
    expect(screen.getByTestId("alab-from-activity").textContent).toContain("نسخة من آلتك في التمرين");
    expect((screen.getByLabelText(/^الكلمات/) as HTMLTextAreaElement).value).toBe("aab");
  });
});

describe("B1 — the push-down / Turing «صمّم الآلة» exercises", () => {
  const PDA_TASK = { intro: "صمّم أوتومات مكدّس حتميًا للغة aⁿbⁿ.", machine: "PDA", alphabet: ["a", "b"], maxStates: 4 };
  const block: SimulationBlock = { id: "md1", type: "simulation", origin: "teacher-enrichment", simulationType: "machine-design", version: 1, title: "صمّم الآلة",
    capabilities: { fullscreen: true, reset: true, interactive: true }, config: { task: PDA_TASK } };
  it("no lab for the kind: no button; with one: a COPY of the learner's machine, the press recorded, the exercise's machine as it was", () => {
    render(<MachineDesignActivity {...props(block)} />);
    expect(screen.queryByRole("button", { name: OPEN_LAB })).toBeNull();
    cleanup();
    withdraw = provideLabOpener({ kinds: ["DFA"], open: () => {} });
    render(<MachineDesignActivity {...props(block)} />);
    expect(screen.queryByRole("button", { name: OPEN_LAB })).toBeNull();
    cleanup(); withdraw();
    const open = vi.fn<(d: LabDraft) => void>(), events: LearningActivityEvent[] = [];
    withdraw = provideLabOpener({ kinds: ["PDA"], open });
    render(<MachineDesignActivity {...props(block, e => events.push(e))} />);
    fireEvent.click(screen.getByRole("button", { name: /إضافة حالة/ }));
    fireEvent.click(screen.getByRole("button", { name: "إضافة انتقال" }));
    fireEvent.change(screen.getByLabelText("الانتقال 1: يُكتب"), { target: { value: "S" } });
    fireEvent.click(toLab());
    expect(open).toHaveBeenCalledTimes(1);
    const d = open.mock.calls[0][0];
    expect([d.kind, d.states, d.alphabet, d.pda.length, d.pda[0].write]).toEqual(["PDA", ["q0", "q1"], ["a", "b"], 1, "S"]);
    expect(events.filter(e => e.type === "interaction" && e.name === "open-lab").length).toBe(1);
    d.states.push("qX"); d.pda[0].write = "ZZ"; d.pda.push({ ...d.pda[0] });                                              // the lab's copy is its own
    fireEvent.click(screen.getByRole("button", { name: /إضافة حالة/ }));                                                    // the exercise renders again
    expect((screen.getByLabelText("الانتقال 1: يُكتب") as HTMLInputElement).value).toBe("S");
    expect(screen.queryByLabelText("الانتقال 2: يُكتب")).toBeNull();
    expect(screen.queryByText("qX")).toBeNull();
  });
  it("the book's tool bar opens its lab with that copy and says it is the learner's", async () => {
    render(<><MachineDesignActivity {...props(block)} /><StudentToolDock studentTools={tools} labHandoff /></>);
    fireEvent.click(screen.getByRole("button", { name: /إضافة حالة/ }));
    fireEvent.click(toLab());
    const panel = screen.getByTestId("tool-panel-automataLab");
    expect((await within(panel).findByTestId("alab-from-activity", {}, { timeout: 4000 })).textContent).toContain("نسخة من آلتك في التمرين");
    expect(labStates(panel)).toEqual(["q0", "q1"]);
    expect((within(panel).getByRole("radio", { name: "أوتومات مكدّس" }) as HTMLInputElement).checked).toBe(true);
  });
});
