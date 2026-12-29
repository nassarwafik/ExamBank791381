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
//   • CS-B3 (§10): the starter program «افتح في محرر C#» opens for a «مختبر المبنى» builds the structure the lab starts with — it prints,
//     on the interpreter and on the real compiler (as a course program and as the lab compiles it), that structure as the ACTIVITY
//     reads it from the lab's own values.
import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { buildCourse } from "../build-ds-course.mjs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { execute, bare, editorSource, onlyTypes, labStarter, LAB, LAB_DEFAULT_NAME, LAB_STARTER_HINT } from "./dsl.mjs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { inLab, editorSha, editorPrograms } from "./prove-dotnet.mjs";
import { readDsLab, readDsTrace, traverse, LAB_MAX_ITEMS } from "../../src/learning/activities/ds";

type Prog = { id: string; code: string; lib: string | null; driver: string | null; stdin: string; shownLines: number; allowError: boolean };
type Run = { out: string; error: string | null; steps: { line: number; out: string }[] };
type Raw = { unit: number; pageId: string; block: Record<string, unknown> & { id: string; type: string; _prog?: Prog; _starter?: Prog; _out?: string; _prove?: { type: "output" | "count"; prog: Prog; out?: string; loose?: boolean; line?: string; count?: number } } };
const { raw: blocks } = buildCourse() as { raw: Raw[] };
// DS2: a trace's other inputs (`cases`) and the counting programs of «منحنيات النموّ» are held to the same proof, one entry each
const raw: Raw[] = blocks.flatMap(r => [r,
  ...((r.block._cases ?? []) as { label: string; prog: Prog; out: string; config: Record<string, unknown> }[]).map((c, i) => ({ ...r, block: { id: r.block.id + " / case " + (i + 1), type: "simulation", simulationType: "ds-trace", title: c.label, config: c.config, _prog: c.prog, _out: c.out } })),
  ...((r.block._proves ?? []) as NonNullable<Raw["block"]["_prove"]>[]).map((p, i) => ({ ...r, block: { id: r.block.id + " / program " + (i + 1), type: "proof", _prove: p } }))]);
const proofs = JSON.parse(readFileSync(fileURLToPath(new URL("./proofs.json", import.meta.url)), "utf8")) as { compiler: string; programs: Record<string, { out: string; error?: string }>; editor: Record<string, { sha: string; out: string; error?: string }> };
const INV = JSON.parse(readFileSync(fileURLToPath(new URL("./inventory.json", import.meta.url)), "utf8")) as Record<string, number>;
const run = (p: Prog) => execute(p, 2000) as Run;
const head = (p: Prog) => p.code.split("\n")[0];

