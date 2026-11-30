// Teacher C# lab, phase V2 (docs/enterprise-csharp-visual-lab-plan.md §10) — the GOLDEN proof of the trace recorder (Tracer.cs):
// every traced program of «مبنى المعطيات» is recorded by the real C# compiler in the lab (real Chromium, the lab's own frame and
// worker, as the teacher's page uses it) and compared, step by step, with the steps the course recorded for it
// (scripts/ds-course/cs-lite.mjs — the recording every published «ds-trace» shows, itself proven equal in output to dotnet by
// scripts/ds-course/ds-course.proof.test.ts).
//   node tools/csharp-lab/golden.mjs <published wwwroot>      (env: PLAYWRIGHT_CORE_DIR, CHROMIUM_PATH, optional REPORT_DIR)
// Compared, per step: the line; each frame's name and variables (name and value); the objects (kind, value / items / fields, and
// which object each reference points at); the output so far; the error mark. Object ids are compared as IDENTITIES: both traces
// are renumbered by first appearance across the whole trace, so the same object must keep one number from step to step on both
// sides. The Arabic notes are NOT compared (the lab writes its own). Exit 1 when one program differs; the report lists them.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { buildCourse } from "../../scripts/build-ds-course.mjs";
import { execute } from "../../scripts/ds-course/dsl.mjs";

const root = path.resolve(process.argv[2] || "");
if (!process.argv[2] || !fs.existsSync(path.join(root, "index.html"))) { console.error("usage: golden.mjs <published wwwroot>"); process.exit(2); }
const reportDir = path.resolve(process.env.REPORT_DIR || "csharp-lab-report");
fs.mkdirSync(reportDir, { recursive: true });
const BOOK = fs.readFileSync(new URL("../../api/src/data/course-libraries/899271d.cs", import.meta.url), "utf8");

// ── the course's traced programs and what the course recorded for them ──
const { raw } = buildCourse();
const programs = new Map();
for (const r of raw) if (r.block._prog) programs.set(r.block._prog.id, { prog: r.block._prog, where: r.block.id });
const only = process.env.GOLDEN_ONLY ? new Set(process.env.GOLDEN_ONLY.split(",")) : null;   // debugging: some programs (by block id)
if (!only && programs.size < 200) { console.error("expected the course's ~219 traced programs, found " + programs.size); process.exit(1); }
const cases = [...programs.values()].filter(x => !only || only.has(x.where)).map(({ prog, where }) => ({ prog, where, expected: execute(prog, 2000) }));

// ── canonical form: ids renumbered by first appearance across the whole trace ──
function canonical(steps) {
  const map = new Map();
  const idOf = id => { if (!map.has(id)) map.set(id, map.size + 1); return map.get(id); };
  return steps.map(st => {
    const byId = new Map((st.objs || []).map(o => [o.id, o]));
    const order = [];
    const seen = new Set();
    const visit = id => {
      if (id === null || id === undefined || seen.has(id)) return;
      seen.add(id); idOf(id); order.push(id);
      const o = byId.get(id);
      if (!o) return;
      if (o.k === "node") visit(o.next);
      if (o.k === "bin") { visit(o.l); visit(o.r); }
      if (o.k === "obj") for (const [, v] of o.fields) if (v.t === "ref") visit(v.id);
    };
    const val = v => (v.t === "ref" ? { t: "ref", id: idOf(v.id) } : v);
    const frames = (st.frames || []).map(f => ({ name: f.name, vars: f.vars.map(([n, v]) => { if (v.t === "ref") visit(v.id); return [n, val(v)]; }) }));
    for (const f of st.frames || []) for (const [, v] of f.vars) if (v.t === "ref") visit(v.id);
    for (const o of st.objs || []) visit(o.id);
    const objs = (st.objs || []).map(o => {
      const c = { ...o, id: idOf(o.id) };
      if (o.k === "node") c.next = o.next === null ? null : idOf(o.next);
      if (o.k === "bin") { c.l = o.l === null ? null : idOf(o.l); c.r = o.r === null ? null : idOf(o.r); }
      if (o.k === "obj") c.fields = o.fields.map(([n, v]) => [n, val(v)]);
      return c;
    }).sort((a, b) => a.id - b.id);
    return { line: st.line, frames, objs, out: st.out, error: !!st.error };
  });
}
function firstDifference(a, b) {
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const x = JSON.stringify(a[i]), y = JSON.stringify(b[i]);
    if (x !== y) return { step: i, course: a[i] ?? null, lab: b[i] ?? null };
  }
  return null;
}

