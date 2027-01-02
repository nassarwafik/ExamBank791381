// @vitest-environment happy-dom
// @vitest-environment-options {"settings":{"disableIframePageLoading":true}}
// CS-B3 (docs/enterprise-csharp-simulator-to-editor-csb.md §10; owner request 2026-12-11) — from a «مختبر المبنى» of «مبنى المعطيات» to
// the C# editor:
//   • «افتح في محرر C#» under EVERY lab of the course (15): it hands a STARTER program that builds the structure the lab starts with,
//     under the lab's own name, and prints it — written by the authoring tool and compiled by the real C# compiler
//     (scripts/ds-course/ds-course.proof.test.ts). The line under the button says what it is;
//   • it is the lab's FIRST structure, whatever the learner did in the lab since, and the lab does not change;
//   • only where the page's tool bar offers a C# editor that runs (a book; never an exam's bar); a lab without a program has no button.
import { describe, it, expect, afterEach, beforeAll, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, act } from "@testing-library/react";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import DsLabActivity, { LAB_TO_EDITOR_NOTE } from "./DsLabActivity";
import { TRACE_TO_EDITOR_NOTE } from "./TraceToEditor";
import { DS_PROGRAM_MAX, readDsLab } from "./ds";
import type { LearningActivityEvent } from "./engine";
import type { SimulationBlock } from "../content/types";
import StudentToolDock from "../../studentTools/StudentToolDock";
import { courseStudentTools } from "../../studentTools/courseTools";
import { provideCSharpOpener, type BookProgram } from "../../studentTools/csharpEditorHandoff";
import type { CSharpToolRunner } from "../../studentTools/csharpToolRun";
import { resetDeviceLabForTests, DESKTOP_QUERY } from "../../studentTools/deviceCSharpLab";

const CONTENT = join(process.cwd(), "api", "src", "data", "learning-content", "899271d");
type LabConfig = { structure: string; name?: string; program?: string };
/** Every lab of the served course, in the book's order. */
function labs(): SimulationBlock[] {
  const out: SimulationBlock[] = [];
  for (const f of readdirSync(CONTENT).filter(f => f.endsWith(".json")).sort()) {
    const mod = JSON.parse(readFileSync(join(CONTENT, f), "utf8")) as { lessons: { pages: { blocks: Record<string, unknown>[] }[] }[] };
    for (const lesson of mod.lessons) for (const page of lesson.pages) for (const b of page.blocks) {
      if (b.type === "simulation" && b.simulationType === "ds-lab") out.push(b as unknown as SimulationBlock);
    }
  }
  return out;
}
const LABS = labs();
const cfgOf = (b: SimulationBlock) => b.config as LabConfig;
const of = (structure: string) => LABS.filter(b => cfgOf(b).structure === structure);
const STACK = of("stack").find(b => cfgOf(b).name === "s" && cfgOf(b).program!.includes("s.Push(3);"))!;   // values 1, 2, 3
const TREE = of("tree")[0];

const runner: CSharpToolRunner = { where: "device", available: async () => true, run: async () => ({ status: "success", stdout: "", stderr: "" }) };
const BOOK = courseStudentTools("899271d");
const RUN = { version: 1, tools: [{ id: "csharpEditor", allowRun: true }] };
const WRITE_ONLY = { version: 1, tools: [{ id: "csharpEditor", allowRun: false }] };
const NAME = "افتح في محرر C#";

