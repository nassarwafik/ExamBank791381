// Teacher C# lab (docs/enterprise-teacher-csharp-lab-spike.md) — measure and prove the in-browser C# compiler in real Chromium, driven
// EXACTLY as the app drives it: a host page embeds /csharp-lab/index.html in a sandboxed iframe (sandbox="allow-scripts": an opaque
// origin) and talks to it by postMessage; the runtime runs in the lab's worker. The server sends the headers the production config
// sends for /csharp-lab/* (Access-Control-Allow-Origin: *, needed by the opaque-origin page and its worker).
//   node tools/csharp-lab/smoke.mjs <published wwwroot>      (env: PLAYWRIGHT_CORE_DIR, CHROMIUM_PATH, optional REPORT_DIR)
// 1. SIZE: every file the page can download, raw and Brotli (the published .br when present, else compressed here).
// 2. START: a cold load (empty cache) to "ready", then a warm reload (HTTP cache) — the teacher's first and later visits.
// 3. BEHAVIOUR: programs the Runner's csharp@1 worker handles — output, input, compile error with the writer's line, runtime error,
//    the book's wrap rule, collections / LINQ / string formatting — with compile and run times (first compile and warm compiles).
// 4. POLICY: the page runs under its own strict CSP (+ 'wasm-unsafe-eval'); any violation fails the spike.
// Exit 1 when an expectation fails. Writes report.json and report.md to REPORT_DIR (and the job summary when GitHub provides one).
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { createRequire } from "node:module";

const root = path.resolve(process.argv[2] || "");
if (!process.argv[2] || !fs.existsSync(path.join(root, "index.html"))) { console.error("usage: smoke.mjs <published wwwroot>"); process.exit(2); }
const reportDir = path.resolve(process.env.REPORT_DIR || "csharp-lab-report");
fs.mkdirSync(reportDir, { recursive: true });

// ── 1. size ──
const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (!/\.(br|gz)$/.test(e.name)) files.push(p);
  }
})(root);
let rawBytes = 0, brBytes = 0;
const byFile = [];
for (const f of files) {
  const raw = fs.statSync(f).size;
  const br = fs.existsSync(f + ".br") ? fs.statSync(f + ".br").size
    : zlib.brotliCompressSync(fs.readFileSync(f), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
  rawBytes += raw; brBytes += br;
  byFile.push({ file: path.relative(root, f), raw, br });
}
byFile.sort((a, b) => b.br - a.br);
const mb = n => (n / 1024 / 1024).toFixed(2) + " MB";

// ── static server (application/wasm for .wasm; Brotli when the browser accepts it, as a CDN would) ──
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".dll": "application/octet-stream", ".dat": "application/octet-stream", ".pdb": "application/octet-stream" };
let servedBytes = 0, probeHits = 0;
const HOST_PAGE = `<!doctype html><meta charset="utf-8"><title>host</title>
<iframe id="lab" sandbox="allow-scripts" src="/csharp-lab/index.html" hidden></iframe>
<script type="module">
const frame = document.getElementById("lab"); const pending = new Map(); let n = 0, ready;
window.labReady = new Promise(r => { ready = r; }); window.labOrigins = [];
window.addEventListener("message", e => {
  if (e.source !== frame.contentWindow) return;
  window.labOrigins.push(e.origin);
  const m = e.data || {};
  if (m.type === "lab-ready") ready();
  // as the app's deviceCSharpLab.ts: the runtime's files come from THIS page's HTTP cache, a plain name under /csharp-lab/_framework/
  if (m.type === "fetch") {
    const ok = typeof m.name === "string" && /^[A-Za-z0-9._-]{1,128}$/.test(m.name) && !m.name.startsWith(".");
    if (!ok) { frame.contentWindow.postMessage({ type: "fetched", id: m.id, error: true }, "*"); return; }
    fetch("/csharp-lab/_framework/" + m.name).then(r => (r.ok ? r.arrayBuffer() : Promise.reject())).then(
      buffer => frame.contentWindow.postMessage({ type: "fetched", id: m.id, buffer }, "*", [buffer]),
      () => frame.contentWindow.postMessage({ type: "fetched", id: m.id, error: true }, "*"));
  }
  if (m.type === "result" && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); }
});
window.labCheck = (source, library) => new Promise(res => { const id = "c" + (++n); pending.set(id, res); frame.contentWindow.postMessage({ type: "check", id, source, library }, "*"); });   // L1
window.labInteractive = (source, stdin, library) => new Promise(res => { const id = "i" + (++n); pending.set(id, res); frame.contentWindow.postMessage({ type: "interactive", id, source, stdin, library }, "*"); });   // L3
window.labRun = (source, stdin, library, fresh) => new Promise(res => { const id = "r" + (++n); pending.set(id, res); frame.contentWindow.postMessage({ type: "run", id, source, stdin, library, ...(fresh ? { fresh: true } : {}) }, "*"); });
// L4 (docs/enterprise-csharp-lab-live-plan.md §3): completion — the names the compiler sees at a place; compiled and read, never run
window.labComplete = (source, library, options) => new Promise(res => { const id = "c" + (++n); pending.set(id, res); frame.contentWindow.postMessage({ type: "complete", id, source, library, options }, "*"); });
</script>`;
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (pathname === "/" || pathname === "/index.html") { res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); res.end(HOST_PAGE); return; }
  if (pathname === "/csharp-lab/__probe") { probeHits++; res.writeHead(200, { "Content-Type": "text/plain", "Access-Control-Allow-Origin": "*" }); res.end("reached"); return; }
  if (!pathname.startsWith("/csharp-lab/")) { res.writeHead(404); res.end(); return; }
  const rel = pathname.slice("/csharp-lab/".length) || "index.html";
  const file = path.join(root, rel);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  const headers = { "Content-Type": TYPES[path.extname(file)] || (path.extname(file) === ".txt" ? "text/plain; charset=utf-8" : "application/octet-stream"), "Cache-Control": "no-cache", "Access-Control-Allow-Origin": "*" };
  const st = fs.statSync(file);
  headers.ETag = '"' + st.size.toString(16) + "-" + Math.floor(st.mtimeMs).toString(16) + '"';
  if (req.headers["if-none-match"] === headers.ETag) { res.writeHead(304, headers); res.end(); return; }
  let body = fs.readFileSync(file);
  if (/\bbr\b/.test(String(req.headers["accept-encoding"] || ""))) {
    body = fs.existsSync(file + ".br") ? fs.readFileSync(file + ".br") : zlib.brotliCompressSync(body);
    headers["Content-Encoding"] = "br";
  }
  servedBytes += body.length;
  res.writeHead(200, headers);
  res.end(body);
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const base = "http://127.0.0.1:" + server.address().port + "/";