// ── the lab, as the teacher's page uses it (sandboxed frame; the runtime's files through this page) ──
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm" };
const HOST_PAGE = `<!doctype html><meta charset="utf-8"><title>host</title>
<iframe id="lab" sandbox="allow-scripts" src="/csharp-lab/index.html" hidden></iframe>
<script type="module">
const frame = document.getElementById("lab"); const pending = new Map(); let n = 0, ready;
window.labReady = new Promise(r => { ready = r; });
window.addEventListener("message", e => {
  if (e.source !== frame.contentWindow) return;
  const m = e.data || {};
  if (m.type === "lab-ready") ready();
  if (m.type === "fetch") {
    fetch("/csharp-lab/_framework/" + m.name).then(r => (r.ok ? r.arrayBuffer() : Promise.reject())).then(
      buffer => frame.contentWindow.postMessage({ type: "fetched", id: m.id, buffer }, "*", [buffer]),
      () => frame.contentWindow.postMessage({ type: "fetched", id: m.id, error: true }, "*"));
  }
  if (m.type === "result" && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); }
});
window.labRun = (source, stdin, library) => new Promise(res => { const id = "r" + (++n); pending.set(id, res); frame.contentWindow.postMessage({ type: "run", id, source, stdin, library }, "*"); });
window.labTrace = (source, stdin, library, options) => new Promise(res => { const id = "t" + (++n); pending.set(id, res); frame.contentWindow.postMessage({ type: "trace", id, source, stdin, library, options }, "*"); });
window.labColumns = (source, library, options) => new Promise(res => { const id = "c" + (++n); pending.set(id, res); frame.contentWindow.postMessage({ type: "columns", id, source, library, options }, "*"); });
</script>`;
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (pathname === "/") { res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); res.end(HOST_PAGE); return; }
  const file = path.join(root, pathname.replace(/^\/csharp-lab\//, ""));
  if (!pathname.startsWith("/csharp-lab/") || !file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Access-Control-Allow-Origin": "*" });
  res.end(fs.readFileSync(file));
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const require = createRequire(path.join(process.env.PLAYWRIGHT_CORE_DIR || process.cwd(), "package.json"));
const { chromium } = require("playwright-core");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage();
const pageErrors = [];
page.on("pageerror", e => pageErrors.push(String(e)));
await page.goto("http://127.0.0.1:" + server.address().port + "/");
await page.evaluate(() => window.labReady);

const results = [];
const started = Date.now();
for (const c of cases) {
  const p = c.prog;
  const options = JSON.stringify({ shown: p.shownLines, entry: p.entry, quiet: p.quiet, maxSteps: 2000 });
  let r;
  // As the course's real-compiler proof compiles it (scripts/ds-course/prove-dotnet.mjs): the whole program inside one static class —
  // on its FIRST line, so every line number is unchanged.
  const source = "public static class Prog { " + p.source + "\n}";
  try { r = await page.evaluate(([s, i, l, o]) => Promise.race([window.labTrace(s, i, l, o), new Promise(res => setTimeout(() => res({ status: "no-answer", steps: [] }), 60000))]), [source, p.stdin, BOOK, options]); }
  catch (e) { r = { status: "threw", stderr: String(e), steps: [] }; }
  const course = canonical(c.expected.steps);
  const lab = canonical(r.steps || []);
  const diff = firstDifference(course, lab);
  const statusOk = c.expected.error ? r.status === "runtime-error" : r.status === "success";
  const ok = !diff && statusOk;
  results.push({ id: p.id, where: c.where, ok, status: r.status, courseSteps: course.length, labSteps: lab.length, diff, stderr: ok ? undefined : String(r.stderr || "").slice(0, 400) });
  if (!ok) console.log("✗ " + c.where + " (" + p.id + "): " + r.status + (diff ? " — first difference at step " + diff.step : ""));
  if (!ok && only) console.log(JSON.stringify({ source: p.source, shown: p.shownLines, course: diff?.course, lab: diff?.lab, courseSteps: course.slice(0, 3), labSteps: lab.slice(0, 3) }, null, 1));
}

// ── beyond the course: the recorder must never change what a program does, and must keep its own limits ──
// Each program is traced AND run: the traced output must equal the plain run's output (the recorder adds nothing to stdout).
// V11: structs and static fields — a static constructor that prints (Counter), safe static initialisers (Program)
const V11_SOURCE = "struct Point { public int X; public int Y; public Point(int x, int y) { X = x; Y = y; } }\nstruct Seg { public Point A; public Point B; }\nclass Shape { public string Name = \"box\"; public Point Pos; public Point[] Corners = new Point[2]; }\nclass Counter\n{\n    public static int Made;\n    public static List<Shape> All = new List<Shape>();\n    static Counter() { Console.WriteLine(\"init\"); }\n    public static void Add(Shape s) { Made++; All.Add(s); }\n}\nclass Program\n{\n    static int total = 5;\n    static int[] marks = new int[3];\n    static void Main()\n    {\n        Console.WriteLine(\"start\");\n        Point p = new Point(1, 2);\n        Point q = p;\n        q.X = 9;\n        Seg seg = new Seg { A = p, B = q };\n        Shape s = new Shape();\n        s.Pos = q;\n        s.Corners[1] = new Point(3, 4);\n        Counter.Add(s);\n        total = total + Counter.Made;\n        marks[0] = 7;\n        Console.WriteLine(p.X + \" \" + q.X + \" \" + total);\n    }\n}";
// V12: methods and functions — by value, ref, out (declared in the call), a recursion
const V12_SOURCE = "class Program\n{\n    static int Max(int x, int y)\n    {\n        if (x > y) return x;\n        return y;\n    }\n    static void Swap(ref int a, ref int b)\n    {\n        int t = a;\n        a = b;\n        b = t;\n    }\n    static void Split(int n, out int tens, out int ones)\n    {\n        tens = n / 10;\n        ones = n % 10;\n    }\n    static int Fact(int n)\n    {\n        if (n <= 1) return 1;\n        return n * Fact(n - 1);\n    }\n    static void Main()\n    {\n        int a = 3, b = 7;\n        int m = Max(a, 5);\n        Swap(ref a, ref b);\n        Split(42, out int t, out var o);\n        int f = Fact(3);\n        Console.WriteLine(m + \" \" + a + \" \" + b + \" \" + t + o + \" \" + f);\n    }\n}";
const CE7_SOURCE = "static void Main()\n{\n    int[] a = { 3, 1, 2 };\n    for (int j = 0; j < 2; j++)\n        if (a[j] > a[j + 1]) { int t = a[j]; a[j] = a[j + 1]; a[j + 1] = t; }\n    int i = 1;\n    Console.Write(a[i - 1] + \"\" + a[1 + i] + a[i * 2] + a[i + i] + a[0]);\n    int[,] g = new int[2, 2];\n    int c = 1;\n    i = 0;\n    g[i + 1, c] = 4;\n    Console.WriteLine(\" \" + g[1, 1]);\n}";
const CE8A_SOURCE = "static int F(int x) { return x; }\nstatic void Main()\n{\n    int[] a = { 5, 3, 8, 1, 9 };\n    int n = a.Length, i = 1, j = 2, lo = 0, hi = 4;\n    int[] أرقام = { 7, 6 };\n    Console.Write(a[i + j] + \" \" + a[n - i - 1] + \" \" + a[(lo + hi) / 2] + \" \" + a[a.Length - 1] + \" \" + a[i * 2] + \" \" + a[F(i)] + \" \" + a[0] + \" \" + أرقام[i] + \" \" + a[j + 1]);\n    Console.WriteLine();\n}";
const BEYOND = [
  { name: "foreach, List<T>, LINQ, string interpolation", stdin: "",
    source: "static void Main()\n{\n    var list = new List<int> { 4, 1, 3 };\n    int sum = 0;\n    foreach (var x in list) sum += x;\n    Console.WriteLine($\"{sum} {list.Where(v => v > 1).Count()} {string.Join(\",\", list.OrderBy(v => v))}\");\n}",
    check: (t, steps) => t.status === "success" && steps.some(s => s.frames[0].vars.some(([n, v]) => n === "sum" && v.s === "8")) },
  { name: "switch, a lambda, a local function, a ternary", stdin: "",
    source: "static void Main()\n{\n    int k = 2;\n    Func<int, int> twice = v => v * 2;\n    int Sq(int v) { return v * v; }\n    switch (k)\n    {\n        case 1: Console.WriteLine(\"one\"); break;\n        case 2: Console.WriteLine(twice(k) + Sq(k)); break;\n        default: Console.WriteLine(\"other\"); break;\n    }\n    Console.WriteLine(k > 1 ? \"big\" : \"small\");\n}",
    check: (t) => t.status === "success" && t.stdout === "8\nbig\n" },
  { name: "a class with a property and ToString inside the book's Queue<T> (an item shows by its ToString)", stdin: "", library: true,
    source: "public class Student\n{\n    public string Name { get; set; }\n    public int Grade;\n    public Student(string n, int g) { Name = n; Grade = g; }\n    public override string ToString() { return Name + \" (\" + Grade + \")\"; }\n}\npublic class Program\n{\n    public static void Main()\n    {\n        Queue<Student> q = new Queue<Student>();\n        q.Insert(new Student(\"Ali\", 92));\n        q.Insert(new Student(\"Sara\", 88));\n        Console.WriteLine(q.Remove());\n    }\n}",
    check: (t, steps) => t.status === "success" && t.stdout === "Ali (92)\n" && steps.some(s => s.objs.some(o => o.k === "queue" && o.items.join("|") === "Ali (92)|Sara (88)")) },
  { name: "a writer's object with fields (Name from its auto-property)", stdin: "",
    source: "public class P\n{\n    public string Name { get; set; } = \"x\";\n    public int Age = 3;\n}\npublic class Program\n{\n    public static void Main()\n    {\n        P p = new P();\n        p.Age = 4;\n        Console.WriteLine(p.Age);\n    }\n}",
    check: (t, steps) => t.status === "success" && steps.some(s => s.objs.some(o => o.k === "obj" && o.type === "P" && JSON.stringify(o.fields) === JSON.stringify([["Name", { t: "v", s: "\"x\"" }], ["Age", { t: "v", s: "4" }]]))) },
  { name: "a ref parameter, an out parameter, a struct, an expression-bodied method", stdin: "",
    source: "struct Pt { public int X; }\nclass Program\n{\n    static void Inc(ref int v) { v++; }\n    static bool Half(int v, out int h) { h = v / 2; return v % 2 == 0; }\n    static int Sq(int v) => v * v;\n    static void Main()\n    {\n        int a = 5;\n        Inc(ref a);\n        Half(a, out int h);\n        Pt p = new Pt { X = Sq(h) };\n        Console.WriteLine(a + \" \" + h + \" \" + p.X);\n    }\n}",
    check: (t) => t.status === "success" && t.stdout === "6 3 9\n" },
  { name: "input with Console.ReadLine while traced", stdin: "7\n",
    source: "static void Main()\n{\n    int n = int.Parse(Console.ReadLine());\n    Console.WriteLine(n * n);\n}",
    check: (t, steps) => t.status === "success" && t.stdout === "49\n" && steps.some(s => s.frames[0].vars.some(([v, x]) => v === "n" && x.s === "7")) },
  // Visual lab V4 part 2 — «اكشف الداخل»: the book's Stack<T> recorded as the object it is (its Head) and its Node<T> chain
  { name: "«اكشف الداخل»: the book's Stack<T> as an object whose Head points at the Node<T> chain 3 → 2 → 1", stdin: "", library: true, options: { inside: true },
    source: "static void Main()\n{\n    Stack<int> s = new Stack<int>();\n    for (int i = 1; i <= 3; i++) s.Push(i);\n    Console.WriteLine(s);\n}",
    check: (t, steps) => {
      const last = steps.at(-1);
      const st = last && last.objs.find(o => o.k === "obj" && o.type === "Stack");
      const head = st && st.fields.find(([n]) => n === "Head");
      const byId = new Map((last?.objs || []).map(o => [o.id, o]));
      const chain = [];
      for (let id = head && head[1].id; id != null && chain.length < 10; id = byId.get(id)?.next) chain.push(byId.get(id)?.v);
      return t.status === "success" && t.stdout === "[3,2,1]\n" && !last.objs.some(o => o.k === "stack") && chain.join(",") === "3,2,1";
    } },
  { name: "«اكشف الداخل»: the book's Queue<T> as an object whose First → 1 → 2 and Last → 2", stdin: "", library: true, options: { inside: true },
    source: "static void Main()\n{\n    Queue<int> q = new Queue<int>();\n    q.Insert(1); q.Insert(2);\n    Console.WriteLine(q);\n}",
    check: (t, steps) => {
      const last = steps.at(-1);
      const qu = last && last.objs.find(o => o.k === "obj" && o.type === "Queue");
      const field = name => qu && qu.fields.find(([n]) => n === name)?.[1];
      const byId = new Map((last?.objs || []).map(o => [o.id, o]));
      const chain = [];
      for (let id = field("First")?.id; id != null && chain.length < 10; id = byId.get(id)?.next) chain.push(byId.get(id)?.v);
      return t.status === "success" && t.stdout === "[1,2]\n" && !last.objs.some(o => o.k === "queue") && chain.join(",") === "1,2"
        && byId.get(field("Last")?.id)?.v === "2";
    } },
  // Viz.Show / Viz.Pause: the visual run's own marks (a «تشغيل» of the same program does not know Viz: compile error, by design)
  { name: "Viz.Show gives the step its title, Viz.Pause marks a stop; «تشغيل» does not know Viz", stdin: "", library: true, plainCompileError: true,
    source: "static void Main()\n{\n    Queue<int> q = new Queue<int>();\n    q.Insert(1); q.Insert(2);\n    Viz.Show(\"بعد الإدخال\");\n    q.Remove();\n    Viz.Pause(\"قبل الطباعة\");\n    Console.WriteLine(q);\n}",
    check: (t, steps) => t.status === "success" && t.stdout === "[2]\n"
      && steps.some(s => s.line === 5 && s.note === "بعد الإدخال" && !s.pause)
      && steps.some(s => s.line === 7 && s.note === "قبل الطباعة" && s.pause === true)
      && steps.filter(s => s.pause).length === 1 },
  { name: "a program with its own class Viz keeps it (no duplicate, no marks)", stdin: "",
    source: "class Viz { public static void Show(string s) { Console.WriteLine(\"mine \" + s); } }\nclass Program { static void Main() { Viz.Show(\"x\"); } }",
    check: (t, steps) => t.status === "success" && t.stdout === "mine x\n" && !steps.some(s => s.pause || s.note === "x") },
  { name: "the step limit: a loop without end stops as «step-limit» with exactly the limit's steps", stdin: "", options: { maxSteps: 50 },
    source: "static void Main()\n{\n    long i = 0;\n    while (true) i++;\n}",
    check: (t, steps) => t.status === "step-limit" && steps.length === 50 },
  { name: "a run-time error: a last step on the failing line, marked as an error", stdin: "",
    source: "static void Main()\n{\n    int z = 0;\n    int r = 10 / z;\n}",
    check: (t, steps) => t.status === "runtime-error" && steps.at(-1).error === true && steps.at(-1).line === 4 && /DivideByZero/.test(t.stderr) },
  // Visual lab V5 — rich types (option `rich`, the teacher's visual run only; every case above, and the 219, are recorded without it)
  { name: "V5 Queue<Student>: each item keeps its text and refers to the Student object, recorded with its fields", stdin: "", library: true, options: { rich: true },
    source: "class Student { public string Name; public int Grade; public Student(string n, int g) { Name = n; Grade = g; } }\nclass Program\n{\n    static void Main()\n    {\n        Queue<Student> q = new Queue<Student>();\n        q.Insert(new Student(\"Ali\", 92));\n        q.Insert(new Student(\"Sara\", 88));\n        Console.WriteLine(q.Head().Name);\n    }\n}",
    check: (t, steps) => {
      const last = steps.at(-1), byId = new Map(last.objs.map(o => [o.id, o]));
      const q = last.objs.find(o => o.k === "queue");
      const people = (q?.refs || []).map(id => byId.get(id));
      return t.status === "success" && t.stdout === "Ali\n" && q.items.join("|") === "(Ali, 92)|(Sara, 88)"
        && people.length === 2 && people.every(o => o?.k === "obj" && o.type === "Student")
        && JSON.stringify(people[1].fields) === JSON.stringify([["Name", { t: "v", s: "\"Sara\"" }], ["Grade", { t: "v", s: "88" }]]);
    } },
  { name: "V5 Node<Student>: the cell's value refers to the Student", stdin: "", library: true, options: { rich: true },
    source: "class Student { public string Name; public Student(string n) { Name = n; } public override string ToString() => Name; }\nclass Program\n{\n    static void Main()\n    {\n        Node<Student> n = new Node<Student>(new Student(\"Omar\"));\n        Console.WriteLine(n.GetValue());\n    }\n}",
    check: (t, steps) => {
      const last = steps.at(-1), node = last.objs.find(o => o.k === "node"), byId = new Map(last.objs.map(o => [o.id, o]));
      return t.status === "success" && t.stdout === "Omar\n" && node?.v === "Omar" && byId.get(node.ref)?.type === "Student";
    } },
  { name: "V5 Stack<Queue<int>>: each item of the stack refers to its queue, drawn with its own items", stdin: "", library: true, options: { rich: true },
    source: "static void Main()\n{\n    Stack<Queue<int>> s = new Stack<Queue<int>>();\n    Queue<int> a = new Queue<int>(); a.Insert(1); a.Insert(2);\n    Queue<int> b = new Queue<int>(); b.Insert(3);\n    s.Push(a); s.Push(b);\n    Console.WriteLine(s.Top());\n}",
    check: (t, steps) => {
      const last = steps.at(-1), byId = new Map(last.objs.map(o => [o.id, o]));
      const st = last.objs.find(o => o.k === "stack");
      const inner = (st?.refs || []).map(id => byId.get(id));
      return t.status === "success" && t.stdout === "[3]\n" && st.items.join("|") === "[3]|[1,2]"
        && inner.map(o => o?.k + ":" + o?.items.join(",")).join("|") === "queue:3|queue:1,2";
    } },
  { name: "V5 an array is an object a variable refers to; a[i] gives the pointer pair; its cells change in place", stdin: "", options: { rich: true },
    source: "static void Main()\n{\n    int[] a = { 5, 3, 8 };\n    for (int i = 0; i < a.Length; i++) a[i] = a[i] * 2;\n    Console.WriteLine(a[2]);\n}",
    check: (t, steps) => {
      const last = steps.at(-1), arr = last.objs.find(o => o.k === "array");
      const aVar = last.frames[0].vars.find(([n]) => n === "a")?.[1];
      return t.status === "success" && t.stdout === "16\n" && arr?.type === "int[]" && arr.items.join(",") === "10,6,16"
        && aVar?.t === "ref" && aVar.id === arr.id && JSON.stringify(t.pointers) === JSON.stringify([["a", "i"]])
        && steps.some(s => s.objs.find(o => o.k === "array")?.items.join(",") === "10,3,8");
    } },
  { name: "V5 C#'s collections: List<string>, Dictionary<string,int>, HashSet<int>, Stack<int>, Queue<int>", stdin: "", options: { rich: true },
    source: "static void Main()\n{\n    List<string> names = new List<string> { \"a\", \"b\" };\n    Dictionary<string, int> ages = new Dictionary<string, int>();\n    ages[\"a\"] = 7;\n    HashSet<int> seen = new HashSet<int> { 4 };\n    Stack<int> st = new Stack<int>(); st.Push(1); st.Push(2);\n    Queue<int> qu = new Queue<int>(); qu.Enqueue(9);\n    Console.WriteLine(names.Count + ages[\"a\"]);\n}",
    check: (t, steps) => {
      const o = steps.at(-1).objs, of = k => o.filter(x => x.k === k);
      return t.status === "success" && t.stdout === "9\n"
        && of("array").some(x => x.type === "List<string>" && x.items.join(",") === "a,b")
        && of("map").some(x => x.type === "Dictionary<string, int>" && x.keys.join() === "a" && x.items.join() === "7")
        && of("set").some(x => x.type === "HashSet<int>" && x.items.join() === "4")
        && of("stack").some(x => x.items.join(",") === "2,1") && of("queue").some(x => x.items.join() === "9");
    } },
  { name: "V5 without `rich` the same Queue<Student> is recorded as before (no refs, no Student objects)", stdin: "", library: true,
    source: "class Student { public string Name; public int Grade; public Student(string n, int g) { Name = n; Grade = g; } }\nclass Program\n{\n    static void Main()\n    {\n        Queue<Student> q = new Queue<Student>();\n        q.Insert(new Student(\"Ali\", 92));\n        int[] a = { 1 };\n        Console.WriteLine(a[0]);\n    }\n}",
    check: (t, steps) => {
      const last = steps.at(-1);
      return t.status === "success" && !("pointers" in t) && last.objs.every(o => !("refs" in o) && o.k !== "array" && o.type !== "Student")
        && steps.every(s => !("ret" in s) && s.frames.every(f => !("call" in f)))   // V8: no call ids, no returned values
        && last.frames[0].vars.some(([n, v]) => n === "a" && v.t === "arr");
    } },
  // Visual lab V8 — the call tree's data (rich only): a call id per frame, the returned value on the returning step
  { name: "V8 Fib(4): every call has its own id, its parent is the frame below it, and each return carries its value", stdin: "", options: { rich: true },
    source: "static int Fib(int n)\n{\n    if (n < 2) return n;\n    return Fib(n - 1) + Fib(n - 2);\n}\nstatic void Main()\n{\n    Console.WriteLine(Fib(4));\n}",
    check: (t, steps) => {
      const calls = new Map();                                    // call → { name, parent, n }
      for (const s of steps) s.frames.forEach((f, d) => { if (!calls.has(f.call)) calls.set(f.call, { name: f.name, parent: d ? s.frames[d - 1].call : null, n: f.vars.find(([k]) => k === "n")?.[1].s }); });
      const fibs = [...calls.values()].filter(c => c.name === "Fib");
      const rets = steps.filter(s => "ret" in s).map(s => s.frames.at(-1).call + "=" + s.ret);
      const root = [...calls.entries()].find(([, c]) => c.name === "Fib" && calls.get(c.parent)?.name === "Main");
      return t.status === "success" && t.stdout === "3\n" && fibs.length === 9 && fibs.map(c => c.n).join(",") === "4,3,2,1,0,1,2,1,0"
        && rets.length === 9 && rets.at(-1) === root[0] + "=3" && steps.every(s => s.frames.every(f => Number.isInteger(f.call)));
    } },
  // Visual lab V9 — «أسس علم الحاسوب» (rich only): expression values, variable types, digits, a 2D array, string indexing
  { name: "V9 digits: n % 10 and n / 10 noted with their values each turn; the program names n as taken apart in base 10; types", stdin: "", options: { rich: true },
    source: "static void Main()\n{\n    int n = 1234, sum = 0;\n    while (n > 0)\n    {\n        sum += n % 10;\n        n = n / 10;\n    }\n    Console.WriteLine(sum);\n}",
    check: (t, steps) => {
      const ev = steps.flatMap(s => s.evals || []).map(([e, v]) => e + "=" + v);
      const types = steps.find(s => s.frames[0].types)?.frames[0].types;
      return t.status === "success" && t.stdout === "10\n" && JSON.stringify(t.digits) === JSON.stringify([["n", 10]])
        && ev.includes("n % 10=4") && ev.includes("n / 10=123") && ev.includes("n % 10=1") && ev.includes("n > 0=true") && ev.includes("n > 0=false")
        && JSON.stringify(types) === JSON.stringify(["int", "int"]);
    } },
  { name: "V9 booleans: each part of && / || / ! with its value; short-circuit unchanged (the right side is not run)", stdin: "", options: { rich: true },
    source: "static bool Side() { Console.WriteLine(\"side\"); return true; }\nstatic void Main()\n{\n    int a = 3, b = 7;\n    bool ok = a > 0 && b < 5;\n    bool skip = a < 0 && Side();\n    bool not = !(a == b) || Side();\n    Console.WriteLine(ok + \" \" + skip + \" \" + not);\n}",
    check: (t, steps) => {
      const on = line => (steps.find(s => s.line === line && s.evals)?.evals || []).map(([e, v]) => e + "=" + v).join(" | ");
      return t.status === "success" && t.stdout === "False False True\n"
        && on(5) === "a > 0=true | b < 5=false | a > 0 && b < 5=false"
        && on(6) === "a < 0=false | a < 0 && Side()=false"
        && on(7) === "a == b=false | !(a == b)=true | !(a == b) || Side()=true";
    } },
  { name: "V9 a two-dimensional array is a grid of rows, and a[i, j] gives the pointer triple", stdin: "", options: { rich: true },
    source: "static void Main()\n{\n    int[,] g = new int[2, 3];\n    for (int i = 0; i < 2; i++)\n        for (int j = 0; j < 3; j++)\n            g[i, j] = i * 3 + j;\n    Console.WriteLine(g[1, 2]);\n}",
    check: (t, steps) => {
      const grid = steps.at(-1).objs.find(o => o.k === "grid");
      return t.status === "success" && t.stdout === "5\n" && grid?.type === "int[,]" && JSON.stringify(grid.rows) === JSON.stringify([["0", "1", "2"], ["3", "4", "5"]])
        && JSON.stringify(t.pointers) === JSON.stringify([["g", "i", "j"]]);
    } },
  { name: "V9 a string indexed by s[i] gives the pointer pair; its type is string", stdin: "", options: { rich: true },
    source: "static void Main()\n{\n    string s = \"abc\";\n    for (int i = 0; i < s.Length; i++) Console.Write(s[i]);\n}",
    check: (t, steps) => t.status === "success" && t.stdout === "abc" && JSON.stringify(t.pointers) === JSON.stringify([["s", "i"]])
      && steps.some(s => s.frames[0].types?.join(",") === "string,int") },
  // CE7 (docs/enterprise-csharp-editor-review-ce.md §17): with `offsets`, an index a name and a whole number 1..99 is a pointer too —
  // a[j + 1] «j+1», a[i - 1] «i-1», a[1 + i] «i+1» (one form), g[i + 1, c]; i * 2, i + i and a[0] are not; without `offsets`, as before
  { name: "CE7 offsets: a[j] and a[j + 1] (a swap), a[i - 1], a[1 + i], g[i + 1, c]; not i * 2, i + i, a[0]", stdin: "", options: { rich: true, offsets: true },
    source: CE7_SOURCE,
    check: (t, steps) => t.status === "success" && t.stdout === "13331 4\n"
      && JSON.stringify(t.pointers) === JSON.stringify([["a", "j"], ["a", "j+1"], ["a", "i-1"], ["a", "i+1"], ["g", "i+1", "c"]])
      && steps.some(s => s.objs.find(o => o.k === "array")?.items.join(",") === "1,3,2") },
  { name: "CE7 without offsets (an older page): the same program gives the plain names only", stdin: "", options: { rich: true },
    source: CE7_SOURCE,
    check: (t) => t.status === "success" && t.stdout === "13331 4\n" && JSON.stringify(t.pointers) === JSON.stringify([["a", "j"]]) },
  // CE8a (docs/enterprise-csharp-editor-review-ce.md §18): with `exprs`, a wider index as written — a[i + j] «i+j», a[n - i - 1]
  // «n-i-1», a[(lo + hi) / 2] «(lo+hi)/2», a[a.Length - 1] «a.Length-1», a[i * 2] «i*2»; not a[F(i)], a[0]. And a name the page cannot
  // read (أرقام) is never written — before CE8a it was, and the page refused the whole trace
  { name: "CE8a exprs: i+j, n-i-1, (lo+hi)/2, a.Length-1, i*2, j+1; not F(i), a[0], nor the array أرقام", stdin: "", options: { rich: true, offsets: true, exprs: true },
    source: CE8A_SOURCE,
    check: (t) => t.status === "success" && t.stdout === "1 1 8 9 8 3 5 6 1\n"
      && JSON.stringify(t.pointers) === JSON.stringify([["a", "i+j"], ["a", "n-i-1"], ["a", "(lo+hi)/2"], ["a", "a.Length-1"], ["a", "i*2"], ["a", "j+1"]]) },
  { name: "CE8a without exprs (a CE7 page): «j+1» only; the array أرقام never written", stdin: "", options: { rich: true, offsets: true },
    source: CE8A_SOURCE,
    check: (t) => t.status === "success" && JSON.stringify(t.pointers) === JSON.stringify([["a", "j+1"]]) },
  { name: "CE8a rich only (an older page): a plain name a page cannot read (أرقام[i]) is not written either", stdin: "", options: { rich: true },
    source: CE8A_SOURCE,
    check: (t) => t.status === "success" && (t.pointers || []).every(p => p.every(x => /^[A-Za-z_][A-Za-z0-9_]*$/.test(x))) },
  // CE8d (§18): the visual run counts its input as «تشغيل» does (CE6d)
  { name: "CE8d the visual run says how the program used its input: 2 of 3 lines", stdin: "5\n7\n9\n", options: { rich: true },
    source: "static void Main()\n{\n    int a = int.Parse(Console.ReadLine());\n    int b = int.Parse(Console.ReadLine());\n    Console.WriteLine(a + b);\n}",
    check: (t) => t.status === "success" && t.stdout === "12\n" && JSON.stringify(t.input) === JSON.stringify({ lines: 3, read: 2, missed: 0, chars: false }) },
  { name: "CE8d a line asked for that was not given is counted; a compile error has no count", stdin: "1\n", options: { rich: true },
    source: "static void Main()\n{\n    string x = Console.ReadLine();\n    string y = Console.ReadLine();\n    Console.WriteLine(x + (y == null ? \"-\" : y));\n}",
    check: (t) => t.status === "success" && t.stdout === "1-\n" && JSON.stringify(t.input) === JSON.stringify({ lines: 1, read: 1, missed: 1, chars: false }) },
  { name: "V9 without rich: no evals, no types, no digits, and a 2D array stays a value", stdin: "",
    source: "static void Main()\n{\n    int n = 12;\n    int[,] g = new int[1, 2];\n    if (n % 10 > 1) g[0, 1] = n / 10;\n    Console.WriteLine(g[0, 1]);\n}",
    check: (t, steps) => t.status === "success" && t.stdout === "1\n" && !("digits" in t) && !("pointers" in t)
      && steps.every(s => !("evals" in s) && s.frames.every(f => !("types" in f)) && s.objs.every(o => o.k !== "grid")) },
  // Visual lab V6 — the trimmed lab: a program that needs a library the download leaves out is refused before it is recorded (LAB0001)
  // V10 (§20): the object diagram draws what the recorder already records — objects inside objects, arrays of objects, an array
  // inside an object, one object shared by two, a subclass with its base's fields — and objects that refer to each other
  { name: "V10 composite objects: Person[] → Persons; a Person holds an Address and an int[]; one Address shared by two; a Student's inherited fields; List<Person>", stdin: "", options: { rich: true },
    source: "class Address { public string City; public Address(string c) { City = c; } }\nclass Person\n{\n    public string Name;\n    public int Age;\n    public Address Home;\n    public int[] Marks;\n    public Person(string n, int a) { Name = n; Age = a; Marks = new int[3]; }\n}\nclass Student : Person { public Person Friend; public Student(string n, int a) : base(n, a) { } }\nclass Program\n{\n    static void Main()\n    {\n        Person[] people = new Person[2];\n        people[0] = new Person(\"Ali\", 20);\n        people[0].Home = new Address(\"Haifa\");\n        people[1] = new Student(\"Sara\", 22);\n        people[1].Home = people[0].Home;\n        ((Student)people[1]).Friend = people[0];\n        people[0].Marks[1] = 90;\n        people[1].Age = 23;\n        List<Person> all = new List<Person> { people[0] };\n        Console.WriteLine(people[1].Home.City);\n    }\n}",
    check: (t, steps) => {
      const last = steps.at(-1), byId = new Map(last.objs.map(o => [o.id, o]));
      const v = n => last.frames[0].vars.find(([x]) => x === n)?.[1];
      const arr = byId.get(v("people")?.id), list = byId.get(v("all")?.id);
      const [ali, sara] = (arr?.refs || []).map(id => byId.get(id));
      const f = (o, n) => o?.fields.find(([x]) => x === n)?.[1];
      return t.status === "success" && t.stdout === "Haifa\n" && arr?.k === "array" && arr.type === "Person[]"
        && ali?.type === "Person" && sara?.type === "Student"
        && JSON.stringify(sara.fields.map(([n]) => n)) === JSON.stringify(["Name", "Age", "Home", "Marks", "Friend"])
        && f(ali, "Home")?.t === "ref" && f(ali, "Home").id === f(sara, "Home")?.id && byId.get(f(ali, "Home").id)?.type === "Address"
        && byId.get(f(ali, "Marks")?.id)?.items.join(",") === "0,90,0" && f(sara, "Marks")?.id !== f(ali, "Marks")?.id
        && f(sara, "Friend")?.id === arr.refs[0] && f(sara, "Age")?.s === "23"
        && list?.type === "List<Person>" && JSON.stringify(list.refs) === JSON.stringify([arr.refs[0]])
        && steps.some(s => s.objs.find(o => o.id === sara.id)?.fields.find(([n]) => n === "Age")?.[1].s === "22");
    } },
  { name: "V10 objects that refer to each other (a.Other = b, b.Other = a): recorded as such, and the run is the same as «تشغيل»", stdin: "", options: { rich: true },
    source: "class Pal { public string Name; public Pal Other; public Pal(string n) { Name = n; } }\nclass Program\n{\n    static void Main()\n    {\n        Pal a = new Pal(\"A\");\n        Pal b = new Pal(\"B\");\n        a.Other = b;\n        b.Other = a;\n        List<Pal> all = new List<Pal> { a, b };\n        Console.WriteLine(all.Count);\n    }\n}",
    check: (t, steps) => {
      const last = steps.at(-1), byId = new Map((last?.objs || []).map(o => [o.id, o]));
      const v = n => last?.frames[0].vars.find(([x]) => x === n)?.[1];
      const a = byId.get(v("a")?.id), b = byId.get(v("b")?.id), list = byId.get(v("all")?.id);
      const other = o => o?.fields.find(([n]) => n === "Other")?.[1];
      return t.status === "success" && t.stdout === "2\n" && other(a)?.id === b?.id && other(b)?.id === a?.id
        && JSON.stringify(list?.refs) === JSON.stringify([a.id, b.id]) && list.items.join("|") === "(A, (B, …))|(B, (A, …))";
    } },
  // V11 (§21): the writer's structs as values with fields; the static fields of the writer's types — read only when reading them
  // runs nothing early (the output is compared with «تشغيل» for every case, so a static constructor run early would show)
  { name: "V11 structs: a Point is a value with its fields (q = p copies it), a struct inside a struct, a struct field of an object, Point[] cells as (x, y)", stdin: "", options: { rich: true },
    source: V11_SOURCE,
    check: (t, steps) => {
      const last = steps.at(-1), v = n => last.frames[0].vars.find(([x]) => x === n)?.[1];
      const f = (r, n) => r?.fields?.find(([x]) => x === n)?.[1];
      const shape = last.objs.find(o => o.k === "obj" && o.type === "Shape"), corners = last.objs.find(o => o.k === "array" && o.type === "Point[]");
      return t.status === "success" && v("p")?.t === "rec" && v("p").type === "Point" && f(v("p"), "X")?.s === "1" && f(v("q"), "X")?.s === "9" && f(v("q"), "Y")?.s === "2"
        && f(v("seg"), "A")?.t === "rec" && f(f(v("seg"), "B"), "X")?.s === "9"
        && f(shape, "Pos")?.t === "rec" && f(f(shape, "Pos"), "X")?.s === "9" && corners?.items.join("|") === "(0, 0)|(3, 4)"
        && JSON.stringify(last.frames[0].types) === JSON.stringify(["Point", "Point", "Seg", "Shape"]);
    } },
  { name: "V11 statics: Program's from the first step (total 5 → 6, marks → int[]); Counter's only once its static constructor ran; output order as «تشغيل»", stdin: "", options: { rich: true },
    source: V11_SOURCE,
    check: (t, steps) => {
      const of = (s, type) => (s.statics || []).find(x => x.name === type);
      const sv = (s, type, n) => of(s, type)?.vars.find(([x]) => x === n)?.[1];
      const firstCounter = steps.findIndex(s => of(s, "Counter"));
      const last = steps.at(-1), all = last.objs.find(o => o.id === sv(last, "Counter", "All")?.id);
      return t.status === "success" && t.stdout === "start\ninit\n1 9 6\n"
        && sv(steps[0], "Program", "total")?.s === "5" && sv(last, "Program", "total")?.s === "6"
        && last.objs.find(o => o.id === sv(last, "Program", "marks")?.id)?.items.join(",") === "7,0,0"
        && firstCounter > 0 && steps[firstCounter].out === "start\ninit\n" && steps.slice(0, firstCounter).every(s => !of(s, "Counter"))
        && sv(last, "Counter", "Made")?.s === "1" && all?.type === "List<Shape>" && all.refs?.length === 1;
    } },
  { name: "V11 a static initialiser that calls a method (it may print) is never read early: that type's statics are left out", stdin: "", options: { rich: true },
    source: "class Log\n{\n    public static int N = Make();\n    static int Make() { Console.WriteLine(\"made\"); return 3; }\n}\nclass Program\n{\n    static void Main()\n    {\n        Console.WriteLine(\"a\");\n        int n = Log.N;\n        Console.WriteLine(n);\n    }\n}",
    check: (t, steps) => t.status === "success" && /a\n(made\n)?3\n|made\na\n3\n/.test(t.stdout) && steps.every(s => !(s.statics || []).some(x => x.name === "Log")) },
  { name: "V11 without rich: a struct stays its text, no statics (the course's recording)", stdin: "",
    source: V11_SOURCE,
    check: (t, steps) => t.status === "success" && steps.every(s => s.statics === undefined && s.frames.every(f => f.vars.every(([, v]) => v.t !== "rec")))
      && steps.at(-1).frames[0].vars.find(([n]) => n === "p")?.[1].s === "Point" },
  // V12 (§22): «العمليات والدوال» — each frame's caller line, and the compiler's own table of call sites (how each parameter is passed)
  { name: "V12 calls: Max(a, 5) by value, Swap(ref a, ref b), Split(42, out int t, out var o), Fact(n - 1) — the table as the compiler binds it; each frame's caller line; the returns", stdin: "", options: { rich: true },
    source: V12_SOURCE,
    check: (t, steps) => {
      const site = (name, line) => (t.calls || []).find(c => c[2] === name && c[0] === line);
      const fromOf = name => steps.flatMap(s => s.frames).filter(f => f.name === name).map(f => f.from);
      return t.status === "success" && t.stdout === "5 7 3 42 6\n"
        && JSON.stringify(site("Max", 27)) === JSON.stringify([27, 27, "Max", [["x", "value", "a", "a"], ["y", "value", "5", null]]])
        && JSON.stringify(site("Swap", 28)?.[3]) === JSON.stringify([["a", "ref", "a", "a"], ["b", "ref", "b", "b"]])
        && JSON.stringify(site("Split", 29)?.[3]) === JSON.stringify([["n", "value", "42", null], ["tens", "out", "int t", "t"], ["ones", "out", "var o", "o"]])
        && JSON.stringify(site("Fact", 22)?.[3]) === JSON.stringify([["n", "value", "n - 1", null]])
        && fromOf("Main").every(f => f === 0) && new Set(fromOf("Max")).has(27) && new Set(fromOf("Fact")).has(30) && new Set(fromOf("Fact")).has(22)
        && steps.filter(s => s.ret !== undefined).map(s => s.frames.at(-1).name + "=" + s.ret).join(",") === "Max=5,Fact=1,Fact=2,Fact=6"
        && steps.some(s => s.frames.length === 4);
    } },
  { name: "V12 a constructor with named arguments: its parameters in their own order, bound as the compiler binds them", stdin: "", options: { rich: true },
    source: "class Person\n{\n    public string Name; public int Age;\n    public Person(string name, int age) { Name = name; Age = age; }\n}\nclass Program\n{\n    static void Main()\n    {\n        int years = 20;\n        Person p = new Person(age: years, name: \"Ali\");\n        Console.WriteLine(p.Age);\n    }\n}",
    check: (t, steps) => t.status === "success" && t.stdout === "20\n"
      && JSON.stringify((t.calls || []).find(c => c[2] === "Person")) === JSON.stringify([11, 11, "Person", [["name", "value", "\"Ali\"", null], ["age", "value", "years", "years"]]])
      && steps.some(s => s.frames.length === 2 && s.frames[1].name === "Person" && s.frames[1].from === 11) },
  { name: "V12 without rich: no caller line on a frame and no call table (the course's recording)", stdin: "",
    source: V12_SOURCE,
    check: (t, steps) => t.status === "success" && t.calls === undefined && steps.every(s => s.frames.every(f => f.from === undefined)) },
  { name: "V6 a program needing a left-out library (System.Xml) is refused before it is recorded (LAB0001)", stdin: "", options: { rich: true },
    source: "using System.Xml;\nclass P { static void Main() { Console.WriteLine(new XmlDocument().Name); } }",
    check: (t, steps) => t.status === "compile-error" && /LAB0001: 'System\.Xml\.XmlDocument'/.test(t.stderr) && steps.length === 0 },
  { name: "a compile error: reported on the writer's line, nothing recorded", stdin: "",
    source: "static void Main()\n{\n    int x = 1\n}",
    check: (t, steps) => t.status === "compile-error" && /Program\.cs\(3,\d+\): error CS1002/.test(t.stderr) && steps.length === 0 },
];
const beyond = [];
for (const b of BEYOND) {
  const lib = b.library ? BOOK : "";
  const traced = await page.evaluate(([s, i, l, o]) => window.labTrace(s, i, l, o), [b.source, b.stdin, lib, JSON.stringify(b.options || {})]);
  const plain = await page.evaluate(([s, i, l]) => window.labRun(s, i, l), [b.source, b.stdin, lib]);
  const steps = traced.steps || [];
  const sameOutput = b.plainCompileError ? plain.status === "compile-error" && /Viz/.test(plain.stderr)
    : traced.status === "compile-error" || traced.status === "step-limit" || traced.stdout === plain.stdout;
  const ok = !!b.check(traced, steps) && sameOutput;
  beyond.push({ name: b.name, ok, status: traced.status, steps: steps.length, sameOutput });
  if (!ok) console.log("✗ beyond: " + b.name + " — " + JSON.stringify({ status: traced.status, stdout: traced.stdout, plain: plain.stdout, stderr: String(traced.stderr).slice(0, 300) }));
}

// ── V9b: «أسس علم الحاسوب» (899371) — its 22 hand-placed C# traces (simulation / csharp-trace / v1) ─────────────────────────────
// The course's author chose WHICH moments to show — often several on one line, to explain its evaluation BEFORE the line's effect (the
// output not yet printed, the old value still there) — so the proof is a SUBSEQUENCE: every step the course recorded must appear, in
// order, in the lab's own recording (rich), on the same line, with the state either just before that line ran or just after it:
// every variable the step shows (in each frame it shows, from the running one down) with the same value, the same output so far, and
// every expression value it shows that the lab records (/, %, comparisons, &&, ||, ! — not a call, a cast or the author's «…») among
// the step's «قيم التعابير». Expression values the lab does not record are counted and reported, not compared. Values are compared as
// C# prints them (True / true alike; a string as "text"; an array as {items}; a 2D array as its rows; an object as Type(fields)).
const FOUNDATIONS = [];
{
  const dir = new URL("../../api/src/data/learning-content/899371/", import.meta.url);
  const walk = o => { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === "object") { if (o.simulationType === "csharp-trace") FOUNDATIONS.push(o.config); for (const k in o) walk(o[k]); } };
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith(".json")).sort()) walk(JSON.parse(fs.readFileSync(new URL(f, dir), "utf8")));
}
const bool = s => (s === "True" ? "true" : s === "False" ? "false" : s);
const canonCourse = (v, heap, depth = 0) => {
  if (!v || depth > 4) return "?";
  if (v.t === "v") return bool(v.s);
  if (v.t === "str") return JSON.stringify(v.s);
  if (v.t === "char") return "'" + v.s + "'";
  if (v.t === "null") return "null";
  if (v.t === "arr") return "{" + v.items.map(x => (x.t === "str" ? x.s : canonCourse(x, heap, depth + 1))).join(", ") + "}";
  if (v.t === "mat") return JSON.stringify(v.rows.map(r => r.map(bool)));
  if (v.t === "ref") { const o = heap.find(h => h.id === v.id); return o ? o.type + "(" + o.fields.map(([n, x]) => n + "=" + canonCourse(x, heap, depth + 1)).join(", ") + ")" : "?"; }
  return "?";
};
const canonLab = (v, objs, depth = 0) => {
  if (!v || depth > 4) return "?";
  if (v.t === "v") return bool(v.s);
  if (v.t === "null") return "null";
  if (v.t === "arr") return "{" + v.items.join(", ") + "}";
  if (v.t !== "ref") return "?";
  const o = objs.find(x => x.id === v.id);
  if (!o) return "?";
  if (o.k === "array") return "{" + o.items.map((c, i) => (o.refs?.[i] != null ? canonLab({ t: "ref", id: o.refs[i] }, objs, depth + 1) : bool(c))).join(", ") + "}";
  if (o.k === "grid") return JSON.stringify(o.rows.map(r => r.map(bool)));
  if (o.k === "obj") return o.type + "(" + o.fields.map(([n, x]) => n + "=" + canonLab(x, objs, depth + 1)).join(", ") + ")";
  return o.k;
};
const sameText = (a, b) => a.replace(/\s+/g, "") === b.replace(/\s+/g, "");
// This proof found two errors in the course's m07 «ref / out» trace (Main's n shown with its old value while B(ref n) / C(out n) had
// written it); they were corrected at their source — the course recorder's Tr.Up and the m07 trace program, regenerated by running
// it (scripts/trace-899371.mjs) — so the comparison below is exact everywhere.
const recordedEval = text => !text.startsWith("…") && !text.includes("(") && /(\/|%|<|>|==|!=|&&|\|\||!)/.test(text);
/** `l` = the lab's step on the line (its evals), `state` = the state compared: that step's, or the one just before the line ran. */
function stepMatches(c, l, state) {
  if (c.line !== l.line || c.out !== state.out || c.frames.length > state.frames.length) return false;
  l = { ...l, frames: state.frames, objs: state.objs };
  for (let d = 1; d <= c.frames.length; d++) {   // from the running frame down
    const cf = c.frames[c.frames.length - d], lf = l.frames[l.frames.length - d];
    if (cf.name !== lf.name) return false;
    for (const [n, v] of cf.vars) {
      const lv = lf.vars.find(([m]) => m === n);
      if (!lv || canonLab(lv[1], l.objs) !== canonCourse(v, c.heap || [])) return false;
    }
  }
  for (const [text, v] of c.eval || []) {
    if (!recordedEval(text)) continue;
    if (!(l.evals || []).some(([t, x]) => sameText(t, text) && bool(x) === bool(v.s))) return false;
  }
  return true;
}
/** The first course step not found in order in the lab's recording (-1: all found). */
function subsequence(cfg, lab) {
  let at = 0;
  for (let k = 0; k < cfg.steps.length; k++) {
    let found = -1;
    for (let j = at; j < lab.length && found < 0; j++) {
      if (stepMatches(cfg.steps[k], lab[j], lab[j])) found = j;
      else if (j > 0 && stepMatches(cfg.steps[k], lab[j], lab[j - 1])) found = j;
    }
    if (found < 0) return k;
    at = found;
  }
  return -1;
}
const foundations = [];
const selfCheck = [];   // the comparison must REFUSE a course trace with one thing changed (run on every proof)
for (const cfg of FOUNDATIONS) {
  const code = /\bclass\s+\w+/.test(cfg.code) || /\bstatic\s+\w+\s+Main\s*\(/.test(cfg.code) ? cfg.code : "static void Main() { " + cfg.code + "\n}";
  const r = await page.evaluate(([s, i, o]) => window.labTrace(s, i, "", o), [code, cfg.stdin || "", JSON.stringify({ rich: true })]);
  const lab = r.steps || [];
  const missing = subsequence(cfg, lab);
  // self-check, on the trace of `a > b || b < c && c > 20 || a == 5` (variables, output and expression values all shown there)
  if (missing < 0 && cfg.code.startsWith("int a = 5, b = 10, c = 15;")) {
    const tamper = (what, change) => { const t = JSON.parse(JSON.stringify(cfg)); change(t.steps); selfCheck.push({ what, refused: subsequence(t, lab) >= 0 }); };
    tamper("a variable's value", st => { st[0].frames[0].vars[0][1].s = "6"; });
    tamper("the output so far", st => { st[st.length - 1].out = "False\n"; });
    tamper("an expression's value", st => { const e = st.find(x => (x.eval || []).some(([t]) => recordedEval(t))).eval.find(([t]) => recordedEval(t)); e[1].s = e[1].s === "True" ? "False" : "True"; });
    tamper("the method's name", st => { st[0].frames[0].name = "Other"; });
    tamper("the line", st => { st[1].line = 1 + (st[1].line % cfg.code.split("\n").length); });
  }
  const evalsAll = cfg.steps.flatMap(s => s.eval || []).length, evalsCompared = cfg.steps.flatMap(s => s.eval || []).filter(([t]) => recordedEval(t)).length;
  const ok = r.status === "success" && missing < 0;
  foundations.push({ code: cfg.code.split("\n")[0].slice(0, 60), ok, status: r.status, courseSteps: cfg.steps.length, labSteps: lab.length, missing, evalsCompared, evalsAll });
  if (!ok) {
    console.log("✗ 899371: " + cfg.code.split("\n")[0] + " — " + r.status + (missing >= 0 ? ", course step " + (missing + 1) + " not found" : "") + (r.stderr ? " " + String(r.stderr).slice(0, 200) : ""));
    if (process.env.GOLDEN_VERBOSE && missing >= 0) {
      const c = cfg.steps[missing];
      console.log(JSON.stringify({ course: { line: c.line, out: c.out, frames: c.frames.map(f => ({ name: f.name, vars: f.vars.map(([n, v]) => n + "=" + canonCourse(v, c.heap || [])) })), eval: c.eval },
        lab: lab.filter(l => l.line === c.line).slice(0, 4).map(l => ({ out: l.out, frames: l.frames.map(f => ({ name: f.name, vars: f.vars.map(([n, v]) => n + "=" + canonLab(v, l.objs)) })), evals: l.evals })) }, null, 1));
    }
  }
}

// ── Visual lab V23 (docs/enterprise-csharp-trace-table-columns.md §3.3): the trace table's columns PROPOSED BEFORE THE RUN, by the
//    compiler alone. Proof: for every program here, every column the automatic table shows after the real visual run (rich) — each
//    method's plain variables and its a[i] cells, as traceInsights.ts columnCandidates switches them on — is among the columns the
//    lab proposed switched on for that method before the run. And «columns» never runs the program. ──
/** The automatic table's columns of a recording, by method (traceInsights.ts columnCandidates, the switched-on ones). */
function recordedColumns(r) {
  const out = new Map();
  const ptrs = (r.pointers || []).filter(p => p.length === 2);
  for (const st of r.steps || []) {
    const top = st.frames.at(-1);
    if (!top) continue;
    const set = out.get(top.name) || new Set();
    out.set(top.name, set);
    const vars = new Map(top.vars);
    for (const [n, v] of top.vars) if (v.t === "v" || v.t === "null") set.add(n);
    for (const [a, i] of ptrs) {
      const v = vars.get(a);
      if (v && (v.t === "arr" || v.t === "ref" && st.objs.some(o => o.id === v.id && o.k === "array"))) set.add(a + "[" + i + "]");
    }
  }
  return out;
}
const columnProofs = [];
async function proveColumns(where, source, stdin, library, extra) {
  const options = JSON.stringify({ rich: true, offsets: true, exprs: true, maxSteps: 2000, ...extra });
  const [cols, tr] = await page.evaluate(([s, i, l, o, c]) => Promise.all([window.labColumns(s, l, c), window.labTrace(s, i, l, o)]),
    [source, stdin, library, options, JSON.stringify(extra.entry ? { entry: extra.entry } : {})]);
  // every column the table shows is proposed; switched on, except an array / a collection variable («coll»: drawn, its column only a null)
  const proposed = new Map((cols.methods || []).map(m => [m.name, new Map(m.columns.map(c => [c.text, c]))]));
  const missing = [];
  for (const [method, set] of recordedColumns(tr)) for (const c of set) {
    const p = proposed.get(method)?.get(c);
    if (!p) missing.push(method + ":" + c);
    else if (!p.on && p.kind !== "coll") missing.push(method + ":" + c + " (off)");
  }
  const ok = cols.status === "ok" && (tr.status === "success" || tr.status === "runtime-error" || tr.status === "step-limit") && missing.length === 0;
  columnProofs.push({ where, ok, status: cols.status + "/" + tr.status, missing });
  if (!ok) console.log("✗ V23 columns " + where + ": " + cols.status + "/" + tr.status + (missing.length ? " — not proposed: " + missing.slice(0, 8).join(", ") : "") + (cols.stderr ? " " + String(cols.stderr).slice(0, 200) : ""));
}
for (const c of cases) {
  const p = c.prog;
  await proveColumns(c.where + " (" + p.id + ")", "public static class Prog { " + p.source + "\n}", p.stdin, BOOK, { shown: p.shownLines, entry: p.entry, quiet: p.quiet });
}
for (const [name, src] of [["V11", V11_SOURCE], ["V12", V12_SOURCE], ["CE7", CE7_SOURCE], ["CE8a", CE8A_SOURCE]]) await proveColumns(name, src, "", "", {});
for (const cfg of FOUNDATIONS) {
  const code = /\bclass\s+\w+/.test(cfg.code) || /\bstatic\s+\w+\s+Main\s*\(/.test(cfg.code) ? cfg.code : "static void Main() { " + cfg.code + "\n}";
  await proveColumns("899371: " + cfg.code.split("\n")[0].slice(0, 50), code, cfg.stdin || "", "", {});
}
// what is proposed, exactly, for V12 (by value, ref, out, a recursion); offered: lengths, fields, statics; never run; a compile error
const columnChecks = [];
{
  const v12 = await page.evaluate(s => window.labColumns(s, "", ""), V12_SOURCE);
  const of = name => (v12.methods || []).find(m => m.name === name)?.columns.map(c => c.text + (c.on ? "" : "~")).join(",");
  columnChecks.push({ what: "V12: Max(x, y), Swap(ref a, ref b) with t, Split's out parameters, Fact(n), Main's locals (no parameters)",
    ok: v12.status === "ok" && of("Max") === "x,y" && of("Swap") === "a,b,t" && of("Split") === "n,tens,ones" && of("Fact") === "n" && of("Main") === "a,b,m,t,o,f" });
  const rich = await page.evaluate(s => window.labColumns(s, "", ""),
    "class P { public int Age; public string Name { get; set; } int Twice => Age * 2; }\nclass Program\n{\n    static int made;\n    static void Main()\n    {\n        int[] arr = { 1, 2 };\n        var list = new List<int>();\n        P p = new P();\n        for (int i = 0; i < arr.Length; i++) list.Add(arr[i]);\n        Console.WriteLine(p.Age + made);\n    }\n}");
  const main = (rich.methods || []).find(m => m.name === "Main")?.columns.map(c => c.text + (c.on ? "" : "~") + ":" + c.kind).join(",");
  columnChecks.push({ what: "plain locals and an object's reference (its null) on; an array and a List offered off; a[i] on; arr.Length, list.Count, p.Age, p.Name (an auto-property), Program.made offered off; a computed property never",
    ok: main === "p:var,i:var,arr~:coll,list~:coll,arr[i]:cell,arr.Length~:len,list.Count~:len,p.Age~:field,p.Name~:field,Program.made~:static" });
  const never = await page.evaluate(s => window.labColumns(s, "", ""), "static void Main()\n{\n    Console.WriteLine(\"ran\");\n    while (true) { }\n}");
  columnChecks.push({ what: "never run: a program that prints and never ends is proposed at once, with no output", ok: never.status === "ok" && !("stdout" in never) });
  const bad = await page.evaluate(s => window.labColumns(s, "", ""), "static void Main()\n{\n    int x = ;\n}");
  columnChecks.push({ what: "a compile error: nothing proposed, the error said", ok: bad.status === "compile-error" && /CS1525/.test(bad.stderr) && !bad.methods });
  for (const c of columnChecks) if (!c.ok) console.log("✗ V23 " + c.what + " — " + JSON.stringify(c.what.startsWith("V12") ? v12 : c.what.startsWith("plain") ? rich : c.what.startsWith("never") ? never : bad).slice(0, 600));
}
// ── Visual lab V24 (docs/enterprise-csharp-trace-table-columns.md §10): EXPRESSION COLUMNS evaluated by the recorder in C#. Proof: the
//    values are C#'s; an exception is the column's «⚠» and the program goes on; an expression is planted only where it reads; anything
//    that might change something is refused with its reason; and a recording WITH expression columns is the recording WITHOUT them, step
//    for step, once their values (`w`) are taken out — they change nothing. ──
const watchChecks = [];
{
  const RICH = { rich: true, offsets: true, exprs: true };
  const DIGITS = "static int Twice(int v) { return v * 2; }\nstatic void Main()\n{\n    int n = 1234, sum = 0, count = 0;\n    while (n > 0) { sum += n % 10; n /= 10; count++; }\n    for (int i = 0; i < 2; i++) sum += Twice(i);\n    Console.WriteLine(sum + \" \" + sum / count);\n}";
  const watch = [{ method: "Main", text: "n % 10" }, { method: "Main", text: "sum / count" }, { method: "Main", text: "i * 2" }, { method: "Twice", text: "v + 1" },
    { method: "Main", text: "count++" }, { method: "Main", text: "Twice(n)" }, { method: "Main", text: "new int[3].Length" }, { method: "Main", text: "summ + 1" },
    { method: "Main", text: "n; Console.WriteLine(1)" }, { method: "Main", text: "\"x\" + n" }, { method: "Main", text: "n > 0 ? \"yes\" : \"no\"" }, { method: "Main", text: "Math.Max(n, sum).ToString().Length" }];
  const [plainT, watchedT, runT] = await page.evaluate(([s, o1, o2]) => Promise.all([window.labTrace(s, "", "", o1), window.labTrace(s, "", "", o2), window.labRun(s, "", "")]),
    [DIGITS, JSON.stringify(RICH), JSON.stringify({ ...RICH, watch })]);
  const strip = steps => JSON.stringify((steps || []).map(st => ({ ...st, frames: st.frames.map(({ w: _w, ...f }) => f) })));
  const ws = (k, step) => step.frames.at(-1)?.w?.find(([i]) => i === k)?.[1];
  const steps = watchedT.steps || [];
  const echo = watchedT.watch || [];
  watchChecks.push({ what: "changes nothing: the recording with 12 expression columns, their values taken out, IS the recording without them (steps, output, status)",
    ok: watchedT.status === "success" && plainT.status === "success" && strip(watchedT.steps) === strip(plainT.steps) && watchedT.stdout === plainT.stdout && watchedT.stdout === runT.stdout && runT.stdout === "12 3\n"
      && !JSON.stringify(plainT.steps).includes('"w":') });
  watchChecks.push({ what: "C#'s values: n % 10 is 4, 3, 2, 1 as n is 1234, 123, 12, 1; sum / count is C#'s integer division",
    ok: ["4", "3", "2", "1"].every(d => steps.some(st => ws(0, st)?.s === d && st.frames.at(-1).vars.some(([nm, v]) => nm === "n" && v.s === String(1234).slice(0, Number(d)))))
      && steps.some(st => ws(1, st)?.s === "2" && st.frames.at(-1).vars.some(([nm, v]) => nm === "sum" && v.s === "10") && st.frames.at(-1).vars.some(([nm, v]) => nm === "count" && v.s === "4")) });
  watchChecks.push({ what: "an exception is the column's «⚠» and the program goes on: sum / count while count is 0 → DivideByZeroException",
    ok: steps.some(st => ws(1, st)?.e === "DivideByZeroException") && watchedT.stdout === "12 3\n" });
  watchChecks.push({ what: "planted only where it reads: i * 2 inside the for loop only; v + 1 in Twice's frame (a called method)",
    ok: steps.some(st => ws(2, st)?.s === "2") && steps.filter(st => ws(2, st) !== undefined).every(st => st.frames.at(-1).vars.some(([nm]) => nm === "i"))
      && steps.some(st => st.frames.at(-1).name === "Twice" && ws(3, st)?.s === "2") && echo[2]?.ok === true && echo[3]?.ok === true });
  const why = k => String(echo[k]?.reason || "");
  watchChecks.push({ what: "refused with the reason: count++ (changes a value), Twice(n) (a writer's method), new int[3] (creates), summ (unknown name), two statements",
    ok: echo.length === 12 && echo[4]?.ok === false && /يغيّر قيمة/.test(why(4)) && echo[5]?.ok === false && /يستدعي عملية قد تغيّر شيئًا: Twice/.test(why(5))
      && echo[6]?.ok === false && /ينشئ كائنًا/.test(why(6)) && echo[7]?.ok === false && /اسم غير معروف هنا: summ/.test(why(7)) && echo[8]?.ok === false && /ليس تعبير C# واحدًا/.test(why(8)) });
  watchChecks.push({ what: "plain values only, as C# writes them: \"x\" + n a string, a ?: of strings, Math.Max(n, sum).ToString().Length",
    ok: echo[9]?.ok === true && echo[10]?.ok === true && echo[11]?.ok === true && steps.some(st => ws(9, st)?.s === '"x1234"') && steps.some(st => ws(10, st)?.s === '"yes"') && steps.some(st => ws(11, st)?.s === "4") });
  // a ref parameter cannot be read by a closure: the step leaves the expression out (never a compile error of the recorder)
  const SWAP = "static void Swap(ref int a, ref int b) { int t = a; a = b; b = t; }\nstatic void Main() { int x = 1, y = 2; Swap(ref x, ref y); Console.WriteLine(x + \" \" + y); }";
  const swapT = await page.evaluate(([s, o]) => window.labTrace(s, "", "", o), [SWAP, JSON.stringify({ ...RICH, watch: [{ method: "Swap", text: "a + b" }, { method: "Swap", text: "t * 10" }] })]);
  watchChecks.push({ what: "a ref parameter: a + b in Swap(ref a, ref b) is left out (not planted, said), t * 10 is planted; the program runs as written",
    ok: swapT.status === "success" && swapT.stdout === "2 1\n" && swapT.watch?.[0]?.ok === false && swapT.watch?.[1]?.ok === true
      && (swapT.steps || []).some(st => st.frames.at(-1).name === "Swap" && st.frames.at(-1).w?.some(([k, v]) => k === 1 && v.s === "10")) });
  // an assignment, plain or compound, is refused — and the program is not changed by having been asked
  const asgT = await page.evaluate(([s, o]) => window.labTrace(s, "", "", o), [DIGITS, JSON.stringify({ ...RICH, watch: [{ method: "Main", text: "sum = 5" }, { method: "Main", text: "sum += 1" }, { method: "Main", text: "Console.ReadLine()" }] })]);
  watchChecks.push({ what: "refused: an assignment (sum = 5, sum += 1) and reading input (Console.ReadLine()); the output is the program's own",
    ok: asgT.status === "success" && asgT.stdout === "12 3\n" && asgT.watch?.length === 3 && asgT.watch.every(w => w.ok === false)
      && /يغيّر قيمة \(إسناد\)/.test(asgT.watch[0].reason || "") && /يغيّر قيمة \(إسناد\)/.test(asgT.watch[1].reason || "") && /يستدعي عملية/.test(asgT.watch[2].reason || "") });
  // the pre-run check (TraceColumns "checks") says the same
  const checked = await page.evaluate(([s, o]) => window.labColumns(s, "", o), [DIGITS, JSON.stringify({ checks: [{ method: "Main", text: "n % 10" }, { method: "Main", text: "count++" }, { method: "Main", text: "i * 2" }, { method: "Nope", text: "1" }] })]);
  const c = checked.checks || [];
  watchChecks.push({ what: "before the run (TraceColumns checks): n % 10 and i * 2 (inside the loop) accepted; count++ refused; an unknown method said",
    ok: c[0]?.ok === true && c[1]?.ok === false && /يغيّر قيمة/.test(c[1]?.reason || "") && c[2]?.ok === true && c[3]?.ok === false });
  for (const w of watchChecks) if (!w.ok) console.log("✗ V24 " + w.what + " — " + JSON.stringify({ echo: echo.map(e => [e.ok, e.reason]), plain: plainT.status, watched: watchedT.status, err: String(watchedT.stderr || "").slice(0, 300), swap: swapT.watch, checks: c }).slice(0, 1500));
}
const watchOk = watchChecks.every(w => w.ok);
const columnsOk = columnProofs.every(c => c.ok) && columnChecks.every(c => c.ok) && watchOk;

await browser.close();
server.close();

const passed = results.filter(r => r.ok).length;
const beyondOk = beyond.every(b => b.ok);
const foundationsOk = foundations.filter(f => f.ok).length;
const foundationsPass = FOUNDATIONS.length === 22 && foundationsOk === FOUNDATIONS.length && selfCheck.length === 5 && selfCheck.every(c => c.refused);
const evalsCompared = foundations.reduce((n, f) => n + f.evalsCompared, 0), evalsAll = foundations.reduce((n, f) => n + f.evalsAll, 0);
const report = { programs: results.length, passed, failed: results.length - passed, seconds: Math.round((Date.now() - started) / 1000), pageErrors, beyond, results,
  foundations: { traces: FOUNDATIONS.length, ok: foundationsOk, evalsCompared, evalsAll, selfCheck, list: foundations },
  columns: { programs: columnProofs.length, ok: columnProofs.filter(c => c.ok).length, checks: columnChecks, list: columnProofs }, watch: watchChecks };
fs.writeFileSync(path.join(reportDir, "golden.json"), JSON.stringify(report, null, 2));
const md = "## Trace recorder — golden proof\n\n" + passed + " / " + results.length + " traced programs of «مبنى المعطيات» recorded step for step as the course recorded them"
  + " (" + report.seconds + " s)." + (pageErrors.length ? "\n\nPage errors: " + pageErrors.join(" | ") : "") + "\n\n"
  + "| Beyond the course | OK | Status | Steps |\n|---|---|---|---|\n" + beyond.map(b => "| " + b.name + " | " + (b.ok ? "✅" : "❌") + " | " + b.status + " | " + b.steps + " |").join("\n") + "\n\n"
  + foundationsOk + " / " + FOUNDATIONS.length + " C# traces of «أسس علم الحاسوب» found step by step, in order, in the lab's recording (every variable each step shows, its output, and "
  + evalsCompared + " of its " + evalsAll + " expression values — the others are calls, casts or «…» the lab does not record). "
  + "Self-check (a course trace with one thing changed must be refused): " + selfCheck.map(c => c.what + " " + (c.refused ? "refused" : "ACCEPTED")).join(", ") + ".\n\n"
  + "V23: " + columnProofs.filter(c => c.ok).length + " / " + columnProofs.length + " programs — every column of the automatic trace table after the visual run was proposed by the compiler before it. "
  + columnChecks.map(c => (c.ok ? "✅ " : "❌ ") + c.what).join("; ") + ".\n\n"
  + "V24 expression columns: " + watchChecks.map(c => (c.ok ? "✅ " : "❌ ") + c.what).join("; ") + ".\n\n"
  + (passed === results.length && beyondOk && foundationsPass && columnsOk && !pageErrors.length ? "**GOLDEN PASS**" : "### Differences\n" + results.filter(r => !r.ok).map(r => "- " + r.where + " (" + r.id + "): " + r.status + (r.diff ? ", step " + r.diff.step : "")).join("\n") + beyond.filter(b => !b.ok).map(b => "\n- beyond: " + b.name).join("")
    + foundations.filter(f => !f.ok).map(f => "\n- أسس علم الحاسوب: " + f.code + (f.missing >= 0 ? ", course step " + (f.missing + 1) : "")).join("")
    + (selfCheck.length !== 5 || !selfCheck.every(c => c.refused) ? "\n- self-check: " + JSON.stringify(selfCheck) : "")
    + columnProofs.filter(c => !c.ok).map(c => "\n- V23 columns: " + c.where + " " + c.status + " " + c.missing.slice(0, 5).join(", ")).join("")
    + columnChecks.filter(c => !c.ok).map(c => "\n- V23: " + c.what).join("")
    + watchChecks.filter(c => !c.ok).map(c => "\n- V24: " + c.what).join(""));
fs.writeFileSync(path.join(reportDir, "golden.md"), md + "\n");
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + "\n");
console.log(md);
process.exit(passed === results.length && beyondOk && foundationsPass && columnsOk && !pageErrors.length ? 0 : 1);
