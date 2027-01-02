// @vitest-environment happy-dom
// @vitest-environment-options {"settings":{"disableIframePageLoading":true}}
// CS-B2 (docs/enterprise-csharp-simulator-to-editor-csb.md §9; owner request 2026-12-11) — from a simulator of «مبنى المعطيات» to the
// C# editor:
//   • «افتح في محرر C#» under EVERY trace of the course («تتبّع البرنامج على مبنى المعطيات», 152) and under the trace of every solution
//     window (68): it hands the WHOLE program the trace ran — the shown code, the helpers it calls and the call itself as Main, written
//     by the authoring tool and compiled by the real C# compiler (scripts/ds-course/ds-course.proof.test.ts) — with its input;
//   • only where the page's tool bar offers a C# editor that runs (a book; never an exam's bar); a trace without a program has no button;
//   • the solution window closes when its program is handed, so the editor is in reach; the trace and the window never change.
import INV from "../../../scripts/ds-course/inventory.json";
import { describe, it, expect, afterEach, beforeAll, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, act } from "@testing-library/react";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import DsTraceActivity from "./DsTraceActivity";
import DsSolutionActivity from "./DsSolutionActivity";
import { DS_PROGRAM_MAX, readDsSolution, readDsTrace } from "./ds";
import type { LearningActivityEvent } from "./engine";
import type { GuidedBlock, SimulationBlock } from "../content/types";
import StudentToolDock from "../../studentTools/StudentToolDock";
import { courseStudentTools } from "../../studentTools/courseTools";
import { provideCSharpOpener, type BookProgram } from "../../studentTools/csharpEditorHandoff";
import type { CSharpToolRunner } from "../../studentTools/csharpToolRun";
import { resetDeviceLabForTests, DESKTOP_QUERY } from "../../studentTools/deviceCSharpLab";

const CONTENT = join(process.cwd(), "api", "src", "data", "learning-content", "899271d");
type TraceConfig = { code: string; program?: string; stdin?: string };
/** Every trace simulator and every solution window of the served course, in the book's order. */
function blocks(): { traces: SimulationBlock[]; solutions: GuidedBlock[] } {
  const traces: SimulationBlock[] = [], solutions: GuidedBlock[] = [];
  for (const f of readdirSync(CONTENT).filter(f => f.endsWith(".json")).sort()) {
    const mod = JSON.parse(readFileSync(join(CONTENT, f), "utf8")) as { lessons: { pages: { blocks: Record<string, unknown>[] }[] }[] };
    for (const lesson of mod.lessons) for (const page of lesson.pages) for (const b of page.blocks) {
      if (b.type === "simulation" && b.simulationType === "ds-trace") traces.push(b as unknown as SimulationBlock);
      if (b.type === "guided" && b.guidedType === "ds-solution") solutions.push(b as unknown as GuidedBlock);
    }
  }
  return { traces, solutions };
}
const { traces: TRACES, solutions: SOLUTIONS } = blocks();
const cfgOf = (b: SimulationBlock) => b.config as TraceConfig;
const traceOf = (b: GuidedBlock) => (b.config as { trace?: TraceConfig }).trace;
const TRACED_SOLUTIONS = SOLUTIONS.filter(b => traceOf(b));
const DRIVEN = TRACES.find(b => cfgOf(b).program !== cfgOf(b).code && cfgOf(b).stdin === undefined)!;
const WITH_INPUT = TRACES.find(b => cfgOf(b).stdin !== undefined)!;

const runner: CSharpToolRunner = { where: "device", available: async () => true, run: async () => ({ status: "success", stdout: "", stderr: "" }) };
const BOOK = courseStudentTools("899271d");
const RUN = { version: 1, tools: [{ id: "csharpEditor", allowRun: true }] };
const WRITE_ONLY = { version: 1, tools: [{ id: "csharpEditor", allowRun: false }] };
const NAME = "افتح في محرر C#";

