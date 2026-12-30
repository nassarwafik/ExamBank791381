// @vitest-environment happy-dom
// DS2 (docs/enterprise-ds2-visualizers.md) — the course's trace player over REAL recorded traces of the course: run / pause, next /
// previous / from the start, the slider, the question before a decision, the call tree with its returned values, the walk on a tree, the other
// inputs of a program; a trace without `flow` is played as before; nothing plays by itself.
import { describe, it, expect, afterEach, beforeAll, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, act, within } from "@testing-library/react";
import DsTracePlayer from "./DsTracePlayer";
import DsTraceView from "./DsTraceView";
import { readDsTrace, type DsTrace } from "./ds";
import { callsOf, lineQuestion, treeWalkOf, withCalls } from "./dsWalk";
import { callTreeOf } from "../../studentTools/callTree";
import manifest from "../content/899271d/manifest";
import { loadBundledModuleContent } from "../content/bundledModules";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { TRACE, treeOf } from "../../../scripts/ds-course/dsl.mjs";

const make = (o: Record<string, unknown>) => (TRACE({ title: "t", ...o }) as { config: Record<string, unknown> }).config;
const FACT = "public static int Fact(int n)\n{\n    if (n == 0)\n        return 1;\n    return n * Fact(n - 1);\n}";
const factConfig = make({ code: FACT, run: "Console.WriteLine(Fact(3));", input: "`n = 3`", cases: [{ label: "`n = 0`", run: "Console.WriteLine(Fact(0));", given: "الحالة `n = 0`." }] });
const fact = readDsTrace(factConfig)!;
const POST = "public static void PostOrder(BinNode<int> bt)\n{\n    if (bt == null)\n        return;\n    PostOrder(bt.GetLeft());\n    PostOrder(bt.GetRight());\n    Console.Write(bt.GetValue() + \" \");\n}";
const post = readDsTrace(make({ code: POST, run: treeOf("bt", [5, 3, 7]) + "\nPostOrder(bt);" }))!;
const LOOP = "static void Main()\n{\n    int s = 0;\n    for (int i = 0; i < 2; i++)\n        s = s + i;\n    Console.WriteLine(s);\n}";
const loop = readDsTrace(make({ code: LOOP }))!;

/** Every recorded run of the course, the other inputs too. */
async function readCourseTraces(): Promise<DsTrace[]> {
  const out: DsTrace[] = [];
  const walk = (x: unknown): void => {
    if (!x || typeof x !== "object") return;
    const o = x as Record<string, unknown>;
    const t = Array.isArray(o.steps) && typeof o.code === "string" ? readDsTrace(o) : null;
    if (t) out.push(t, ...(t.cases ?? []).map(c => c.trace)); else Object.values(o).forEach(walk);
  };
  for (const m of manifest.modules) walk(await loadBundledModuleContent("899271d", m.id));
  return out;
}
// The modules are read ONCE, before the cases: loading them inside the first «whole course» case took most of its 5 s when another file
// loads every course at the same moment on a busy CI machine (main c88b35c5 and 96a76809). Same rule as lab/networkBuild.contract.test.ts.
let traces: Promise<DsTrace[]> | undefined;
const courseTraces = (): Promise<DsTrace[]> => (traces ??= readCourseTraces());
beforeAll(async () => { await courseTraces(); });
const btn = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const counter = () => document.querySelector(".learning-trace-controls .learning-trace-counter")!.textContent!.replace(/\s+/g, " ").trim();
const mount = (cfg: DsTrace) => render(<DsTracePlayer cfg={cfg} epoch={0} />);
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });
const tick = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

