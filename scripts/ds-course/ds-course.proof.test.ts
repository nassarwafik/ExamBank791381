// DS-A2 — every program of the course «مبنى المعطيات» is PROVEN, never trusted (docs/enterprise-data-structures-course.md §4):
//   • the real C# compiler: scripts/ds-course/proofs.json holds what `dotnet` printed for every program (prove-dotnet.mjs compiles
//     each one with the book's classes, unit4/Unit4.cs). Each program of the course has a record under its id — a hash of its shown
//     code, hidden helpers, hidden driver and input — so a program that changed has no record until it is proven again;
//   • the course interpreter (cs-lite.mjs), which records the traces, printed EXACTLY what C# printed, and ended in a run-time error
//     exactly when C# did;
//   • a trace's recorded steps are that very run: the same number of steps, lines inside the shown program, the output growing
//     to the program's output;
//   • an exercise proven with a program states that program's real output: a short answer equals it, a multiple-choice key
//     contains it; «how many times does this statement run» equals the number of trace steps on that statement.
//   • CS-B2 (docs/enterprise-csharp-simulator-to-editor-csb.md §9): the program «افتح في محرر C#» opens for a trace (`program`: the shown
//     code, the hidden helpers, the driver as Main) is the text the real compiler ran AS THE LAB WOULD COMPILE IT (proofs.json →
//     `editor`, bound to the text by sha256), and it printed what the trace shows.
import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { buildCourse } from "../build-ds-course.mjs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { execute, bare, editorSource, onlyTypes } from "./dsl.mjs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { inLab, editorSha } from "./prove-dotnet.mjs";
import { readDsTrace } from "../../src/learning/activities/ds";

type Prog = { id: string; code: string; lib: string | null; driver: string | null; stdin: string; shownLines: number; allowError: boolean };
type Run = { out: string; error: string | null; steps: { line: number; out: string }[] };
type Raw = { unit: number; pageId: string; block: Record<string, unknown> & { id: string; type: string; _prog?: Prog; _out?: string; _prove?: { type: "output" | "count"; prog: Prog; out?: string; loose?: boolean; line?: string; count?: number } } };
const { raw } = buildCourse() as { raw: Raw[] };
const proofs = JSON.parse(readFileSync(fileURLToPath(new URL("./proofs.json", import.meta.url)), "utf8")) as { compiler: string; programs: Record<string, { out: string; error?: string }>; editor: Record<string, { sha: string; out: string; error?: string }> };
const run = (p: Prog) => execute(p, 2000) as Run;
const head = (p: Prog) => p.code.split("\n")[0];

const traces = raw.filter(r => r.block._prog);
const proven = raw.filter(r => r.block._prove);
const programs = new Map<string, Prog>();
for (const r of raw) for (const p of [r.block._prog, r.block._prove?.prog]) if (p) programs.set(p.id, p);

describe("the real C# compiler agrees with the course interpreter on every program", () => {
  it("the record names its compiler, and holds exactly the course's programs (none missing, none stale)", () => {
    expect(proofs.compiler).toMatch(/^dotnet \d+\.\d+/);
    expect(Object.keys(proofs.programs).sort()).toEqual([...programs.keys()].sort());
    expect(programs.size).toBeGreaterThan(20);
  });
  for (const p of programs.values()) {
    it(p.id + " — " + head(p), () => {
      const real = proofs.programs[p.id];
      expect(real, "no real-compiler record: run npm run prove:ds-course").toBeTruthy();
      const mine = run(p);
      expect(mine.out).toBe(real.out);
      expect(!!mine.error, "ends in a run-time error: " + (mine.error ?? real.error)).toBe(!!real.error);
      if (!p.allowError) expect(real.error ?? null).toBeNull();
    });
  }
});