// ── browser ──
const require = createRequire(path.join(process.env.PLAYWRIGHT_CORE_DIR || process.cwd(), "package.json"));
const { chromium } = require("playwright-core");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: true, args: ["--no-sandbox"] });
const context = await browser.newContext();
const page = await context.newPage();
const violations = [], pageErrors = [];
await page.exposeFunction("__cspViolation", v => violations.push(v));
await page.addInitScript(() => document.addEventListener("securitypolicyviolation", e => window.__cspViolation(e.violatedDirective + " " + e.blockedURI)));
page.on("pageerror", e => pageErrors.push(String(e)));

const failures = [];
const expect = (ok, what) => { if (!ok) failures.push(what); };

// ── 2. start: page → lab iframe ready → first program done (the runtime starts on the first run), cold then warm ──
const HELLO = 'class P { static void Main() { Console.WriteLine("ok"); } }';
async function firstRun() {
  servedBytes = 0;
  const t0 = Date.now();
  await page.goto(base);
  await page.evaluate(() => window.labReady);
  const labReadyMs = Date.now() - t0;
  const r = await page.evaluate(s => window.labRun(s, "", ""), HELLO);
  expect(r.status === "success" && r.stdout === "ok\n", "first run: " + JSON.stringify(r).slice(0, 300));
  return { labReadyMs, firstResultMs: Date.now() - t0, transferredBytes: servedBytes };
}
const cold = await firstRun();
const warm = await firstRun();
// The point of the parent-side fetch: a second visit revalidates (304s) instead of downloading the runtime again.
expect(warm.transferredBytes < 2 * 1024 * 1024, "warm visit must not re-download the runtime: transferred " + mb(warm.transferredBytes));
expect((await page.evaluate(() => window.labOrigins)).every(o => o === "null"), "the lab must answer from an OPAQUE origin (sandboxed)");

