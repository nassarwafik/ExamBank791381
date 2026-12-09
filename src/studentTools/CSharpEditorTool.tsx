import { lazy, Suspense, useCallback, useEffect, useId, useMemo, useReducer, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import CodingEditor, { type EditorPlace, type LineMarks } from "../coding/CodingEditor";
import { compilerMessagesOf } from "../coding/compilerMessages";
import { clearDraft, csFileName, deleteExample, downloadCs, readCsFile, readDraft, readExamples, saveExample, writeDraft, writeExamples, EXAMPLE_NAME_MAX, EXAMPLES_MAX, type CSharpExample, type CSharpProgram } from "./csharpDrafts";
import type { CodeExecutionResult } from "../codingContract";
import { CSharpToolRunError, type CSharpToolRunner, type LabDownload } from "./csharpToolRun";
import type { LabTraceResult } from "./labTrace";
import { RUN_IDLE, runReducer, type RunWhat } from "./csharpRunState";
import { followLines } from "./breakpointLines";
import { useTraceSpecs } from "./useTraceSpecs";
import { watchOf, type BookTraceColumns } from "./traceTableSpec";
import { exampleKey, type BookExample, type BookProgram } from "./csharpEditorHandoff";
import type { ColumnsKeeper } from "./bookTraceColumnsClient";
import { keptOnDevice } from "./useTraceSpecs";
import { DEFAULT_EDITOR_PREFERENCES, type EditorPreferences } from "../coding/workspace/editorPreferences";
import { clampSplit, fontStack, useStudioPrefs, STUDIO_FONTS, STUDIO_FONT_SIZE_MAX, STUDIO_FONT_SIZE_MIN, STUDIO_SPLIT_MAX, STUDIO_SPLIT_MIN, type StudioPanel } from "./csharpStudioPrefs";

// Visual lab V3: the recorded run is drawn by the course's trace view, in its own lazy chunk (only when «تشغيل مرئي» is used).
const LabTraceView = lazy(() => import("./LabTraceView"));
// Visual lab V23: the trace table's columns before the run, in its own lazy chunk (only when «أعمدة الجدول…» is opened)
const TraceColumnsSetup = lazy(() => import("./TraceColumnsSetup"));
// Visual lab V27b: the teacher keeps an example's columns for a class — its own lazy chunk (only when opened)
const KeepColumnsPanel = lazy(() => import("./KeepColumnsPanel"));

// Phase T14 (docs/enterprise-student-tools-csharp-editor-design.md) — «محرر C#» in the student tool bar: a C# editor (the one reusable
// CodingEditor: syntax colours, line numbers, brackets, no autocomplete) with «نسخ الكود» to paste into the answer.
// Owner decision: in exams and assignments it is a WRITING aid only (no runner is ever passed there); in a course book, when its tools
// allow it, ONE-CLICK RUNNING on the isolated Coding Runner: the output, the compiler's messages (with the learner's own line numbers),
// runtime errors, time-outs. Its own lazy chunk. The code lives in this page only (the dock keeps the tool mounted for the whole attempt); it is never
// stored, never the answer and never graded. The server decides whether a run is allowed; this panel only shows what it says.
// Visual lab V3 (docs/enterprise-csharp-visual-lab-plan.md §11): when the runner can RECORD (runner.trace — the teacher's book reader
// on a desktop), «تشغيل مرئي» runs the program on this device step by step and shows it as the course's trace activity does.
// V15 (plan §25): «تشغيل مرئي» folds the program away (one line «▸ البرنامج» opens it again — the editor stays mounted, its text and
// undo kept), and the run buttons with the player's navigation become ONE sticky strip: the steps scroll under it. A program changed
// after it was recorded is said in the strip, with «أعد التشغيل المرئي».
// CE1 (docs/enterprise-csharp-editor-review-ce.md §11): «إيقاف» while a run or a visual run is going — on this device the lab stops the
// program at once (deviceCSharpLab.ts sends it a cancel), so the next run never waits behind an endless one; on the server's Runner the
// page stops waiting (the Runner ends that job by its own time limit). The runs' state is ONE pure machine (csharpRunState.ts): an
// answer is shown only if it belongs to the run going now.
// CE3 (§12): the program and the visual run's player share ONE set of breakpoints, kept here — set in the program's margin (a click
// on a line number, or F9 on the cursor's line) even before a visual run, or on the player's lines; the line the player shows is lit
// in the program (not when the program changed since it was recorded: its lines may have moved). Ctrl+Enter runs, Ctrl+Shift+Enter
// runs visually — in this editor only, and only where running is allowed (never in an exam: no runner there).
// CE2 (§13): after a run that did not compile, each compiler message about the learner's program is a button that puts the cursor at
// its place (opening the folded program), and those places are marked in the program — a wavy line under the word, the line number
// red — until the program is changed (its lines may have moved). Read from the text both runners return (compilerMessages.ts).
// CE5 (§14; owner decision §6-2): with a `draftKey` — given by the BOOK's dock (and the offline lab page) only, never in an exam or an
// assignment — the program and its input are kept ON THIS DEVICE as they are typed and come back when the editor opens again;
// «الملفات والمسودّة» offers a .cs file to save («حفظ ملف ‎.cs») or open (read here, never uploaded), «أمثلتي» (up to 10 named programs) and
// «مسح المسودّة». Opening or clearing can be undone once («تراجع»). Nothing of it is sent, stored by the platform or graded.
// CE6 (§15): on this device, while a run downloads the lab's runtime (the first run: the compiler, ~10 MB), a progress bar and how much
// has come (not announced at every chunk: the status line stays the one sentence); after a run, how long it took from «تشغيل» to the
// answer (compiling and transport included) and — when the runner says — how long the program itself ran.
// CE6d (§16): on this device, how the program used its input — lines read of those given, a line asked for that was not given.
// Visual lab V23 (docs/enterprise-csharp-trace-table-columns.md §8): where the runner proposes columns (runner.columns — on this device,
// where the visual run is), «أعمدة الجدول…» opens the trace table's columns BEFORE the run, proposed by the compiler from the program as
// it is (never run); what is chosen is held here (useTraceSpecs, kept on this device) and shared with the player's «الأعمدة…».

const STARTER = "using System;\n\npublic class Program\n{\n    public static void Main()\n    {\n        Console.WriteLine(\"مرحبا\");\n    }\n}\n";
const SOURCE_MAX_BYTES = 16 * 1024;
/** CE9 — the studio rail's icons (drawn here: no icon font, no image request). */
const RAIL_ICONS: Record<"output" | "visual" | "files", ReactNode> = {
  output: <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 9l3 3-3 3M12.5 15H17" /></svg>,
  visual: <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="6" cy="6" r="2.5" /><circle cx="18" cy="12" r="2.5" /><circle cx="6" cy="18" r="2.5" /><path d="M8.3 7.2l7.4 3.6M8.3 16.8l7.4-3.6" /></svg>,
  files: <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></svg>,
};
const STUDIO_SIZES = Array.from({ length: STUDIO_FONT_SIZE_MAX - STUDIO_FONT_SIZE_MIN + 1 }, (_, i) => STUDIO_FONT_SIZE_MIN + i);   // CE9
const VERDICT: Record<CodeExecutionResult["status"], string> = {
  success: "انتهى التشغيل بنجاح.",
  "compile-error": "خطأ ترجمة: الكود لا يُترجم. اقرأ رسالة المترجم؛ رقم السطر فيها هو رقم سطرك.",
  "runtime-error": "خطأ أثناء التشغيل: توقف البرنامج قبل أن ينتهي.",
  timeout: "تجاوز الوقت المسموح. هل في الكود حلقة لا تنتهي، أو ينتظر مدخلات لم تُكتب؟",
  "output-limit": "الناتج أطول من الحد المسموح، فعُرض أوله فقط.",
  "internal-error": "تعذّر التشغيل لسبب في المشغّل. حاول مرة أخرى.",
};
const READS_INPUT = /Console\s*\.\s*Read(Line)?\s*\(/;
/** CE6: a duration as the editor says it (milliseconds under a second, then seconds with one decimal). */
const took = (ms: number) => (ms < 1000 ? Math.round(ms) + " ملّي ثانية" : (ms / 1000).toFixed(1) + " ثانية");
const mb = (bytes: number) => (bytes / (1024 * 1024)).toFixed(1);
/** Whether the runner is up (asked once when the editor opens; a run answered «unavailable» turns it down; «التحقق مرة أخرى» asks again). */
type Availability = "checking" | "up" | "down";
const DOWN_CODES = new Set(["EXECUTION_UNAVAILABLE", "LANGUAGE_UNAVAILABLE"]);
/** What a visual run ended as (the steps say the rest). */
const TRACED: Record<LabTraceResult["status"], string> = {
  success: "سُجّل التنفيذ خطوة خطوة. تنقّل بين الخطوات لترى المباني والمتغيّرات تتغيّر.",
  "runtime-error": "خطأ أثناء التشغيل: الخطوة الأخيرة تُظهر السطر الذي توقف عنده البرنامج.",
  "step-limit": "البرنامج أطول من 5000 خطوة: عُرضت أول 5000 خطوة فقط. هل في الكود حلقة لا تنتهي؟",
  "output-limit": "الناتج أطول من الحد المسموح، فتوقف التسجيل عنده.",
  timeout: "تجاوز الوقت المسموح أثناء التسجيل. هل في الكود حلقة لا تنتهي، أو ينتظر مدخلات لم تُكتب؟",
  "compile-error": "خطأ ترجمة: الكود لا يُترجم. اقرأ رسالة المترجم؛ رقم السطر فيها هو رقم سطرك.",
  "trace-unsupported": "تعذّر تسجيل هذا البرنامج خطوة خطوة. جرّب «تشغيل» العادي.",
  "internal-error": "تعذّر التسجيل لسبب في المختبر. حاول مرة أخرى.",
};

type Props = {
  /** Present only when running is allowed HERE: a book whose tools allow it (the dock applies the rule). Absent → write only. */
  runner?: CSharpToolRunner;
  /** Phase E1 — the panel fills the screen («ملء الشاشة»): the editor is taller (the state — code, input, output, steps — is the same). */
  full?: boolean;
  /** CE5 — the device draft's key: the book's dock (and the offline lab page) only. Absent (an exam, an assignment): nothing is kept. */
  draftKey?: string;
  /** V27a — a book example handed to this editor («افتح في محرر C#»; a new `seq` each time): its program replaces the one here, once
   *  undoable. The book's dock only. */
  incoming?: BookProgram & { seq: number };
  /** V27b — the teacher's book reader: keep the open example's trace columns for a class (the server decides). */
  keeper?: ColumnsKeeper;
  /** V27c — a student's book reader: the columns the class's teacher kept with the book's examples. */
  bookColumns?: BookTraceColumns;
};

export default function CSharpEditorTool({ runner, full = false, draftKey, incoming, keeper, bookColumns }: Props) {
  // CE5 — the draft kept on this device (a book only), read once when the editor opens
  const [restored] = useState(() => (draftKey ? readDraft(draftKey) : null));
  const [source, setSource] = useState(restored?.source ?? STARTER);
  const [stdin, setStdin] = useState(restored?.stdin ?? "");
  const [examples, setExamples] = useState<CSharpExample[]>(() => (draftKey ? readExamples(draftKey) : []));
  const [exampleName, setExampleName] = useState("");
  const [filesNote, setFilesNote] = useState(restored ? "استُعيدت مسودّتك من آخر مرة على هذا الجهاز." : "");
  const [undo, setUndo] = useState<(CSharpProgram & { what: string }) | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const latest = useRef<CSharpProgram>({ source, stdin });
  useEffect(() => {                                                       // saved as it is typed (a short pause first)…
    latest.current = { source, stdin };
    if (!draftKey) return;
    const t = setTimeout(() => writeDraft(draftKey, { source, stdin }, source === STARTER && !stdin), 400);
    return () => clearTimeout(t);
  }, [draftKey, source, stdin]);
  useEffect(() => () => {                                                 // …and once more when the editor closes (nothing typed is lost)
    if (draftKey) writeDraft(draftKey, latest.current, latest.current.source === STARTER && !latest.current.stdin);
  }, [draftKey]);
  const [state, dispatch] = useReducer(runReducer, RUN_IDLE);
  const runs = useRef(0);
  const [editorOpen, setEditorOpen] = useState(true);
  const [breakpoints, setBreakpoints] = useState<ReadonlySet<number>>(new Set());   // CE3: the program's and the player's
  const [shownLine, setShownLine] = useState<number | null>(null);                 // CE3: the line the player shows
  const tableSpecs = useTraceSpecs(useMemo(() => source.split("\n"), [source]));   // V23: the trace table's columns, before and after
  const [setupOpen, setSetupOpen] = useState(false);
  const [keepOpen, setKeepOpen] = useState(false);   // V27b
  /** CE8b (§18): every change of the program goes here — each breakpoint follows its line of code (breakpointLines.ts). */
  const changeSource = (next: string) => { setBreakpoints(b => followLines(source, next, b)); setSource(next); };
  const [ranSource, setRanSource] = useState<string | null>(null);                 // CE2: the program the last run was given
  const [reveal, setReveal] = useState<(EditorPlace & { id: number }) | null>(null);
  const programId = useId();
  // CE6 — the lab's download on this device (runner.progress), and where it stood when the run began
  const [fetched, setFetched] = useState<LabDownload | null>(null);
  const [fetchedAtStart, setFetchedAtStart] = useState(0);
  useEffect(() => runner?.progress?.(d => setFetched(d)), [runner]);
  const started = useRef(0);
  const [dock, setDock] = useState<HTMLDivElement | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => () => ctrl.current?.abort(), []);
  const canRun = !!runner;
  // CE9 — the studio layout (where there is room and running is allowed) and its presentation choices (kept on this device only)
  const studio = full && canRun;
  const [prefs, setPrefs] = useStudioPrefs();
  const [copied, setCopied] = useState<"" | "ok" | "failed">("");
  const copy = async () => {
    try { await navigator.clipboard.writeText(source); setCopied("ok"); }
    catch { setCopied("failed"); }
  };
  const [availability, setAvailability] = useState<Availability>("checking");
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const check = useCallback(() => {
    if (!runner) return;
    setAvailability("checking");
    runner.available().then(up => { if (alive.current) setAvailability(up ? "up" : "down"); }, () => { if (alive.current) setAvailability("up"); });
  }, [runner]);
  useEffect(() => { if (canRun) check(); }, [canRun, check]);

  /** A new run (or visual run): the one before is given up (its controller aborted — the lab is told), and only this one's answer
   *  can show (csharpRunState.ts). */
  const begin = (what: RunWhat) => {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    const id = ++runs.current;
    setRanSource(source);
    started.current = performance.now();
    setFetchedAtStart(fetched?.bytes ?? 0);
    dispatch({ type: "start", id, what });
    if (studio) setPrefs({ panel: what === "trace" ? "visual" : "output" });   // CE9: the panel where the answer will show
    return { id, signal: c.signal };
  };
  const run = async () => {
    if (!runner) return;
    const { id, signal } = begin("run");
    try {
      const result = await runner.run(source, stdin, signal);
      dispatch({ type: "done", id, result, ms: Math.round(performance.now() - started.current) });
    } catch (e) {
      if (signal.aborted) return;
      if (e instanceof CSharpToolRunError && DOWN_CODES.has(e.code)) { setAvailability("down"); dispatch({ type: "down", id }); return; }
      const message = e instanceof CSharpToolRunError
        ? e.message + (e.code === "RATE_LIMITED" && e.retryAfterSeconds ? " (بعد " + e.retryAfterSeconds + " ثانية تقريبًا)" : "")
        : "تعذّر تشغيل الكود الآن. حاول مرة أخرى.";
      dispatch({ type: "failed", id, message });
    }
  };

  const traceRun = async () => {
    if (!runner?.trace) return;
    const { id, signal } = begin("trace");
    try {
      const traced = await runner.trace(source, stdin, signal, { watch: watchOf(tableSpecs.specs) });   // V24: the expression columns
      if (signal.aborted) return;
      dispatch({ type: "traced", id, result: traced, source, stdin, ms: Math.round(performance.now() - started.current) });
      if (traced.trace) setEditorOpen(false);   // the steps take the room; a run with no steps (a compile error) keeps the program open
    } catch (e) {
      if (signal.aborted) return;
      dispatch({ type: "failed", id, message: e instanceof CSharpToolRunError && e.message ? e.message : "تعذّر التسجيل الآن. حاول مرة أخرى." });
    }
  };
  /** «إيقاف»: give up the run going now — the lab stops the program at once. */
  const stop = () => { ctrl.current?.abort(); dispatch({ type: "stop" }); };
  const traced = state.kind === "traced" ? state : null;
  const showing = !!traced?.result.trace;
  const stale = !!traced && (traced.source !== source || traced.stdin !== stdin);
  const lineCount = source.split("\n").length;
  // CE5 — the program replaced (a file, an example, a cleared draft): undoable once
  const replaceProgram = (p: CSharpProgram, what: string, note: string) => {
    setUndo({ source, stdin, what });
    changeSource(p.source); setStdin(p.stdin); setCopied(""); setFilesNote(note);
  };
  // V27a — a book example handed here: a COPY of its program (the book does not change), once undoable; the editor knows which example
  // it shows while it is the one opened (V27c starts the trace table's columns from it)
  const [example, setExample] = useState<(BookExample & { source: string }) | null>(null);
  const [seenSeq, setSeenSeq] = useState(0);
  if (incoming && incoming.seq !== seenSeq) {
    setSeenSeq(incoming.seq);
    replaceProgram({ source: incoming.source, stdin: "" }, "فتح مثال الكتاب", "فُتح مثال الكتاب في المحرر: نسخة تعمل عليها، والكتاب لا يتغيّر.");
    setExample({ ...incoming.example, source: incoming.source });
    setEditorOpen(true);
    // V27c — the columns the class's teacher kept with this example start the trace table, unless this device keeps the learner's own
    const teacher = bookColumns?.[exampleKey(incoming.example)];
    if (teacher && !keptOnDevice(incoming.source.split("\n"))) tableSpecs.seed?.(teacher);
  }
  const teacherColumns = example ? bookColumns?.[exampleKey(example)] : undefined;
  const openFile = async (file: File | undefined) => {
    if (!file) return;
    const opened = await readCsFile(file);
    if (opened.ok) replaceProgram({ source: opened.text, stdin }, "فتح الملف", "فُتح الملف " + file.name + ".");
    else setFilesNote(opened.reason === "type" ? "اختر ملف C# (‎.cs) أو ملفًا نصيًا (‎.txt)." : opened.reason === "size" ? "الملف أكبر مما يتسع له المحرر (16 كيلوبايت)." : "تعذّرت قراءة الملف نصًا.");
  };
  const keepExample = () => {
    if (!draftKey) return;
    const saved = saveExample(examples, exampleName, { source, stdin }, Date.now());
    if (!saved.ok) { setFilesNote(saved.reason === "full" ? "«أمثلتي» ممتلئة (" + EXAMPLES_MAX + " برامج): احذف واحدًا أولًا." : saved.reason === "name" ? "اكتب اسمًا للبرنامج (حتى " + EXAMPLE_NAME_MAX + " حرفًا)." : "البرنامج أكبر مما يُحفظ."); return; }
    if (!writeExamples(draftKey, saved.list)) { setFilesNote("تعذّر الحفظ على هذا الجهاز (المساحة ممتلئة أو التخزين مغلق)."); return; }
    setExamples(saved.list); setExampleName("");
    setFilesNote((saved.replaced ? "استُبدل البرنامج «" : "حُفظ البرنامج «") + saved.list[0].name + "» في «أمثلتي» على هذا الجهاز.");
  };
  const dropExample = (name: string) => {
    if (!draftKey) return;
    const list = deleteExample(examples, name);
    writeExamples(draftKey, list); setExamples(list); setFilesNote("حُذف «" + name + "» من «أمثلتي».");
  };
  const filesBody = draftKey && (
    <>
      <p className="stt-hint">يُحفظ البرنامج ومدخلاته على هذا الجهاز تلقائيًا أثناء الكتابة، ولا يُرسل إلى أي مكان. على جهاز مشترك امسح المسودّة قبل أن تغادر.</p>
      <div className="stt-row stt-cs-actions">
        <button type="button" className="stt-btn" onClick={() => { downloadCs(source, csFileName()); setFilesNote("حُفظ البرنامج ملفًا باسم Program.cs (في مجلد التنزيلات عادةً)."); }} disabled={!source.trim()}>حفظ ملف ‎.cs</button>
        <button type="button" className="stt-btn" onClick={() => fileInput.current?.click()}>فتح ملف ‎.cs</button>
        <input ref={fileInput} type="file" accept=".cs,.txt,text/plain" hidden data-testid="csharp-file-input"
          onChange={e => { void openFile(e.target.files?.[0]); e.target.value = ""; }} />
        <button type="button" className="stt-btn" onClick={() => { clearDraft(draftKey); replaceProgram({ source: STARTER, stdin: "" }, "مسح المسودّة", "مُسحت المسودّة من هذا الجهاز."); }}
          disabled={source === STARTER && !stdin}>مسح المسودّة</button>
        {undo && <button type="button" className="stt-btn" onClick={() => { changeSource(undo.source); setStdin(undo.stdin); setFilesNote("تراجعتَ عن " + undo.what + "."); setUndo(null); if (undo.what === "فتح مثال الكتاب") setExample(null); }}>تراجع عن {undo.what}</button>}
      </div>
      <div className="stt-row stt-cs-actions">
        <label className="stt-cs-field stt-cs-name">
          <span>اسم البرنامج</span>
          <input type="text" value={exampleName} maxLength={EXAMPLE_NAME_MAX} onChange={e => setExampleName(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); keepExample(); } }} />
        </label>
        <button type="button" className="stt-btn" onClick={keepExample} disabled={!exampleName.trim()}>احفظ في «أمثلتي»</button>
      </div>
      <p className="stt-cs-label">أمثلتي <small>({examples.length} من {EXAMPLES_MAX})</small></p>
      {examples.length ? (
        <ul className="stt-cs-examples" data-testid="csharp-examples">
          {examples.map(e => (
            <li key={e.name}>
              <bdi className="stt-cs-example-name">{e.name}</bdi>
              <button type="button" className="stt-btn" onClick={() => replaceProgram({ source: e.source, stdin: e.stdin }, "فتح «" + e.name + "»", "فُتح «" + e.name + "».")}>افتح</button>
              <button type="button" className="stt-btn" onClick={() => dropExample(e.name)} aria-label={"احذف «" + e.name + "»"}>احذف</button>
            </li>
          ))}
        </ul>
      ) : <p className="stt-hint">لا برامج محفوظة بعد.</p>}
      <p className="stt-hint" role="status" data-testid="csharp-files-note">{filesNote}</p>
    </>
  );
  const files = draftKey && (
    <details className="stt-cs-files" data-testid="csharp-files">
      <summary>الملفات والمسودّة <small>(على هذا الجهاز فقط)</small></summary>
      {filesBody}
    </details>
  );
  // CE3 — the program's margin (only where a visual run exists) and its keys (only where running is allowed)
  const canTrace = !!runner?.trace;
  const toggleLine = useCallback((line: number) => setBreakpoints(b => { const n = new Set(b); if (n.has(line)) n.delete(line); else n.add(line); return n; }), []);
  const current = showing && !stale ? shownLine : null;
  const lineMarks = useMemo<LineMarks | undefined>(() => (canTrace ? { breakpoints, current, onToggle: toggleLine } : undefined), [canTrace, breakpoints, current, toggleLine]);
  const ready = availability === "up" && state.kind !== "running" && !!source.trim();
  // CE2 — the compiler's messages about this program, placed; marked in it only while it is the program that was run
  const notCompiled = state.kind === "done" && state.result.status === "compile-error" ? state.result.stderr
    : traced?.result.status === "compile-error" ? traced.result.stderr : "";
  const messages = useMemo(() => compilerMessagesOf(notCompiled), [notCompiled]);
  const sameProgram = ranSource === source;
  const errors = useMemo<EditorPlace[]>(() => (sameProgram ? messages.map(m => ({ line: m.line, column: m.column })) : []), [sameProgram, messages]);
  const goTo = (m: EditorPlace) => { setEditorOpen(true); setReveal(r => ({ line: m.line, column: m.column, id: (r?.id ?? 0) + 1 })); };
  const messageList = messages.length > 0 && (
    <div className="stt-cs-diags" data-testid="csharp-diagnostics">
      <p className="stt-hint">{sameProgram ? "اضغط رسالة لتنتقل إلى مكانها في الكود:" : "عدّلتَ البرنامج بعد التشغيل، فقد تكون الأماكن تحرّكت. اضغط رسالة لتنتقل إلى مكانها:"}</p>
      <ol className="stt-cs-diag-list">
        {messages.map((m, i) => (
          <li key={i}>
            <button type="button" className="stt-cs-diag" onClick={() => goTo(m)}>
              <span className="stt-cs-diag-at">السطر {m.line}، العمود {m.column}</span> <bdi dir="ltr" className="stt-cs-diag-msg">{m.message}</bdi> <code dir="ltr">{m.code}</code>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
  const onRunKey = canRun ? (kind: "run" | "trace") => { if (!ready) return; if (kind === "run") void run(); else if (canTrace) void traceRun(); } : undefined;

  const result = state.kind === "done" ? state.result : null;
  // CE6d (§16): on this device the lab COUNTS how the program used its input — said plainly; elsewhere (the server's Runner) the old
  // guess from the text stays (a run-time error, no input written, a Console.Read in the code)
  // CE8d (§18): a visual run says it too, while the program and its input are the ones recorded
  const use = result?.input ?? (traced && !stale ? traced.result.input : undefined);
  const inputNote = !use || use.chars ? null
    : use.missed > 0 ? { warn: true, text: "طلب البرنامج سطر مدخلات لم يُكتب: قرأ " + use.read + " من " + use.lines + "، ثم طلب سطرًا آخر." }
      : use.lines > use.read ? { warn: false, text: "قرأ البرنامج " + use.read + " من " + use.lines + " أسطر المدخلات؛ الباقي لم يُستعمل." }
        : use.lines > 0 ? { warn: false, text: "قرأ البرنامج أسطر المدخلات كلها (" + use.lines + ")." } : null;
  const needsInput = !use && !!result && result.status === "runtime-error" && !stdin.trim() && READS_INPUT.test(source);
  const onDevice = runner?.where === "device";
  const tracedText = traced ? (traced.result.trace || traced.result.status !== "success" ? TRACED[traced.result.status] : "تعذّر عرض الخطوات. جرّب «تشغيل» العادي.") : "";
  const status = availability === "checking" ? "جارٍ التحقق من المشغّل…" : state.kind === "running" ? (onDevice ? "جارٍ التشغيل على جهازك… (أول تشغيل يحمّل المترجم مرة واحدة)" : "جارٍ التشغيل…") : state.kind === "error" ? state.message
    : state.kind === "stopped" ? (state.what === "trace" ? "أوقفتَ التشغيل المرئي قبل أن يكتمل." : "أوقفتَ التشغيل قبل أن ينتهي البرنامج.") : traced ? tracedText : result ? VERDICT[result.status] : "";
  const errLabel = result?.status === "compile-error" ? "رسالة المترجم" : "رسالة الخطأ";

  // CE9 — the studio's editor presentation, its panels and its divider
  const studioEditorPrefs = useMemo<EditorPreferences>(() => ({ ...DEFAULT_EDITOR_PREFERENCES, fontSize: prefs.fontSize, fontFamily: fontStack(prefs.font) }), [prefs.fontSize, prefs.font]);
  const railTabs: StudioPanel[] = ["output", ...(canTrace ? ["visual" as const] : []), ...(draftKey ? ["files" as const] : [])];
  const panel: StudioPanel = railTabs.includes(prefs.panel) ? prefs.panel : "output";
  const splitBox = useRef<HTMLDivElement>(null);
  /** The program's share of the width from a pointer's place (the program is on the right in RTL, on the left in LTR). */
  const splitAt = (clientX: number) => {
    const box = splitBox.current?.getBoundingClientRect();
    if (!box || box.width <= 0) return;
    const rtl = getComputedStyle(splitBox.current!).direction === "rtl";
    setPrefs({ split: clampSplit(((rtl ? box.right - clientX : clientX - box.left) / box.width) * 100) });
  };
  const dragSplit = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const handle = e.currentTarget;
    try { handle.setPointerCapture(e.pointerId); } catch { /* not supported: the moves still reach the handle */ }
    const move = (m: PointerEvent) => splitAt(m.clientX);
    const end = () => { handle.removeEventListener("pointermove", move); handle.removeEventListener("pointerup", end); handle.removeEventListener("pointercancel", end); };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  };
  const splitKeys = (e: ReactKeyboardEvent<HTMLDivElement>) => {   // arrows move the divider the way they point; Home / End: the limits
    const rtl = splitBox.current ? getComputedStyle(splitBox.current).direction === "rtl" : true;
    const step = e.key === "ArrowLeft" ? (rtl ? 5 : -5) : e.key === "ArrowRight" ? (rtl ? -5 : 5) : 0;
    const next = step ? prefs.split + step : e.key === "Home" ? STUDIO_SPLIT_MIN : e.key === "End" ? STUDIO_SPLIT_MAX : null;
    if (next === null) return;
    e.preventDefault();
    setPrefs({ split: clampSplit(next) });
  };

  // ——— the pieces both layouts place (CE9: the stacked layout below is exactly as before) ———
  const exampleNote = example && (
    <p className="stt-hint" role="note" data-testid="csharp-book-example">
      {example.source === source ? "مثال من الكتاب: نسخة تعمل عليها، والكتاب لا يتغيّر." : "مثال من الكتاب، عدّلتَه: الكتاب لا يتغيّر."}
    </p>
  );
  const editor = (
    <CodingEditor value={source} onChange={v => { changeSource(v); setCopied(""); }} language="csharp" label="كود C#" maxBytes={SOURCE_MAX_BYTES} minRows={full ? 24 : 10}
      onRun={onRunKey} lineMarks={lineMarks} errors={canRun ? errors : undefined} reveal={reveal ?? undefined}
      {...(studio ? { layout: "fill" as const, preferences: studioEditorPrefs } : {})} />
  );
  const offlineLink = typeof location !== "undefined" && location.pathname !== "/lab.html" && (   // V14 (plan §24): the same lab on a page of its own
    <p className="stt-hint"><a href="/lab.html" target="_blank" rel="noopener" data-testid="csharp-offline-lab">مختبر C# في صفحة مستقلة (يعمل بلا إنترنت بعد تنزيله)</a></p>
  );
  const inputField = (
    <label className="stt-cs-field" hidden={!studio && showing && !editorOpen}>
      <span>المدخلات <small>(كل قيمة في سطر، بترتيب قراءتها بـ <bdi dir="ltr">Console.ReadLine</bdi>)</small></span>
      <textarea className="stt-cs-input" dir="ltr" lang="en" spellCheck={false} autoCapitalize="off" autoCorrect="off" rows={3} value={stdin} onChange={e => setStdin(e.target.value)} />
    </label>
  );
  const tableSetupButton = runner?.trace && runner.columns && (
    <button type="button" className="stt-btn" onClick={() => setSetupOpen(o => !o)} aria-expanded={setupOpen} disabled={availability !== "up" || !source.trim()}
      title="اختر أعمدة «جدول التتبّع» قبل التشغيل المرئي" data-testid="csharp-table-setup-toggle">أعمدة الجدول…</button>
  );
  const columnsPanels = (
    <>
      {example && (keeper || teacherColumns) && (
        <div className="stt-row stt-cs-actions" data-testid="csharp-example-columns">
          {keeper && <button type="button" className="stt-btn" aria-expanded={keepOpen} onClick={() => setKeepOpen(o => !o)}>أعمدة الجدول لطلاب صفّي…</button>}
          {teacherColumns && <button type="button" className="stt-btn" onClick={() => { for (const s of teacherColumns) tableSpecs.onSpec(source.split("\n"), s.method, s); }}
            title="يعيد أعمدة جدول التتبّع كما اختارها معلّمك لهذا المثال">استعد ما اختاره المعلّم</button>}
        </div>
      )}
      {keepOpen && keeper && example && (
        <Suspense fallback={<p className="stt-hint" role="status">جارٍ التجهيز…</p>}>
          <KeepColumnsPanel keeper={keeper} example={exampleKey(example)} specs={Object.values(tableSpecs.specs)} onClose={() => setKeepOpen(false)} />
        </Suspense>
      )}
      {setupOpen && runner?.columns && (
        <Suspense fallback={<p className="stt-hint" role="status">جارٍ التجهيز…</p>}>
          <TraceColumnsSetup source={source} columns={runner.columns} tableSpecs={tableSpecs} onClose={() => setSetupOpen(false)} />
        </Suspense>
      )}
    </>
  );
  const statusClass = "stt-cs-status" + (result ? " is-" + result.status : traced ? " is-" + traced.result.status : state.kind === "error" ? " is-error" : state.kind === "stopped" ? " is-stopped" : "");
  const download = state.kind === "running" && onDevice && fetched && (fetched.active > 0 || fetched.bytes > fetchedAtStart) && (   // CE6: not a live region
    <p className="stt-cs-download" data-testid="csharp-download">
      <progress aria-label="تحميل المترجم" />
      <span>حُمّل {mb(fetched.bytes - fetchedAtStart)} ميغابايت (نحو 10 ميغابايت في أول تشغيل، ثم يبقى محفوظًا في المتصفح)</span>
    </p>
  );
  const timing = (state.kind === "done" || state.kind === "traced") && state.ms !== undefined && (
    <p className="stt-hint" data-testid="csharp-timing">
      استغرق {took(state.ms)} من الضغط إلى النتيجة{onDevice ? " (مع الترجمة على جهازك)" : " (مع الترجمة والانتقال إلى المشغّل)"}
      {state.kind === "done" && state.result.compileMs !== undefined ? "، منها الترجمة " + took(state.result.compileMs) : ""}
      {state.kind === "traced" && state.result.compileMs !== undefined ? "، منها الترجمة " + took(state.result.compileMs) : ""}
      {state.kind === "done" && state.result.status !== "compile-error" && state.result.durationMs !== undefined ? "، وعمل البرنامج نفسه " + took(state.result.durationMs) : ""}
      {state.kind === "traced" && state.result.status !== "compile-error" && state.result.runMs !== undefined ? "، والتشغيل مع تسجيل الخطوات " + took(state.result.runMs) : ""}.
    </p>
  );
  const inputNotes = (
    <>
      {inputNote && <p className={inputNote.warn ? "stt-cs-hint" : "stt-hint"} data-testid="csharp-input-use">{inputNote.text}</p>}
      {needsInput && <p className="stt-cs-hint">البرنامج يقرأ مدخلات (<bdi dir="ltr">Console.ReadLine</bdi>) ولم تكتب شيئًا في مربع المدخلات.</p>}
    </>
  );
  const tracedBlock = traced && (
    <div className="stt-cs-result">
      {traced.result.clipped && <p className="stt-hint" role="note" data-testid="csharp-trace-clipped">بعض القيم أو المباني أكبر من أن تُرسم كاملة، فعُرض أولها.</p>}
      {traced.result.trace && (
        <Suspense fallback={<p className="stt-hint" role="status">جارٍ تجهيز العرض…</p>}>
          <LabTraceView trace={traced.result.trace} epoch={traced.epoch} dock={dock} stale={stale} onRerun={traceRun} stderr={traced.result.stderr}
            breakpoints={breakpoints} onBreakpoints={setBreakpoints} onLine={setShownLine} tableSpecs={tableSpecs} compact={studio}
            retrace={(options, signal) => runner!.trace!(traced.source, traced.stdin, signal, { ...options, watch: watchOf(tableSpecs.specs) })} />
        </Suspense>
      )}
      {traced.result.stderr && (traced.result.status === "compile-error" || traced.result.status === "runtime-error" || traced.result.status === "trace-unsupported") && <>
        <p className="stt-cs-label">{traced.result.status === "compile-error" ? "رسالة المترجم" : "رسالة الخطأ"}</p>
        {traced.result.status === "compile-error" && messageList}
        <pre className="stt-cs-out is-error" dir="ltr" tabIndex={0} role="region" aria-label="رسالة الخطأ" data-testid="csharp-errors">{traced.result.stderr}</pre>
      </>}
    </div>
  );
  const resultBlock = result && (
    <div className="stt-cs-result">
      <p className="stt-cs-label">الناتج (Output)</p>
      {result.stdout
        ? <pre className="stt-cs-out" dir="ltr" tabIndex={0} role="region" aria-label="الناتج" data-testid="csharp-output">{result.stdout}</pre>
        : <p className="stt-hint">لم يطبع البرنامج شيئًا.</p>}
      {result.stderr && <>
        <p className="stt-cs-label">{errLabel}</p>
        {result.status === "compile-error" && messageList}
        <pre className="stt-cs-out is-error" dir="ltr" tabIndex={0} role="region" aria-label={errLabel} data-testid="csharp-errors">{result.stderr}</pre>
      </>}
    </div>
  );

  // CE9 (docs/enterprise-csharp-editor-review-ce.md §19; owner request 2026-12-09) — the STUDIO layout, where there is room and running
  // is allowed (the offline lab page; the book's editor in full screen): one tool bar (run / stop, «برامجي», save, copy, the font and
  // its size «− N +», light / dark), the program at the right with its file tab, a divider that moves, and at the left a panel chosen
  // on a side rail — «الناتج» (the run's output, the input) or «تشغيل مرئي» (the player). The same state, buttons and runs as the
  // stacked layout below: only their places change. The program stays in sight while the player walks it (its line lit).
  if (studio) {
    const pressable = availability === "up" && state.kind !== "running" && !!source.trim();
    const choose = (p: StudioPanel) => setPrefs({ panel: p });
    const bump = (d: number) => setPrefs({ fontSize: Math.min(STUDIO_FONT_SIZE_MAX, Math.max(STUDIO_FONT_SIZE_MIN, prefs.fontSize + d)) });
    const tab = (id: StudioPanel, label: string) => (
      <button type="button" role="tab" id={programId + "-tab-" + id} aria-selected={panel === id} aria-controls={programId + "-pane-" + id} tabIndex={panel === id ? 0 : -1}
        className={"stt-cs-rail-tab" + (panel === id ? " is-active" : "")} onClick={() => choose(id)} data-testid={"csharp-rail-" + id}>
        <span className="stt-cs-rail-icon" aria-hidden="true">{RAIL_ICONS[id]}</span>{label}
      </button>
    );
    const railKeys = (e: ReactKeyboardEvent<HTMLDivElement>) => {   // the rail's tabs: arrows move between them (vertical tab list)
      const ids = railTabs;
      const at = ids.indexOf(panel);
      const next = e.key === "ArrowDown" ? ids[(at + 1) % ids.length] : e.key === "ArrowUp" ? ids[(at - 1 + ids.length) % ids.length] : null;
      if (!next) return;
      e.preventDefault(); choose(next);
      (e.currentTarget.querySelector("#" + CSS.escape(programId + "-tab-" + next)) as HTMLElement | null)?.focus();
    };
    const pane = (id: StudioPanel, body: ReactNode) => (
      <div role="tabpanel" id={programId + "-pane-" + id} aria-labelledby={programId + "-tab-" + id} className={"stt-cs-pane-body is-" + id} hidden={panel !== id} data-testid={"csharp-pane-" + id}>{body}</div>
    );
    return (
      <div className={"stt-cs is-studio" + (showing && !stale ? " is-tracing" : "")} data-testid="csharp-editor-tool" data-layout="studio" data-ide-theme={prefs.theme}>
        <div className="stt-cs-bar" role="toolbar" aria-label="أدوات المحرر">
          <div className="stt-cs-bar-group">
            {state.kind === "running"
              ? <button type="button" className="stt-btn is-stop stt-cs-run" onClick={stop} data-testid="csharp-stop" title="يوقف البرنامج الآن، مثل حلقة لا تنتهي">■ إيقاف</button>
              : <button type="button" className="stt-btn is-primary stt-cs-run" onClick={() => { void run(); }} disabled={!pressable} title="Ctrl+Enter"><span aria-hidden="true">▶</span> تشغيل</button>}
            {canTrace && state.kind !== "running" && (   // the visual run from the tool bar too (its panel opens); the panel keeps its own button
              <button type="button" className="stt-btn" onClick={() => { void traceRun(); }} disabled={!pressable}
                title="يشغّل البرنامج خطوة خطوة ويرسم المباني والمتغيّرات (Ctrl+Shift+Enter)" data-testid="csharp-bar-trace"><span aria-hidden="true">⎇</span> تشغيل مرئي</button>
            )}
            {draftKey && <button type="button" className="stt-btn" aria-pressed={panel === "files"} onClick={() => choose(panel === "files" ? "output" : "files")} data-testid="csharp-my-programs">برامجي</button>}
            {draftKey && <button type="button" className="stt-btn" onClick={() => { downloadCs(source, csFileName()); setFilesNote("حُفظ البرنامج ملفًا باسم Program.cs (في مجلد التنزيلات عادةً)."); }} disabled={!source.trim()} title="يحفظ البرنامج ملفًا باسم Program.cs على هذا الجهاز">حفظ ملف ‎.cs</button>}
            <button type="button" className="stt-btn" onClick={copy} disabled={!source.trim()}>نسخ الكود</button>
            <button type="button" className="stt-btn" onClick={() => { changeSource(STARTER); }} disabled={source === STARTER}>إعادة القالب</button>
          </div>
          <div className="stt-cs-bar-group">
            <label className="stt-cs-bar-field">
              <span>الخط</span>
              <select value={prefs.font} onChange={e => setPrefs({ font: e.target.value })} data-testid="csharp-font">
                {STUDIO_FONTS.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
              </select>
            </label>
            <div className="stt-cs-size" role="group" aria-label="حجم الخط">
              <button type="button" className="stt-btn stt-cs-size-btn" onClick={() => bump(-1)} disabled={prefs.fontSize <= STUDIO_FONT_SIZE_MIN} aria-label="تصغير الخط">−</button>
              <select value={prefs.fontSize} onChange={e => setPrefs({ fontSize: Number(e.target.value) })} aria-label="حجم الخط" data-testid="csharp-font-size">
                {STUDIO_SIZES.map(n => <option key={n} value={n}>{n}</option>)}
              </select>
              <button type="button" className="stt-btn stt-cs-size-btn" onClick={() => bump(1)} disabled={prefs.fontSize >= STUDIO_FONT_SIZE_MAX} aria-label="تكبير الخط">+</button>
            </div>
            <button type="button" className="stt-btn" aria-pressed={prefs.theme === "dark"} onClick={() => setPrefs({ theme: prefs.theme === "dark" ? "light" : "dark" })} data-testid="csharp-theme">
              {prefs.theme === "dark" ? "☾ داكن" : "☀ فاتح"}
            </button>
          </div>
          <span className="stt-cs-bar-note" role="status" data-testid="csharp-copy-status">{copied === "ok" ? "نُسخ الكود." : copied === "failed" ? "تعذّر النسخ تلقائيًا؛ حدّد الكود وانسخه بـ Ctrl+C." : ""}</span>
        </div>
        {exampleNote}
        <div ref={splitBox} className="stt-cs-split" style={{ "--stt-cs-split": prefs.split + "%" } as CSSProperties}>
          <section className="stt-cs-code" aria-label="البرنامج">
            <div className="stt-cs-tabs"><span className="stt-cs-file-tab" dir="ltr">Program.cs</span></div>
            <div id={programId} className="stt-cs-program" data-testid="csharp-editor-program">{editor}</div>
          </section>
          <div className="stt-cs-splitter" role="separator" aria-orientation="vertical" aria-label="الحدّ بين البرنامج واللوحة" tabIndex={0}
            aria-valuemin={STUDIO_SPLIT_MIN} aria-valuemax={STUDIO_SPLIT_MAX} aria-valuenow={prefs.split} onPointerDown={dragSplit} onKeyDown={splitKeys} data-testid="csharp-splitter" />
          <section className="stt-cs-pane" aria-label="اللوحة">
            {pane("output", <>
              <div className="stt-cs-pane-head">
                <span className="stt-cs-pane-title">الناتج</span>
                <button type="button" className="stt-btn" onClick={() => { ctrl.current?.abort(); dispatch({ type: "clear" }); }} disabled={state.kind === "idle"}>مسح الناتج</button>
              </div>
              {availability === "down" && (
                <div className="stt-row stt-cs-actions">
                  <p className="stt-hint" role="note" data-testid="csharp-runner-down">تشغيل الكود متوقف حاليًا؛ يمكنك الكتابة في المحرر فقط.</p>
                  <button type="button" className="stt-btn" onClick={check}>التحقق مرة أخرى</button>
                </div>
              )}
              {state.kind === "idle" && availability !== "down" && <p className="stt-hint">اضغط «تشغيل» (أو Ctrl+Enter) ليظهر هنا ما يطبعه البرنامج.</p>}
              {result && <p className="stt-cs-term-file">تشغيل الملف: <bdi dir="ltr">Program.cs</bdi></p>}
              {download}{timing}{inputNotes}
              {traced && <p className="stt-hint">سُجّل التشغيل خطوة خطوة: شاهده في «تشغيل مرئي».</p>}
              {resultBlock}
              {inputField}
              {onDevice && offlineLink}
            </>)}
            {canTrace && pane("visual", <>
              <div className={"stt-cs-strip" + (showing ? " is-sticky" : "")} data-testid="csharp-run-strip">
                <div className="stt-row stt-cs-actions">
                  <button type="button" className={"stt-btn" + (showing ? "" : " is-primary")} onClick={() => { void traceRun(); }} disabled={!pressable}
                    title="يشغّل البرنامج خطوة خطوة ويرسم المباني والمتغيّرات (Ctrl+Shift+Enter)">{showing ? "↻ تشغيل مرئي من جديد" : "▶ تشغيل مرئي"}</button>
                  {!showing && tableSetupButton}   {/* CE9b: after the run, the table's columns are in the player's «خيارات…» */}
                </div>
                {showing && <div ref={setDock} className="stt-cs-dock" />}
              </div>
              {!traced && state.kind !== "running" && <p className="stt-hint">يشغّل البرنامج مرة واحدة، ثم تتنقّل في التشغيل سطرًا سطرًا، إلى الأمام وإلى الوراء، وترى المتغيّرات والمصفوفات والكائنات في الذاكرة.</p>}
              {columnsPanels}
              {tracedBlock}
            </>)}
            {draftKey && pane("files", <div className="stt-cs-files is-open" data-testid="csharp-files">
              <p className="stt-cs-label">برامجي <small>(على هذا الجهاز فقط)</small></p>
              {filesBody}
            </div>)}
          </section>
          <nav className="stt-cs-rail" aria-label="اللوحات">
            <div role="tablist" aria-orientation="vertical" aria-label="اللوحات" onKeyDown={railKeys}>
              {tab("output", "الناتج")}
              {canTrace && tab("visual", "تشغيل مرئي")}
              {draftKey && tab("files", "برامجي")}
            </div>
          </nav>
        </div>
        <p className={statusClass + " stt-cs-statusbar"} role="status">{status || (availability === "up" ? (onDevice ? "جاهز — يعمل على جهازك." : "جاهز.") : "")}</p>
      </div>
    );
  }

  return (
    <div className="stt-cs" data-testid="csharp-editor-tool">
      {exampleNote}
      <p className="stt-hint" data-testid="csharp-editor-hint">{draftKey   // CE5: in a book the draft IS kept — on this device only — and the hint says so
        ? "مسودة برمجية للتجربة: تُحفظ على هذا الجهاز فقط، ولا تُرسل ولا تُصحّح، وليست إجابتك."
        : "مسودة برمجية للتجربة: لا تُحفظ ولا تُصحّح، وليست إجابتك. انسخ ما تحتاجه إلى مكان الإجابة."}</p>
      {showing && (
        <button type="button" className="stt-cs-fold" aria-expanded={editorOpen} aria-controls={programId} onClick={() => setEditorOpen(o => !o)} data-testid="csharp-editor-fold">
          <span className="stt-cs-fold-icon" aria-hidden="true">{editorOpen ? "▾" : "◂"}</span>
          {editorOpen ? "إخفاء البرنامج" : "البرنامج (" + lineCount + " سطرًا) — اضغط لعرضه وتعديله"}
        </button>
      )}
      <div id={programId} className="stt-cs-program" hidden={showing && !editorOpen} data-testid="csharp-editor-program">
        {editor}
      </div>
      <div className="stt-row stt-cs-actions">
        <button type="button" className="stt-btn" onClick={copy} disabled={!source.trim()}>نسخ الكود</button>
        <span className="stt-hint" role="status" data-testid="csharp-copy-status">{copied === "ok" ? "نُسخ الكود. الصقه في مكان الإجابة (Ctrl+V)." : copied === "failed" ? "تعذّر النسخ تلقائيًا؛ حدّد الكود وانسخه بـ Ctrl+C." : ""}</span>
      </div>
      {files}
      {canRun && availability === "down" ? (
        <div className="stt-row stt-cs-actions">
          <p className="stt-hint" role="note" data-testid="csharp-runner-down">تشغيل الكود متوقف حاليًا؛ يمكنك الكتابة في المحرر فقط.</p>
          <button type="button" className="stt-btn" onClick={check}>التحقق مرة أخرى</button>
        </div>
      ) : canRun ? (
        <>
          {onDevice && <p className="stt-hint" data-testid="csharp-on-device">يعمل على جهازك: بلا مشغّل وبلا تكلفة. أول تشغيل يحمّل المترجم مرة واحدة (نحو 10 ميغابايت)، ثم يبقى محفوظًا في المتصفح.</p>}
          {onDevice && offlineLink}
          {inputField}
          <div className={"stt-cs-strip" + (showing ? " is-sticky" : "")} data-testid="csharp-run-strip">
          <div className="stt-row stt-cs-actions">
            <button type="button" className="stt-btn is-primary" onClick={run} disabled={availability !== "up" || state.kind === "running" || !source.trim()}>تشغيل</button>
            {runner?.trace && (
              <button type="button" className="stt-btn" onClick={traceRun} disabled={availability !== "up" || state.kind === "running" || !source.trim()}
                title="يشغّل البرنامج خطوة خطوة ويرسم المباني والمتغيّرات">تشغيل مرئي</button>
            )}
            {tableSetupButton}
            {state.kind === "running" && (
              <button type="button" className="stt-btn is-stop" onClick={stop} data-testid="csharp-stop" title="يوقف البرنامج الآن، مثل حلقة لا تنتهي">إيقاف</button>
            )}
            <button type="button" className="stt-btn" onClick={() => { ctrl.current?.abort(); dispatch({ type: "clear" }); }} disabled={state.kind === "idle"}>مسح الناتج</button>
            <button type="button" className="stt-btn" onClick={() => { changeSource(STARTER); }} disabled={source === STARTER}>إعادة القالب</button>
          </div>
          {showing && <div ref={setDock} className="stt-cs-dock" />}
          </div>
          {columnsPanels}
          <p className={statusClass} role="status">{status}</p>
          {download}
          {timing}
          {inputNotes}
          {tracedBlock}
          {resultBlock}
        </>
      ) : (
        <p className="stt-hint" role="note">محرر لكتابة الكود فقط، بلا تشغيل: اكتب الكود هنا ثم انسخه إلى مكان الإجابة.</p>
      )}
    </div>
  );
}