let withdraw: (() => void) | null = null;
beforeEach(() => vi.stubGlobal("matchMedia", vi.fn((q: string) => ({ matches: q === DESKTOP_QUERY, media: q, addEventListener() {}, removeEventListener() {} }))));
afterEach(() => { withdraw?.(); withdraw = null; cleanup(); resetDeviceLabForTests(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const shared = { courseId: "899271d", reducedMotion: false, fullscreen: false, commands: { reset: 0, replay: 0 } };
const Lab = ({ block, emit = () => {} }: { block: SimulationBlock; emit?: (e: LearningActivityEvent) => void }) => <DsLabActivity block={block} {...shared} emit={emit} />;
const provide = (opener: (p: BookProgram) => void) => { act(() => { withdraw = provideCSharpOpener(opener); }); };
const editorOf = async () => {
  const dialog = await screen.findByRole("dialog", { name: "محرر C#" });
  const tool = await within(dialog).findByTestId("csharp-editor-tool");
  return { tool, code: () => (within(tool).getByRole("textbox", { name: "كود C#" }) as HTMLTextAreaElement).value, input: () => (tool.querySelector(".stt-cs-input") as HTMLTextAreaElement).value };
};
const proofs = JSON.parse(readFileSync(join(process.cwd(), "scripts", "ds-course", "proofs.json"), "utf8")) as { editor: Record<string, { sha: string; out: string; error?: string }> };

// TR1 — the lazy chunk these cases open is loaded once here, before them: a cold first import (module transform) took ~0.5 s idle
// and ~1 s with the machine busy, the whole default bound of the `findBy` that waits for the opened editor / dialog.
beforeAll(async () => { await import("../../studentTools/CSharpEditorTool"); });

describe("CS-B3 — the course's labs carry a starter program", () => {
  it("the book's tool bar offers a C# editor that runs; 15 labs — every one with a program the activity reads", () => {
    expect(BOOK?.tools.find(t => t.id === "csharpEditor")).toMatchObject({ allowRun: true });
    expect(LABS).toHaveLength(15);
    expect([of("stack").length, of("queue").length, of("chain").length, of("tree").length, of("bst").length]).toEqual([2, 2, 5, 3, 3]);
    for (const b of LABS) {
      const program = cfgOf(b).program;
      expect(typeof program === "string" && program.trim().length > 0 && program.length <= DS_PROGRAM_MAX, b.id).toBe(true);
      expect(readDsLab(b.config)?.program, b.id).toBe(program);
      expect(program, b.id).toMatch(/\bstatic\s+void\s+Main\s*\(/);
    }
    expect(new Set(LABS.map(b => cfgOf(b).program)).size).toBe(15);
  });

  it("a stack's and a queue's starter prints the very line the lab shows at its start (the real compiler's recorded output)", () => {
    const bySha = new Map(Object.values(proofs.editor).map(r => [r.sha, r]));
    for (const b of [...of("stack"), ...of("queue")]) {
      const r = render(<Lab block={b} />);
      const line = /← \[(.*)\]$/.exec(r.container.querySelector(".learning-ds-info")!.textContent ?? "");
      expect(line, b.id).toBeTruthy();
      const record = bySha.get(createHash("sha256").update(cfgOf(b).program!).digest("hex"));   // the proof of this very text
      expect(record, b.id + ": no compiler record of this program").toBeTruthy();
      expect([record!.error, record!.out], b.id).toEqual([undefined, "[" + line![1] + "]\n"]);
      expect(cfgOf(b).program, b.id).toContain("Console.WriteLine(" + readDsLab(b.config)!.name + ");");
      r.unmount();
    }
  });
});

describe("CS-B3 — the button under a lab", () => {
  it("only while the page's tool bar gives an opener; inside the lab, with the lab's own line", () => {
    const r = render(<Lab block={STACK} />);
    expect(screen.queryByRole("button", { name: NAME })).toBeNull();
    provide(() => {});
    const row = screen.getByTestId("trace-to-editor");
    expect(r.container.querySelector(".learning-ds-lab")!.contains(row)).toBe(true);
    expect(within(row).getByRole("button", { name: NAME })).toBeTruthy();
    expect(row.textContent).toBe(NAME + LAB_TO_EDITOR_NOTE);
    expect(LAB_TO_EDITOR_NOTE).toBe("برنامج يبني هذا المبنى كما يبدأ هنا ويطبعه: شغّله وأكمله كما تشاء. المختبر هنا لا يتغيّر.");
    expect(row.textContent).not.toContain(TRACE_TO_EDITOR_NOTE);
    act(() => { withdraw?.(); withdraw = null; });
    expect(screen.queryByRole("button", { name: NAME })).toBeNull();
  });

  it("hands the starter program alone — no input, no example place — and records the press", () => {
    const opened = vi.fn(), events: LearningActivityEvent[] = [];
    provide(opened);
    render(<Lab block={STACK} emit={e => events.push(e)} />);
    fireEvent.click(screen.getByRole("button", { name: NAME }));
    expect(opened).toHaveBeenCalledTimes(1);
    expect(opened).toHaveBeenCalledWith({ source: cfgOf(STACK).program });
    expect(Object.keys(opened.mock.calls[0][0])).toEqual(["source"]);
    expect(events).toEqual([{ type: "interaction", activityId: STACK.id, name: "open-editor" }]);
  });

  it("every lab of the course hands its own program", () => {
    for (const b of LABS) {
      const opened = vi.fn();
      provide(opened);
      const r = render(<Lab block={b} />);
      fireEvent.click(screen.getByRole("button", { name: NAME }));
      expect(opened.mock.calls[0][0], b.id).toEqual({ source: cfgOf(b).program });
      r.unmount();
      act(() => { withdraw?.(); withdraw = null; });
    }
  });

  it("it is the lab's first structure: after the learner worked in the lab the same program is handed, and the lab keeps what they did", () => {
    const opened = vi.fn();
    provide(opened);
    const r = render(<Lab block={STACK} />);
    const info = () => r.container.querySelector(".learning-ds-info")!.textContent;
    expect(info()).toContain("[3,2,1]");
    fireEvent.click(screen.getByRole("button", { name: /^Pop/ }));
    fireEvent.change(screen.getByLabelText("القيمة"), { target: { value: "9" } });
    fireEvent.click(screen.getByRole("button", { name: /^Push/ }));
    expect(info()).toContain("[9,2,1]");
    const log = () => [...r.container.querySelectorAll(".learning-ds-log .learning-trace-linecode")].map(e => e.textContent);
    const done = log();
    expect(done).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: NAME }));
    expect(opened).toHaveBeenCalledWith({ source: cfgOf(STACK).program });
    expect(cfgOf(STACK).program).toContain("s.Push(3);");
    expect(cfgOf(STACK).program).not.toContain("s.Push(9);");
    expect(info()).toContain("[9,2,1]");
    expect(log()).toEqual(done);
  });

  it("a lab without a program — or with one that is not a bounded text — is shown as before, with no button", () => {
    provide(() => {});
    const { program: _dropped, ...without } = STACK.config as Record<string, unknown>;
    for (const config of [without, { ...without, program: 7 }, { ...without, program: "   \n" }, { ...without, program: "x".repeat(DS_PROGRAM_MAX + 1) }]) {
      const r = render(<Lab block={{ ...STACK, config }} />);
      expect(r.container.querySelector(".learning-ds-lab .learning-ds-info")!.textContent, JSON.stringify((config as Record<string, unknown>).program)).toContain("[3,2,1]");
      expect(screen.queryByRole("button", { name: NAME })).toBeNull();
      r.unmount();
    }
    for (const [block, config] of [[STACK, { ...without, program: "x".repeat(DS_PROGRAM_MAX) }], [TREE, { ...(TREE.config as Record<string, unknown>), program: "static void Main() { }" }]] as const) {
      const ok = render(<Lab block={{ ...block, config }} />);
      expect(screen.getByRole("button", { name: NAME })).toBeTruthy();
      ok.unmount();
    }
    // a tree lab without one, too
    const { program: _t, ...bare } = TREE.config as Record<string, unknown>;
    const r = render(<Lab block={{ ...TREE, config: bare }} />);
    expect(r.container.querySelector(".learning-ds-lab")).toBeTruthy();
    expect(screen.queryByRole("button", { name: NAME })).toBeNull();
  });
});

describe("CS-B3 — the tool bar", () => {
  it("the book's bar: the starter opens in the editor with no input — a copy, said; the lab does not change", async () => {
    const { container } = render(<><div data-testid="lab"><Lab block={STACK} /></div><StudentToolDock studentTools={BOOK} csharpRunner={runner} csharpDraftKey="cs-draft-csb3" labHandoff /></>);
    fireEvent.click(screen.getByRole("button", { name: /^Pop/ }));
    const before = screen.getByTestId("lab").innerHTML;
    fireEvent.click(screen.getByRole("button", { name: NAME }));
    const ed = await editorOf();
    expect(ed.code()).toBe(cfgOf(STACK).program);
    expect(ed.input()).toBe("");
    expect(within(ed.tool).getByTestId("csharp-book-example").textContent).toBe("مثال من الكتاب: نسخة تعمل عليها، والكتاب لا يتغيّر.");
    fireEvent.change(within(ed.tool).getByRole("textbox", { name: "كود C#" }), { target: { value: ed.code() + "\n// mine" } });
    expect(screen.getByTestId("lab").innerHTML).toBe(before);
    expect(container.querySelectorAll("[data-testid='trace-to-editor']")).toHaveLength(1);
  });

  it("a starter handed outside a book's page (no page id) keeps no columns for a class", async () => {
    render(<><Lab block={TREE} /><StudentToolDock studentTools={BOOK} csharpRunner={runner} csharpDraftKey="cs-draft-csb3b" labHandoff /></>);
    fireEvent.click(screen.getByRole("button", { name: NAME }));
    const ed = await editorOf();
    expect(ed.code()).toBe(cfgOf(TREE).program);
    expect(within(ed.tool).queryByText(/أعمدة الجدول لطلاب صفّي/)).toBeNull();
  });

  it("never in an exam's bar, nor where the editor only writes", () => {
    const exam = render(<><Lab block={STACK} /><StudentToolDock studentTools={RUN} csharpRunner={runner} labHandoff={false} /></>);
    expect(screen.queryByRole("button", { name: NAME })).toBeNull();
    exam.unmount();
    render(<><Lab block={STACK} /><StudentToolDock studentTools={WRITE_ONLY} csharpRunner={runner} labHandoff /></>);
    expect(screen.queryByRole("button", { name: NAME })).toBeNull();
  });
});
