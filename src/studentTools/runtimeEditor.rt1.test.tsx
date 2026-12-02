// @vitest-environment happy-dom
// RT1 — «محرّر زمن التشغيل» (docs/enterprise-data-structures-course.md §11): the contract, the counter against the numbers the book
// prints, every template's order, the line table, the worst / best case, the recurrence, the refusals, and the panel itself.
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { analyze, prepare, type Analysis } from "./runtime/runtimeAnalyze";
import { fitFormula, formulaText, ORDER_TEXT, type OrderClass } from "./runtime/runtimeFit";
import { RUNTIME_TEMPLATES } from "./runtime/runtimeTemplates";
import { defaultStudentToolConfig, isExamExcludedTool, STUDENT_TOOL_IDS, studentToolsForContext, validateStudentTools } from "./studentToolsSpec";
import { studentToolCatalogEntry, studentToolHasUi } from "./studentToolsCatalog";
import { courseStudentTools } from "./courseTools";
import { questionRiskFor } from "./studentToolsRisk";
import { RUNTIME_DRAFT_KEY } from "./webLabDrafts";
import RuntimeEditorTool from "./RuntimeEditorTool";
import CourseToolDock from "./CourseToolDock";

afterEach(() => { cleanup(); localStorage.clear(); });

const tpl = (id: string) => RUNTIME_TEMPLATES.find(t => t.id === id)!.text;
function run(code: string): Analysis {
  const p = prepare(code);
  if (!p.ok) throw new Error("line " + p.line + ": " + p.message);
  return analyze(p.program, p.entry, p.inputs);
}
const tn = (a: Analysis["worst"] | null | undefined) => (a?.formula ? formulaText(a.formula) : null);
const line = (a: Analysis["worst"], n: number) => a.lines.find(l => l.line === n)!;

describe("the contract", () => {
  it("adds «محرّر زمن التشغيل» to version 1 additively, with no options and closed keys", () => {
    expect(STUDENT_TOOL_IDS.at(-1)).toBe("runtimeEditor");
    expect(defaultStudentToolConfig("runtimeEditor")).toEqual({ id: "runtimeEditor" });
    expect(validateStudentTools({ version: 1, tools: [{ id: "runtimeEditor" }] })).toEqual({ ok: true, value: { version: 1, tools: [{ id: "runtimeEditor" }] }, issues: [] });
    expect(validateStudentTools({ version: 1, tools: [{ id: "runtimeEditor", mode: "best" }] }).ok).toBe(false);
    expect(validateStudentTools({ version: 1, tools: [{ id: "runtimeEditor" }, { id: "runtimeEditor" }] }).ok).toBe(false);
    expect(studentToolHasUi("runtimeEditor")).toBe(true);
    expect(studentToolCatalogEntry("runtimeEditor").label).toBe("محرّر زمن التشغيل");
    expect(studentToolCatalogEntry("runtimeEditor").answerRisk).toContain("ما درجة النجاعة؟");   // the Builder tells the teacher what it answers
  });
  it("is offered in an official exam too (owner decision 2026-12-02), as in a training and an ordinary assignment", () => {
    expect(isExamExcludedTool("runtimeEditor")).toBe(false);
    const spec = { version: 1 as const, tools: [{ id: "runtimeEditor" as const }, { id: "scratchPad" as const, drawing: true }] };
    for (const ctx of ["exam", "training", "homework"] as const) expect(studentToolsForContext(spec, ctx)!.tools.map(t => t.id), ctx).toEqual(["runtimeEditor", "scratchPad"]);
    expect(studentToolCatalogEntry("runtimeEditor").answerRisk).not.toContain("ليس للامتحانات");
  });
  it("is in the book «مبنى المعطيات» right after the C# editor, and in no other book", () => {
    const ids = courseStudentTools("899271d")!.tools.map(t => t.id);
    expect(ids).toEqual(["calculator", "baseConverter", "bitwiseCalculator", "scratchPad", "csharpEditor", "runtimeEditor", "diagramEditor"]);
    expect(validateStudentTools(courseStudentTools("899271d")).ok).toBe(true);
    for (const c of ["791381", "791381s", "899371", "899271", "791283", "883589w"]) expect(courseStudentTools(c)!.tools.some(t => t.id === "runtimeEditor"), c).toBe(false);
  });
  it("the Builder marks the questions it would answer", () => {
    expect(questionRiskFor("runtimeEditor", { type: "mcq", prompt: "ما درجة النجاعة للمقطع التالي؟" })).toBe(true);
    expect(questionRiskFor("runtimeEditor", { type: "open", prompt: "حدّد دالّة زمن التشغيل T(n) للعملية" })).toBe(true);
    expect(questionRiskFor("runtimeEditor", { type: "open", prompt: "اكتب عملية تعيد مجموع خلايا المصفوفة" })).toBe(false);
  });
});

