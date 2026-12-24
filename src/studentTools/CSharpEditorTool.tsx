import { lazy, Suspense, useCallback, useEffect, useId, useLayoutEffect, useMemo, useReducer, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import CodingEditor, { type EditorPlace, type LineMarks } from "../coding/CodingEditor";
import { compilerMessagesOf } from "../coding/compilerMessages";
import { utf8ByteLength } from "../codingQuestion";
import { clearDraft, csFileName, deleteExample, downloadCs, downloadFile, readCsFile, readDraft, readExamples, saveExample, writeDraft, writeExamples, EXAMPLE_NAME_MAX, EXAMPLES_MAX, type CSharpExample, type CSharpProgram } from "./csharpDrafts";
import type { CodeExecutionResult } from "../codingContract";
import { CSharpToolRunError, type CSharpToolRunner, type LabDownload, type ToolRunResult } from "./csharpToolRun";
import { consoleInput, consoleLines, echoSegments, outputChanged, CONSOLE_LINE_MAX, CONSOLE_LINES_MAX } from "./csharpConsole";
import type { Completer } from "../coding/editor/completion";
import { studioEngineLoader } from "./studioEngineLoader";
import type { LabTraceResult } from "./labTrace";
import { RUN_IDLE, runReducer, type RunWhat } from "./csharpRunState";
import { followLines } from "./breakpointLines";
import { useTraceSpecs } from "./useTraceSpecs";
import { watchOf, type BookTraceColumns } from "./traceTableSpec";
import { exampleKey, type BookExample, type BookProgram } from "./csharpEditorHandoff";
import type { ColumnsKeeper } from "./bookTraceColumnsClient";
import { keptOnDevice } from "./useTraceSpecs";
import { holdPendingDraft } from "./pendingDrafts";
import { DEVICE_TRACE_STORE } from "./bookCodeDraftNames";
import { DEFAULT_EDITOR_PREFERENCES, type EditorPreferences } from "../coding/workspace/editorPreferences";
import { ONE_PROGRAM, TraceLinesContext, type TraceLines } from "../learning/activities/traceLines";
import { readZip, writeZip } from "./csharpZip";
import { menuLeft } from "./menuPlace";
import { checkDelay, errorCount } from "./csharpLiveCheck";
import { fileTemplate, newKindName, FILE_KINDS, type FileKind } from "./csharpProject";
import { asFileName, checkFileName, joinProject, traceLinesOf, FILE_NAME_MAX, newFileName, originOf, programLineOf, relabelPlaces, MAIN_FILE, PROJECT_FILES_MAX, type CsFile } from "./csharpProject";
import { formatCSharp } from "./csharpFormat";
import { hitParts, quickOpen, searchProject, SEARCH_QUERY_MAX, type SearchHit } from "./csharpSearch";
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
/** CE11 — a size said in kilobytes, one decimal (Arabic comma not used: the digits stay as typed). */
const kb = (bytes: number) => (Math.round(bytes / 102.4) / 10).toString();
const NO_LINES: ReadonlySet<number> = new Set();
/** CE10 — the files' ids (a file's editor and breakpoints follow its id, not its place or name). */
let fileIds = 0;
/** CE9 — the studio rail's icons (drawn here: no icon font, no image request). */
const RAIL_ICONS: Record<StudioPanel, ReactNode> = {
  output: <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 9l3 3-3 3M12.5 15H17" /></svg>,
  visual: <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="6" cy="6" r="2.5" /><circle cx="18" cy="12" r="2.5" /><circle cx="6" cy="18" r="2.5" /><path d="M8.3 7.2l7.4 3.6M8.3 16.8l7.4-3.6" /></svg>,
  files: <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></svg>,
  search: <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="10.5" cy="10.5" r="6" /><path d="M15 15l5.5 5.5" /></svg>,   // CE12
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

/** CE10 — a file of the program, with a stable id (its editor, its breakpoints). */
type ProjectFile = CsFile & { id: number };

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
  /** B7 (docs/enterprise-student-code-editor-drafts-b7.md) — a STUDENT's own draft (the book's dock): a change not yet written (the
   *  pause below) is held in pendingDrafts.ts, written at once before the sign-out asks, dropped by its clean-up — never written after
   *  it, not even when the editor closes. Without it (the teacher's book, the offline lab page) the draft keeps its CE5 behaviour. */
  keepOnClose?: boolean;
  /** B7 — where the trace table's columns are kept (useTraceSpecs.ts): the device-wide name by default (the teacher's book, the offline
   *  lab page); a student's own name from the book's dock; "" (an exam, no readable student) → kept nowhere, nothing read. */
  traceStore?: string;
};

export default function CSharpEditorTool({ runner, full = false, draftKey, incoming, keeper, bookColumns, keepOnClose = false, traceStore = DEVICE_TRACE_STORE }: Props) {
  // CE5 — the draft kept on this device (a book only), read once when the editor opens
  const [restored] = useState(() => (draftKey ? readDraft(draftKey) : null));
  // CE10 (§20): the program is its FILES (one, unless the studio added more); `source` is them joined — what every run is given
  const asProject = (p: { source: string; files?: CsFile[] }): ProjectFile[] => (p.files && p.files.length > 1 ? p.files : [{ name: MAIN_FILE, source: p.source }])
    .map(f => ({ ...f, id: ++fileIds }));
  const [files, setFiles] = useState<ProjectFile[]>(() => asProject(restored ?? { source: STARTER }));
  const [activeRaw, setActive] = useState(0);
  const active = Math.min(activeRaw, files.length - 1);
  const joined = useMemo(() => joinProject(files), [files]);
  const source = joined.source;
  const multi = files.length > 1;
  const plain = (): CsFile[] | undefined => (multi ? files.map(f => ({ name: f.name, source: f.source })) : undefined);
  const [stdin, setStdin] = useState(restored?.stdin ?? "");
  const [examples, setExamples] = useState<CSharpExample[]>(() => (draftKey ? readExamples(draftKey) : []));
  const [exampleName, setExampleName] = useState("");
  const [filesNote, setFilesNote] = useState(restored ? "استُعيدت مسودّتك من آخر مرة على هذا الجهاز." : "");
  const [undo, setUndo] = useState<(CSharpProgram & { what: string }) | null>(null);   // CE10: with its files
  const fileInput = useRef<HTMLInputElement>(null);
  const latest = useRef<CSharpProgram>({ source, stdin });
  const unwritten = useRef<(() => void) | null>(null);                    // B7: a student's own change not yet written
  useEffect(() => {                                                       // saved as it is typed (a short pause first)…
    const now: CSharpProgram = { source, stdin, ...(files.length > 1 ? { files: files.map(f => ({ name: f.name, source: f.source })) } : {}) };
    latest.current = now;
    if (!draftKey) return;
    let release = () => {};
    const write = () => { clearTimeout(t); release(); unwritten.current = null; writeDraft(draftKey, now, source === STARTER && !stdin && files.length === 1); };
    const t = setTimeout(write, 400);
    if (keepOnClose) {
      // B7 — a student's own draft (as B4's project drafts): written when the editor closes (below) or at once before the sign-out asks;
      // dropped by its clean-up
      unwritten.current = write;
      release = holdPendingDraft({ key: draftKey, write, drop: () => { clearTimeout(t); release(); unwritten.current = null; } });
    }
    return () => { clearTimeout(t); release(); };                          // a newer change replaces it (or the close writes it)
  }, [draftKey, keepOnClose, source, stdin, files]);
  useEffect(() => () => {                                                 // …and once more when the editor closes (nothing typed is lost)
    if (keepOnClose) { unwritten.current?.(); return; }                  // B7: only what is still pending — never after a drop
    if (draftKey) writeDraft(draftKey, latest.current, latest.current.source === STARTER && !latest.current.stdin && !latest.current.files);
  }, [draftKey, keepOnClose]);
  const [state, dispatch] = useReducer(runReducer, RUN_IDLE);
  const runs = useRef(0);
  const [editorOpen, setEditorOpen] = useState(true);
  // CE3: the breakpoints, shared by the program and the player. CE10: kept PER FILE (by file id, in the file's own lines); the player
  // sees them in the program's lines (the join's map), and what it changes comes back to the files
  const [fileBreaks, setFileBreaks] = useState<Readonly<Record<number, ReadonlySet<number>>>>({});
  const [shownLine, setShownLine] = useState<number | null>(null);                 // CE3: the line the player shows
  const tableSpecs = useTraceSpecs(useMemo(() => source.split("\n"), [source]), traceStore);   // V23: the trace table's columns, before and after (B7: where)
  const [setupOpen, setSetupOpen] = useState(false);
  const [keepOpen, setKeepOpen] = useState(false);   // V27b
  /** CE8b (§18): every change of a file goes here — each breakpoint follows its line of code (breakpointLines.ts). */
  const editFile = (index: number, next: string) => {
    const f = files[index];
    if (!f || f.source === next) return;
    setFileBreaks(b => (b[f.id]?.size ? { ...b, [f.id]: followLines(f.source, next, b[f.id]) } : b));
    setFiles(fs => fs.map((x, i) => (i === index ? { ...x, source: next } : x)));
  };
  /** The whole program replaced (a template, a file, an example, an undo): one file, or the files given. */
  const setProgram = (p: { source: string; files?: CsFile[] }) => {
    if (!multi && !(p.files && p.files.length > 1)) { editFile(0, p.source); return; }   // one file stays the same file (its breakpoints follow)
    setFiles(asProject(p)); setActive(0); setFileBreaks({});
  };
  const changeSource = (next: string) => setProgram({ source: next });
  const breakpoints = useMemo<ReadonlySet<number>>(() => {
    const out = new Set<number>();
    files.forEach((f, i) => fileBreaks[f.id]?.forEach(l => { const at = programLineOf(joined, i, l); if (at) out.add(at); }));
    return out;
  }, [files, fileBreaks, joined]);
  const setBreakpoints = useCallback((action: ReadonlySet<number> | ((b: ReadonlySet<number>) => ReadonlySet<number>)) => {
    const next = typeof action === "function" ? action(breakpoints) : action;
    const byFile: Record<number, Set<number>> = {};
    next.forEach(l => { const o = originOf(joined, l); if (o) (byFile[files[o.file].id] ??= new Set()).add(o.line); });
    setFileBreaks(byFile);
  }, [breakpoints, joined, files]);
  const [ranSource, setRanSource] = useState<string | null>(null);                 // CE2: the program the last run was given
  // L1 (docs/enterprise-csharp-lab-live-plan.md §2): the compile errors while writing — the last check's answer, for the program it checked
  const [live, setLive] = useState<{ source: string; errors: string } | null>(null);
  const [warm, setWarm] = useState(false);                                         // the lab has answered a run (its runtime is up)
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
    try { await navigator.clipboard.writeText(files[active].source); setCopied("ok"); }   // CE10: the open file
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
  const runFailed = (e: unknown, id: number) => {
    if (e instanceof CSharpToolRunError && DOWN_CODES.has(e.code)) { setAvailability("down"); dispatch({ type: "down", id }); return; }
    const message = e instanceof CSharpToolRunError
      ? e.message + (e.code === "RATE_LIMITED" && e.retryAfterSeconds ? " (بعد " + e.retryAfterSeconds + " ثانية تقريبًا)" : "")
      : "تعذّر تشغيل الكود الآن. حاول مرة أخرى.";
    dispatch({ type: "failed", id, message });
  };
  /** A plain run: the program with the input box's lines (or, `given`, the lines a console was given). */
  const runPlain = async (given: string) => {
    if (!runner) return;
    const { id, signal } = begin("run");
    try {
      const result = await runner.run(source, given, signal);
      dispatch({ type: "done", id, result, ms: Math.round(performance.now() - started.current) });
      setWarm(true);   // L1: the lab has answered — checking while writing never downloads the compiler by itself
    } catch (e) {
      if (!signal.aborted) runFailed(e, id);
    }
  };
  // L3 (docs/enterprise-csharp-lab-live-plan.md §4; owner decisions 2026-12-10) — the INTERACTIVE console, by replay: in the studio,
  // where this device runs the program, «تشغيل» runs it until it asks for a line not given; the line typed then runs it again from its
  // start with one line more (each replay is a new run of the machine: a stopped or replaced one never shows). While a replay goes,
  // the console before it stays in sight (`replaying`).
  const consoleOn = studio && !!runner?.interactive && prefs.console;
  const [replaying, setReplaying] = useState<ToolRunResult | null>(null);
  const [line, setLine] = useState("");
  const replay = async (box: string, typed: readonly string[], before: ToolRunResult | null) => {
    if (!runner?.interactive) return;
    const { id, signal } = begin("run");
    setReplaying(before);
    try {
      const answer = await runner.interactive(source, consoleInput(box, typed), signal);
      if (signal.aborted) return;
      const changed = !!before?.console?.waiting && outputChanged(before.stdout, answer.result.stdout);
      dispatch({ type: "done", id, result: { ...answer.result, console: { box, typed, waiting: answer.waiting, at: answer.at, changed } }, ms: Math.round(performance.now() - started.current) });
      setWarm(true);   // L1 + L3: a console run is the lab answering a run too (the studio's «تشغيل» goes through it by default)
    } catch (e) {
      if (!signal.aborted) runFailed(e, id);
    } finally {
      if (!signal.aborted) setReplaying(null);
    }
  };
  const run = () => (consoleOn ? replay(stdin, [], null) : runPlain(stdin));

  // CE10b (§20.1): how the visual run says its lines — in the files of the program it RECORDED (kept with the run: editing after it
  // does not move them)
  const [tracedLines, setTracedLines] = useState<TraceLines>(() => ONE_PROGRAM);
  const traceRun = async () => {
    if (!runner?.trace) return;
    const { id, signal } = begin("trace");
    const said = multi ? traceLinesOf(joined, files.map(f => ({ name: f.name, source: f.source }))) : ONE_PROGRAM;
    try {
      const traced = await runner.trace(source, stdin, signal, { watch: watchOf(tableSpecs.specs) });   // V24: the expression columns
      if (signal.aborted) return;
      dispatch({ type: "traced", id, result: traced, source, stdin, ms: Math.round(performance.now() - started.current) });
      setTracedLines(() => said);
      setWarm(true);   // L1
      if (traced.trace) setEditorOpen(false);   // the steps take the room; a run with no steps (a compile error) keeps the program open
    } catch (e) {
      if (signal.aborted) return;
      dispatch({ type: "failed", id, message: e instanceof CSharpToolRunError && e.message ? e.message : "تعذّر التسجيل الآن. حاول مرة أخرى." });
    }
  };
  /** «إيقاف»: give up the run going now — the lab stops the program at once. */
  const stop = () => { ctrl.current?.abort(); setReplaying(null); dispatch({ type: "stop" }); };
  const traced = state.kind === "traced" ? state : null;
  const showing = !!traced?.result.trace;
  const stale = !!traced && (traced.source !== source || traced.stdin !== stdin);
  const lineCount = source.split("\n").length;
  // CE5 — the program replaced (a file, an example, a cleared draft): undoable once
  const replaceProgram = (p: CSharpProgram, what: string, note: string) => {
    setUndo({ source, stdin, files: plain(), what });
    setProgram(p); setStdin(p.stdin); setCopied(""); setFilesNote(note);
  };
  // V27a — a book example handed here: a COPY of its program (the book does not change), once undoable; the editor knows which example
  // it shows while it is the one opened (V27c starts the trace table's columns from it)
  // CS-B1 — the program may come from a SIMULATOR of the book: it brings the input it was recorded with.
  // CS-B4 — and its `place` when it stands on a book's page (the server accepts such a block as a place of kept columns); a program
  // handed without a place keeps no columns: neither «أعمدة الجدول لطلاب صفّي…» nor the teacher's columns
  const [example, setExample] = useState<{ source: string; place: BookExample | null } | null>(null);
  const [seenSeq, setSeenSeq] = useState(0);
  if (incoming && incoming.seq !== seenSeq) {
    setSeenSeq(incoming.seq);
    replaceProgram({ source: incoming.source, stdin: incoming.stdin ?? "" }, "فتح مثال الكتاب", "فُتح مثال الكتاب في المحرر: نسخة تعمل عليها، والكتاب لا يتغيّر.");
    setExample({ source: incoming.source, place: incoming.example ?? null });
    setEditorOpen(true);
    // V27c — the columns the class's teacher kept with this example start the trace table, unless this device keeps the learner's own
    const teacher = incoming.example ? bookColumns?.[exampleKey(incoming.example)] : undefined;
    if (teacher && !keptOnDevice(incoming.source.split("\n"), traceStore)) tableSpecs.seed?.(teacher);
  }
  const teacherColumns = example?.place ? bookColumns?.[exampleKey(example.place)] : undefined;
  const openFile = async (file: File | undefined) => {
    if (!file) return;
    const opened = await readCsFile(file);
    if (opened.ok) replaceProgram({ source: opened.text, stdin }, "فتح الملف", "فُتح الملف " + file.name + ".");
    else setFilesNote(opened.reason === "type" ? "اختر ملف C# (‎.cs) أو ملفًا نصيًا (‎.txt)." : opened.reason === "size" ? "الملف أكبر مما يتسع له المحرر (16 كيلوبايت)." : "تعذّرت قراءة الملف نصًا.");
  };
  const keepExample = () => {
    if (!draftKey) return;
    const saved = saveExample(examples, exampleName, { source, stdin, files: plain() }, Date.now());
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
  // CE10 (§20) — the studio's files: add, rename, delete (undoable), save the open one, open several at once
  const [tabsNote, setTabsNote] = useState("");
  const [renaming, setRenaming] = useState<{ id: number; text: string } | null>(null);
  // CE11 (§21): «+» → a kind (class, interface, enum, record) → its name typed → the file, its type named as the file
  const [adding, setAdding] = useState<{ kind: FileKind; text: string } | null>(null);
  const [kindsOpen, setKindsOpen] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const [viewOpen, setViewOpen] = useState(false);                  // CE11c: the «عرض» menu
  const viewButton = useRef<HTMLButtonElement>(null);
  const addFile = (kind: FileKind = "class", typed?: string) => {
    setAdding(null); setKindsOpen(false);
    if (files.length >= PROJECT_FILES_MAX) { setTabsNote("البرنامج يتسع لـ " + PROJECT_FILES_MAX + " ملفات على الأكثر."); return; }
    const base = FILE_KINDS.find(k => k.kind === kind)!.base;
    const name = typed === undefined ? (kind === "class" ? newFileName(files) : newKindName(files, base)) : asFileName(typed);
    const check = name ? checkFileName(name, files.map(f => f.name)) : "form";
    if (!name || check !== "ok") { setTabsNote(check === "taken" ? "في البرنامج ملف بهذا الاسم." : "اسم الملف: حروف لاتينية وأرقام و _ ، لا يبدأ برقم، مثل Student.cs."); return; }
    const body = fileTemplate(kind, name);
    if (utf8ByteLength(source) + utf8ByteLength(body) + 64 > SOURCE_MAX_BYTES) { setTabsNote("لا مكان لملف آخر: البرنامج كله حتى 16 كيلوبايت."); return; }
    setFiles(fs => [...fs, { name, source: body, id: ++fileIds }]);
    setActive(files.length); setRenaming(null);
    setTabsNote("أُضيف الملف " + name + ".");
  };
  const startAdding = (kind: FileKind) => {
    setKindsOpen(false);
    const base = FILE_KINDS.find(k => k.kind === kind)!.base;
    setAdding({ kind, text: (kind === "class" ? newFileName(files) : newKindName(files, base)).slice(0, -3) });
  };
  /** CE11: a file moved in the tab order (the first stays first: it holds Main); its tab stays the open one when it was. */
  const moveFile = (from: number, to: number) => {
    if (from < 1 || to < 1 || from >= files.length || to >= files.length || from === to) return;
    const openId = files[active].id;
    const next = [...files];
    const [f] = next.splice(from, 1);
    next.splice(to, 0, f);
    setFiles(next); setActive(next.findIndex(x => x.id === openId));
    setTabsNote("نُقل " + f.name + " إلى المكان " + (to + 1) + ".");
  };
  const [tabMenu, setTabMenu] = useState<number | null>(null);   // CE11: the tab whose menu is open (by its index)
  const [dragged, setDragged] = useState<number | null>(null);
  const renameFile = (id: number, typed: string) => {
    setRenaming(null);
    const at = files.findIndex(f => f.id === id);
    if (at < 0 || typed.trim() === files[at].name) return;
    const name = asFileName(typed);
    const check = name ? checkFileName(name, files.filter(f => f.id !== id).map(f => f.name)) : "form";
    if (!name || check !== "ok") {
      setTabsNote(check === "taken" ? "في البرنامج ملف بهذا الاسم." : "اسم الملف: حروف لاتينية وأرقام و _ ، لا يبدأ برقم، مثل Student.cs.");
      return;
    }
    setFiles(fs => fs.map(f => (f.id === id ? { ...f, name } : f)));
    setTabsNote("صار اسم الملف " + name + ".");
  };
  const deleteFile = (index: number) => {
    if (index === 0 || !files[index]) return;   // the first file (the program's Main) stays
    const gone = files[index];
    setUndo({ source, stdin, files: plain(), what: "حذف " + gone.name });
    setFiles(fs => {
      const left = fs.filter(f => f.id !== gone.id);
      return left.length === 1 ? [{ ...left[0], name: MAIN_FILE }] : left;   // one file again: the program, as before
    });
    setFileBreaks(b => { const { [gone.id]: _, ...rest } = b; return rest; });
    setActive(a => (a >= index ? Math.max(0, a - 1) : a)); setRenaming(null);
    setTabsNote("حُذف الملف " + gone.name + ".");
  };
  const undoReplace = () => {
    if (!undo) return;
    setProgram(undo); setStdin(undo.stdin); setFilesNote("تراجعتَ عن " + undo.what + "."); setTabsNote(""); setUndo(null);
    if (undo.what === "فتح مثال الكتاب") setExample(null);
  };
  const resetTemplate = () => {
    if (multi) replaceProgram({ source: STARTER, stdin }, "إعادة القالب", "أُعيد القالب: ملف واحد، Program.cs.");
    else changeSource(STARTER);
  };
  /** «حفظ ملف ‎.cs»: the program (one file), or the OPEN file under its own name. */
  const saveOpenFile = () => {
    if (!multi) { downloadCs(source, csFileName()); setFilesNote("حُفظ البرنامج ملفًا باسم Program.cs (في مجلد التنزيلات عادةً)."); return; }
    const f = files[active];
    downloadCs(f.source, f.name); setFilesNote("حُفظ الملف " + f.name + " (في مجلد التنزيلات عادةً).");
  };
  /** Several .cs files chosen at once (the studio): one program of them — the file with `Main` first — once undoable. */
  const openFiles = async (list: File[]) => {
    if (list.length === 1 && studio && /\.zip$/i.test(list[0].name)) { await openZip(list[0]); return; }
    if (list.length <= 1) { await openFile(list[0]); return; }
    if (list.length > PROJECT_FILES_MAX) { setFilesNote("اختر " + PROJECT_FILES_MAX + " ملفات على الأكثر."); return; }
    const read: CsFile[] = [];
    for (const file of list) {
      const opened = await readCsFile(file);
      if (!opened.ok) { setFilesNote("تعذّر فتح " + file.name + (opened.reason === "type" ? ": ليس ملف C# (‎.cs)." : opened.reason === "size" ? ": أكبر مما يتسع له المحرر." : ": ليس نصًا.")); return; }
      read.push({ name: file.name.replace(/\.txt$/i, ""), source: opened.text });
    }
    openProject(read, "فتح الملفات", "فُتحت " + read.length + " ملفات في برنامج واحد.");
  };
  /** CE11 (§21): a project's .zip, read HERE — its .cs files become the program's files (once undoable). */
  const openZip = async (file: File) => {
    const zipped = await readZip(new Uint8Array(await file.arrayBuffer()), SOURCE_MAX_BYTES);
    if (!zipped.ok) { setFilesNote(zipped.reason === "size" ? "الملف المضغوط أكبر مما يتسع له المحرر." : zipped.reason === "entries" ? "في الملف المضغوط ملفات كثيرة جدًا." : zipped.reason === "method" ? "تعذّر فك ضغط الملف على هذا المتصفح." : "هذا ليس ملفًا مضغوطًا (‎.zip) صالحًا."); return; }
    if (!zipped.files.length) { setFilesNote("لا ملفات C# (‎.cs) في الملف المضغوط."); return; }
    if (zipped.files.length > PROJECT_FILES_MAX) { setFilesNote("في الملف المضغوط أكثر من " + PROJECT_FILES_MAX + " ملفات C#."); return; }
    const read: CsFile[] = [];
    for (const f of zipped.files) {
      const text = new TextDecoder().decode(f.bytes);
      if (text.includes("\u0000") || text.includes("\uFFFD")) { setFilesNote("تعذّر فتح " + f.name + ": ليس نصًا."); return; }
      read.push({ name: f.name, source: text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n") });
    }
    const left = zipped.skipped ? " (تُرك " + zipped.skipped + " ملفًا ليس C#)" : "";
    openProject(read, "فتح " + file.name, "فُتح المشروع " + file.name + ": " + read.length + (read.length === 1 ? " ملف" : " ملفات") + left + ".");
  };
  /** The files opened as the program: names made valid, the file with `Main` first, within the editor's limit; once undoable. */
  const openProject = (opened: CsFile[], what: string, note: string) => {
    const read: CsFile[] = [];
    for (const f of opened) {
      const name = asFileName(f.name);
      read.push({ name: name && checkFileName(name, read.map(r => r.name)) === "ok" ? name : newFileName(read), source: f.source });
    }
    if (read.length === 1) {
      if (utf8ByteLength(read[0].source) > SOURCE_MAX_BYTES) { setFilesNote("الملف أكبر مما يتسع له المحرر (16 كيلوبايت)."); return; }
      replaceProgram({ source: read[0].source, stdin }, what, note); return;
    }
    const main = Math.max(0, read.findIndex(f => /\bstatic\s+(?:async\s+)?\S+\s+Main\s*\(/.test(f.source)));
    const ordered = [read[main], ...read.filter((_, i) => i !== main)];
    if (utf8ByteLength(joinProject(ordered).source) > SOURCE_MAX_BYTES) { setFilesNote("الملفات معًا أكبر مما يتسع له المحرر (16 كيلوبايت)."); return; }
    replaceProgram({ source: joinProject(ordered).source, stdin, files: ordered }, what, note);
  };
  /** CE11 (§21): «حفظ المشروع ‎.zip» — every file in one .zip, made here. */
  const saveZip = () => {
    downloadFile(new Blob([writeZip(files.map(f => ({ name: f.name, text: f.source }))) as BlobPart], { type: "application/zip" }), "Project.zip");
    setFilesNote("حُفظ المشروع (" + files.length + (files.length === 1 ? " ملف" : " ملفات") + ") في Project.zip (في مجلد التنزيلات عادةً).");
  };
  const filesBody = draftKey && (
    <>
      <p className="stt-hint">يُحفظ البرنامج ومدخلاته على هذا الجهاز تلقائيًا أثناء الكتابة، ولا يُرسل إلى أي مكان. على جهاز مشترك امسح المسودّة قبل أن تغادر.</p>
      <div className="stt-row stt-cs-actions">
        <button type="button" className="stt-btn" onClick={saveOpenFile} disabled={!source.trim()}>حفظ ملف ‎.cs</button>
        {studio && <button type="button" className="stt-btn" onClick={saveZip} disabled={!source.trim()} data-testid="csharp-save-zip">حفظ المشروع ‎.zip</button>}
        <button type="button" className="stt-btn" onClick={() => fileInput.current?.click()} title={studio ? "ملف أو عدة ملفات ‎.cs، أو مشروع ‎.zip" : undefined}>{studio ? "فتح ملفات ‎.cs أو ‎.zip" : "فتح ملف ‎.cs"}</button>
        <input ref={fileInput} type="file" accept={studio ? ".cs,.txt,.zip,text/plain,application/zip" : ".cs,.txt,text/plain"} hidden data-testid="csharp-file-input" multiple={studio}
          onChange={e => { void openFiles(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
        <button type="button" className="stt-btn" onClick={() => { clearDraft(draftKey); replaceProgram({ source: STARTER, stdin: "" }, "مسح المسودّة", "مُسحت المسودّة من هذا الجهاز."); }}
          disabled={source === STARTER && !stdin}>مسح المسودّة</button>
        {undo && <button type="button" className="stt-btn" onClick={undoReplace}>تراجع عن {undo.what}</button>}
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
              <button type="button" className="stt-btn" onClick={() => replaceProgram({ source: e.source, stdin: e.stdin, files: e.files }, "فتح «" + e.name + "»", "فُتح «" + e.name + "».")}>افتح</button>
              <button type="button" className="stt-btn" onClick={() => dropExample(e.name)} aria-label={"احذف «" + e.name + "»"}>احذف</button>
            </li>
          ))}
        </ul>
      ) : <p className="stt-hint">لا برامج محفوظة بعد.</p>}
      <p className="stt-hint" role="status" data-testid="csharp-files-note">{filesNote}</p>
    </>
  );
  const filesPanel = draftKey && (
    <details className="stt-cs-files" data-testid="csharp-files">
      <summary>الملفات والمسودّة <small>(على هذا الجهاز فقط)</small></summary>
      {filesBody}
    </details>
  );
  // CE3 — the program's margin (only where a visual run exists) and its keys (only where running is allowed)
  const canTrace = !!runner?.trace;
  // CE10: the open file's margin — its own breakpoints, and the player's line when it is in this file
  const activeId = files[active].id;
  const toggleLine = useCallback((line: number) => setFileBreaks(b => {
    const n = new Set(b[activeId] ?? NO_LINES);
    if (n.has(line)) n.delete(line); else n.add(line);
    return { ...b, [activeId]: n };
  }), [activeId]);
  const shownAt = showing && !stale && shownLine ? originOf(joined, shownLine) : null;
  const current = shownAt && shownAt.file === active ? shownAt.line : null;
  const activeBreaks = fileBreaks[activeId] ?? NO_LINES;
  const lineMarks = useMemo<LineMarks | undefined>(() => (canTrace ? { breakpoints: activeBreaks, current, onToggle: toggleLine } : undefined), [canTrace, activeBreaks, current, toggleLine]);
  // …and the player walking into another file opens that file's tab (once per file it enters: a tab chosen by hand stays chosen)
  const shownFile = shownAt?.file ?? null;
  const [followed, setFollowed] = useState<number | null>(null);
  if (shownFile !== followed) { setFollowed(shownFile); if (shownFile !== null && shownFile !== active) setActive(shownFile); }
  const ready = availability === "up" && state.kind !== "running" && !!source.trim();
  // L1 (plan §2; owner decision 2026-12-10): the studio, where the runner can check (the lab, where the visual run is), once the lab has
  // answered a run; 600 ms after the last keystroke (1.2 s once a check took over 300 ms: plan §2); one check at a time (a newer
  // program, or a run, gives the one going up — the lab lets a check already compiling finish, and drops its answer)
  const checker = runner?.check;
  const liveOn = studio && !!checker && warm && prefs.liveErrors;
  const running = state.kind === "running";
  const lastCheckMs = useRef<number | null>(null);                  // how long the last answered check took
  useEffect(() => {
    if (!liveOn || !checker || running || !source.trim()) return;
    const c = new AbortController();
    const t = setTimeout(() => {
      const asked = performance.now();
      checker(source, c.signal).then(r => {
        if (c.signal.aborted) return;
        lastCheckMs.current = performance.now() - asked;
        if (r) setLive({ source, errors: r.errors });
      }, () => { /* the lab could not say: the marks stay */ });
    }, checkDelay(lastCheckMs.current));
    return () => { clearTimeout(t); c.abort(); };
  }, [liveOn, checker, running, source]);
  // CE2 — the compiler's messages about this program, placed; marked in it only while it is the program that was run
  const notCompiled = state.kind === "done" && state.result.status === "compile-error" ? state.result.stderr
    : traced?.result.status === "compile-error" ? traced.result.stderr : "";
  const messages = useMemo(() => compilerMessagesOf(notCompiled), [notCompiled]);
  const sameProgram = ranSource === source;
  // CE10: each message placed in its file (one file: the place as the compiler gave it)
  const placed = useMemo(() => messages.map(m => ({ ...m, at: originOf(joined, m.line) })), [messages, joined]);
  // L1: a check of THIS program (while writing) decides the marks; without one, the last run's messages while it is this program
  const liveNow = liveOn && live !== null && live.source === source;
  const liveMessages = useMemo(() => (liveNow ? compilerMessagesOf(live!.errors) : []), [liveNow, live]);
  const marked = useMemo(() => (liveNow ? liveMessages.map(m => ({ ...m, at: originOf(joined, m.line) })) : sameProgram ? placed : []), [liveNow, liveMessages, joined, sameProgram, placed]);
  const errors = useMemo<EditorPlace[]>(() => marked.flatMap(m => (m.at && m.at.file === active ? [{ line: m.at.line, column: m.column }] : [])), [marked, active]);
  const filesWithErrors = useMemo(() => new Set(marked.flatMap(m => (m.at ? [m.at.file] : []))), [marked]);   // CE11: their tabs marked
  const reveals = useRef(0);
  const goTo = (m: (typeof placed)[number]) => {
    setEditorOpen(true);
    if (!m.at) return;
    setActive(m.at.file);
    setReveal({ line: m.at.line, column: m.column, id: ++reveals.current });
  };
  const placesOf = (text: string) => relabelPlaces(text, joined, files);   // «Program.cs(40,9)» said as «Student.cs(4,9)»
  const messageList = messages.length > 0 && (
    <div className="stt-cs-diags" data-testid="csharp-diagnostics">
      <p className="stt-hint">{sameProgram ? "اضغط رسالة لتنتقل إلى مكانها في الكود:" : "عدّلتَ البرنامج بعد التشغيل، فقد تكون الأماكن تحرّكت. اضغط رسالة لتنتقل إلى مكانها:"}</p>
      <ol className="stt-cs-diag-list">
        {placed.map((m, i) => (
          <li key={i}>
            <button type="button" className="stt-cs-diag" onClick={() => goTo(m)}>
              <span className="stt-cs-diag-at">{multi && m.at ? <><bdi dir="ltr">{files[m.at.file].name}</bdi>: </> : null}السطر {m.at?.line ?? m.line}، العمود {m.column}</span> <bdi dir="ltr" className="stt-cs-diag-msg">{m.message}</bdi> <code dir="ltr">{m.code}</code>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
  const onRunKey = canRun ? (kind: "run" | "trace") => { if (!ready) return; if (kind === "run") void run(); else if (canTrace) void traceRun(); } : undefined;

  const result = state.kind === "done" ? state.result : null;
  // L3: the console in sight — the last answer, or while a replay goes, the one before it
  const shown = result ?? (state.kind === "running" ? replaying : null);
  const waitsHere = !!result?.console?.waiting && sameProgram;   // never while a replay goes (no answer then): the line is read-only
  /** A line typed in the console: the program again from its start, with it. */
  const typeLine = () => {
    const c = result?.console;
    if (!result || !c?.waiting || !sameProgram || c.typed.length >= CONSOLE_LINES_MAX) return;
    const typed = [...c.typed, line.slice(0, CONSOLE_LINE_MAX)];
    setLine("");
    void replay(c.box, typed, result);
  };
  /** «إنهاء المدخلات»: no more lines — the program runs once more with what was given, and a line asked past it is null, as in a run. */
  const endInput = () => {
    const c = result?.console;
    if (!c?.waiting || !sameProgram) return;
    setLine("");
    void runPlain(consoleInput(c.box, c.typed));
  };
  // CE6d (§16): on this device the lab COUNTS how the program used its input — said plainly; elsewhere (the server's Runner) the old
  // guess from the text stays (a run-time error, no input written, a Console.Read in the code)
  // CE8d (§18): a visual run says it too, while the program and its input are the ones recorded
  const use = result?.input ?? (traced && !stale ? traced.result.input : undefined);
  const inputNote = !use || use.chars || result?.console ? null   // L3: the console shows each line where it was read
    : use.missed > 0 ? { warn: true, text: "طلب البرنامج سطر مدخلات لم يُكتب: قرأ " + use.read + " من " + use.lines + "، ثم طلب سطرًا آخر." }
      : use.lines > use.read ? { warn: false, text: "قرأ البرنامج " + use.read + " من " + use.lines + " أسطر المدخلات؛ الباقي لم يُستعمل." }
        : use.lines > 0 ? { warn: false, text: "قرأ البرنامج أسطر المدخلات كلها (" + use.lines + ")." } : null;
  const needsInput = !use && !!result && result.status === "runtime-error" && !stdin.trim() && READS_INPUT.test(source);
  const onDevice = runner?.where === "device";
  const tracedText = traced ? (traced.result.trace || traced.result.status !== "success" ? TRACED[traced.result.status] : "تعذّر عرض الخطوات. جرّب «تشغيل» العادي.") : "";
  const status = availability === "checking" ? "جارٍ التحقق من المشغّل…" : state.kind === "running" ? (onDevice ? "جارٍ التشغيل على جهازك… (أول تشغيل يحمّل المترجم مرة واحدة)" : "جارٍ التشغيل…") : state.kind === "error" ? state.message
    : state.kind === "stopped" ? (state.what === "trace" ? "أوقفتَ التشغيل المرئي قبل أن يكتمل." : "أوقفتَ التشغيل قبل أن ينتهي البرنامج.") : traced ? tracedText : result?.console?.waiting ? "البرنامج ينتظر سطر مدخلات: اكتبه في الطرفية واضغط Enter." : result ? VERDICT[result.status] : "";
  const errLabel = result?.status === "compile-error" ? "رسالة المترجم" : "رسالة الخطأ";

  // CE9 — the studio's editor presentation, its panels and its divider
  const studioEditorPrefs = useMemo<EditorPreferences>(() => ({ ...DEFAULT_EDITOR_PREFERENCES, fontSize: prefs.fontSize, fontFamily: fontStack(prefs.font),
    wordWrap: prefs.wordWrap, minimap: prefs.minimap, renderWhitespace: prefs.whitespace }), [prefs.fontSize, prefs.font, prefs.wordWrap, prefs.minimap, prefs.whitespace]);
  const railTabs: StudioPanel[] = ["output", ...(canTrace ? ["visual" as const] : []), "search", ...(draftKey ? ["files" as const] : [])];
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
  const open = files[active];
  // CE11 (§21): the studio's status bar — where the caret is, in which file, how much of the editor's room the program takes
  const [caret, setCaret] = useState<EditorPlace & { id: number }>({ line: 1, column: 1, id: 0 });
  const caretHere = caret.id === open.id ? caret : { line: 1, column: 1 };
  const hereError = liveNow ? marked.find(m => m.at && m.at.file === active && m.at.line === caretHere.line) : undefined;   // L1: the caret's line
  // L4 (docs/enterprise-csharp-lab-live-plan.md §3; owner decisions 2026-12-10) — COMPLETION in the studio, where the runner can
  // complete (the on-device lab where the visual run is), off at first and turned on from «عرض»: the studio's own engine (the one
  // with Monaco's suggest list) and the names the compiler sees at the caret — of the whole program (every file, the open one as the
  // editor has it at that moment), the place given in the program's lines. Never an exam's editor (no runner there).
  // CE13 (docs/enterprise-csharp-editor-review-ce.md §23) — «تنسيق» (Shift+Alt+F), the studio only: the open file's lines indented from
  // its structure (csharpFormat.ts: no line added or removed, so its breakpoints and the compiler's places stay); the caret stays on its
  // line; «تراجع عن التنسيق» while the file is as it was formatted (the editor's own undo does not reach a text set from outside).
  const [formatted, setFormatted] = useState<{ id: number; before: string; after: string } | null>(null);
  const formatOpen = () => {
    const f = files[active];
    const next = formatCSharp(f.source);
    if (next === f.source) { setTabsNote(multi ? "الملف " + f.name + " منسّق من قبل." : "البرنامج منسّق من قبل."); return; }
    const was = f.source.split("\n")[caretHere.line - 1] ?? "", now = next.split("\n")[caretHere.line - 1] ?? "";
    const lead = (t: string) => t.length - t.trimStart().length;
    setFormatted({ id: f.id, before: f.source, after: next });
    editFile(active, next); setCopied("");
    setReveal({ line: caretHere.line, column: Math.max(1, Math.min(now.length + 1, caretHere.column + lead(now) - lead(was))), id: ++reveals.current });
    setTabsNote(multi ? "نُسّق الملف " + f.name + "." : "نُسّق البرنامج.");
  };
  const formatUndo = formatted && formatted.id === open.id && formatted.after === open.source ? formatted : null;
  const unformat = () => {
    if (!formatUndo) return;
    editFile(active, formatUndo.before); setFormatted(null);
    setTabsNote("تراجعتَ عن التنسيق.");
  };
  const completes = studio && !!runner?.complete;
  const program = useRef({ files, active });
  useEffect(() => { program.current = { files, active }; });
  const completer = useCallback<Completer>(async (line, column, text) => {
    const { files: fs, active: at } = program.current;
    const now = fs.map((f, i) => (i === at ? { ...f, source: text } : f));
    const whole = joinProject(now);
    const where = now.length > 1 ? programLineOf(whole, at, line) : line;
    if (!where || !runner?.complete) return null;
    try { return await runner.complete(whole.source, where, column); } catch { return null; }
  }, [runner]);
  // CE12 (docs/enterprise-csharp-editor-review-ce.md §22) — the studio's «بحث» panel (Ctrl+Shift+F): the typed text in EVERY file (the
  // text as the editors hold it now), each match a button that opens its file with the caret on it; and quick open (Ctrl+P): a file
  // chosen by typing part of its name. Here only (the studio: never an exam's editor); nothing is sent.
  const [query, setQuery] = useState("");
  const [matchCase, setMatchCase] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const searchBox = useRef<HTMLInputElement>(null);
  const [askSearch, setAskSearch] = useState(0);                     // a Ctrl+Shift+F not yet answered by focusing the search box
  const found = useMemo(() => (studio && query ? searchProject(files, query, { caseSensitive: matchCase, wholeWord }) : null), [studio, files, query, matchCase, wholeWord]);
  const goToHit = (h: SearchHit) => {
    setEditorOpen(true); setActive(h.file); setRenaming(null);
    setReveal({ line: h.line, column: h.column, id: ++reveals.current });
  };
  const [picking, setPicking] = useState(false);                     // the quick-open box
  useEffect(() => { if (askSearch) { searchBox.current?.focus(); searchBox.current?.select(); } }, [askSearch]);
  const editor = (   // CE10: the open file's editor (a new one for each file: its own undo history)
    <CodingEditor key={open.id} value={open.source} onChange={v => { editFile(active, v); setCopied(""); }} language="csharp" label={multi ? "كود C# — " + open.name : "كود C#"}
      maxBytes={multi ? Math.max(0, SOURCE_MAX_BYTES - (utf8ByteLength(source) - utf8ByteLength(open.source))) : SOURCE_MAX_BYTES} minRows={full ? 24 : 10}
      onRun={onRunKey} lineMarks={lineMarks} errors={canRun ? errors : undefined} reveal={reveal ?? undefined}
      {...(studio ? { layout: "fill" as const, preferences: studioEditorPrefs, onCursor: (c: EditorPlace) => setCaret({ ...c, id: open.id }) } : {})}
      {...(completes ? { engineLoader: studioEngineLoader, complete: prefs.completion ? completer : null } : {})} />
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
      {example?.place && (keeper || teacherColumns) && (
        <div className="stt-row stt-cs-actions" data-testid="csharp-example-columns">
          {keeper && <button type="button" className="stt-btn" aria-expanded={keepOpen} onClick={() => setKeepOpen(o => !o)}>أعمدة الجدول لطلاب صفّي…</button>}
          {teacherColumns && <button type="button" className="stt-btn" onClick={() => { for (const s of teacherColumns) tableSpecs.onSpec(source.split("\n"), s.method, s); }}
            title="يعيد أعمدة جدول التتبّع كما اختارها معلّمك لهذا المثال">استعد ما اختاره المعلّم</button>}
        </div>
      )}
      {keepOpen && keeper && example?.place && (
        <Suspense fallback={<p className="stt-hint" role="status">جارٍ التجهيز…</p>}>
          <KeepColumnsPanel keeper={keeper} example={exampleKey(example.place)} specs={Object.values(tableSpecs.specs)} onClose={() => setKeepOpen(false)} />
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
          <TraceLinesContext.Provider value={tracedLines}>
          <LabTraceView trace={traced.result.trace} epoch={traced.epoch} dock={dock} stale={stale} onRerun={traceRun} stderr={placesOf(traced.result.stderr)}
            breakpoints={breakpoints} onBreakpoints={setBreakpoints} onLine={setShownLine} tableSpecs={tableSpecs} compact={studio}
            retrace={(options, signal) => runner!.trace!(traced.source, traced.stdin, signal, { ...options, watch: watchOf(tableSpecs.specs) })} />
          </TraceLinesContext.Provider>
        </Suspense>
      )}
      {traced.result.stderr && (traced.result.status === "compile-error" || traced.result.status === "runtime-error" || traced.result.status === "trace-unsupported") && <>
        <p className="stt-cs-label">{traced.result.status === "compile-error" ? "رسالة المترجم" : "رسالة الخطأ"}</p>
        {traced.result.status === "compile-error" && messageList}
        <pre className="stt-cs-out is-error" dir="ltr" tabIndex={0} role="region" aria-label="رسالة الخطأ" data-testid="csharp-errors">{placesOf(traced.result.stderr)}</pre>
      </>}
    </div>
  );
  const shownConsole = shown?.console;
  const consoleText = shown && shownConsole ? echoSegments(shown.stdout, shownConsole.at, consoleLines(shownConsole.box, shownConsole.typed)) : [];
  const resultBlock = result && !shownConsole && (
    <div className="stt-cs-result">
      <p className="stt-cs-label">الناتج (Output)</p>
      {result.stdout
        ? <pre className="stt-cs-out" dir="ltr" tabIndex={0} role="region" aria-label="الناتج" data-testid="csharp-output">{result.stdout}</pre>
        : <p className="stt-hint">لم يطبع البرنامج شيئًا.</p>}
      {result.stderr && <>
        <p className="stt-cs-label">{errLabel}</p>
        {result.status === "compile-error" && messageList}
        <pre className="stt-cs-out is-error" dir="ltr" tabIndex={0} role="region" aria-label={errLabel} data-testid="csharp-errors">{placesOf(result.stderr)}</pre>
      </>}
    </div>
  );

  // L3: the console — the output with each line read shown where it was read, and while the program waits, the line to type
  const consoleBlock = shown && shownConsole && (
    <div className="stt-cs-result">
      <p className="stt-cs-label">الطرفية</p>
      {consoleText.length > 0 || shownConsole.waiting
        ? <pre className="stt-cs-out stt-cs-console" dir="ltr" tabIndex={0} role="region" aria-label="الطرفية: ناتج البرنامج وما أُدخل" data-testid="csharp-console">
            {consoleText.map((t, i) => (t.typed ? <span key={i} className="stt-cs-typed">{t.text}</span> : t.text))}
          </pre>
        : <p className="stt-hint">لم يطبع البرنامج شيئًا.</p>}
      {shownConsole.changed && <p className="stt-cs-hint" data-testid="csharp-console-changed">تغيّر ما طبعه البرنامج قبل هذا السطر عن المرة السابقة (فيه عشوائية أو وقت)، فيُعرض ناتجه الجديد كاملًا.</p>}
      {shownConsole.waiting && (
        <form className="stt-row stt-cs-console-in" onSubmit={e => { e.preventDefault(); typeLine(); }}>
          <span aria-hidden="true">›</span>
          <input type="text" dir="ltr" lang="en" spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" autoFocus value={line} maxLength={CONSOLE_LINE_MAX}
            readOnly={!waitsHere} aria-busy={state.kind === "running"} onChange={e => setLine(e.target.value)}
            aria-label="سطر مدخلات للبرنامج (Enter لإرساله)" data-testid="csharp-console-input" />
          <button type="submit" className="stt-btn" disabled={!waitsHere}>إدخال</button>
          <button type="button" className="stt-btn" onClick={endInput} disabled={!waitsHere}
            title="لا مزيد من المدخلات: ما يطلبه البرنامج بعدها يكون null، كما في التشغيل العادي">إنهاء المدخلات</button>
        </form>
      )}
      {shownConsole.waiting && !sameProgram && <p className="stt-cs-hint">عدّلتَ البرنامج بعد التشغيل: اضغط «تشغيل» لتبدأ الطرفية من جديد.</p>}
      {result?.stderr && <>
        <p className="stt-cs-label">{errLabel}</p>
        {result.status === "compile-error" && messageList}
        <pre className="stt-cs-out is-error" dir="ltr" tabIndex={0} role="region" aria-label={errLabel} data-testid="csharp-errors">{placesOf(result.stderr)}</pre>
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
    const fileKeys = (e: ReactKeyboardEvent<HTMLDivElement>) => {   // the file tabs: arrows move between them (in the reading direction)
      const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
      const step = e.key === "ArrowLeft" ? (rtl ? 1 : -1) : e.key === "ArrowRight" ? (rtl ? -1 : 1) : 0;
      if (!step || !(e.target instanceof HTMLButtonElement)) return;
      e.preventDefault();
      const next = (active + step + files.length) % files.length;
      setActive(next);
      (e.currentTarget.querySelector("#" + CSS.escape(programId + "-file-" + files[next].id)) as HTMLElement | null)?.focus();
    };
    // CE12: Ctrl+Shift+F (the «بحث» panel, its box focused) and Ctrl+P (quick open) anywhere in the studio — taken before the editor
    // (and the browser's print) sees them; by the key's place too, so an Arabic keyboard layout works
    const studioKeys = (e: ReactKeyboardEvent<HTMLDivElement>) => {
      const k = e.key.toLowerCase();
      if (e.shiftKey && e.altKey && !e.ctrlKey && !e.metaKey && (e.code === "KeyF" || k === "f")) { e.preventDefault(); e.stopPropagation(); formatOpen(); return; }   // CE13
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      if (e.shiftKey && (k === "f" || e.code === "KeyF")) { e.preventDefault(); e.stopPropagation(); choose("search"); setAskSearch(n => n + 1); }
      else if (!e.shiftKey && (k === "p" || e.code === "KeyP")) { e.preventDefault(); e.stopPropagation(); setPicking(true); }
    };
    const byFile = found ? found.hits.reduce<{ file: number; hits: SearchHit[] }[]>((g, h) => {
      if (g.at(-1)?.file === h.file) g.at(-1)!.hits.push(h); else g.push({ file: h.file, hits: [h] });
      return g;
    }, []) : [];
    const searchSaid = !found ? "اكتب ما تبحث عنه: يُبحث في كل ملفات البرنامج كما هي الآن (Ctrl+Shift+F)."
      : found.total === 0 ? "لا نتائج."
        : "النتائج: " + found.total + (found.files === 1 ? "، في ملف واحد" : "، في " + found.files + " ملفات") + (found.clipped ? "؛ عُرضت أول " + found.hits.length + " منها." : ".");
    const pane = (id: StudioPanel, body: ReactNode) => (
      <div role="tabpanel" id={programId + "-pane-" + id} aria-labelledby={programId + "-tab-" + id} className={"stt-cs-pane-body is-" + id} hidden={panel !== id} data-testid={"csharp-pane-" + id}>{body}</div>
    );
    return (
      <div className={"stt-cs is-studio" + (showing && !stale ? " is-tracing" : "")} data-testid="csharp-editor-tool" data-layout="studio" data-ide-theme={prefs.theme} onKeyDownCapture={studioKeys}>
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
            {draftKey && <button type="button" className="stt-btn" onClick={saveOpenFile} disabled={!source.trim()} title={multi ? "يحفظ الملف المفتوح " + open.name + " على هذا الجهاز" : "يحفظ البرنامج ملفًا باسم Program.cs على هذا الجهاز"}>حفظ ملف ‎.cs</button>}
            <button type="button" className="stt-btn" onClick={copy} disabled={!source.trim()}>نسخ الكود</button>
            <button type="button" className="stt-btn" onClick={formatOpen} disabled={!open.source.trim()} title={"يرتّب المسافات البادئة في " + (multi ? "الملف المفتوح" : "البرنامج") + " (Shift+Alt+F)"} data-testid="csharp-format">تنسيق</button>
            <button type="button" className="stt-btn" onClick={resetTemplate} disabled={source === STARTER}>إعادة القالب</button>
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
            <button type="button" ref={viewButton} className="stt-btn" onClick={() => setViewOpen(true)} aria-haspopup="menu" aria-expanded={viewOpen} data-testid="csharp-view"
              title="التفاف الأسطر، الخريطة المصغّرة، إظهار المسافات">عرض ▾</button>
            {viewOpen && <TabMenu label="خيارات العرض" anchor={() => viewButton.current} onClose={() => { setViewOpen(false); viewButton.current?.focus(); }} items={[
              { label: "التفاف الأسطر الطويلة", checked: prefs.wordWrap, run: () => setPrefs({ wordWrap: !prefs.wordWrap }) },
              { label: "الخريطة المصغّرة", checked: prefs.minimap, run: () => setPrefs({ minimap: !prefs.minimap }) },
              { label: "إظهار المسافات", checked: prefs.whitespace, run: () => setPrefs({ whitespace: !prefs.whitespace }) },
              ...(checker ? [{ label: "الأخطاء أثناء الكتابة", checked: prefs.liveErrors, run: () => setPrefs({ liveErrors: !prefs.liveErrors }) }] : []),   // L1
              ...(runner?.interactive ? [{ label: "الطرفية التفاعلية", checked: prefs.console, run: () => setPrefs({ console: !prefs.console }) }] : []),   // L3
              ...(completes ? [{ label: "الإكمال التلقائي (بعد النقطة و Ctrl+Space)", checked: prefs.completion, run: () => setPrefs({ completion: !prefs.completion }) }] : []),   // L4
            ]} />}
            <button type="button" className="stt-btn" aria-pressed={prefs.theme === "dark"} onClick={() => setPrefs({ theme: prefs.theme === "dark" ? "light" : "dark" })} data-testid="csharp-theme">
              {prefs.theme === "dark" ? "☾ داكن" : "☀ فاتح"}
            </button>
          </div>
          <span className="stt-cs-bar-note" role="status" data-testid="csharp-copy-status">{copied === "ok" ? "نُسخ الكود." : copied === "failed" ? "تعذّر النسخ تلقائيًا؛ حدّد الكود وانسخه بـ Ctrl+C." : ""}</span>
        </div>
        {exampleNote}
        <div ref={splitBox} className="stt-cs-split" style={{ "--stt-cs-split": prefs.split + "%" } as CSSProperties}>
          <section className="stt-cs-code" aria-label="البرنامج">
            <div className="stt-cs-tabs">
              <div role="tablist" aria-label="ملفات البرنامج" className="stt-cs-file-tabs" onKeyDown={fileKeys}>
                {files.map((f, i) => (renaming?.id === f.id
                  ? <input key={f.id} className="stt-cs-file-rename" dir="ltr" lang="en" spellCheck={false} autoFocus aria-label={"اسم جديد للملف " + f.name}
                      value={renaming.text} maxLength={FILE_NAME_MAX + 3} onChange={e => setRenaming({ id: f.id, text: e.target.value })} onBlur={() => renameFile(f.id, renaming.text)}
                      onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); renameFile(f.id, renaming.text); } else if (e.key === "Escape") { e.preventDefault(); setRenaming(null); } }} />
                  : <button key={f.id} type="button" role="tab" aria-selected={i === active} tabIndex={i === active ? 0 : -1} id={programId + "-file-" + f.id} aria-controls={programId}
                      className={"stt-cs-file-tab" + (i === active ? " is-active" : "") + (filesWithErrors.has(i) ? " has-errors" : "") + (dragged !== null && dragged !== i && i > 0 ? " is-drop" : "")} dir="ltr"
                      onClick={() => { setActive(i); setRenaming(null); setTabMenu(null); }}
                      onDoubleClick={() => { if (i > 0) setRenaming({ id: f.id, text: f.name }); }}
                      onContextMenu={e => { e.preventDefault(); setActive(i); setTabMenu(i); }}
                      onKeyDown={e => { if (e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey)) { e.preventDefault(); e.stopPropagation(); setTabMenu(i); } }}
                      draggable={i > 0} onDragStart={e => { setDragged(i); e.dataTransfer?.setData("text/plain", f.name); }} onDragEnd={() => setDragged(null)}
                      onDragOver={e => { if (dragged !== null && i > 0) e.preventDefault(); }} onDrop={e => { e.preventDefault(); if (dragged !== null) moveFile(dragged, i); setDragged(null); }}
                      aria-haspopup="menu" title={i > 0 ? "اضغط مرتين لتغيير الاسم؛ اسحبه لتغيير ترتيبه؛ الزر الأيمن لقائمته" : "الملف الرئيسي (فيه Main)؛ الزر الأيمن لقائمته"}>
                      {f.name}{filesWithErrors.has(i) && <span className="stt-cs-sr"> — فيه أخطاء</span>}</button>))}
                {adding && <input className="stt-cs-file-rename" dir="ltr" lang="en" spellCheck={false} autoFocus aria-label={"اسم الملف الجديد (" + FILE_KINDS.find(k => k.kind === adding.kind)!.label + ")"}
                  value={adding.text} maxLength={FILE_NAME_MAX + 3} onChange={e => setAdding({ ...adding, text: e.target.value })} onBlur={() => setAdding(null)}
                  onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addFile(adding.kind, adding.text); } else if (e.key === "Escape") { e.preventDefault(); setAdding(null); } }} />}
              </div>
              {tabMenu !== null && files[tabMenu] && (
                <TabMenu label={"قائمة الملف " + files[tabMenu].name} anchor={() => document.getElementById(programId + "-file-" + files[tabMenu]?.id)} onClose={() => { const id = files[tabMenu]?.id; setTabMenu(null); document.getElementById(programId + "-file-" + id)?.focus(); }} items={[
                  ...(tabMenu > 0 ? [{ label: "إعادة تسمية", run: () => setRenaming({ id: files[tabMenu].id, text: files[tabMenu].name }) }] : []),
                  { label: "حفظ هذا الملف ‎.cs", run: () => { downloadCs(files[tabMenu].source, files[tabMenu].name); setTabsNote("حُفظ الملف " + files[tabMenu].name + "."); } },
                  ...(tabMenu > 1 ? [{ label: "قدِّمه في الترتيب", run: () => moveFile(tabMenu, tabMenu - 1) }] : []),
                  ...(tabMenu > 0 && tabMenu < files.length - 1 ? [{ label: "أخِّره في الترتيب", run: () => moveFile(tabMenu, tabMenu + 1) }] : []),
                  ...(tabMenu > 0 ? [{ label: "حذف الملف", run: () => deleteFile(tabMenu) }] : []),
                ]} />
              )}
              {active > 0 && !renaming && <>
                <button type="button" className="stt-cs-file-act" onClick={() => setRenaming({ id: open.id, text: open.name })} aria-label={"غيّر اسم الملف " + open.name} title="تغيير الاسم">✎</button>
                <button type="button" className="stt-cs-file-act" onClick={() => deleteFile(active)} aria-label={"احذف الملف " + open.name} title="حذف الملف">×</button>
              </>}
              {files.length < PROJECT_FILES_MAX && !adding && <button type="button" className="stt-cs-file-act" ref={addButton} onClick={() => setKindsOpen(true)} aria-label="أضف ملفًا" aria-haspopup="menu" aria-expanded={kindsOpen}
                title="ملف جديد: صنف، واجهة، تعداد، سجل" data-testid="csharp-add-file">+</button>}
              {multi && <button type="button" className="stt-cs-file-act" onClick={() => setPicking(true)} aria-label="افتح ملفًا باسمه" aria-haspopup="dialog" aria-expanded={picking}
                title="فتح ملف باسمه (Ctrl+P)" data-testid="csharp-quick-open">⌕</button>}
              {picking && <QuickOpen files={files} onClose={() => setPicking(false)} onPick={i => { setPicking(false); setActive(i); setRenaming(null); setEditorOpen(true); setReveal({ line: 1, column: 1, id: ++reveals.current }); }} />}
              {kindsOpen && <TabMenu label="نوع الملف الجديد" anchor={() => addButton.current} onClose={() => setKindsOpen(false)} items={FILE_KINDS.map(k => ({ label: k.label, run: () => startAdding(k.kind) }))} />}
              <span className="stt-cs-tabs-note" role="status" data-testid="csharp-tabs-note">{tabsNote}</span>
              {formatUndo && <button type="button" className="stt-btn stt-cs-file-undo" onClick={unformat} data-testid="csharp-format-undo">تراجع عن التنسيق</button>}
              {undo && (undo.what.startsWith("حذف ") || undo.what === "إعادة القالب") && <button type="button" className="stt-btn stt-cs-file-undo" onClick={undoReplace}>تراجع عن {undo.what}</button>}
            </div>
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
              {result && <p className="stt-cs-term-file">{multi ? "تشغيل البرنامج: " : "تشغيل الملف: "}<bdi dir="ltr">{multi ? files.map(f => f.name).join("، ") : "Program.cs"}</bdi></p>}
              {download}{timing}{inputNotes}
              {traced && <p className="stt-hint">سُجّل التشغيل خطوة خطوة: شاهده في «تشغيل مرئي».</p>}
              {resultBlock}{consoleBlock}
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
            {pane("search", <>
              <div className="stt-cs-pane-head">
                <span className="stt-cs-pane-title">بحث في كل الملفات</span>
              </div>
              <div className="stt-row stt-cs-search-row">
                <input ref={searchBox} type="search" className="stt-cs-search-box" dir="ltr" lang="en" spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off"
                  value={query} maxLength={SEARCH_QUERY_MAX} onChange={e => setQuery(e.target.value)} aria-label="ابحث في ملفات البرنامج" aria-describedby={programId + "-search-said"}
                  onKeyDown={e => { if (e.key === "Enter" && found?.hits[0]) { e.preventDefault(); goToHit(found.hits[0]); } }} data-testid="csharp-search-input" />
                <button type="button" className="stt-btn stt-cs-search-opt" aria-pressed={matchCase} onClick={() => setMatchCase(c => !c)} title="مطابقة حالة الأحرف (A غير a)" aria-label="مطابقة حالة الأحرف" data-testid="csharp-search-case">Aa</button>
                <button type="button" className="stt-btn stt-cs-search-opt" aria-pressed={wholeWord} onClick={() => setWholeWord(w => !w)} title="كلمة كاملة فقط" aria-label="كلمة كاملة فقط" data-testid="csharp-search-word"><u>ab</u></button>
              </div>
              <p className="stt-hint" id={programId + "-search-said"} role="status" data-testid="csharp-search-count">{searchSaid}</p>
              {byFile.length > 0 && (
                <div className="stt-cs-hits" data-testid="csharp-search-results">
                  {byFile.map(g => (
                    <div key={files[g.file].id} className="stt-cs-hits-file">
                      <p className="stt-cs-hits-name"><bdi dir="ltr">{files[g.file].name}</bdi> <small>({g.hits.length})</small></p>
                      <ol className="stt-cs-hit-list">
                        {g.hits.map(h => {
                          const part = hitParts(h);
                          return (
                            <li key={h.line + ":" + h.column}>
                              <button type="button" className="stt-cs-hit" onClick={() => goToHit(h)} aria-label={files[h.file].name + "، السطر " + h.line + "، العمود " + h.column + ": " + h.text.trim()}>
                                <span className="stt-cs-hit-at">{h.line}</span>
                                <code dir="ltr" className="stt-cs-hit-text">{part.before}<mark>{part.match}</mark>{part.after}</code>
                              </button>
                            </li>
                          );
                        })}
                      </ol>
                    </div>
                  ))}
                </div>
              )}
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
              {tab("search", "بحث")}
              {draftKey && tab("files", "برامجي")}
            </div>
          </nav>
        </div>
        <div className="stt-cs-statusbar">
          <p className={statusClass} role="status">{status || (availability === "up" ? (onDevice ? "جاهز — يعمل على جهازك." : "جاهز.") : "")}</p>
          <p className="stt-cs-where" data-testid="csharp-where">
            <span>السطر {caretHere.line}، العمود {caretHere.column}</span>
            <bdi dir="ltr">{open.name}</bdi>
            {liveNow && <span className={"stt-cs-live" + (marked.length ? " has-errors" : "")} data-testid="csharp-live">{errorCount(marked.length)}{hereError ? <>: <bdi dir="ltr">{hereError.message}</bdi></> : null}</span>}
            <span>{kb(utf8ByteLength(source))} من 16 كيلوبايت</span>
            <span>C#</span>
          </p>
        </div>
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
      {filesPanel}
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
            <button type="button" className="stt-btn" onClick={resetTemplate} disabled={source === STARTER}>إعادة القالب</button>
          </div>
          {showing && <div ref={setDock} className="stt-cs-dock" />}
          </div>
          {columnsPanels}
          <p className={statusClass} role="status">{status}</p>
          {download}
          {timing}
          {inputNotes}
          {tracedBlock}
          {resultBlock}{consoleBlock}
        </>
      ) : (
        <p className="stt-hint" role="note">محرر لكتابة الكود فقط، بلا تشغيل: اكتب الكود هنا ثم انسخه إلى مكان الإجابة.</p>
      )}
    </div>
  );
}

/** CE11 (§21) — a small menu (a file tab's, the new file's kinds): arrows move, Enter / a click runs, Esc or a click elsewhere closes. */
/** An item with `checked` is a check box (CE11c): a click turns it on or off and the menu stays open. */
type MenuItem = { label: string; run: () => void; checked?: boolean };
function TabMenu({ label, items, onClose, anchor }: { label: string; items: MenuItem[]; onClose: () => void; anchor: () => HTMLElement | null }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {                                             // CE11b: under the control that opened it (its start edge on that control's)
    const menu = box.current, at = anchor(), parent = menu?.offsetParent as HTMLElement | null;
    if (!menu || !at || !parent) return;
    const a = at.getBoundingClientRect(), b = parent.getBoundingClientRect();
    const left = menuLeft({ anchorLeft: a.left, anchorRight: a.right, boxLeft: b.left, boxWidth: b.width, menuWidth: menu.offsetWidth, rtl: getComputedStyle(parent).direction === "rtl" });
    menu.style.insetInlineStart = "auto"; menu.style.left = left + "px";
    menu.style.top = (a.bottom - b.top) + "px";
  });
  const close = useRef(onClose);
  useLayoutEffect(() => { close.current = onClose; });
  useEffect(() => {                                                   // once, when it opens: the first item focused; a click elsewhere closes
    box.current?.querySelector<HTMLElement>("[role^=menuitem]")?.focus();
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) close.current(); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, []);
  const keys = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const all = [...(box.current?.querySelectorAll<HTMLElement>("[role^=menuitem]") ?? [])];
    const at = all.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); onClose(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); all[(at + 1) % all.length]?.focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); all[(at - 1 + all.length) % all.length]?.focus(); }
    else if (e.key === "Home") { e.preventDefault(); all[0]?.focus(); }
    else if (e.key === "End") { e.preventDefault(); all.at(-1)?.focus(); }
  };
  return (
    <div ref={box} role="menu" aria-label={label} className="stt-cs-menu" onKeyDown={keys} data-testid="csharp-menu">
      {items.map(item => item.checked === undefined
        ? <button key={item.label} type="button" role="menuitem" tabIndex={-1} className="stt-cs-menu-item" onClick={() => { onClose(); item.run(); }}>{item.label}</button>
        : <button key={item.label} type="button" role="menuitemcheckbox" aria-checked={item.checked} tabIndex={-1} className="stt-cs-menu-item is-check" onClick={item.run}>
            <span className="stt-cs-menu-tick" aria-hidden="true">{item.checked ? "✓" : ""}</span>{item.label}
          </button>)}
    </div>
  );
}