describe("every trace is the recorded run of its program", () => {
  it("there are traces to prove", () => { expect(traces.length).toBeGreaterThan(15); });
  for (const r of traces) {
    it(r.block.id + " — «" + bare(String(r.block.title)) + "»", () => {
      const p = r.block._prog!;
      // a trace activity holds the trace as its config; a solution window holds it under `trace`
      const cfg = (r.block.simulationType === "ds-trace" ? r.block.config : (r.block.config as { trace: unknown }).trace) as { code: string; out: string; steps: unknown[] };
      const read = readDsTrace(cfg)!;
      expect(read, "the activity can read the trace").not.toBeNull();
      expect(cfg.code).toBe(p.code);
      const again = run(p);
      const shown = again.steps;
      expect(read.steps.length).toBe(shown.length);
      expect(read.steps.map(s => s.line)).toEqual(shown.map(s => s.line));
      expect(read.steps.every(s => s.line >= 0 && s.line <= p.shownLines)).toBe(true);
      expect(read.steps.at(-1)!.out).toBe(again.out);
      expect(cfg.out).toBe(proofs.programs[p.id]?.out);
    });
  }
});

describe("every exercise proven with a program states that program's real output", () => {
  for (const r of proven) {
    const pr = r.block._prove!;
    it(r.block.id + " — " + pr.type, () => {
      const res = run(pr.prog);
      // an exercise has a question; a solution window's proof has none (its code only has to print what it says)
      const q = (r.block.question ?? { kind: "solution" }) as { kind: string; answer?: unknown; options?: { text: string; correct?: boolean }[] };
      if (pr.type === "count") {
        const lines = pr.prog.code.split("\n");
        expect(lines.some(l => l.trim() === pr.line), "the statement is a line of the shown program").toBe(true);
        expect(res.steps.filter(s => s.line > 0 && lines[s.line - 1].trim() === pr.line).length).toBe(pr.count);
        if (q.kind === "shortInput") expect(q.answer).toBe(String(pr.count));
        return;
      }
      expect(res.out).toBe(pr.out);
      expect(proofs.programs[pr.prog.id]?.out).toBe(pr.out);
      const out = pr.out!.trim();
      if (q.kind === "shortInput") expect(q.answer).toBe(out);
      if (q.kind === "multipleChoice" && !pr.loose) {
        const key = bare(q.options!.find(o => o.correct)!.text);
        expect(key.includes(out) || out.includes(key), "the correct option «" + key + "» is the program's output «" + out + "»").toBe(true);
        for (const o of q.options!.filter(x => !x.correct)) expect(bare(o.text) === out, "a wrong option equals the real output: " + o.text).toBe(false);
      }
    });
  }
});