// ── 3. behaviour ──
const HELLO_INPUTLESS = "class P { static void Main() { Console.WriteLine(1); } }";
const PROGRAMS = [
  { name: "hello", source: 'using System;\npublic class Program\n{\n    public static void Main()\n    {\n        Console.WriteLine("مرحبا");\n    }\n}\n', stdin: "",
    check: r => r.status === "success" && r.stdout === "مرحبا\n" },
  { name: "input (Console.ReadLine)", source: "class P { static void Main() { int a = int.Parse(Console.ReadLine()!); int b = int.Parse(Console.ReadLine()!); Console.WriteLine(a + b); } }", stdin: "2\n3\n",
    check: r => r.status === "success" && r.stdout.trim() === "5" },
  // CE6d (docs/enterprise-csharp-editor-review-ce.md §16): the lab says how the program used its input — lines given, lines read,
  // reads past the last line, and whether it read characters (Console.Read: then lines say nothing). Never part of a mark.
  { name: "input counted: 2 of 3 lines read", source: "class P { static void Main() { var a = Console.ReadLine(); var b = Console.ReadLine(); Console.WriteLine(a + b); } }", stdin: "5\n7\n9\n",
    check: r => r.status === "success" && r.stdout === "57\n" && JSON.stringify(r.input) === JSON.stringify({ lines: 3, read: 2, missed: 0, chars: false }) },
  { name: "input counted: a line asked for that was not given", source: "class P { static void Main() { for (int i = 0; i < 3; i++) Console.WriteLine(int.Parse(Console.ReadLine()!)); } }", stdin: "1\n2",
    check: r => r.status === "runtime-error" && JSON.stringify(r.input) === JSON.stringify({ lines: 2, read: 2, missed: 1, chars: false }) },
  { name: "input counted: Console.In and characters (Console.Read)", source: "class P { static void Main() { var a = Console.In.ReadLine(); int c = Console.Read(); Console.WriteLine(a + (char)c); } }", stdin: "x\ny\n",
    check: r => r.status === "success" && r.stdout === "xy\n" && r.input?.read === 1 && r.input?.chars === true },
  { name: "input counted: none given, none asked", source: HELLO_INPUTLESS, stdin: "",
    check: r => r.status === "success" && JSON.stringify(r.input) === JSON.stringify({ lines: 0, read: 0, missed: 0, chars: false }) },
  { name: "input counted: not for a compile error", source: "class P { static void Main() { int x = 1 } }", stdin: "1\n",
    check: r => r.status === "compile-error" && r.input === undefined },
  { name: "input via Console.In and `using static System.Console`", source: "using static System.Console;\nclass P { static void Main() { var a = Console.In.ReadLine(); var b = ReadLine(); WriteLine(a + \"|\" + b + \"|\" + (Console.ReadLine() == null)); } }", stdin: "x\ny\n",
    check: r => r.status === "success" && r.stdout === "x|y|True\n" },
  { name: "compile error keeps the writer's line", source: "class P\n{\n    static void Main()\n    {\n        int x = 1\n    }\n}\n", stdin: "",
    check: r => r.status === "compile-error" && /Program\.cs\(5,\d+\): error CS1002/.test(r.stderr) },
  { name: "runtime error", source: "class P { static void Main() { int z = 0; Console.WriteLine(1 / z); } }", stdin: "",
    check: r => r.status === "runtime-error" && /DivideByZeroException/.test(r.stderr) },
  { name: "book wrap rule (Main only, line numbers kept)", source: "static void Main()\n{\n    Console.WriteLine(\"ok\")\n}", stdin: "",
    check: r => r.status === "compile-error" && /Program\.cs\(3,\d+\): error CS1002/.test(r.stderr) },
  { name: "collections, LINQ, formatting", source: "class P { static void Main() { var l = new List<int> { 5, 3, 8, 1 }; l.Sort(); Console.WriteLine(string.Join(\",\", l.Where(x => x > 2))); var d = new Dictionary<string, int> { [\"a\"] = 1 }; Console.WriteLine($\"{d[\"a\"]:D3} {Math.Sqrt(16)}\"); int[,] m = new int[2, 2]; m[1, 1] = 7; Console.WriteLine(m[1, 1]); } }", stdin: "",
    check: r => r.status === "success" && r.stdout === "3,5,8\n001 4\n7\n" },
  { name: "warm compile (a second small program)", source: "static void Main()\n{\n    Console.WriteLine(\"again\");\n}", stdin: "",
    check: r => r.status === "success" && r.stdout === "again\n" },
];
// «مبنى المعطيات» — the book's own classes (the proven Unit4.cs), passed IN the run message as the app does (it reads them from the API).
const BOOK = fs.readFileSync(new URL("../../api/src/data/course-libraries/899271d.cs", import.meta.url), "utf8");
PROGRAMS.push(
  { name: "endless loop → timeout, worker replaced", stdin: "", source: "class P { static void Main() { while (true) { } } }",
    check: r => r.status === "timeout" },
  { name: "after a timeout the next program runs (fresh worker)", stdin: "", source: HELLO,
    check: r => r.status === "success" && r.stdout === "ok\n" },
  { name: "print loop → output-limit (no memory blow-up)", stdin: "", source: 'class P { static void Main() { while (true) Console.Write("x"); } }',
    check: r => r.status === "output-limit" },
  // A recursion without end overflows the WebAssembly stack: the .NET runtime ENDS ITSELF («Program terminated with exit(1)»). The
  // teacher must get a runtime error naming the cause, and the lab must recover: the next program runs on a fresh worker.
  { name: "recursion without end → runtime-error (stack overflow)", stdin: "", source: "class P { static int F(int n) { return F(n + 1) + 1; } static void Main() { Console.WriteLine(F(0)); } }",
    check: r => r.status === "runtime-error" && /stack overflow/i.test(r.stderr) },
  { name: "after the runtime ended itself the next program runs (fresh worker)", stdin: "", source: HELLO,
    check: r => r.status === "success" && r.stdout === "ok\n" },
  // No request leaves the lab (docs/enterprise-csharp-visual-lab-plan.md §9) — not even one the program starts and never awaits (the
  // one path a synchronous Main has). The URL is the lab's own server, and the server counts what arrives. In Chrome the sandbox and
  // the frame's policy alone let it out (CI, PR #699 head b8c05bd4: 1 request); the worker's seal (worker.js) stops it.
  // V6: HttpClient's library is left out of the trimmed download, so the plain program is refused before it runs (LAB0001) — and the
  // seal is still proven by the only way left to try: reflection into what remains of that library.
  { name: "no network (V6): HttpClient is refused before it runs (LAB0001)", stdin: "PROBE_URL\n", source: "class P { static void Main() { string url = Console.ReadLine(); _ = new HttpClient().GetStringAsync(url); Console.WriteLine(\"started\"); } }",
    check: r => r.status === "compile-error" && /LAB0001: 'System\.Net\.Http\.HttpClient'/.test(r.stderr) },
  { name: "no network: a request started by the program (by reflection) never leaves the worker", stdin: "PROBE_URL\n", source: "using System.Reflection;\nclass P { static void Main() { string url = Console.ReadLine(); try { var t = Type.GetType(\"System.Net.Http.HttpClient, System.Net.Http\", true); var c = Activator.CreateInstance(t); t.GetMethod(\"GetStringAsync\", new[] { typeof(string) }).Invoke(c, new object[] { url }); Console.WriteLine(\"started\"); } catch (Exception e) { Console.WriteLine(\"blocked: \" + e.GetType().Name); } } }",
    check: r => r.status === "success" || r.status === "runtime-error" },
  { name: "the lab keeps working after the network attempt", stdin: "", source: HELLO,
    check: r => r.status === "success" && r.stdout === "ok\n" },
  { name: "book Stack<T> (Push / Pop / Top / IsEmpty, ToString)", courseId: "899271d", stdin: "",
    source: "static void Main()\n{\n    Stack<int> s = new Stack<int>();\n    for (int i = 1; i <= 3; i++) s.Push(i);\n    Console.WriteLine(s);\n    Console.WriteLine(s.Pop() + \" \" + s.Top() + \" \" + s.IsEmpty());\n    Console.WriteLine(s);\n}",
    check: r => r.status === "success" && r.stdout === "[3,2,1]\n3 2 False\n[2,1]\n" },
  { name: "book Queue<T> (Insert / Remove / Head / IsEmpty, ToString)", courseId: "899271d", stdin: "",
    source: "static void Main()\n{\n    Queue<string> q = new Queue<string>();\n    q.Insert(\"a\"); q.Insert(\"b\"); q.Insert(\"c\");\n    Console.WriteLine(q);\n    Console.WriteLine(q.Remove() + q.Head() + q.IsEmpty());\n}",
    check: r => r.status === "success" && r.stdout === "[a,b,c]\nabFalse\n" },
  { name: "book Node<T> chain (GetValue / GetNext / HasNext)", courseId: "899271d", stdin: "",
    source: "static void Main()\n{\n    Node<int> first = new Node<int>(1, new Node<int>(2, new Node<int>(3)));\n    Node<int> pos = first; int sum = 0;\n    while (pos != null) { sum += pos.GetValue(); pos = pos.GetNext(); }\n    Console.WriteLine(sum + \" \" + first.HasNext() + \" \" + first.GetNext().GetNext().HasNext());\n}",
    check: r => r.status === "success" && r.stdout === "6 True False\n" },
  { name: "book BinNode<T> tree (in-order, recursion)", courseId: "899271d", stdin: "",
    source: "static void InOrder(BinNode<int> t)\n{\n    if (t == null) return;\n    InOrder(t.GetLeft()); Console.Write(t.GetValue() + \" \"); InOrder(t.GetRight());\n}\nstatic void Main()\n{\n    BinNode<int> t = new BinNode<int>(new BinNode<int>(1), 2, new BinNode<int>(new BinNode<int>(3), 4, null));\n    InOrder(t); Console.WriteLine(t.HasLeft() + \" \" + t.GetRight().HasRight());\n}",
    check: r => r.status === "success" && r.stdout === "1 2 3 4 True False\n" },
  { name: "writer's own Stack<T> replaces the book's (no duplicate)", courseId: "899271d", stdin: "",
    source: "public class Stack<T> { private T[] a = new T[10]; private int n; public void Push(T x) { a[n++] = x; } public T Pop() { return a[--n]; } }\nclass P { static void Main() { var s = new Stack<int>(); s.Push(7); Console.WriteLine(s.Pop()); var q = new Queue<int>(); q.Insert(5); Console.WriteLine(q.Head()); } }",
    check: r => r.status === "success" && r.stdout === "7\n5\n" },
  // Teacher-device grading: each student's answer starts in a FRESH runtime (fresh: true), so nothing one program leaves behind in
  // the process (here: AppDomain data) is met by the next student's program. The first pair shows the leak WITHOUT fresh.
  { name: "process state survives a plain run (why grading needs fresh)", stdin: "",
    source: "class P { static void Main() { AppDomain.CurrentDomain.SetData(\"left\", \"behind\"); Console.WriteLine(\"set\"); } }",
    check: r => r.status === "success" && r.stdout === "set\n" },
  { name: "…and is visible to the next plain run", stdin: "",
    source: "class P { static void Main() { Console.WriteLine(AppDomain.CurrentDomain.GetData(\"left\") ?? \"none\"); } }",
    check: r => r.status === "success" && r.stdout === "behind\n" },
  { name: "a FRESH run starts clean (grading isolation between students)", stdin: "", fresh: true,
    source: "class P { static void Main() { Console.WriteLine(AppDomain.CurrentDomain.GetData(\"left\") ?? \"none\"); } }",
    check: r => r.status === "success" && r.stdout === "none\n" },
  // V6 — the trimmed download (docs/enterprise-csharp-visual-lab-plan.md §14): what a teaching program uses is kept whole …
  { name: "V6 kept whole: Regex, BigInteger, StringBuilder, SortedSet, ArrayList, C#'s Stack, ConcurrentDictionary, LINQ, Math", stdin: "",
    source: "using System.Text;\nusing System.Text.RegularExpressions;\nusing System.Numerics;\nusing System.Collections;\nusing System.Collections.Concurrent;\nclass P { static void Main() { var sb = new StringBuilder(); sb.Append(Regex.Replace(\"a1b22\", @\"\\d+\", \"#\")); sb.Append(' ').Append(BigInteger.Pow(2, 70)); var set = new SortedSet<int> { 3, 1, 2 }; var al = new ArrayList { 1, \"x\" }; var st = new System.Collections.Generic.Stack<int>(); st.Push(4); var cd = new ConcurrentDictionary<string, int>(); cd[\"k\"] = 5; Console.WriteLine(sb + \" \" + string.Join(\",\", set) + \" \" + al.Count + st.Peek() + cd[\"k\"] + \" \" + Enumerable.Range(1, 4).Sum() + \" \" + Math.Round(Math.PI, 2)); } }",
    check: r => r.status === "success" && r.stdout === "a#b# 1180591620717411303424 1,2,3 245 10 3.14\n" },
  // … and a program that needs a library left out is refused BEFORE it runs, naming the type (never a run that fails half-way)
  { name: "V6 left out: System.Xml is refused before it runs (LAB0001)", stdin: "",
    source: "using System.Xml;\nclass P { static void Main() { var d = new XmlDocument(); d.LoadXml(\"<a/>\"); Console.WriteLine(d.DocumentElement.Name); } }",
    check: r => r.status === "compile-error" && /LAB0001: 'System\.Xml\.XmlDocument'/.test(r.stderr) && r.stdout === "" },
  { name: "V6 cut to what the lab needs: System.Text.Json is refused too (LAB0001)", stdin: "",
    source: "using System.Text.Json;\nclass P { static void Main() { Console.WriteLine(JsonSerializer.Serialize(new[] { 1, 2 })); } }",
    check: r => r.status === "compile-error" && /LAB0001: 'System\.Text\.Json\.JsonSerializer'/.test(r.stderr) },
  { name: "V6 reached by reflection: the run says PlatformNotSupported first (teacher-device grading refuses it)", stdin: "",
    source: "class P { static void Main() { Console.WriteLine(\"before\"); var t = Type.GetType(\"System.Xml.XmlDocument, System.Private.Xml\", true); Console.WriteLine(t.Name); } }",
    check: r => r.status === "runtime-error" && /^PlatformNotSupportedException: LAB0002/.test(r.stderr) && r.stdout === "before\n" },
  { name: "book compile error keeps the writer's line (library after)", courseId: "899271d", stdin: "",
    source: "static void Main()\n{\n    Stack<int> s = new Stack<int>();\n    s.Peek();\n}",
    check: r => r.status === "compile-error" && /Program\.cs\(4,\d+\): error CS1061/.test(r.stderr) },
);
const results = [];
for (const p of PROGRAMS) {
  const t0 = Date.now();
  let r;
  try { r = await page.evaluate(([s, i, l, f]) => window.labRun(s, i, l, f), [p.source, p.stdin.replace("PROBE_URL", base + "csharp-lab/__probe"), p.courseId === "899271d" ? BOOK : "", !!p.fresh]); }
  catch (e) { r = { status: "threw", stdout: "", stderr: String(e), compileMs: 0, runMs: 0 }; }
  const wallMs = Date.now() - t0;
  const ok = p.check(r);
  expect(ok, "program «" + p.name + "»: " + JSON.stringify({ status: r.status, stdout: r.stdout, stderr: String(r.stderr).slice(0, 300) }));
  results.push({ name: p.name, ok, status: r.status, compileMs: r.compileMs, runMs: r.runMs, wallMs });
}
// L1 (docs/enterprise-csharp-lab-live-plan.md §2) — «check»: the compile errors while writing. Compiled as a run is, NEVER run: a program
// that would print prints nothing, an endless loop answers at once (a run of it would time out), and the error is at the writer's line.
// The time of a check is reported (the editor checks 600 ms after the last keystroke).
const BIG = "class P\n{\n" + Array.from({ length: 120 }, (_, i) => "    static int F" + i + "(int x)\n    {\n        int s = 0;\n        for (int k = 0; k < x; k++) s += k * " + i + ";\n        return s;\n    }\n").join("") + "    static void Main() { Console.WriteLine(F1(3)); }\n}\n";
const CHECKS = [
  { name: "check: a compile error, at the writer's line", source: "class P\n{\n    static void Main()\n    {\n        int x = 1\n    }\n}\n",
    ok: r => r.status === "compile-error" && /Program\.cs\(5,\d+\): error CS1002/.test(r.stderr) && r.stdout === "" },
  { name: "check: a correct program is not run (no output)", source: 'class P { static void Main() { Console.WriteLine("ran"); } }',
    ok: r => r.status === "success" && r.stdout === "" && r.stderr === "" },
  { name: "check: an endless loop is answered at once (never run)", source: "class P { static void Main() { while (true) { } } }",
    ok: (r, ms) => r.status === "success" && ms < 5000 },
  { name: "check: with the book's classes", source: "static void Main()\n{\n    Stack<int> s = new Stack<int>();\n    s.Push(1);\n    Console.WriteLine(s.Top());\n}", courseId: "899271d",
    ok: r => r.status === "success" },
  { name: "check: a large program (" + Math.round(BIG.length / 1024) + " KB)", source: BIG, ok: r => r.status === "success" },
];
for (const c of CHECKS) {
  const t0 = Date.now();
  let r;
  try { r = await page.evaluate(([s, l]) => window.labCheck(s, l), [c.source, c.courseId === "899271d" ? BOOK : ""]); }
  catch (e) { r = { status: "threw", stdout: "", stderr: String(e), compileMs: 0, runMs: 0 }; }
  const wallMs = Date.now() - t0;
  const ok = c.ok(r, wallMs);
  expect(ok, "«" + c.name + "»: " + JSON.stringify({ status: r.status, stdout: r.stdout, stderr: String(r.stderr).slice(0, 300) }));
  results.push({ name: c.name, ok, status: r.status, compileMs: r.compileMs, runMs: r.runMs, wallMs });
}
// L3 (docs/enterprise-csharp-lab-live-plan.md §4) — the interactive console, by replay: the program stops where it asks for a line not
// given («awaiting-input», with what it printed up to then), runs again from its start with one line more, is compiled ONCE (a replay
// reports no compile time), and a loop that retries on ANY error stops at the line it waits for (its catch clauses let the signal
// through) instead of spinning to the time-out. Then 50 replays in a row: each answered right (the bridge replaces the runtime after
// 40), and the runtime's memory measured as they go.
const GREET = 'class P\n{\n    static void Main()\n    {\n        Console.Write("Name? ");\n        string n = Console.ReadLine();\n        Console.WriteLine("Hello " + n);\n    }\n}\n';
const RETRY = 'class P\n{\n    static void Main()\n    {\n        int n;\n        while (true)\n        {\n            Console.Write("Number? ");\n            try { n = int.Parse(Console.ReadLine()); break; }\n            catch { Console.WriteLine("not a number"); }\n        }\n        Console.WriteLine(n * 2);\n    }\n}\n';
const FILTERED = 'class P\n{\n    static void Main()\n    {\n        try { Console.WriteLine(Console.ReadLine().Length); }\n        catch (Exception e) when (e is NullReferenceException) { Console.WriteLine("no line"); }\n        finally { Console.WriteLine("finally"); }\n    }\n}\n';
const SUM = 'class P\n{\n    static void Main()\n    {\n        int sum = 0;\n        while (true)\n        {\n            Console.Write("> ");\n            int x = int.Parse(Console.ReadLine());\n            if (x == 0) break;\n            sum += x;\n        }\n        Console.WriteLine("sum " + sum);\n    }\n}\n';
const CONSOLE = [
  { name: "console: waits for the first line", source: GREET, stdin: "",
    ok: r => r.status === "awaiting-input" && r.stdout === "Name? " && r.stderr === "" },
  { name: "console: a replay with the line — compiled once, the line read where it was asked", source: GREET, stdin: "Ali\n",
    ok: r => r.status === "success" && r.stdout === "Name? Hello Ali\n" && r.compileMs === 0 && JSON.stringify(r.input && r.input.at) === "[6]" },
  { name: "console: a loop that retries on any error stops at the line it waits for", source: RETRY, stdin: "x\n",
    ok: (r, ms) => r.status === "awaiting-input" && r.stdout === "Number? not a number\nNumber? " && ms < 5000 },
  { name: "console: … and goes on with the next line", source: RETRY, stdin: "x\n21\n",
    ok: r => r.status === "success" && r.stdout === "Number? not a number\nNumber? 42\n" },
  { name: "console: a catch with its own filter keeps it; a finally block prints nothing past the wait", source: FILTERED, stdin: "",
    ok: r => r.status === "awaiting-input" && r.stdout === "" },
  { name: "console: a compile error is the program's own (the line and the code)", source: "class P\n{\n    static void Main()\n    {\n        int x = 1\n    }\n}\n", stdin: "",
    ok: r => r.status === "compile-error" && /Program\.cs\(5,\d+\): error CS1002/.test(r.stderr) },
];
for (const c of CONSOLE) {
  const t0 = Date.now();
  let r;
  try { r = await page.evaluate(([s, i]) => window.labInteractive(s, i, ""), [c.source, c.stdin]); }
  catch (e) { r = { status: "threw", stdout: "", stderr: String(e), compileMs: 0, runMs: 0 }; }
  const wallMs = Date.now() - t0;
  const ok = c.ok(r, wallMs);
  expect(ok, "«" + c.name + "»: " + JSON.stringify({ status: r.status, stdout: r.stdout, stderr: String(r.stderr).slice(0, 300), compileMs: r.compileMs, input: r.input }));
  results.push({ name: c.name, ok, status: r.status, compileMs: r.compileMs, runMs: r.runMs, wallMs });
}
const replayMemory = [];
let replayOk = true;
const replayT0 = Date.now();
for (let i = 1; i <= 50; i++) {
  const stdin = Array.from({ length: i }, () => "1\n").join("");
  let r;
  try { r = await page.evaluate(([s, inp]) => window.labInteractive(s, inp, ""), [SUM, stdin]); }
  catch (e) { r = { status: "threw", stdout: "", stderr: String(e) }; }
  const good = r.status === "awaiting-input" && r.stdout === "> ".repeat(i + 1);
  if (!good) { replayOk = false; expect(false, "console replay " + i + ": " + JSON.stringify({ status: r.status, stdout: String(r.stdout).slice(0, 200), stderr: String(r.stderr).slice(0, 300) })); break; }
  if (i === 1 || i % 10 === 0 || i === 39 || i === 41) replayMemory.push({ replay: i, memoryBytes: r.memoryBytes ?? null });
}
const replayWallMs = Date.now() - replayT0;
results.push({ name: "console: 50 replays in a row (" + replayWallMs + " ms in all)", ok: replayOk, status: replayOk ? "awaiting-input" : "failed", compileMs: 0, runMs: 0, wallMs: replayWallMs });

