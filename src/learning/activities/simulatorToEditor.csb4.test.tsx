// @vitest-environment happy-dom
// @vitest-environment-options {"settings":{"disableIframePageLoading":true}}
// CS-B4 (docs/enterprise-csharp-simulator-to-editor-csb.md §11; owner request 2026-12-11) — the trace-table columns a class's teacher
// keeps (V27b) with the program of a SIMULATOR:
//   • on a book's page, «افتح في محرر C#» under a simulator hands the simulator's PLACE too (the page and the block), as a code block's
//     button does — so the editor offers «أعمدة الجدول لطلاب صفّي…» to the teacher and «استعد ما اختاره المعلّم» to a student;
//   • the page id comes from the book's reader through the activity host; an exam's activity host passes none, so no place is handed;
//   • every place a simulator of the two books hands is one the SERVER accepts, and the server accepts no simulator that hands none.
import INV from "../../../scripts/ds-course/inventory.json";
import { describe, it, expect, afterEach, beforeAll, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, act } from "@testing-library/react";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import CSharpTraceActivity from "./CSharpTraceActivity";
import DsTraceActivity from "./DsTraceActivity";
import DsSolutionActivity from "./DsSolutionActivity";
import DsLabActivity from "./DsLabActivity";
import LearningActivityHost from "./LearningActivityHost";
import TraceToEditor from "./TraceToEditor";
import type { LearningActivityProps } from "./engine";
import LearningPageRenderer, { type ReaderPageHeader } from "../reader/LearningPageRenderer";
import AssessmentActivityHost from "../../AssessmentActivityHost";
import { assessmentActivityRegistry } from "../../assessmentActivity";
import type { ActivityBlock, ContentPage } from "../content/types";
import StudentToolDock from "../../studentTools/StudentToolDock";
import { courseStudentTools } from "../../studentTools/courseTools";
import { exampleKey, placeOf, provideCSharpOpener, type BookProgram } from "../../studentTools/csharpEditorHandoff";
import type { ColumnsKeeper } from "../../studentTools/bookTraceColumnsClient";
import type { CSharpToolRunner } from "../../studentTools/csharpToolRun";
import { resetDeviceLabForTests, DESKTOP_QUERY } from "../../studentTools/deviceCSharpLab";

const server = createRequire(import.meta.url)("../../../api/src/lib/learning-content.js") as {
  csharpExampleModule: (courseId: string, moduleIds: string[], key: string) => string | null;
  opensInEditor: (block: unknown) => boolean;
};
const CONTENT = join(process.cwd(), "api", "src", "data", "learning-content");
type Raw = Record<string, unknown> & { id: string; type: string };
type Placed = { key: string; pageId: string; moduleId: string; block: Raw; page: ContentPage };
/** Every top-level block of every page of a served book, with its page and module. */
function blocksOf(book: string): Placed[] {
  const out: Placed[] = [];
  for (const f of readdirSync(join(CONTENT, book)).filter(f => f.endsWith(".json")).sort()) {
    const mod = JSON.parse(readFileSync(join(CONTENT, book, f), "utf8")) as { lessons: { pages: (ContentPage & { blocks: Raw[] })[] }[] };
    for (const lesson of mod.lessons) for (const page of lesson.pages) for (const block of page.blocks) {
      out.push({ key: page.id + "/" + block.id, pageId: page.id, moduleId: f.replace(/\.json$/, ""), block, page });
    }
  }
  return out;
}
const DS = blocksOf("899271d"), CS = blocksOf("899371");
const modulesOf = (blocks: Placed[]) => [...new Set(blocks.map(b => b.moduleId))];
const is = (type: string, name: string) => (p: Placed) => p.block.type === type && (p.block.simulationType ?? p.block.guidedType) === name;
const DS_TRACES = DS.filter(is("simulation", "ds-trace"));
const DS_SOLUTIONS = DS.filter(is("guided", "ds-solution"));
const DS_TRACED_SOLUTIONS = DS_SOLUTIONS.filter(p => (p.block.config as { trace?: unknown }).trace);
const DS_LABS = DS.filter(is("simulation", "ds-lab"));
const CS_TRACES = CS.filter(is("simulation", "csharp-trace"));