let withdraw: (() => void) | null = null;
beforeEach(() => vi.stubGlobal("matchMedia", vi.fn((q: string) => ({ matches: q === DESKTOP_QUERY, media: q, addEventListener() {}, removeEventListener() {} }))));
afterEach(() => { withdraw?.(); withdraw = null; cleanup(); resetDeviceLabForTests(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const shared = { courseId: "899271d", reducedMotion: false, fullscreen: false, commands: { reset: 0, replay: 0 } };
const Trace = ({ block, emit = () => {} }: { block: SimulationBlock; emit?: (e: LearningActivityEvent) => void }) => <DsTraceActivity block={block} {...shared} emit={emit} />;
const Solution = ({ block, emit = () => {} }: { block: GuidedBlock; emit?: (e: LearningActivityEvent) => void }) => <DsSolutionActivity block={block} {...shared} emit={emit} />;
const provide = (opener: (p: BookProgram) => void) => { act(() => { withdraw = provideCSharpOpener(opener); }); };
const editorOf = async () => {
  const dialog = await screen.findByRole("dialog", { name: "محرر C#" });
  const tool = await within(dialog).findByTestId("csharp-editor-tool");
  return { tool, code: () => (within(tool).getByRole("textbox", { name: "كود C#" }) as HTMLTextAreaElement).value, input: () => (tool.querySelector(".stt-cs-input") as HTMLTextAreaElement).value };
};

// TR1 — the lazy chunk these cases open is loaded once here, before them: a cold first import (module transform) took ~0.5 s idle
// and ~1 s with the machine busy, the whole default bound of the `findBy` that waits for the opened editor / dialog.
beforeAll(async () => { await import("../../studentTools/CSharpEditorTool"); });

describe("CS-B2 — the course's traces carry their whole program", () => {
  it("the book's tool bar offers a C# editor that runs; every trace and every solution trace comes with a program the reader reads", () => {
    expect(BOOK?.tools.some(t => t.id === "csharpEditor" && t.allowRun === true)).toBe(true);
    expect(TRACES).toHaveLength(INV.traces);
    expect(TRACED_SOLUTIONS).toHaveLength(INV.tracedSolutions);
    for (const b of TRACES) expect(readDsTrace(b.config)?.program, b.id).toBe(cfgOf(b).program);
    for (const b of TRACED_SOLUTIONS) expect(readDsSolution(b.config)?.trace?.program, b.id).toBe(traceOf(b)!.program);
    for (const c of [...TRACES.map(cfgOf), ...TRACED_SOLUTIONS.map(b => traceOf(b)!)]) {
      expect(c.program).toMatch(/static\s+void\s+Main\s*\(/);
      expect(c.program!.replace(/\s+/g, "")).toContain(c.code.replace(/\s+/g, ""));   // the shown code is in it, whole and in order
    }
  });

  it("a trace that runs a hidden call: its program is the shown code and a Main; the others show their own Main", () => {
    const own = TRACES.filter(b => /static\s+void\s+Main\s*\(/.test(cfgOf(b).code));
    expect(own).toHaveLength(INV.ownMain);
    expect(TRACES.filter(b => cfgOf(b).program === cfgOf(b).code)).toHaveLength(INV.ownMain - 5);   // 5 of them call helpers the page prints elsewhere
    for (const b of TRACES) if (!own.includes(b)) expect(cfgOf(b).program, b.id).not.toBe(cfgOf(b).code);
  });
});

describe("CS-B2 — the button under a trace of «مبنى المعطيات»", () => {
  it("only while the page's tool bar gives an opener; with its line", () => {
    render(<Trace block={DRIVEN} />);
    expect(screen.queryByRole("button", { name: NAME })).toBeNull();
    provide(() => {});
    const row = screen.getByTestId("trace-to-editor");
    expect(within(row).getByRole("button", { name: NAME })).toBeTruthy();
    expect(row.textContent).toContain("نسخة من هذا البرنامج للتجربة: شغّله وغيّره كما تشاء. المحاكاة هنا لا تتغيّر.");
    act(() => { withdraw?.(); withdraw = null; });
    expect(screen.queryByRole("button", { name: NAME })).toBeNull();
  });

  it("hands the whole program (not the shown code alone), no example place — and records the press", () => {
    const opened = vi.fn(), events: LearningActivityEvent[] = [];
    provide(opened);
    render(<Trace block={DRIVEN} emit={e => events.push(e)} />);
    fireEvent.click(screen.getByRole("button", { name: NAME }));
    expect(opened).toHaveBeenCalledTimes(1);
    expect(opened).toHaveBeenCalledWith({ source: cfgOf(DRIVEN).program });
    expect(cfgOf(DRIVEN).program).not.toBe(cfgOf(DRIVEN).code);
    expect(events).toEqual([{ type: "interaction", activityId: DRIVEN.id, name: "open-editor" }]);
  });

  it("hands the input the trace was recorded with", () => {
    const opened = vi.fn();
    provide(opened);
    render(<Trace block={WITH_INPUT} />);
    fireEvent.click(screen.getByRole("button", { name: NAME }));
    expect(opened).toHaveBeenCalledWith({ source: cfgOf(WITH_INPUT).program, stdin: cfgOf(WITH_INPUT).stdin });
    expect(cfgOf(WITH_INPUT).stdin).toBeTruthy();
  });

  // one test for each: the book grows, and a single test over all of them would near its time limit
  it.each(TRACES.map(b => [b.id, b] as const))("every trace of the course hands its own program — %s", (_, b) => {
    const opened = vi.fn();
    provide(opened);
    const r = render(<Trace block={b} />);
    fireEvent.click(screen.getByRole("button", { name: NAME }));
    expect(opened.mock.calls[0][0], b.id).toEqual({ source: cfgOf(b).program, ...(cfgOf(b).stdin !== undefined ? { stdin: cfgOf(b).stdin } : {}) });
    r.unmount();
    act(() => { withdraw?.(); withdraw = null; });
  });

  it("a trace without a program — or with one that is not a bounded text — is shown as before, with no button", () => {
    provide(() => {});
    const { program: _dropped, ...without } = DRIVEN.config as Record<string, unknown>;
    for (const config of [without, { ...without, program: 7 }, { ...without, program: "   \n" }, { ...without, program: "x".repeat(DS_PROGRAM_MAX + 1) }]) {
      const r = render(<Trace block={{ ...DRIVEN, config }} />);
      expect(r.container.querySelector(".learning-ds-trace, .learning-trace-code"), JSON.stringify(config.program)).toBeTruthy();
      expect(screen.queryByRole("button", { name: NAME })).toBeNull();
      r.unmount();
    }
    const ok = render(<Trace block={{ ...DRIVEN, config: { ...without, program: "x".repeat(DS_PROGRAM_MAX) } }} />);
    expect(screen.getByRole("button", { name: NAME })).toBeTruthy();
    ok.unmount();
  });
});

describe("CS-B2 — the tool bar", () => {
  it("the book's bar: the trace's program opens in the editor — a copy, said; the trace does not change", async () => {
    const { container } = render(<><div data-testid="sim"><Trace block={DRIVEN} /></div><StudentToolDock studentTools={BOOK} csharpRunner={runner} csharpDraftKey="cs-draft-csb2" labHandoff /></>);
    const before = screen.getByTestId("sim").innerHTML;
    fireEvent.click(screen.getByRole("button", { name: NAME }));
    const ed = await editorOf();
    expect(ed.code()).toBe(cfgOf(DRIVEN).program);
    expect(ed.input()).toBe("");
    expect(within(ed.tool).getByTestId("csharp-book-example").textContent).toBe("مثال من الكتاب: نسخة تعمل عليها، والكتاب لا يتغيّر.");
    fireEvent.change(within(ed.tool).getByRole("textbox", { name: "كود C#" }), { target: { value: ed.code() + "\n// mine" } });
    expect(screen.getByTestId("sim").innerHTML).toBe(before);
    expect(container.querySelectorAll("[data-testid='trace-to-editor']")).toHaveLength(1);
  });

  it("the input arrives with the program", async () => {
    render(<><Trace block={WITH_INPUT} /><StudentToolDock studentTools={RUN} csharpRunner={runner} labHandoff /></>);
    fireEvent.click(screen.getByRole("button", { name: NAME }));
    const ed = await editorOf();
    expect(ed.code()).toBe(cfgOf(WITH_INPUT).program);
    expect(ed.input()).toBe(cfgOf(WITH_INPUT).stdin);
  });

  it("never in an exam's bar, nor where the editor only writes", () => {
    const exam = render(<><Trace block={DRIVEN} /><StudentToolDock studentTools={RUN} csharpRunner={runner} labHandoff={false} /></>);
    expect(screen.queryByRole("button", { name: NAME })).toBeNull();
    exam.unmount();
    render(<><Trace block={DRIVEN} /><StudentToolDock studentTools={WRITE_ONLY} csharpRunner={runner} labHandoff /></>);
    expect(screen.queryByRole("button", { name: NAME })).toBeNull();
  });
});

describe("CS-B2 — the solution window", () => {
  const SOLVED = TRACED_SOLUTIONS[0];

  it("the button is inside the window, under the solution's trace, only with an opener", () => {
    render(<Solution block={SOLVED} />);
    expect(screen.queryByRole("button", { name: NAME })).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "الحل" }));
    expect(screen.queryByRole("button", { name: NAME })).toBeNull();
    provide(() => {});
    expect(within(screen.getByRole("dialog")).getByRole("button", { name: NAME })).toBeTruthy();
  });

  it("hands the solution's whole program, records the press, and the window closes", () => {
    const opened = vi.fn(), events: LearningActivityEvent[] = [];
    provide(opened);
    render(<Solution block={SOLVED} emit={e => events.push(e)} />);
    expect(screen.queryByRole("button", { name: NAME })).toBeNull();   // nothing before the window is opened
    fireEvent.click(screen.getByRole("button", { name: "الحل" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: NAME }));
    const t = traceOf(SOLVED)!;
    expect(opened).toHaveBeenCalledWith({ source: t.program, ...(t.stdin !== undefined ? { stdin: t.stdin } : {}) });
    expect(events.map(e => e.type === "interaction" && e.name)).toEqual(["solution-open", "open-editor"]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("a solution trace recorded with input hands that input", () => {
    const opened = vi.fn();
    provide(opened);
    const config = SOLVED.config as { trace: Record<string, unknown> };
    render(<Solution block={{ ...SOLVED, config: { ...config, trace: { ...config.trace, stdin: "4\n2" } } }} />);
    fireEvent.click(screen.getByRole("button", { name: "الحل" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: NAME }));
    expect(opened).toHaveBeenCalledWith({ source: traceOf(SOLVED)!.program, stdin: "4\n2" });
  });

  // one test for each: the book grows, and a single test over all of them would near its time limit
  it.each(TRACED_SOLUTIONS.map(b => [b.id, b] as const))("every solution trace of the course hands its own program — %s", (_, b) => {
    const opened = vi.fn();
    provide(opened);
    const r = render(<Solution block={b} />);
    fireEvent.click(screen.getByRole("button", { name: "الحل" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: NAME }));
    const t = traceOf(b)!;
    expect(opened.mock.calls[0][0], b.id).toEqual({ source: t.program, ...(t.stdin !== undefined ? { stdin: t.stdin } : {}) });
    r.unmount();
    act(() => { withdraw?.(); withdraw = null; });
  });

  it("the book's bar: from the window to the editor — the window closed, the program in the editor", async () => {
    render(<><Solution block={SOLVED} /><StudentToolDock studentTools={BOOK} csharpRunner={runner} csharpDraftKey="cs-draft-csb2" labHandoff /></>);
    fireEvent.click(screen.getByRole("button", { name: "الحل" }));
    fireEvent.click(screen.getByRole("button", { name: NAME }));
    const ed = await editorOf();
    expect(ed.code()).toBe(traceOf(SOLVED)!.program);
    expect(screen.getAllByRole("dialog")).toHaveLength(1);   // the editor's panel only: the solution window is closed
  });

  it("a solution without a trace has no button", () => {
    const plain = SOLUTIONS.find(b => !traceOf(b));
    expect(plain).toBeTruthy();
    provide(() => {});
    render(<Solution block={plain!} />);
    fireEvent.click(screen.getByRole("button", { name: "الحل" }));
    expect(screen.queryByRole("button", { name: NAME })).toBeNull();
  });
});