describe("CS-B2 — the program a trace opens in the C# editor is compiled and run by the real compiler, as the lab compiles it", () => {
  const traced = new Map<string, Prog>();
  for (const r of traces) traced.set(r.block._prog!.id, r.block._prog!);
  const lab = readFileSync(fileURLToPath(new URL("../../tools/csharp-lab/Lab.cs", import.meta.url)), "utf8");
  const worker = readFileSync(fileURLToPath(new URL("../../runner/workers/csharp/GlobalUsings.cs", import.meta.url)), "utf8");
  const text = (s: string) => s.replace(/\s+/g, "");

  it("the record holds exactly the traced programs (none missing, none stale): 220", () => {
    expect(Object.keys(proofs.editor).sort()).toEqual([...traced.keys()].sort());
    expect(traced.size).toBe(220);
    expect(traces).toHaveLength(220);
  });

  it("the proof wraps a program as the lab does, and compiles it with the usings the lab uses", () => {
    expect(/const string WrapPrefix = "([^"]*)";/.exec(lab)?.[1]).toBe("public class Program { ");
    expect(/DeclaresClass = new Regex\(@"([^"]*)"/.exec(lab)?.[1]).toBe("\\bclass\\s+[A-Za-z_]");
    expect(lab).toContain('static string Wrap(string source) => DeclaresClass.IsMatch(source) ? source : WrapPrefix + source + "\\n}\\n";');
    expect(inLab("static void Main()\n{\n}")).toBe("public class Program { static void Main()\n{\n}\n}\n");
    expect(inLab("public class Program\n{\n}")).toBe("public class Program\n{\n}");
    const usings = worker.split("\n").filter(l => l.startsWith("global using "));
    expect(usings).toHaveLength(7);
    for (const u of usings) expect(lab, u).toContain(u);   // Lab.cs: «runner/workers/csharp/GlobalUsings.cs, verbatim»
  });

  for (const r of traces) {
    it(r.block.id + " — the editor's program", () => {
      const p = r.block._prog!;
      const cfg = (r.block.simulationType === "ds-trace" ? r.block.config : (r.block.config as { trace: unknown }).trace) as { code: string; program: string; out: string; stdin?: string };
      const source = editorSource(p) as string;
      expect(cfg.program, "the served trace holds the program the tool writes").toBe(source);
      const real = proofs.editor[p.id];
      expect(real, "no real-compiler record of the editor form: run npm run prove:ds-course").toBeTruthy();
      expect(real.sha, "the record is for another text: run npm run prove:ds-course").toBe(editorSha(source));
      expect(real.error ?? null).toBeNull();
      expect(real.out).toBe(proofs.programs[p.id].out);
      expect(real.out).toBe(cfg.out);
      // nothing is lost and nothing is invented: the shown code, the helpers and the driver's statements, in this order
      expect(text(source)).toContain(text(p.code));
      if (p.lib) expect(text(source)).toContain(text(p.code) + text(p.lib));
      if (p.driver) expect(text(source)).toContain("staticvoidMain(){" + text(p.driver) + "}");
      expect((source.match(/\bstatic\s+[\w<>[\]]+\s+Main\s*\(/g) ?? []).length, "one Main").toBe(1);
    });
  }

  it("how the 220 are written: 22 as shown, 192 with helpers and / or the driver's Main added, 6 inside class Program (a class beside members)", () => {
    const sources = traces.map(r => ({ p: r.block._prog!, s: editorSource(r.block._prog!) as string }));
    const wrapped = sources.filter(x => x.s !== x.p.code && x.s.startsWith("public class Program\n{\n"));
    expect(sources.filter(x => x.s === x.p.code)).toHaveLength(22);
    expect(wrapped).toHaveLength(6);
    expect(sources.length - 22 - wrapped.length).toBe(192);
    // the lab adds the class exactly to those that declare none; a program written inside Program is not wrapped again
    for (const x of sources) expect(inLab(x.s) === x.s, x.p.id).toBe(/\bclass\s+[A-Za-z_]/.test(x.s));
    for (const x of wrapped) expect(/\bclass\s+[A-Za-z_]/.test(x.p.code + "\n" + (x.p.lib ?? "")), x.p.id).toBe(true);
  });

  it("editorSource: its rules on small programs, and what it refuses", () => {
    const prog = (code: string, driver: string | null = null, lib: string | null = null) => ({ code, driver, lib });
    expect(editorSource(prog("static int F(int n)\n{\n    return n;\n}", "Console.WriteLine(F(5));\n\nF(1);"))).toBe("static int F(int n)\n{\n    return n;\n}\n\nstatic void Main()\n{\n    Console.WriteLine(F(5));\n\n    F(1);\n}");
    expect(editorSource(prog("static void Main()\n{\n    G();\n}", null, "static void G() { }"))).toBe("static void Main()\n{\n    G();\n}\n\nstatic void G() { }");
    expect(editorSource(prog("static void Main()\n{\n}"))).toBe("static void Main()\n{\n}");
    const whole = "class A\n{\n    static void Main() { }\n}\npublic class B { } // {";
    expect(editorSource(prog(whole))).toBe(whole);
    expect(editorSource(prog("class A { }\nstatic void Main() { }"))).toBe("public class Program\n{\n    class A { }\n    static void Main() { }\n}");
    expect(editorSource(prog("class A { }", "new A();"))).toBe("public class Program\n{\n    class A { }\n\n    static void Main()\n    {\n        new A();\n    }\n}");
    expect(() => editorSource(prog("static void Main() { }", "F();"))).toThrow(/must not declare Main/);
    expect(() => editorSource(prog("static int F() { return 1; }"))).toThrow(/needs its own Main/);
    expect(() => editorSource(prog("class Program { }", "F();"))).toThrow(/named Program/);
    expect(onlyTypes("class A { void M() { } }\nenum E { X }")).toBe(true);
    for (const t of ["class A { string s = \"}\"; }", "class A { char c = '{'; }", "class A { /* } */ }", "class A { } // }"]) expect(onlyTypes(t), t).toBe(true);
    for (const t of ["class A { }\nstatic void M() { }", "int x = 1;", "class A { ", "", "class A { } }", "static void Main() { string s = \"class A { }\"; }"]) expect(onlyTypes(t), t).toBe(false);
  });
});