describe("the counter gives the book's own numbers (chapter «تحليل نجاعة الألغوريثمات»)", () => {
  it("Print (p. 63): T(n) = 4n + 2 — the for loop counted as the book does: 1, n + 1, 2n", () => {
    const a = run(tpl("print"));
    expect(tn(a.worst)).toBe("4n + 2");
    expect(a.worst.order).toBe("n");
    expect(a.best).toBeNull();   // no condition on the data: one case
    expect(line(a.worst, 3).parts.map(p => [p.part, p.formula && formulaText(p.formula)])).toEqual([["init", "1"], ["cond", "n + 1"], ["update", "2n"]]);
    expect(formulaText(line(a.worst, 4).total!)).toBe("n");
  });
  it("LinearSearch (p. 66): the worst case 5n + 4, the best case a constant", () => {
    const a = run(tpl("linear-search"));
    expect(tn(a.worst)).toBe("5n + 4");
    expect(a.worst.order).toBe("n");
    expect(a.best!.order).toBe("1");
    expect(a.worst.decisions.map(d => d.line)).toEqual([5]);
    expect(a.worst.decisions[0].text).toContain("لا نخرج مبكرًا");
    expect(a.best!.decisions[0].text).toContain("نخرج مبكرًا");
    expect(formulaText(line(a.worst, 5).total!)).toBe("2n");   // «if (A[i] == k)»: 2n, as in the book's table
  });
  it("Sum to 1000 (p. 67): 5004 operations, O(1)", () => {
    const a = run(tpl("sum-1000"));
    expect(tn(a.worst)).toBe("5004");
    expect(a.worst.order).toBe("1");
  });
  it("the 2-D Sum (p. 68): 6n² + 5n + 6", () => {
    const a = run(tpl("sum-2d"));
    expect(tn(a.worst)).toBe("6n² + 5n + 6");
    expect(a.worst.order).toBe("n2");
  });
  it("the nested loop (p. 69): every round of the outer loop costs 5i + 3, as the book's table — and the whole is O(n²)", () => {
    const a = run(tpl("nested"));
    // the book sums only the rows (5n²/2 + 11n/2); the tool also counts the outer loop's own 1 + (n + 1) + 2n and «x = 1»
    expect(tn(a.worst)).toBe("5n²/2 + 17n/2 + 3");
    expect(a.worst.order).toBe("n2");
    expect(formulaText(a.worst.loops.find(l => l.line === 4)!.iters!)).toBe("n²/2 + n/2");
  });
  it("halving (p. 72): log₂n rounds", () => {
    const a = run(tpl("halving"));
    expect(tn(a.worst)).toBe("3log₂n + 2");
    expect(a.worst.order).toBe("log");
    expect(a.worst.loops[0].step).toBe("div");
  });
  it("Merge Sort (p. 74): T(n) = 2T(n/2) + O(n) ⇒ O(n log n)", () => {
    const a = run(tpl("merge-sort"));
    expect(a.worst.order).toBe("nlog");
    expect(a.worst.recurrence).toMatchObject({ method: "MergeSort", calls: 2, own: "n", text: "T(n) = 2T(n/2) + O(n)" });
  });
});