/** CE12 (§22) — quick open (Ctrl+P): a file chosen by typing part of its name — arrows move, Enter opens, Esc (or leaving) closes. */
function QuickOpen({ files, onPick, onClose }: { files: readonly CsFile[]; onPick: (index: number) => void; onClose: () => void }) {
  const [typed, setTyped] = useState("");
  const [at, setAt] = useState(0);
  const id = useId();
  const list = quickOpen(files, typed);
  const chosen = Math.min(at, list.length - 1);
  const keys = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") { e.preventDefault(); onClose(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setAt(list.length ? (chosen + 1) % list.length : 0); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAt(list.length ? (chosen - 1 + list.length) % list.length : 0); }
    else if (e.key === "Enter") { e.preventDefault(); if (chosen >= 0) onPick(list[chosen]); }
  };
  return (
    <div className="stt-cs-quick" role="dialog" aria-label="فتح ملف باسمه" data-testid="csharp-quick">
      <input type="text" dir="ltr" lang="en" spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" autoFocus value={typed}
        onChange={e => { setTyped(e.target.value); setAt(0); }} onKeyDown={keys} onBlur={onClose} placeholder="اسم الملف…"
        role="combobox" aria-expanded="true" aria-controls={id + "-list"} aria-autocomplete="list" aria-activedescendant={chosen >= 0 ? id + "-" + list[chosen] : undefined}
        aria-label="اكتب جزءًا من اسم الملف" data-testid="csharp-quick-input" />
      <ul id={id + "-list"} role="listbox" aria-label="ملفات البرنامج" className="stt-cs-quick-list">
        {list.map((i, n) => (
          <li key={i} id={id + "-" + i} role="option" aria-selected={n === chosen} className={"stt-cs-quick-item" + (n === chosen ? " is-active" : "")} dir="ltr"
            onMouseDown={e => e.preventDefault()} onClick={() => onPick(i)}>{files[i].name}</li>
        ))}
        {!list.length && <li className="stt-cs-quick-none" role="presentation">لا ملف بهذا الاسم.</li>}
      </ul>
    </div>
  );
}