// ── L4 — completion in the C# studio (docs/enterprise-csharp-lab-live-plan.md §3): the names the compiler sees at the caret ──
/** The caret just after the first `mark` in `source` (1-based line and column, as the editor gives them). */
const caretAfter = (source, mark) => { const i = source.indexOf(mark) + mark.length, before = source.slice(0, i).split("\n"); return { line: before.length, column: before.at(-1).length + 1 }; };
const labels = r => (Array.isArray(r?.items) ? r.items.map(x => x.label) : null);
const COMPLETE = [
  { name: "L4 members of the learner's own class after «s.»", mark: "s.",
    source: "class S { public string Name = \"\"; public int Age() { return 1; } private int hidden; }\nclass P { static void Main() { var s = new S(); s. } }",
    check: r => ["Name", "Age", "ToString"].every(x => labels(r).includes(x)) && !labels(r).includes("hidden") && !labels(r).includes("Main")
      && r.items.find(x => x.label === "Age").kind === "method" && r.items.find(x => x.label === "Name").kind === "field" },
  { name: "L4 Console's static members (a top-level program, wrapped)", mark: "Console.",
    source: "static void Main()\n{\n    Console.\n}",
    check: r => ["WriteLine", "ReadLine", "Write"].every(x => labels(r).includes(x)) && /\(\+\d+\)$/.test(r.items.find(x => x.label === "WriteLine").detail) },
  { name: "L4 on the wrapped first line (the place shifted past the wrapper)", mark: "x.",
    source: "static int x = 5; static void M() { x. }",
    check: r => labels(r).includes("CompareTo") && !labels(r).includes("WriteLine") },
  { name: "L4 a namespace's types", mark: "System.Collections.Generic.",
    source: "class P { static void Main() { var l = new System.Collections.Generic. } }",
    check: r => ["List", "Dictionary", "Queue"].every(x => labels(r).includes(x)) },
  { name: "L4 the names in scope (Ctrl+Space on a word)", mark: "  co",
    source: "class P { static void Main() { int count = 0;\n  co\n } }",
    check: r => labels(r).includes("count") && labels(r).includes("Console") && r.items[0].label === "count" },
  { name: "L4 the book's classes (Stack<T>: Push / Pop / Top / IsEmpty)", courseId: "899271d", mark: "s.",
    source: "static void Main()\n{\n    Stack<int> s = new Stack<int>();\n    s.\n}",
    check: r => ["Push", "Pop", "Top", "IsEmpty"].every(x => labels(r).includes(x)) },
  { name: "L4 nothing inside a string", mark: "\"a.",
    source: "class P { static void Main() { Console.WriteLine(\"a.b\"); } }",
    check: r => r.status === "success" && labels(r).length === 0 },
  { name: "L4 nothing inside a comment", mark: "// see Console.",
    source: "class P { static void Main() { // see Console.\n } }",
    check: r => r.status === "success" && labels(r).length === 0 },
  { name: "L4 the lab's own input reader is never offered", mark: "  __",
    source: "class P { static void Main() {\n  __\n } }",
    check: r => r.status === "success" && !labels(r).some(x => x.startsWith("__Lab")) },
  { name: "L4 a place outside the program: nothing (never an error)", options: JSON.stringify({ line: 99, column: 1 }),
    source: "class P { static void Main() { } }",
    check: r => r.status === "success" && labels(r).length === 0 },
  { name: "L4 options that are not a place: nothing", options: "not json",
    source: "class P { static void Main() { } }",
    check: r => r.status === "success" && labels(r).length === 0 },
];
const completeResults = [];
for (const c of COMPLETE) {
  const t0 = Date.now();
  let r;
  const options = c.options ?? JSON.stringify(caretAfter(c.source, c.mark));
  try { r = await page.evaluate(([s, l, o]) => window.labComplete(s, l, o), [c.source, c.courseId === "899271d" ? BOOK : "", options]); }
  catch (e) { r = { status: "threw", error: String(e) }; }
  const wallMs = Date.now() - t0;
  let ok = false;
  try { ok = !!c.check(r); } catch { ok = false; }
  expect(ok, "completion «" + c.name + "»: " + JSON.stringify(r).slice(0, 400));
  completeResults.push({ name: c.name, ok, count: labels(r)?.length ?? null, compileMs: r?.compileMs, wallMs });
}
// a completion never runs the program: a Main that would write and wait is not executed
{
  const source = "class P { static void Main() { Console.WriteLine(\"ran\"); while (true) {} } static void M() { Console. } }";
  const t0 = Date.now();
  const r = await page.evaluate(([s, o]) => window.labComplete(s, "", o), [source, JSON.stringify(caretAfter(source, "{ Console."))]);
  expect(r.status === "success" && labels(r).includes("WriteLine") && !("stdout" in r) && Date.now() - t0 < 8000, "completion runs the program: " + JSON.stringify(r).slice(0, 300));
}

