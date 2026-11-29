import { lazy, Suspense, useCallback, useEffect, useId, useMemo, useReducer, useRef, useState } from "react";
import CodingEditor, { type EditorPlace, type LineMarks } from "../coding/CodingEditor";
import { compilerMessagesOf } from "../coding/compilerMessages";
import type { CodeExecutionResult } from "../codingContract";
import { CSharpToolRunError, type CSharpToolRunner } from "./csharpToolRun";
import type { LabTraceResult } from "./labTrace";
import { RUN_IDLE, runReducer, type RunWhat } from "./csharpRunState";

// Visual lab V3: the recorded run is drawn by the course's trace view, in its own lazy chunk (only when «تشغيل مرئي» is used).
const LabTraceView = lazy(() => import("./LabTraceView"));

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

const STARTER = "using System;\n\npublic class Program\n{\n    public static void Main()\n    {\n        Console.WriteLine(\"مرحبا\");\n    }\n}\n";
const SOURCE_MAX_BYTES = 16 * 1024;
const VERDICT: Record<CodeExecutionResult["status"], string> = {
  success: "انتهى التشغيل بنجاح.",
  "compile-error": "خطأ ترجمة: الكود لا يُترجم. اقرأ رسالة المترجم؛ رقم السطر فيها هو رقم سطرك.",
  "runtime-error": "خطأ أثناء التشغيل: توقف البرنامج قبل أن ينتهي.",
  timeout: "تجاوز الوقت المسموح. هل في الكود حلقة لا تنتهي، أو ينتظر مدخلات لم تُكتب؟",
  "output-limit": "الناتج أطول من الحد المسموح، فعُرض أوله فقط.",
  "internal-error": "تعذّر التشغيل لسبب في المشغّل. حاول مرة أخرى.",
};
const READS_INPUT = /Console\s*\.\s*Read(Line)?\s*\(/;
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
};