const traces = raw.filter(r => r.block._prog);
const proven = raw.filter(r => r.block._prove);
const labs = raw.filter(r => r.block.type === "simulation" && r.block.simulationType === "ds-lab");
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

  it("the record holds exactly the programs the editor opens (none missing, none stale): the traced ones, and the labs' starters", () => {
    const starters = labs.map(r => r.block._starter!.id);
    expect(Object.keys(proofs.editor).sort()).toEqual([...traced.keys(), ...starters].sort());
    expect(new Set(starters).size).toBe(INV.labs);
    // and they are the programs the prover compiles in their editor form when the record is written again
    expect((editorPrograms() as Prog[]).map(q => q.id)).toEqual(Object.keys(proofs.editor).sort());
    expect(starters.some(id => traced.has(id))).toBe(false);
    expect(traced.size).toBe(INV.tracedPrograms);
    expect(traces).toHaveLength(INV.traces + INV.tracedSolutions + INV.cases);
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

  it("how they are written: as shown, with helpers and / or the driver's Main added, or inside class Program (a class beside members)", () => {
    const sources = traces.map(r => ({ p: r.block._prog!, s: editorSource(r.block._prog!) as string }));
    const wrapped = sources.filter(x => x.s !== x.p.code && x.s.startsWith("public class Program\n{\n"));
    expect(sources.filter(x => x.s === x.p.code)).toHaveLength(INV.asShown);
    expect(wrapped).toHaveLength(INV.inProgram);
    expect(sources.length - INV.asShown - INV.inProgram).toBeGreaterThan(150);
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

describe("CS-B3 — the starter program a «مختبر المبنى» opens in the C# editor builds the structure the lab starts with", () => {
  type LabOpts = { name?: string; type?: string; values?: (string | number)[]; tree?: unknown };
  const cfgOf = (r: Raw) => r.block.config as { structure: string; name?: string; valueType?: string; values?: (string | number)[]; tree?: unknown; program?: string };
  const optsOf = (r: Raw): LabOpts => { const c = cfgOf(r); return { name: c.name, type: c.valueType, values: c.values, tree: c.tree }; };
  /** What the lab's first structure prints, from the ACTIVITY's reading of the lab (never from the program or the authoring tool). */
  const shownAtStart = (r: Raw): string => {
    const lab = readDsLab(cfgOf(r))!;
    if (lab.structure === "stack") return "[" + [...lab.values].reverse().join(",") + "]\n";      // the activity's «s.ToString()» line: head first
    if (lab.structure === "queue") return "[" + lab.values.join(",") + "]\n";
    if (lab.structure === "chain") return lab.values.map(v => v + " ").join("") + "\n";
    return traverse(lab.tree, lab.structure === "bst" ? "in" : "pre").map(n => n.v + " ").join("") + "\n";
  };

  it("the course has 15 labs — 2 stacks, 2 queues, 5 chains, 3 trees, 3 search trees — and every one has a starter", () => {
    const count = (s: string) => labs.filter(r => cfgOf(r).structure === s).length;
    expect([labs.length, count("stack"), count("queue"), count("chain"), count("tree"), count("bst")]).toEqual([15, 2, 2, 5, 3, 3]);
    for (const r of labs) expect(r.block._starter, r.block.id).toBeTruthy();
  });

  for (const r of labs) {
    it(r.block.id + " — «" + bare(String(r.block.title)) + "»: the starter", () => {
      const cfg = cfgOf(r), p = r.block._starter!, lab = readDsLab(cfg)!;
      expect(lab, "the activity reads the lab").not.toBeNull();
      // the content's program is the tool's starter for this very lab, a whole program as it stands (its own Main, no class beside it)
      const starter = labStarter(cfg.structure, optsOf(r)) as { code: string; out: string };
      expect(cfg.program).toBe(starter.code);
      expect(p.code).toBe(starter.code);
      expect(editorSource(p)).toBe(starter.code);
      expect(lab.program, "the activity reads the program").toBe(starter.code);
      expect([p.driver, p.lib, p.stdin]).toEqual([null, null, ""]);
      expect(starter.code.match(/\bstatic\s+void\s+Main\s*\(/g)).toHaveLength(1);
      expect(starter.code.split("\n").every(l => l.length <= 110), "no line runs far past the editor's width").toBe(true);
      // under the name the lab shows, and with the place to go on
      expect(starter.code).toMatch(new RegExp("\\b(?:Stack|Queue|Node|BinNode)<(?:int|string|char)> " + lab.name + " = "));
      expect(starter.code.split("\n").filter(l => l.trim() === LAB_STARTER_HINT)).toHaveLength(1);
      // it prints the lab's first structure — as the activity reads it — on the interpreter, on the real compiler as a course
      // program, and on the real compiler as the editor's lab compiles it
      const shown = shownAtStart(r);
      expect(starter.out).toBe(shown);
      expect(r.block._prove).toMatchObject({ type: "output", out: shown });
      expect(r.block._prove!.prog.id).toBe(p.id);
      const again = run(p);
      expect([again.error, again.out]).toEqual([null, shown]);
      expect(proofs.programs[p.id], "no compiler record: run npm run prove:ds-course").toBeTruthy();
      expect([proofs.programs[p.id].error, proofs.programs[p.id].out]).toEqual([undefined, shown]);
      const real = proofs.editor[p.id];
      expect(real, "no editor record: run npm run prove:ds-course").toBeTruthy();
      expect(real.sha, "the record is for another text: run npm run prove:ds-course").toBe(editorSha(starter.code));
      expect([real.error, real.out]).toEqual([undefined, shown]);
    });
  }

  it("labStarter: each structure's program and what it must print", () => {
    const main = (...lines: string[]) => "static void Main()\n{\n" + lines.map(l => "    " + l).join("\n") + "\n}";
    expect(labStarter("stack", { values: [1, 2], name: "st" })).toEqual({ code: main("Stack<int> st = new Stack<int>();", "st.Push(1);", "st.Push(2);", LAB_STARTER_HINT, "Console.WriteLine(st);"), out: "[2,1]\n" });
    expect(labStarter("queue", { type: "string", values: ["a", "b"] })).toEqual({ code: main("Queue<string> q = new Queue<string>();", "q.Insert(\"a\");", "q.Insert(\"b\");", LAB_STARTER_HINT, "Console.WriteLine(q);"), out: "[a,b]\n" });
    expect(labStarter("stack", {})).toEqual({ code: main("Stack<int> s = new Stack<int>();", LAB_STARTER_HINT, "Console.WriteLine(s);"), out: "[]\n" });
    const loop = ["Node<char> Pos = Head;", "while (Pos != null)", "{", "    Console.Write(Pos.GetValue() + \" \");", "    Pos = Pos.GetNext();", "}", "Console.WriteLine();"];
    expect(labStarter("chain", { type: "char", values: ["a", "b"], name: "Head" })).toEqual({ code: main("Node<char> Head = new Node<char>('a', new Node<char>('b'));", "Node<char> p = Head;", LAB_STARTER_HINT, ...loop), out: "a b \n" });
    expect((labStarter("chain", {}) as { code: string; out: string }).code).toContain("Node<int> chain = null;");
    expect((labStarter("chain", {}) as { out: string }).out).toBe("\n");
    const walk = (name: string, ...body: string[]) => "static void " + name + "(BinNode<int> bt)\n{\n    if (bt == null)\n        return;\n" + body.map(l => "    " + l).join("\n") + "\n}\n\n";
    const PRE = walk("PreOrder", "Console.Write(bt.GetValue() + \" \");", "PreOrder(bt.GetLeft());", "PreOrder(bt.GetRight());");
    const IN = walk("InOrder", "InOrder(bt.GetLeft());", "Console.Write(bt.GetValue() + \" \");", "InOrder(bt.GetRight());");
    // a tree in pre-order, a search tree in order; a short tree on one line, a long one from its two subtrees
    expect(labStarter("tree", { tree: [5, 3, 7], name: "bt" })).toEqual({ code: PRE + main("BinNode<int> bt = new BinNode<int>(new BinNode<int>(3), 5, new BinNode<int>(7));", LAB_STARTER_HINT, "PreOrder(bt);", "Console.WriteLine();"), out: "5 3 7 \n" });
    expect(labStarter("bst", { tree: [5, 3, 7] })).toEqual({ code: IN + main("BinNode<int> t = new BinNode<int>(new BinNode<int>(3), 5, new BinNode<int>(7));", LAB_STARTER_HINT, "InOrder(t);", "Console.WriteLine();"), out: "3 5 7 \n" });
    expect(labStarter("tree", { tree: null })).toEqual({ code: PRE + main("BinNode<int> t = null;", LAB_STARTER_HINT, "PreOrder(t);", "Console.WriteLine();"), out: "\n" });
    expect(labStarter("bst", { tree: [50, [30, 10, 40], [70, null, 80]], name: "bt" })).toEqual({
      code: IN + main("BinNode<int> Left = new BinNode<int>(new BinNode<int>(10), 30, new BinNode<int>(40));", "BinNode<int> Right = new BinNode<int>(null, 70, new BinNode<int>(80));", "BinNode<int> bt = new BinNode<int>(Left, 50, Right);", LAB_STARTER_HINT, "InOrder(bt);", "Console.WriteLine();"),
      out: "10 30 40 50 70 80 \n",
    });
    // the fullest lab the activity reads still fits the editor's limit by far
    const full = labStarter("stack", { type: "string", values: Array.from({ length: LAB_MAX_ITEMS }, () => "abcdefgh") }) as { code: string };
    expect(full.code.length).toBeLessThan(1000);
  });

  it("labStarter refuses what it cannot write: an unknown structure, a lab named as one of the program's own names", () => {
    expect(() => labStarter("heap", {})).toThrow(/unknown structure/);
    for (const name of ["p", "Pos", "Left", "Right"]) expect(() => labStarter("chain", { name }), name).toThrow(/a name the starter program uses/);
    expect(() => labStarter("chain", { name: "Head" })).not.toThrow();
  });

  it("the tool refuses, when the course is built, a lab whose starter would not print the lab's structure", () => {
    // «007» is written into the program as the number 7, while the lab's values say 007: the two would not be the same structure
    expect(() => LAB("stack", { values: ["007"] })).toThrow(/the starter program does not print the lab's structure/);
    expect(() => LAB("chain", { values: ["007", 8], name: "Head" })).toThrow(/the starter program does not print the lab's structure/);
    const ok = LAB("stack", { values: [7] }) as { config: { program: string }; _starter: Prog; _prove: { out: string } };
    expect(ok.config.program).toBe(ok._starter.code);
    expect(ok._prove.out).toBe("[7]\n");
  });

  it("the tool's default names are the activity's (a lab whose author gave none)", () => {
    for (const [structure, name] of Object.entries(LAB_DEFAULT_NAME as Record<string, string>)) {
      const lab = readDsLab(structure === "tree" || structure === "bst" ? { structure, tree: null } : { structure, values: [] });
      expect(lab?.name, structure).toBe(name);
    }
  });
});