const EXPECTED: Record<string, [OrderClass, OrderClass?]> = {
  print: ["n"], "linear-search": ["n", "1"], "sum-1000": ["1"], "sum-2d": ["n2"], nested: ["n2"], bubble: ["n2", "n2"], halving: ["log"],
  "merge-sort": ["nlog", "nlog"], gauss: ["1"], middle: ["1"], "binary-search": ["log", "1"], doubling: ["log"], digits: ["log"],
  "binary-search-rec": ["log", "1"], sqrt: ["sqrt"], max: ["n", "n"], reverse: ["n"], "sum-rec": ["n"], "fib-iter": ["n"], nlogn: ["nlog"],
  selection: ["n2", "n2"], pairs: ["n2", "n2"], cubic: ["n3"], "fib-rec": ["exp"], hanoi: ["exp"], sequential: ["n"], "fixed-inner": ["n"],
  "fixed-outer": ["1"], "early-exit": ["n2", "1"], "chain-length": ["n"], "stack-count": ["n"], "queue-sum": ["n"], "tree-count": ["n"], "bst-search": ["log", "1"],
};

describe("the templates", () => {
  it("34 templates with unique ids, every one listed here", () => {
    expect(RUNTIME_TEMPLATES.length).toBe(34);
    expect(new Set(RUNTIME_TEMPLATES.map(t => t.id)).size).toBe(34);
    expect(Object.keys(EXPECTED).sort()).toEqual(RUNTIME_TEMPLATES.map(t => t.id).sort());
  });
  for (const t of RUNTIME_TEMPLATES) {
    it(t.id + " — " + EXPECTED[t.id].map(o => (o ? ORDER_TEXT[o].o : "")).join(" / "), () => {
      const a = run(t.text);
      const [worst, best] = EXPECTED[t.id];
      expect(a.worst.error, t.id).toBeNull();
      expect(a.worst.order).toBe(worst);
      if (best) expect(a.best?.order).toBe(best);
      else expect(a.best).toBeNull();
      expect(a.worst.samples.length).toBeGreaterThanOrEqual(8);
    });
  }
  it("exact formulas where they exist; an estimate is said to be one", () => {
    expect(run(tpl("hanoi")).worst.formula?.domain).toBe("consecutive");
    expect(tn(run(tpl("hanoi")).worst)).toBe("9·2ⁿ − 8");
    expect(run(tpl("fib-rec")).worst).toMatchObject({ formula: null, exact: false, order: "exp" });
    expect(run(tpl("digits")).worst).toMatchObject({ formula: null, exact: false, order: "log" });
    expect(tn(run(tpl("sqrt")).worst)).toBe("4√n + 5");
    expect(run(tpl("reverse")).worst.formula?.domain).toBe("even");
  });
  it("the traps: two loops in a row are linear, a fixed inner loop does not raise the order", () => {
    expect(tn(run(tpl("sequential")).worst)).toBe("10n + 5");
    expect(tn(run(tpl("fixed-inner")).worst)).toBe("55n + 3");
    expect(tn(run(tpl("fixed-outer")).worst)).toBe("5005");
  });
  it("the recurrences", () => {
    expect(run(tpl("sum-rec")).worst.recurrence?.text).toBe("T(n) = T(n − 1) + c");
    expect(run(tpl("fib-rec")).worst.recurrence?.text).toBe("T(n) = T(n − 1) + T(n − 2) + c");
    expect(run(tpl("hanoi")).worst.recurrence?.text).toBe("T(n) = 2T(n − 1) + c");
    expect(run(tpl("binary-search-rec")).worst.recurrence?.text).toBe("T(n) = T(n/2) + c");
    expect(run(tpl("tree-count")).worst.recurrence?.text).toBe("T(n) = 2T(n/2) + c");
  });
  it("a binary search tree: balanced O(log n), skewed O(n)", () => {
    const p = prepare(tpl("bst-search"));
    if (!p.ok) throw new Error(p.message);
    expect(analyze(p.program, p.entry, p.inputs).worst.order).toBe("log");
    expect(analyze(p.program, p.entry, p.inputs.map(d => (d.kind === "tree" ? { ...d, shape: "skewed" as const } : d))).worst.order).toBe("n");
  });
});