describe("run, pause, move", () => {
  it("nothing moves by itself; «تشغيل» plays to the last step and stops there; «من البداية» returns", () => {
    mount(fact);
    tick(60_000);
    expect(counter()).toBe("الخطوة 1 / " + fact.steps.length);
    fireEvent.click(btn(/تشغيل/));
    tick(2_000);
    expect(counter()).not.toBe("الخطوة 1 / " + fact.steps.length);
    for (let i = 0; i < fact.steps.length + 3; i++) tick(10_000);
    expect(counter()).toBe("الخطوة " + fact.steps.length + " / " + fact.steps.length);
    expect(btn(/تشغيل/).disabled).toBe(true);
    fireEvent.click(btn("من البداية"));
    expect(counter()).toBe("الخطوة 1 / " + fact.steps.length);
  });
  it("«إيقاف مؤقّت» stops the clock; next and previous stop it too", () => {
    mount(fact);
    fireEvent.click(btn(/تشغيل/)); tick(2_000);
    fireEvent.click(btn(/إيقاف/));
    const here = counter();
    tick(60_000);
    expect(counter()).toBe(here);
    fireEvent.click(btn("الخطوة التالية")); fireEvent.click(btn("الخطوة السابقة"));
    expect(counter()).toBe(here);
  });
  it.each(["الخطوة السابقة", "الخطوة التالية"])("«%s» while it plays stops the clock by itself", name => {
    mount(fact);
    fireEvent.click(btn(/تشغيل/)); tick(3_000);
    fireEvent.click(btn(name));
    const here = counter();
    tick(60_000);
    expect(counter()).toBe(here);
  });
  it("the unmount leaves no timer behind", () => {
    const r = mount(fact);
    fireEvent.click(btn(/تشغيل/));
    r.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
  it("the keyboard: ← forward, → back, on the player's bar only", () => {
    mount(fact);
    const bar = screen.getByRole("toolbar");
    fireEvent.keyDown(bar, { key: "ArrowLeft" }); fireEvent.keyDown(bar, { key: "ArrowLeft" });
    expect(counter()).toBe("الخطوة 3 / " + fact.steps.length);
    fireEvent.keyDown(bar, { key: "ArrowRight" });
    expect(counter()).toBe("الخطوة 2 / " + fact.steps.length);
    fireEvent.keyDown(document.querySelector(".learning-trace")!, { key: "End" });
    expect(counter()).toBe("الخطوة 2 / " + fact.steps.length);
  });
});

describe("«توقّع الخطوة التالية»", () => {
  it("asks which line runs only after a decision; the options are lines the run executes; the right one is the step the program took", () => {
    let asked = 0;
    for (const t of [fact, post, loop]) for (let i = 0; i + 1 < t.steps.length; i++) {
      const q = lineQuestion(t, i, i + 1);
      if (!q) continue;
      asked++;
      if (q.call) expect(t.lines[q.right - 1]).toContain(q.call + "(");   // a call starts: the right line is the one that calls
      else expect(q.right).toBe(t.steps[i + 1].line);
      expect(q.options).toContain(q.right);
      expect(new Set(q.options).size).toBe(q.options.length);
      expect(q.options.length).toBeGreaterThan(1);
      const run = new Set(t.steps.map(s => s.line));
      expect(q.options.every(l => run.has(l) && l > 0)).toBe(true);
    }
    expect(asked).toBeGreaterThan(8);
    // a step in the hidden driver has no line of its own (0): it is never offered as an answer
    const short = fact.cases![0].trace;
    const hidden: DsTrace = { ...short, steps: short.steps.map((s, i) => (i === 0 ? { ...s, line: 0 } : s)) };
    const asks = short.steps.flatMap((_, i) => lineQuestion(hidden, i, i + 1) ?? []);
    expect(asks.length).toBeGreaterThan(0);
    expect(asks.every(q => !q.options.includes(0))).toBe(true);
    expect(lineQuestion(loop, 0, 1)).toBeNull();          // Main { → the declaration: not a decision
  });
  // Written by hand from the C# itself, never from the recorded steps: [text of the line shown, the line that runs next].
  const HEIGHT = "public static int Height(BinNode<int> bt)\n{\n    if (bt == null)\n        return -1;\n    int left = Height(bt.GetLeft());\n    int right = Height(bt.GetRight());\n    return 1 + Math.Max(left, right);\n}";
  const DOWNUP = "public static void DownUp(int n)\n{\n    if (n == 0)\n        return;\n    Console.Write(n);\n    DownUp(n - 1);\n    Console.Write(n);\n}";
  const FIB = "public static int Fib(int n)\n{\n    if (n < 2)\n        return n;\n    return Fib(n - 1) + Fib(n - 2);\n}";
  it.each([
    ["Fact(2)", FACT, "Console.WriteLine(Fact(2));", [[3, 5], [3, 5], [3, 4], [4, 5], [5, 5]]],
    ["DownUp(1)", DOWNUP, "DownUp(1);", [[3, 5], [3, 4], [4, 6]]],
    ["PostOrder of one cell", POST, treeOf("bt", [5]) + "\nPostOrder(bt);", [[3, 5], [3, 4], [4, 5], [3, 4], [4, 6]]],
    ["Height of one cell", HEIGHT, treeOf("bt", [5]) + "\nConsole.WriteLine(Height(bt));", [[3, 5], [3, 4], [4, 5], [3, 4], [4, 6]]],
    ["Fib(2)", FIB, "Console.WriteLine(Fib(2));", [[3, 5], [3, 4], [4, 5], [3, 4], [4, 5]]],
  ])("before a call the right line is the calling line, after it the line it returns to: %s", (_n, code, run, want) => {
    const t = readDsTrace(make({ code, run }))!;
    const got = t.steps.flatMap((s, i) => { const q = lineQuestion(t, i, i + 1); return q ? [[s.line, q.right]] : []; });
    expect(got).toEqual(want);
    for (let i = 0; i + 1 < t.steps.length; i++) expect(lineQuestion(t, i, i + 1)?.options ?? []).not.toContain(1);   // the header is no answer
  });
  it("the whole course: no question has a method's first line as an answer; before a call the right line names the method", async () => {
    const HEAD = /^\s*(?:public |private |static )+[^=;(]*\([^)]*\)\s*(?:\{.*)?$/;   // `{ return name; }` on the same line too
    const traces = await courseTraces();
    let asked = 0, calls = 0;
    const wrong: string[] = [];
    for (const t of traces) for (let i = 0; i + 1 < t.steps.length; i++) {
      const q = lineQuestion(t, i, i + 1);
      if (!q) continue;
      asked++;
      const next = t.steps[i + 1];
      if (q.options.some(l => HEAD.test(t.lines[l - 1]))) wrong.push("header offered: " + t.lines[0] + " @" + i);
      if (/تبدأ العملية/.test(next.note) !== (q.call !== undefined)) wrong.push("a call not told: " + t.lines[0] + " @" + i);
      if (q.call) { calls++; if (!t.lines[q.right - 1].includes(q.call + "(")) wrong.push("not a calling line: " + t.lines[0] + " @" + i); }
      else if (q.right !== next.line) wrong.push("not the next line: " + t.lines[0] + " @" + i);
    }
    expect(wrong).toEqual([]);
    expect(traces.length).toBeGreaterThan(250);
    expect(asked).toBeGreaterThan(2500);
    expect(calls).toBeGreaterThan(300);
  });
  it("the other method called in turn by the hidden program: the program returns to no line shown, so nothing is asked", () => {
    const t = readDsTrace(make({ code: "public class P\n{\n    private int x;\n    public P(int x) { this.x = x; }\n    public int GetX() { return x; }\n    public void Up()\n    {\n        x = x + 1;\n    }\n}", run: "P p = new P(4);\np.Up();\nConsole.WriteLine(p.GetX());" }))!;
    const up = t.steps.findIndex((s, i) => t.lines[s.line - 1]?.trim() === "}" && /تبدأ العملية/.test(t.steps[i + 1]?.note ?? ""));
    expect(up).toBeGreaterThan(0);                         // Up ended, GetX starts
    expect(lineQuestion(t, up, up + 1)).toBeNull();
  });
  it("after a call ended the question is where the program returns to, not which line runs", () => {
    mount(fact);
    const i = fact.steps.findIndex((_, k) => lineQuestion(fact, k, k + 1)?.back);
    fireEvent.click(screen.getByRole("checkbox", { name: /توقّع/ }));
    fireEvent.change(screen.getByRole("slider"), { target: { value: String(i + 1) } });
    fireEvent.click(btn("الخطوة التالية"));
    expect(screen.getByRole("region", { name: "توقّع الخطوة التالية" }).textContent).toContain("إلى أي سطر يعود البرنامج؟");
  });
  it("the student who chooses the calling line is told «صحيح», and that the next step is the call's start", () => {
    mount(fact);
    fireEvent.click(screen.getByRole("checkbox", { name: /توقّع/ }));
    fireEvent.click(btn("الخطوة التالية")); fireEvent.click(btn("الخطوة التالية"));
    const ask = screen.getByRole("region", { name: "توقّع الخطوة التالية" });
    fireEvent.click(within(ask).getAllByRole("button").find(b => b.textContent!.startsWith("السطر 5"))!);
    expect(ask.textContent).toContain("✓ توقّع صحيح");
    expect(ask.textContent).toContain("والسطر 5 يستدعي");
  });
  it("answering the same step again does not count twice", () => {
    mount(fact);
    fireEvent.click(screen.getByRole("checkbox", { name: /توقّع/ }));
    fireEvent.click(btn("الخطوة التالية"));
    for (let k = 0; k < 2; k++) {
      fireEvent.click(btn("الخطوة التالية"));
      const ask = screen.getByRole("region", { name: "توقّع الخطوة التالية" });
      fireEvent.click(within(ask).getAllByRole("button").find(b => b.textContent!.startsWith("السطر 5"))!);
      fireEvent.click(within(ask).getByRole("button", { name: "انتقل إلى الخطوة" }));
      if (k === 0) fireEvent.click(btn("الخطوة السابقة"));
    }
    expect(document.querySelector(".ds-player-options")!.textContent!.replace(/\s+/g, " ")).toContain("1 / 1");
  });
  it("a wrong choice says which line is right and why, and only then goes on; the score counts it", () => {
    mount(fact);
    fireEvent.click(screen.getByRole("checkbox", { name: /توقّع/ }));
    fireEvent.click(btn("الخطوة التالية"));                // from the call to the condition: no question
    fireEvent.click(btn("الخطوة التالية"));                // the condition decides
    const ask = screen.getByRole("region", { name: "توقّع الخطوة التالية" });
    const before = counter();
    const right = 5;                                       // return n * Fact(n - 1);
    fireEvent.click(within(ask).getAllByRole("button").find(b => /^السطر/.test(b.textContent!) && !b.textContent!.startsWith("السطر " + right))!);
    expect(ask.textContent).toContain("السطر الصحيح هو " + right);
    expect(counter()).toBe(before);
    expect(document.querySelector(".ds-player-options")!.textContent!.replace(/\s+/g, " ")).toContain("0 / 1");
    fireEvent.click(within(ask).getByRole("button", { name: "انتقل إلى الخطوة" }));
    expect(counter()).toBe("الخطوة 3 / " + fact.steps.length);
  });
  it("playing stops at a question", () => {
    mount(fact);
    fireEvent.click(screen.getByRole("checkbox", { name: /توقّع/ }));
    fireEvent.click(btn(/تشغيل/));
    for (let i = 0; i < 10; i++) tick(10_000);
    expect(screen.getByRole("region", { name: "توقّع الخطوة التالية" })).toBeTruthy();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("the call tree of a recursive run", () => {
  it("one node per real call, each with the value it returned", () => {
    const rich = withCalls(fact)!;
    const tree = callTreeOf(rich, rich.steps.length - 1)!;
    expect([...tree.nodes.values()].map(n => [n.name, n.ret])).toEqual([["Main", undefined], ["Fact", "6"], ["Fact", "2"], ["Fact", "1"], ["Fact", "1"]]);
  });
  it("a tree cell is named by its value, never by the recorder's number", () => {
    mount(post);
    fireEvent.change(screen.getByRole("slider"), { target: { value: String(post.steps.length) } });
    const tree = screen.getByTestId("lab-call-tree");
    const labels = [...tree.querySelectorAll(".learning-ds-value")].map(t => t.textContent);
    expect(labels).toEqual(["Main()", "PostOrder(خلية 5)", "PostOrder(خلية 3)", "PostOrder(null)", "PostOrder(null)", "PostOrder(خلية 7)", "PostOrder(null)", "PostOrder(null)"]);
    expect(tree.innerHTML).not.toContain("#");
  });
  it("a new call has no value «before»: the sibling call's variable is not said to have been changed by it", () => {
    const fib = readDsTrace(make({ code: "public static int Fib(int n)\n{\n    if (n < 2)\n        return n;\n    return Fib(n - 1) + Fib(n - 2);\n}", run: "Console.WriteLine(Fib(2));" }))!;
    mount(fib);
    const to = (i: number) => fireEvent.change(document.querySelector(".ds-player input[type=range]") ?? screen.getByRole("slider"), { target: { value: String(i + 1) } });
    const start = fib.steps.findIndex((s, i) => i > 0 && s.line === 1 && fib.steps[i - 1].frames.length === s.frames.length);
    expect(start).toBeGreaterThan(0);                      // Fib(0) starts right after Fib(1) returned
    if (fib.steps.length > 12) to(start); else for (let i = 0; i < start; i++) fireEvent.click(btn("الخطوة التالية"));
    expect(screen.queryByTestId("lab-var-was")).toBeNull();
    cleanup();
    mount(loop);                                           // the same call: its variable did change, and says from what
    let said = 0;
    for (let i = 1; i < loop.steps.length; i++) { fireEvent.click(btn("الخطوة التالية")); if (screen.queryByTestId("lab-var-was")) said++; }
    expect(said).toBeGreaterThan(0);
  });
  it("the same without recursion: a second Insert in a row, and in the visual run, which numbers its frames itself", () => {
    const put = readDsTrace(make({ code: "public static void Put(Queue<int> q, int x)\n{\n    q.Insert(x);\n}", run: "Queue<int> q = new Queue<int>();\nPut(q, 1);\nPut(q, 3);" }))!;
    expect(put.flow).toBeUndefined();
    const second = put.steps.findIndex((s, i) => i > 0 && /تبدأ العملية/.test(s.note));
    const was = (cfg: DsTrace) => { const r = render(<DsTraceView cfg={cfg} epoch={0} at={second} controls={false} explain />); const n = r.queryAllByTestId("lab-var-was").length; r.unmount(); return n; };
    expect(was(put)).toBe(0);
    const numbered = (own: boolean): DsTrace => ({ ...put, steps: put.steps.map((s, i) => ({ ...s, note: "", frames: s.frames.map((f, d) => ({ ...f, call: d === 0 ? 1 : own && i >= second ? 3 : 2 })) })) });
    expect(was(numbered(true))).toBe(0);
    expect(was(numbered(false))).toBeGreaterThan(0);       // one call whose x did change still says so
  });
  it("the whole course: calls counted from the steps are the recorder's own calls, and every start of a call is a new one", async () => {
    let compared = 0, starts = 0;
    for (const t of await courseTraces()) {
      const { flow, ...bare } = t, counted = callsOf(bare);
      if (flow) {
        compared++;
        const names = new Map<number, unknown>();
        flow.calls.forEach((c, i) => { expect(counted[i].length).toBe(c.length); c.forEach((id, d) => { if (!names.has(id)) names.set(id, counted[i][d]); expect(counted[i][d]).toBe(names.get(id)); }); });
        expect(new Set(names.values()).size).toBe(names.size);
      }
      t.steps.forEach((s, i) => { if (i && /تبدأ العملية/.test(s.note)) { starts++; expect(counted.slice(0, i).flat()).not.toContain(counted[i].at(-1)); } });
    }
    expect(compared).toBeGreaterThan(100);
    expect(starts).toBeGreaterThan(500);
  });
  it("shows beside the steps, can be hidden, and is not offered for a program without recursion", () => {
    const r = mount(fact);
    fireEvent.change(screen.getByRole("slider"), { target: { value: String(fact.steps.length) } });
    expect(screen.getByTestId("lab-call-tree")).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox", { name: "شجرة الاستدعاءات" }));
    expect(screen.queryByTestId("lab-call-tree")).toBeNull();
    r.unmount();
    expect(loop.flow).toBeUndefined();
    mount(loop);
    expect(screen.queryByRole("checkbox", { name: "شجرة الاستدعاءات" })).toBeNull();
  });
  it("the frames of the steps are as before: `flow` is beside them, never in them", () => {
    expect(JSON.stringify(fact.steps[3].frames)).not.toContain("call");
    const { flow: _flow, ...older } = factConfig;
    expect(readDsTrace(older)!.steps).toEqual(fact.steps);
  });
  it("a flow that does not fit its steps is refused", () => {
    const f = factConfig.flow as { calls: unknown[]; returns: unknown[] };
    for (const flow of [{ ...f, calls: f.calls.slice(1) }, { ...f, returns: [[999, "1"]] }, { ...f, calls: f.calls.map((c, i) => (i === 1 ? [1] : c)) }, { calls: "x" }]) expect(readDsTrace({ ...factConfig, flow })).toBeNull();
  });
});

describe("the walk on a tree", () => {
  it("PostOrder: the path runs from the root to the current cell, and every cell is reached by the end", () => {
    const id = (v: string) => post.steps[1].objs.find(o => o.k === "bin" && o.v === v)!.id;
    const paths = post.steps.map((_, i) => treeWalkOf(post, i)?.path ?? []);
    expect(paths).toContainEqual([id("5"), id("3")]);
    expect(paths).toContainEqual([id("5"), id("7")]);
    expect(paths.every(p => !p.length || p[0] === id("5"))).toBe(true);
    expect(treeWalkOf(post, post.steps.length - 1)!.seen.size).toBe(3);
    expect(treeWalkOf(loop, 2)).toBeNull();
    // the current cell counts as reached at its own step, not one step later
    post.steps.forEach((_, i) => { const w = treeWalkOf(post, i); for (const c of w?.path ?? []) expect(w!.seen.has(c), "step " + i).toBe(true); });
  });
  it("is told in words beside the drawing", () => {
    mount(post);
    const at = post.steps.findIndex((_, i) => (treeWalkOf(post, i)?.path.length ?? 0) === 2);
    fireEvent.change(screen.getByRole("slider"), { target: { value: String(at + 1) } });
    expect(screen.getByTestId("ds-tree-walk").textContent).toContain("5 → 3");
    // on the drawing: the two cells of the path are ringed, the cell not on it is not
    expect(document.querySelectorAll(".is-path").length).toBe(2);
  });
});

describe("«غيّر المعطى»", () => {
  it("the other input is a run of its own, from its first step, with its own given and program", () => {
    const sources: (string | undefined)[] = [];
    render(<DsTracePlayer cfg={fact} epoch={0} after={t => { sources.push(t.program); return null; }} />);
    fireEvent.click(btn("الخطوة التالية"));
    fireEvent.click(btn("n = 0"));
    expect(btn("n = 0").getAttribute("aria-pressed")).toBe("true");
    expect(counter()).toBe("الخطوة 1 / " + fact.cases![0].trace.steps.length);
    expect(document.querySelector(".learning-ds-given")!.textContent).toContain("n = 0");
    expect(sources.at(-1)).toContain("Fact(0)");
  });
  it("inputs without a name for the first, or an unreadable one, are refused", () => {
    expect(readDsTrace({ ...factConfig, input: undefined })).toBeNull();
    expect(readDsTrace({ ...factConfig, cases: [{ label: "x", steps: [] }] })).toBeNull();
  });
});
