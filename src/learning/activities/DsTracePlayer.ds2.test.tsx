// @vitest-environment happy-dom
// DS2 (docs/enterprise-ds2-visualizers.md) — the course's trace player over REAL recorded traces of the course: run / pause, next /
// previous / from the start, the slider, the question before a decision, the call tree with its returned values, the walk on a tree, the other
// inputs of a program; a trace without `flow` is played as before; nothing plays by itself.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, act, within } from "@testing-library/react";
import DsTracePlayer from "./DsTracePlayer";
import { readDsTrace, type DsTrace } from "./ds";
import { lineQuestion, treeWalkOf, withCalls } from "./dsWalk";
import { callTreeOf } from "../../studentTools/callTree";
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
      expect(q.right).toBe(t.steps[i + 1].line);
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
  it("a wrong choice says which line is right and why, and only then goes on; the score counts it", () => {
    mount(fact);
    fireEvent.click(screen.getByRole("checkbox", { name: /توقّع/ }));
    fireEvent.click(btn("الخطوة التالية"));                // from the call to the condition: no question
    fireEvent.click(btn("الخطوة التالية"));                // the condition decides
    const ask = screen.getByRole("region", { name: "توقّع الخطوة التالية" });
    const before = counter();
    const right = fact.steps[2].line;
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