const runner: CSharpToolRunner = { where: "device", available: async () => true, run: async () => ({ status: "success", stdout: "", stderr: "" }) };
const BOOK = courseStudentTools("899271d");
const RUN = { version: 1, tools: [{ id: "csharpEditor", allowRun: true }] };
const NAME = "افتح في محرر C#";

let withdraw: (() => void) | null = null;
beforeEach(() => vi.stubGlobal("matchMedia", vi.fn((q: string) => ({ matches: q === DESKTOP_QUERY, media: q, addEventListener() {}, removeEventListener() {} }))));
afterEach(() => { withdraw?.(); withdraw = null; cleanup(); resetDeviceLabForTests(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const provide = (opener: (p: BookProgram) => void) => { act(() => { withdraw = provideCSharpOpener(opener); }); };
const shared = { reducedMotion: false, fullscreen: false, commands: { reset: 0, replay: 0 }, emit: () => {} };
type Activity = (props: LearningActivityProps) => React.ReactNode;
const KINDS: [string, Activity, Placed[], boolean][] = [
  ["«تتبّع البرنامج خطوة خطوة» (899371)", CSharpTraceActivity as Activity, CS_TRACES, false],
  ["«تتبّع البرنامج على مبنى المعطيات»", DsTraceActivity as Activity, DS_TRACES, false],
  ["نافذة «الحل» بتتبّع", DsSolutionActivity as Activity, DS_TRACED_SOLUTIONS, true],
  ["«مختبر المبنى»", DsLabActivity as Activity, DS_LABS, false],
];
/** Render one activity as its file exports it and press its button (a solution's is inside its window). */
function press(Comp: Activity, p: Placed, pageId: string | undefined, window: boolean) {
  const courseId = p.moduleId.split("-")[0];
  const r = render(<Comp block={p.block as unknown as ActivityBlock} courseId={courseId} {...shared} pageId={pageId} />);
  if (window) fireEvent.click(screen.getByRole("button", { name: "الحل" }));
  fireEvent.click(screen.getByRole("button", { name: NAME }));
  return r;
}
const editorOf = async () => {
  const dialog = await screen.findByRole("dialog", { name: "محرر C#" });
  return within(dialog).findByTestId("csharp-editor-tool");
};

// TR1 — the lazy chunk these cases open is loaded once here, before them: a cold first import (module transform) took ~0.5 s idle
// and ~1 s with the machine busy, the whole default bound of the `findBy` that waits for the opened editor / dialog.
beforeAll(async () => { await import("../../studentTools/CSharpEditorTool"); });

describe("CS-B4 — the place a simulator hands", () => {
  it("placeOf: the page and the block; nothing without a page", () => {
    expect(placeOf("p1", "b1")).toEqual({ pageId: "p1", blockId: "b1" });
    expect(placeOf(undefined, "b1")).toBeUndefined();
    expect(placeOf("", "b1")).toBeUndefined();
  });

  it("the shared row hands the place it is given beside the program and its input — and none when given none", () => {
    const opened = vi.fn();
    provide(opened);
    const r = render(<TraceToEditor source="class A { }" stdin="4" place={{ pageId: "p1", blockId: "b1" }} />);
    fireEvent.click(screen.getByRole("button", { name: NAME }));
    expect(opened).toHaveBeenLastCalledWith({ source: "class A { }", stdin: "4", example: { pageId: "p1", blockId: "b1" } });
    r.unmount();
    render(<TraceToEditor source="class A { }" />);
    fireEvent.click(screen.getByRole("button", { name: NAME }));
    expect(opened).toHaveBeenLastCalledWith({ source: "class A { }" });
    expect("example" in opened.mock.calls[1][0]).toBe(false);
  });

  it.each(KINDS)("%s: on a page it hands { pageId, its own block id }; without a page, no place", (_name, Comp, blocks, window) => {
    expect(blocks.length).toBeGreaterThan(0);
    const p = blocks[0];
    const opened = vi.fn();
    provide(opened);
    const on = press(Comp, p, p.pageId, window);
    expect(opened).toHaveBeenCalledTimes(1);
    expect(opened.mock.calls[0][0].example).toEqual({ pageId: p.pageId, blockId: p.block.id });
    expect(exampleKey(opened.mock.calls[0][0].example)).toBe(p.key);
    on.unmount();
    press(Comp, p, undefined, window);
    expect(opened).toHaveBeenCalledTimes(2);
    expect("example" in opened.mock.calls[1][0]).toBe(false);
    expect(opened.mock.calls[1][0].source).toBe(opened.mock.calls[0][0].source);     // the same program either way
  });
});

describe("CS-B4 — the page id reaches the activity from the book's reader only", () => {
  const header = (p: Placed): ReaderPageHeader => ({ courseId: p.moduleId.split("-")[0], pageTitle: p.page.title, moduleTitle: "الوحدة", lessonTitle: "الدرس", position: { index: 1, total: 1 }, source: p.page.source });

  it("the reader: each kind of simulator on its real page hands that page and its block", async () => {
    for (const [name, , blocks] of KINDS) {
      const p = blocks[0];
      const opened = vi.fn();
      provide(opened);
      const r = render(<LearningPageRenderer header={header(p)} body={{ kind: "ready", page: p.page }} />);
      if (p.block.type === "guided") {   // its own window: the page's solution windows stand in the page's order
        const mine = p.page.blocks.filter(b => b.type === "guided" && (b as unknown as Raw).guidedType === "ds-solution").findIndex(b => b.id === p.block.id);
        await vi.waitFor(() => expect(screen.getAllByRole("button", { name: "الحل" }).length).toBeGreaterThan(mine));
        fireEvent.click(screen.getAllByRole("button", { name: "الحل" })[mine]);
      }
      const buttons = await screen.findAllByRole("button", { name: NAME });
      // a page may hold code blocks and several simulators: press each button of the page and look for this block's hand-over
      for (const b of buttons) fireEvent.click(b);
      const places = opened.mock.calls.map(c => (c[0] as BookProgram).example);
      expect(places.every(e => e && e.pageId === p.pageId), name).toBe(true);
      expect(places.map(e => e!.blockId), name).toContain(p.block.id);
      r.unmount();
      act(() => { withdraw?.(); withdraw = null; });
    }
  });

  it("the activity host passes the page id it is given untouched, and none when it has none", async () => {
    const p = DS_TRACES[0];
    const opened = vi.fn();
    provide(opened);
    const on = render(<LearningActivityHost block={p.block as unknown as ActivityBlock} courseId="899271d" pageId={p.pageId} />);
    fireEvent.click(await screen.findByRole("button", { name: NAME }));
    expect(opened.mock.calls[0][0].example).toEqual({ pageId: p.pageId, blockId: p.block.id });
    on.unmount();
    render(<LearningActivityHost block={p.block as unknown as ActivityBlock} courseId="899271d" />);
    fireEvent.click(await screen.findByRole("button", { name: NAME }));
    expect("example" in opened.mock.calls[1][0]).toBe(false);
  });

  it("an exam's activity host gives no page: were an opener ever there, a trace would hand no place", async () => {
    for (const p of [DS_TRACES[0], CS_TRACES[0]]) {
      const opened = vi.fn();
      provide(opened);
      const b = p.block as Record<string, unknown>;
      const r = render(<AssessmentActivityHost registry={assessmentActivityRegistry} descriptor={{ id: p.block.id, kind: "simulation", key: b.simulationType as string, version: 1, title: (b.title as string) ?? "تتبّع", config: b.config } as never} />);
      fireEvent.click(await screen.findByRole("button", { name: NAME }));
      expect("example" in opened.mock.calls[0][0], p.key).toBe(false);
      r.unmount();
      act(() => { withdraw?.(); withdraw = null; });
    }
    // and an exam's tool bar provides no opener at all (CS-B1): no button
    const exam = render(<><AssessmentActivityHost registry={assessmentActivityRegistry} descriptor={{ id: "t", kind: "simulation", key: "ds-trace", version: 1, title: "تتبّع", config: DS_TRACES[0].block.config } as never} /><StudentToolDock studentTools={RUN} csharpRunner={runner} labHandoff={false} /></>);
    await vi.waitFor(() => expect(exam.container.querySelector(".learning-trace-controls")).toBeTruthy());   // the trace is drawn
    expect(screen.queryByRole("button", { name: NAME })).toBeNull();
  });
});

describe("CS-B4 — what the page hands and what the server accepts are the same places", () => {
  // One test per kind and module, not one for the 257: each simulator is a real render (about 10 ms on a quiet host), so a single test of
  // the two books took about 2.5 s of its 5 s there and crossed the limit on a loaded host (docs/development/validation-matrix.md §12).
  // Every simulator is still pressed and checked, with the same assertions; the first test proves the split leaves none out.
  const BY_MODULE = KINDS.flatMap(([name, Comp, blocks, window]) => modulesOf(blocks).map(moduleId =>
    [name, moduleId, Comp, blocks.filter(p => p.moduleId === moduleId), window, blocks === CS_TRACES ? CS : DS] as const));

  it("the two books: every simulator, every one of them in exactly one of the tests below", () => {
    expect([CS_TRACES.length, DS_TRACES.length, DS_TRACED_SOLUTIONS.length, DS_LABS.length]).toEqual([22, INV.traces, INV.tracedSolutions, INV.labs]);
    const covered = BY_MODULE.flatMap(([, , , blocks]) => blocks.map(p => p.key));
    expect(covered.length).toBe(22 + INV.traces + INV.tracedSolutions + INV.labs);
    expect(new Set(covered)).toEqual(new Set([...CS_TRACES, ...DS_TRACES, ...DS_TRACED_SOLUTIONS, ...DS_LABS].map(p => p.key)));
  });

  it.each(BY_MODULE)("the two books, %s in %s: each simulator hands a place the server finds in its own module", (_name, _module, Comp, blocks, window, book) => {
    expect(blocks.length).toBeGreaterThan(0);
    for (const p of blocks) {
      const opened = vi.fn();
      provide(opened);
      const r = press(Comp, p, p.pageId, window);
      const handed = opened.mock.calls[0][0] as BookProgram;
      expect(handed.example, p.key).toEqual({ pageId: p.pageId, blockId: p.block.id });
      expect(server.csharpExampleModule(p.moduleId.split("-")[0], modulesOf(book), exampleKey(handed.example!)), p.key).toBe(p.moduleId);
      r.unmount();
      act(() => { withdraw?.(); withdraw = null; });
    }
  });

  it("the server accepts no activity that hands none: every other simulator, scene, drawing and guided block is refused", () => {
    const handing = new Set([...CS_TRACES, ...DS_TRACES, ...DS_TRACED_SOLUTIONS, ...DS_LABS].map(p => p.key));
    let others = 0;
    for (const p of [...DS, ...CS]) {
      if (!["simulation", "animation", "guided", "interactive-diagram"].includes(p.block.type)) continue;
      expect(server.opensInEditor(p.block), p.key).toBe(handing.has(p.key));
      if (!handing.has(p.key)) others++;
    }
    expect(others).toBeGreaterThan(100);
    // a solution window without a trace has no button to hand anything
    const plain = DS_SOLUTIONS.find(p => !(p.block.config as { trace?: unknown }).trace)!;
    provide(() => {});
    render(<DsSolutionActivity block={plain.block as unknown as ActivityBlock} courseId="899271d" {...shared} pageId={plain.pageId} />);
    fireEvent.click(screen.getByRole("button", { name: "الحل" }));
    expect(screen.queryByRole("button", { name: NAME })).toBeNull();
    expect(server.opensInEditor(plain.block)).toBe(false);
  });
});

describe("CS-B4 — in the book's tool bar: columns kept with a simulator's program", () => {
  const TRACE = DS_TRACES[0], LAB = DS_LABS[0];
  const Trace = ({ pageId }: { pageId?: string }) => <DsTraceActivity block={TRACE.block as unknown as ActivityBlock} courseId="899271d" {...shared} pageId={pageId} />;

  it("the teacher: «أعمدة الجدول لطلاب صفّي…» is offered, and asks the classes for this simulator's place", async () => {
    const classes = vi.fn(async (_example: string) => [{ classId: "c1", name: "11-1", kept: null }]);
    const keeper: ColumnsKeeper = { classes, keep: async () => {} };
    render(<><Trace pageId={TRACE.pageId} /><StudentToolDock studentTools={BOOK} csharpRunner={runner} csharpDraftKey="cs-draft-csb4a" labHandoff csharpKeeper={keeper} /></>);
    fireEvent.click(screen.getByRole("button", { name: NAME }));
    const tool = await editorOf();
    fireEvent.click(within(tool).getByRole("button", { name: "أعمدة الجدول لطلاب صفّي…" }));
    expect(await within(tool).findByTestId("csharp-keep-columns")).toBeTruthy();
    expect(classes).toHaveBeenCalledTimes(1);
    expect(classes.mock.calls[0][0]).toBe(TRACE.key);
    expect(await within(tool).findByText(/11-1/)).toBeTruthy();
  });

  it("a lab's starter on its page: the same offer, under the lab's place", async () => {
    const classes = vi.fn(async (_example: string) => []);
    render(<><DsLabActivity block={LAB.block as unknown as ActivityBlock} courseId="899271d" {...shared} pageId={LAB.pageId} /><StudentToolDock studentTools={BOOK} csharpRunner={runner} csharpDraftKey="cs-draft-csb4b" labHandoff csharpKeeper={{ classes, keep: async () => {} }} /></>);
    fireEvent.click(screen.getByRole("button", { name: NAME }));
    const tool = await editorOf();
    fireEvent.click(within(tool).getByRole("button", { name: "أعمدة الجدول لطلاب صفّي…" }));
    await within(tool).findByTestId("csharp-keep-columns");
    expect(classes.mock.calls[0][0]).toBe(LAB.key);
  });

  it("a simulator outside a page: no offer, whatever keeper the bar holds", async () => {
    render(<><Trace /><StudentToolDock studentTools={BOOK} csharpRunner={runner} csharpDraftKey="cs-draft-csb4c" labHandoff csharpKeeper={{ classes: async () => [], keep: async () => {} }} /></>);
    fireEvent.click(screen.getByRole("button", { name: NAME }));
    const tool = await editorOf();
    expect(within(tool).queryByText(/أعمدة الجدول لطلاب صفّي/)).toBeNull();
  });

  it("the student: «استعد ما اختاره المعلّم» for the columns kept with THIS simulator — not for another block's", async () => {
    const teacher = [{ v: 1, method: "Main", columns: [{ method: "Main", text: "i", on: true }], hide: [], rows: "all" }] as never;
    const mine = render(<><Trace pageId={TRACE.pageId} /><StudentToolDock studentTools={BOOK} csharpRunner={runner} csharpDraftKey="cs-draft-csb4d" labHandoff csharpBookColumns={{ [TRACE.key]: teacher }} /></>);
    fireEvent.click(screen.getByRole("button", { name: NAME }));
    expect(within(await editorOf()).getByRole("button", { name: "استعد ما اختاره المعلّم" })).toBeTruthy();
    mine.unmount();
    render(<><Trace pageId={TRACE.pageId} /><StudentToolDock studentTools={BOOK} csharpRunner={runner} csharpDraftKey="cs-draft-csb4e" labHandoff csharpBookColumns={{ [LAB.key]: teacher }} /></>);
    fireEvent.click(screen.getByRole("button", { name: NAME }));
    expect(within(await editorOf()).queryByRole("button", { name: "استعد ما اختاره المعلّم" })).toBeNull();
  });
});