describe("a loop condition on unknown data (RT-M5)", () => {
  it("the worst case goes on until the known part stops it; the best case stops at once", () => {
    const a = run("public static int Find(int[] A, int k)\n{\n    int i = 0;\n    while (i < A.Length && A[i] != k)\n        i++;\n    return i;\n}");
    expect(a.worst.order).toBe("n");
    expect(formulaText(a.worst.loops[0].iters!)).toBe("n");
    expect(a.worst.decisions[0]).toMatchObject({ line: 4 });
    expect(a.worst.decisions[0].text).toContain("في الحالة الأسوأ تستمرّ الحلقة");
    expect(a.best!.order).toBe("1");
    expect(formulaText(a.best!.loops[0].iters!)).toBe("0");
  });
});

describe("the assumptions", () => {
  it("reads the input from the code: parameters, and names used without a declaration", () => {
    const p = prepare(tpl("merge-sort"));
    expect(p.ok && p.entry).toBe("MergeSort");
    expect(p.ok && p.inputs.map(d => [d.name, d.kind, d.role])).toEqual([["A", "array", "unknown"], ["s", "int", "zero"], ["e", "int", "n-1"]]);
    const f = prepare("for (int i = 0; i < A.Length; i++)\n    s += A[i];");
    expect(f.ok && f.entry).toBeNull();
    expect(f.ok && f.inputs.map(d => [d.name, d.kind])).toEqual([["A", "array"], ["s", "int"]]);
  });
  it("a fixed size gives a constant; changing the role of n changes the result", () => {
    const p = prepare("public static void P(int n)\n{\n    for (int i = 0; i < n; i++)\n        Console.WriteLine(i);\n}");
    if (!p.ok) throw new Error(p.message);
    expect(analyze(p.program, p.entry, p.inputs).worst.order).toBe("n");
    const fixed = analyze(p.program, p.entry, p.inputs.map(d => ({ ...d, role: "one" as const })));
    expect(fixed.worst.order).toBe("1");
    expect(fixed.dependsOnN).toBe(false);
  });
});

describe("refusals: the line and the reason, never a guess", () => {
  it("a missing «;» names its line", () => {
    const p = prepare("int s = 0\nfor (int i = 0; i < n; i++) s++;");
    expect(p).toMatchObject({ ok: false, line: 2 });
  });
  it("a statement the analyser does not know is refused by name", () => {
    expect(prepare("switch (n) { case 1: break; }")).toMatchObject({ ok: false, line: 1, message: "الأمر switch غير مدعوم في محلّل زمن التشغيل." });
  });
  it("an index out of the array is the program's error, with its line", () => {
    const a = run("public static int F(int[] A)\n{\n    int s = 0;\n    for (int i = 0; i <= A.Length; i++)\n        s += A[i];\n    return s;\n}");
    expect(a.worst.error).toMatchObject({ line: 5, n: 1 });
    expect(a.worst.error!.message).toContain("خارج حدود المصفوفة");
  });
  it("a loop that never ends is stopped by the budget (the page answers)", () => {
    const t0 = Date.now();
    const a = run("int i = 0;\nwhile (i < n)\n    Console.WriteLine(i);");
    expect(a.worst.samples).toEqual([]);
    expect(a.worst.stoppedAt).toBe(1);
    render(<RuntimeEditorTool />);
    fireEvent.change(screen.getByLabelText("الكود (C#)"), { target: { value: "int i = 0;\nwhile (i < n)\n    Console.WriteLine(i);" } });
    fireEvent.click(screen.getByRole("button", { name: "حلّل زمن التشغيل" }));
    expect(screen.getByRole("alert").textContent).toContain("حلقة لا تنتهي");
    expect(Date.now() - t0).toBeLessThan(3000);
  });
  it("Pop on an empty stack is refused, as C# would", () => {
    const a = run("public static void F(Stack<int> s)\n{\n    s.Pop();\n    s.Pop();\n}");
    expect(a.worst.error?.message).toContain("Pop على راصّة فارغة");
  });
});