await new Promise(r => setTimeout(r, 2000));      // time for a request the program started to arrive, if it could
expect(probeHits === 0, "a program reached the network from the lab worker (" + probeHits + " request(s) to /csharp-lab/__probe)");
expect(violations.length === 0, "CSP violations: " + violations.join(" | "));
expect(pageErrors.length === 0, "page errors: " + pageErrors.join(" | "));

await browser.close();
server.close();

// ── report ──
const report = { probeHits, size: { files: files.length, rawBytes, brotliBytes: brBytes, largest: byFile.slice(0, 12) }, start: { cold, warm }, programs: results, replayMemory, completion: completeResults, cspViolations: violations, pageErrors, failures };
fs.writeFileSync(path.join(reportDir, "report.json"), JSON.stringify(report, null, 2));
const md = [
  "## Teacher C# lab spike — in-browser Roslyn on .NET WebAssembly",
  "",
  "| Measure | Value |", "|---|---|",
  "| Files | " + files.length + " |",
  "| Download, raw | " + mb(rawBytes) + " |",
  "| Download, Brotli | " + mb(brBytes) + " |",
  "| Cold: page → lab ready / → first result | " + cold.labReadyMs + " ms / " + cold.firstResultMs + " ms, transferred " + mb(cold.transferredBytes) + " |",
  "| Warm (HTTP cache, revalidated): page → lab ready / → first result | " + warm.labReadyMs + " ms / " + warm.firstResultMs + " ms, transferred " + mb(warm.transferredBytes) + " |",
  "| CSP violations | " + violations.length + " |",
  "",
  "| Program | OK | Status | Compile ms | Run ms | Wall ms |", "|---|---|---|---|---|---|",
  ...results.map(r => "| " + r.name + " | " + (r.ok ? "✅" : "❌") + " | " + r.status + " | " + r.compileMs + " | " + r.runMs + " | " + r.wallMs + " |"),
  "",
  "Console replays, the runtime's memory: " + replayMemory.map(m => "#" + m.replay + " " + (m.memoryBytes === null ? "?" : mb(m.memoryBytes))).join(" · "),
  "",
  "| Completion (L4) | OK | Names | Compile ms | Wall ms |", "|---|---|---|---|---|",
  ...completeResults.map(r => "| " + r.name + " | " + (r.ok ? "✅" : "❌") + " | " + r.count + " | " + r.compileMs + " | " + r.wallMs + " |"),
  "",
  "Largest files (Brotli): " + byFile.slice(0, 8).map(f => f.file + " " + mb(f.br)).join(" · "),
  "",
  failures.length ? "### Failures\n" + failures.map(f => "- " + f).join("\n") : "**SPIKE PASS**",
].join("\n");
fs.writeFileSync(path.join(reportDir, "report.md"), md + "\n");
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + "\n");
console.log(md);
process.exit(failures.length ? 1 : 0);
