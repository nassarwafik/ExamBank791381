// @vitest-environment happy-dom
// CS2 (docs/enterprise-cs2-visuals-899371.md) — the C# tracer's «توقّع قبل التنفيذ» and «تشغيل تلقائي»:
//   • the question of a step is about the step itself and its answer is the recorded one, on every recorded trace of the book; a random number is never asked;
//   • the answer is not on the screen before it is given; a right and a wrong prediction show the step, never a mark; the count is of this visit only;
//   • the automatic run starts only on the learner's click, pauses, keeps its speed, stops at the end, and has no button under reduced motion.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import CSharpTraceActivity from "./CSharpTraceActivity";
import { readTraceConfig } from "./csharpTrace";
import { askFor, isRight } from "./tracePredict";
import { noopActivityEventSink } from "./engine";
import type { SimulationBlock } from "../content/types";
import runsFile from "../content/899371/traces/runs.json";

const guided = import.meta.glob("../content/899371/guided/m*.json", { eager: true }) as Record<string, { default: { module: string; walkthroughs: { program: string; stdin?: string }[] } }>;
const runs = runsFile.runs as Record<string, { steps: unknown[] }>;
const configs = Object.values(guided).flatMap(g => g.default.walkthroughs.flatMap((w, i) => {
  const key = g.default.module + "/g" + String(i + 1).padStart(2, "0");
  return runs[key] ? [[key, { code: w.program, ...(w.stdin ? { stdin: w.stdin } : {}), steps: runs[key].steps }] as const] : [];
}));
const step = (line: number, x: string, out = "", evals: unknown[] = []) => ({ line, note: "ملاحظة " + line, frames: [{ name: "Main", vars: [["x", { t: "v", s: x }]] }], eval: evals, heap: [], out });
const CODE = "int x = 1;\nx = x + 41;\nif (x > 5)\n    Console.WriteLine(\"big\");";
const STEPS = [step(1, "1"), step(2, "42"), step(3, "42", "", [["x > 5", { t: "v", s: "True" }]]), step(4, "42", "big\n")];
const show = (steps: unknown[] = STEPS, reducedMotion = false) => {
  const block = { id: "t", type: "simulation", origin: "teacher-enrichment", simulationType: "csharp-trace", version: 1, title: "تتبّع", capabilities: {}, config: { code: CODE, steps } } as unknown as SimulationBlock;
  return render(<CSharpTraceActivity block={block} courseId="899371" reducedMotion={reducedMotion} fullscreen={false} commands={{ reset: 0, replay: 0 }} emit={noopActivityEventSink} />).container;
};
const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;
const counter = (c: HTMLElement) => c.querySelector(".learning-trace-counter")!.textContent!;
const predictOn = () => fireEvent.click(screen.getByRole("checkbox", { name: "توقّع قبل التنفيذ" }));
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("the question of a step", () => {
  it("on every recorded trace: its answer is the next step's own value, and a random line is never asked", () => {
    expect(configs.length).toBe(22);
    let asked = 0;
    for (const [key, raw] of configs) {
      const cfg = readTraceConfig(raw)!;
      for (let i = 1; i < cfg.steps.length; i++) {
        const next = cfg.steps[i], ask = askFor(cfg, cfg.steps[i - 1], next), where = key + " step " + (i + 1);
        if (/\.Next\(/.test(cfg.lines[next.line - 1])) expect(ask, where).toBeNull();
        if (!ask) continue;
        asked++;
        expect(ask.line, where).toBe(next.line);
        const text = (v: { s?: string } | undefined) => v?.s;
        const real = ask.kind === "truth" ? text(next.evals.find(e => e[0] === ask.expr)?.[1] as { s?: string }) : ask.kind === "value" ? text(next.frames.at(-1)!.vars.find(v => v[0] === ask.name)?.[1] as { s?: string }) : next.out.slice(cfg.steps[i - 1].out.length).trim();
        expect(ask.answer, where).toBe(real);
        expect(isRight(ask, ask.answer), where).toBe(true);
        expect(isRight(ask, ask.answer + "9x"), where).toBe(false);
      }
    }
    expect(asked).toBeGreaterThan(80);
  });
  it("reads an answer kindly but not loosely", () => {
    const n = { kind: "value", line: 1, name: "x", answer: "-3", type: "number" } as const, s = { ...n, answer: "Ali", type: "text" } as const;
    expect([isRight(n, " -3 "), isRight(n, "−3"), isRight(n, "-3.0"), isRight(n, "3"), isRight(n, "")]).toEqual([true, true, true, false, false]);
    expect([isRight(s, "\"Ali\""), isRight(s, "ali")]).toEqual([true, false]);
  });
});

describe("«توقّع قبل التنفيذ»", () => {
  it("is off at first: the steps move as they did", () => {
    const c = show();
    fireEvent.click(button("الخطوة التالية"));
    expect(counter(c)).toContain("2 / 4");
    expect(c.querySelector(".learning-trace-predict")).toBeNull();
  });
  it("asks for the new value without showing it, then shows the step and the verdict", () => {
    const c = show();
    predictOn();
    fireEvent.click(button("الخطوة التالية"));
    expect(counter(c)).toContain("1 / 4");
    expect(c.textContent).not.toContain("42");
    const field = screen.getByRole("textbox");
    fireEvent.change(field, { target: { value: "42" } });
    fireEvent.click(button("تحقّق"));
    expect(counter(c)).toContain("2 / 4");
    expect(c.querySelector(".learning-trace-said.is-right")).not.toBeNull();
    fireEvent.click(button("الخطوة التالية"));
    expect(c.querySelector(".learning-trace-predict")!.textContent).toContain("x > 5");
    fireEvent.click(button("False"));
    expect(c.querySelector(".learning-trace-said.is-wrong")!.textContent).toContain("True");
    expect(c.textContent).toContain("1 / 2");
    fireEvent.click(button("الخطوة التالية"));
    fireEvent.click(button("أظهر الخطوة"));
    expect(counter(c)).toContain("4 / 4");
    expect(c.textContent).toContain("1 / 2");   // a step shown without an answer is not counted
  });
});

describe("«تشغيل تلقائي»", () => {
  it("never starts by itself, pauses, follows the speed and stops at the end", () => {
    vi.useFakeTimers();
    const c = show();
    act(() => { vi.advanceTimersByTime(20000); });
    expect(counter(c)).toContain("1 / 4");
    fireEvent.click(button("تشغيل تلقائي"));
    act(() => { vi.advanceTimersByTime(1500); });
    expect(counter(c)).toContain("2 / 4");
    fireEvent.click(button("إيقاف مؤقت"));
    act(() => { vi.advanceTimersByTime(20000); });
    expect(counter(c)).toContain("2 / 4");
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "2" } });
    fireEvent.click(button("تشغيل تلقائي"));
    act(() => { vi.advanceTimersByTime(700); });
    expect(counter(c)).toContain("3 / 4");
    act(() => { vi.advanceTimersByTime(700); });
    act(() => { vi.advanceTimersByTime(20000); });
    expect(counter(c)).toContain("4 / 4");
    expect(button("تشغيل تلقائي من البداية")).toBeTruthy();
  });
  it("has no button under reduced motion; the manual steps and the prediction stay", () => {
    show(STEPS, true);
    expect(screen.queryByRole("button", { name: /تشغيل تلقائي/ })).toBeNull();
    expect(screen.getByRole("checkbox", { name: "توقّع قبل التنفيذ" })).toBeTruthy();
  });
});