describe("the fit accepts a formula only when it predicts every count", () => {
  it("a cubic through four points is not taken when the fifth disagrees", () => {
    const pts = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 16, 32].map(n => ({ n, v: n * n + (n === 32 ? 1 : 0) }));
    expect(fitFormula(pts)).toBeNull();
    expect(formulaText(fitFormula(pts.map(p => ({ n: p.n, v: p.n * p.n })))!)).toBe("n²");
  });
});

describe("the panel", () => {
  const panel = () => screen.getByTestId("runtime-result");
  it("opens with the book's first example already analysed", () => {
    render(<RuntimeEditorTool />);
    expect(within(panel()).getAllByTestId("runtime-tn")[0].textContent).toBe("T(n) = 4n + 2");
    expect(within(panel()).getAllByTestId("runtime-order")[0].textContent).toBe("O(n)");
    expect(within(panel()).getByText("for (int i = 1; i <= n; i = i + 1)")).toBeTruthy();
    expect(panel().textContent).toContain("فحص الشرط: n + 1");
  });
  it("a template loads, is analysed, and «تراجع» brings back the code", () => {
    render(<RuntimeEditorTool />);
    fireEvent.click(document.querySelector('[data-template="runtime:linear-search"]')!);
    expect(screen.getByTestId("runtime-sum-worst").textContent).toContain("T(n) = 5n + 4");
    expect(screen.getByTestId("runtime-sum-best").textContent).toContain("O(1)");
    fireEvent.click(screen.getByRole("radio", { name: "تفاصيل الحالة الأحسن" }));
    expect(panel().textContent).toContain("في الحالة الأحسن نخرج مبكرًا");
    fireEvent.click(screen.getByRole("button", { name: "تراجع" }));
    expect((screen.getByLabelText("الكود (C#)") as HTMLTextAreaElement).value).toContain("public static void Print(int n)");
  });
  it("a change is marked stale until «حلّل» runs again; an error names its line", () => {
    render(<RuntimeEditorTool />);
    const area = screen.getByLabelText("الكود (C#)") as HTMLTextAreaElement;
    fireEvent.change(area, { target: { value: "int s = 0;\nfor (int i = 0; i < n; i++)\n    for (int j = 0; j < n; j++)\n        s++;" } });
    expect(screen.getByText(/تغيّر الكود أو الافتراضات بعد التحليل/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "حلّل زمن التشغيل" }));
    expect(screen.getAllByTestId("runtime-order")[0].textContent).toBe("O(n²)");
    fireEvent.change(area, { target: { value: "int s = 0\ns++;" } });
    expect(screen.getByRole("alert").textContent).toContain("السطر 2");
    expect((screen.getByRole("button", { name: "حلّل زمن التشغيل" }) as HTMLButtonElement).disabled).toBe(true);
  });
  it("keeps the code on this device in a book only", () => {
    const { unmount } = render(<RuntimeEditorTool draft />);
    fireEvent.change(screen.getByLabelText("الكود (C#)"), { target: { value: "int x = n;" } });
    expect(JSON.parse(localStorage.getItem(RUNTIME_DRAFT_KEY)!)).toBe("int x = n;");
    unmount();
    render(<RuntimeEditorTool draft />);
    expect((screen.getByLabelText("الكود (C#)") as HTMLTextAreaElement).value).toBe("int x = n;");
    cleanup(); localStorage.clear();
    render(<RuntimeEditorTool />);
    fireEvent.change(screen.getByLabelText("الكود (C#)"), { target: { value: "int y = n;" } });
    expect(localStorage.getItem(RUNTIME_DRAFT_KEY)).toBeNull();
  });
  it("the book's tool bar opens it", async () => {
    render(<CourseToolDock courseId="899271d" />);
    const open = screen.queryByRole("button", { name: "محرّر زمن التشغيل" });
    if (!open) fireEvent.click(screen.getByRole("button", { name: /أدوات/ }));
    fireEvent.click(screen.getAllByRole("button", { name: "محرّر زمن التشغيل" })[0]);
    const p = await screen.findByTestId("tool-panel-runtimeEditor", {}, { timeout: 4000 });
    expect(await within(p).findByTestId("runtime-result", {}, { timeout: 4000 })).toBeTruthy();
  });
});