export default function CSharpEditorTool({ runner, full = false }: Props) {
  const [source, setSource] = useState(STARTER);
  const [stdin, setStdin] = useState("");
  const [state, dispatch] = useReducer(runReducer, RUN_IDLE);
  const runs = useRef(0);
  const [editorOpen, setEditorOpen] = useState(true);
  const [breakpoints, setBreakpoints] = useState<ReadonlySet<number>>(new Set());   // CE3: the program's and the player's
  const [shownLine, setShownLine] = useState<number | null>(null);                 // CE3: the line the player shows
  const [ranSource, setRanSource] = useState<string | null>(null);                 // CE2: the program the last run was given
  const [reveal, setReveal] = useState<(EditorPlace & { id: number }) | null>(null);
  const programId = useId();
  const [dock, setDock] = useState<HTMLDivElement | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => () => ctrl.current?.abort(), []);
  const canRun = !!runner;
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
    dispatch({ type: "start", id, what });
    return { id, signal: c.signal };
  };
  const run = async () => {
    if (!runner) return;
    const { id, signal } = begin("run");
    try {
      dispatch({ type: "done", id, result: await runner.run(source, stdin, signal) });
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
      const traced = await runner.trace(source, stdin, signal);
      if (signal.aborted) return;
      dispatch({ type: "traced", id, result: traced, source, stdin });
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
  const needsInput = !!result && result.status === "runtime-error" && !stdin.trim() && READS_INPUT.test(source);
  const onDevice = runner?.where === "device";
  const tracedText = traced ? (traced.result.trace || traced.result.status !== "success" ? TRACED[traced.result.status] : "تعذّر عرض الخطوات. جرّب «تشغيل» العادي.") : "";
  const status = availability === "checking" ? "جارٍ التحقق من المشغّل…" : state.kind === "running" ? (onDevice ? "جارٍ التشغيل على جهازك… (أول تشغيل يحمّل المترجم مرة واحدة)" : "جارٍ التشغيل…") : state.kind === "error" ? state.message
    : state.kind === "stopped" ? (state.what === "trace" ? "أوقفتَ التشغيل المرئي قبل أن يكتمل." : "أوقفتَ التشغيل قبل أن ينتهي البرنامج.") : traced ? tracedText : result ? VERDICT[result.status] : "";
  const errLabel = result?.status === "compile-error" ? "رسالة المترجم" : "رسالة الخطأ";

  return (
    <div className="stt-cs" data-testid="csharp-editor-tool">
      <p className="stt-hint">مسودة برمجية للتجربة: لا تُحفظ ولا تُصحّح، وليست إجابتك. انسخ ما تحتاجه إلى مكان الإجابة.</p>
      {showing && (
        <button type="button" className="stt-cs-fold" aria-expanded={editorOpen} aria-controls={programId} onClick={() => setEditorOpen(o => !o)} data-testid="csharp-editor-fold">
          <span className="stt-cs-fold-icon" aria-hidden="true">{editorOpen ? "▾" : "◂"}</span>
          {editorOpen ? "إخفاء البرنامج" : "البرنامج (" + lineCount + " سطرًا) — اضغط لعرضه وتعديله"}
        </button>
      )}
      <div id={programId} className="stt-cs-program" hidden={showing && !editorOpen} data-testid="csharp-editor-program">
        <CodingEditor value={source} onChange={v => { setSource(v); setCopied(""); }} language="csharp" label="كود C#" maxBytes={SOURCE_MAX_BYTES} minRows={full ? 24 : 10}
          onRun={onRunKey} lineMarks={lineMarks} errors={canRun ? errors : undefined} reveal={reveal ?? undefined} />
      </div>
      <div className="stt-row stt-cs-actions">
        <button type="button" className="stt-btn" onClick={copy} disabled={!source.trim()}>نسخ الكود</button>
        <span className="stt-hint" role="status" data-testid="csharp-copy-status">{copied === "ok" ? "نُسخ الكود. الصقه في مكان الإجابة (Ctrl+V)." : copied === "failed" ? "تعذّر النسخ تلقائيًا؛ حدّد الكود وانسخه بـ Ctrl+C." : ""}</span>
      </div>
      {canRun && availability === "down" ? (
        <div className="stt-row stt-cs-actions">
          <p className="stt-hint" role="note" data-testid="csharp-runner-down">تشغيل الكود متوقف حاليًا؛ يمكنك الكتابة في المحرر فقط.</p>
          <button type="button" className="stt-btn" onClick={check}>التحقق مرة أخرى</button>
        </div>
      ) : canRun ? (
        <>
          {onDevice && <p className="stt-hint" data-testid="csharp-on-device">يعمل على جهازك: بلا مشغّل وبلا تكلفة. أول تشغيل يحمّل المترجم مرة واحدة (نحو 10 ميغابايت)، ثم يبقى محفوظًا في المتصفح.</p>}
          {/* V14 (docs/enterprise-csharp-visual-lab-plan.md §24): the same lab on a page of its own, which can work offline */}
          {onDevice && typeof location !== "undefined" && location.pathname !== "/lab.html" && (
            <p className="stt-hint"><a href="/lab.html" target="_blank" rel="noopener" data-testid="csharp-offline-lab">مختبر C# في صفحة مستقلة (يعمل بلا إنترنت بعد تنزيله)</a></p>
          )}
          <label className="stt-cs-field" hidden={showing && !editorOpen}>
            <span>المدخلات <small>(كل قيمة في سطر، بترتيب قراءتها بـ <bdi dir="ltr">Console.ReadLine</bdi>)</small></span>
            <textarea className="stt-cs-input" dir="ltr" lang="en" spellCheck={false} autoCapitalize="off" autoCorrect="off" rows={3} value={stdin} onChange={e => setStdin(e.target.value)} />
          </label>
          <div className={"stt-cs-strip" + (showing ? " is-sticky" : "")} data-testid="csharp-run-strip">
          <div className="stt-row stt-cs-actions">
            <button type="button" className="stt-btn is-primary" onClick={run} disabled={availability !== "up" || state.kind === "running" || !source.trim()}>تشغيل</button>
            {runner?.trace && (
              <button type="button" className="stt-btn" onClick={traceRun} disabled={availability !== "up" || state.kind === "running" || !source.trim()}
                title="يشغّل البرنامج خطوة خطوة ويرسم المباني والمتغيّرات">تشغيل مرئي</button>
            )}
            {state.kind === "running" && (
              <button type="button" className="stt-btn is-stop" onClick={stop} data-testid="csharp-stop" title="يوقف البرنامج الآن، مثل حلقة لا تنتهي">إيقاف</button>
            )}
            <button type="button" className="stt-btn" onClick={() => { ctrl.current?.abort(); dispatch({ type: "clear" }); }} disabled={state.kind === "idle"}>مسح الناتج</button>
            <button type="button" className="stt-btn" onClick={() => { setSource(STARTER); }} disabled={source === STARTER}>إعادة القالب</button>
          </div>
          {showing && <div ref={setDock} className="stt-cs-dock" />}
          </div>
          <p className={"stt-cs-status" + (result ? " is-" + result.status : traced ? " is-" + traced.result.status : state.kind === "error" ? " is-error" : state.kind === "stopped" ? " is-stopped" : "")} role="status">{status}</p>
          {needsInput && <p className="stt-cs-hint">البرنامج يقرأ مدخلات (<bdi dir="ltr">Console.ReadLine</bdi>) ولم تكتب شيئًا في مربع المدخلات.</p>}
          {traced && (
            <div className="stt-cs-result">
              {traced.result.clipped && <p className="stt-hint" role="note" data-testid="csharp-trace-clipped">بعض القيم أو المباني أكبر من أن تُرسم كاملة، فعُرض أولها.</p>}
              {traced.result.trace && (
                <Suspense fallback={<p className="stt-hint" role="status">جارٍ تجهيز العرض…</p>}>
                  <LabTraceView trace={traced.result.trace} epoch={traced.epoch} dock={dock} stale={stale} onRerun={traceRun} stderr={traced.result.stderr}
                    breakpoints={breakpoints} onBreakpoints={setBreakpoints} onLine={setShownLine}
                    retrace={(options, signal) => runner!.trace!(traced.source, traced.stdin, signal, options)} />
                </Suspense>
              )}
              {traced.result.stderr && (traced.result.status === "compile-error" || traced.result.status === "runtime-error" || traced.result.status === "trace-unsupported") && <>
                <p className="stt-cs-label">{traced.result.status === "compile-error" ? "رسالة المترجم" : "رسالة الخطأ"}</p>
                {traced.result.status === "compile-error" && messageList}
                <pre className="stt-cs-out is-error" dir="ltr" tabIndex={0} role="region" aria-label="رسالة الخطأ" data-testid="csharp-errors">{traced.result.stderr}</pre>
              </>}
            </div>
          )}
          {result && (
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
          )}
        </>
      ) : (
        <p className="stt-hint" role="note">محرر لكتابة الكود فقط، بلا تشغيل: اكتب الكود هنا ثم انسخه إلى مكان الإجابة.</p>
      )}
    </div>
  );
}
