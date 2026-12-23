import { lazy, Suspense, useCallback, useEffect, useId, useRef, useState } from "react";
import { tokenizeCSharp } from "./csharpTokens";
import { arabicCount, type ArabicCountForms } from "../arabicCount";
import type { CodeRunAccess } from "../run/runClient";
import { runnableList } from "../run/runAccess";
import { traceList, traceSteps, type TraceState } from "../run/traceClient";
import { solveList, solveRun, solveCheck, solveSolution, type SolveView } from "../run/solveClient";
import { editorProgram, useCSharpOpener, type BookExample } from "../../studentTools/csharpEditorHandoff";
import { useRuntimeOpener } from "../../studentTools/runtimeEditorHandoff";

// 899371 P1 (docs/enterprise-899371-learning-plan.md §13) — the C# program panel of the Reader's `code` block, loaded LAZILY by
// CodeBlockView only when a page has a C# block (it keeps the tokenizer out of the Reader's first-load graph, budget 40 KB):
//   • the code is shown EXACTLY: <code> holds the tokens of csharpTokens.ts as text spans, which join back to the block's code;
//   • line numbers sit in a gutter OUTSIDE <code>, hidden from assistive technology and left out of a text selection;
//   • the panel is focusable and named («كود C#، 5 أسطر») so a keyboard user can scroll a long line;
//   • «نسخ الكود» copies the block's code (not the rendered text), and a status line says whether it worked.
//   • 899371 P8 (plan §21) — «جرّب الكود»: when the host gives a run transport and the SERVER lists this block as runnable for this
//     learner (one request per course, shared by every block), a button opens the editable copy (CodeRunPanel.tsx, its own lazy
//     chunk). The book's code above it never changes.
//   • 899371 enrichment P13 (plan §9) — «شاهد التنفيذ خطوة بخطوة»: when the SERVER lists a recorded trace of this block for this learner
//     (an exercise: shown, and watchable once answered; a book question: only once the teacher opened its module), a button opens the
//     trace (CodeTracePanel.tsx, its own lazy chunk; the steps come from the server on demand).
//   • 899371 enrichment P14 (plan §11) — «حلّ وافحص»: when the SERVER lists this block as the starter of a writing question, a button
//     opens the editor, the check and the solution card (SolvePanel.tsx, its own lazy chunk).

/** Where a run goes: the host's session access and the block's place in the course. */
export type CodeRunTarget = { access: CodeRunAccess; courseId: string; pageId: string; blockId: string };
const CodeRunPanel = lazy(() => import("./CodeRunPanel"));
const CodeTracePanel = lazy(() => import("./CodeTracePanel"));
const SolvePanel = lazy(() => import("./SolvePanel"));
/** The writing question this block starts, as the server lists it for this learner (null until it says so; null on any failure).
 *  Only a starter block (the converter's `…-solve-qN`) asks: a page without one sends no request. */
function useSolve(run: CodeRunTarget | undefined): { view: SolveView; available: boolean } | null {
  const [state, setState] = useState<{ view: SolveView; available: boolean } | null>(null);
  useEffect(() => {
    if (!run || !/-solve-q\d+$/.test(run.blockId)) return;
    let alive = true;
    solveList(run.access, run.courseId)
      .then(r => { const v = r.questions[run.pageId + "/" + run.blockId]; if (alive) setState(v ? { view: v, available: r.available === true } : null); })
      .catch(() => { if (alive) setState(null); });
    return () => { alive = false; };
  }, [run?.access, run?.courseId, run?.pageId, run?.blockId]);   // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}
/** Whether the server lists a trace of this block for this learner (null until it says so; null on any failure). */
function useTrace(run: CodeRunTarget | undefined): TraceState | null {
  const [state, setState] = useState<TraceState | null>(null);
  useEffect(() => {
    if (!run) return;
    let alive = true;
    traceList(run.access, run.courseId)
      .then(r => { if (alive) setState(r.traces[run.pageId + "/" + run.blockId] ?? null); })
      .catch(() => { if (alive) setState(null); });
    return () => { alive = false; };
  }, [run?.access, run?.courseId, run?.pageId, run?.blockId]);   // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}
/** Whether the server lets this learner run this block (false until it says so; false on any failure). */
function useRunnable(run: CodeRunTarget | undefined): boolean {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (!run) return;
    let alive = true;
    runnableList(run.access, run.courseId)
      .then(r => { if (alive) setOk(r.available === true && (r.blocks[run.pageId] || []).includes(run.blockId)); })
      .catch(() => { if (alive) setOk(false); });
    return () => { alive = false; };
  }, [run?.access, run?.courseId, run?.pageId, run?.blockId]);   // eslint-disable-line react-hooks/exhaustive-deps
  return ok;
}

const LINES: ArabicCountForms = { zero: "بلا أسطر", one: "سطر واحد", two: "سطران", few: "{n} أسطر", many: "{n} سطرًا", other: "{n} سطر" };
const COPIED = "تم نسخ الكود";
const COPY_FAILED = "تعذّر النسخ، حدّد الكود وانسخه يدويًا";

/** `place` (V27a): the example's page and block — «افتح في محرر C#» hands a copy of its program to the tool bar's C# editor, while the
 *  page's tool bar offers one that runs (csharpEditorHandoff.ts). CS-B1: the copy is a program the editor can run — an example printed
 *  as bare statements arrives inside `static void Main()` (`editorProgram`); the code shown and copied here stays as printed. */
export default function CSharpCodePanel({ code, run, place }: { code: string; run?: CodeRunTarget; place?: BookExample }) {
  const openInEditor = useCSharpOpener();
  // RT2 — «حلّل زمن التشغيل»: in the chapter «تحليل نجاعة الألغوريثمات», while the book's tool bar offers «محرّر زمن التشغيل»
  const analyseRuntime = useRuntimeOpener(place?.pageId);
  const [status, setStatus] = useState("");
  const runnable = useRunnable(run);
  const [trying, setTrying] = useState(false);
  const traceState = useTrace(run);
  const solve = useSolve(run);
  const [solving, setSolving] = useState(false);
  const solvePanelId = useId();
  const [watching, setWatching] = useState(false);
  const panelId = useId();
  const tracePanelId = useId();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const lineCount = code.split("\n").length;
  const copy = useCallback(async () => {
    let ok = false;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") { await navigator.clipboard.writeText(code); ok = true; }
    } catch { ok = false; }
    setStatus(ok ? COPIED : COPY_FAILED);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setStatus(""), 4000);
  }, [code]);
  const panel = (
    <div className="learning-reader-codewrap is-csharp">
      <div className="learning-reader-code-bar">
        <span className="learning-reader-code-lang" dir="ltr" lang="en">C#</span>
        <span className="learning-reader-code-status" role="status">{status}</span>
        {runnable && run && <button type="button" className="learning-reader-code-copy learning-reader-code-try" aria-expanded={trying} aria-controls={trying ? panelId : undefined} onClick={() => setTrying(t => !t)}>{trying ? "إغلاق التجربة" : "جرّب الكود"}</button>}
        {solve && run && <button type="button" className="learning-reader-code-copy learning-reader-code-solve" aria-expanded={solving} aria-controls={solving ? solvePanelId : undefined} onClick={() => setSolving(v => !v)}>{solving ? "إغلاق المحرر" : "حلّ وافحص"}</button>}
        {traceState && run && <button type="button" className="learning-reader-code-copy learning-reader-code-trace" aria-expanded={watching} aria-controls={watching ? tracePanelId : undefined} title={traceState === "answer-first" ? "بعد أن تجيب عن التمرين" : undefined} onClick={() => setWatching(w => !w)}>{watching ? "إغلاق التنفيذ" : "شاهد التنفيذ خطوة بخطوة"}</button>}
        {openInEditor && place && <button type="button" className="learning-reader-code-copy learning-reader-code-editor" onClick={() => openInEditor({ source: editorProgram(code), example: place })}
          title="يفتح نسخة من هذا المثال في محرر C# بصندوق الأدوات، حيث «تشغيل مرئي» وجدول التتبّع">افتح في محرر C#</button>}
        {analyseRuntime && <button type="button" className="learning-reader-code-copy learning-reader-code-runtime" onClick={() => analyseRuntime(code)}
          title="يفتح نسخة من هذا المثال في «محرّر زمن التشغيل» بصندوق الأدوات: عدّ العمليات في كل سطر، دالّة زمن التشغيل ودرجة النجاعة">حلّل زمن التشغيل</button>}
        <button type="button" className="learning-reader-code-copy" onClick={copy}>نسخ الكود</button>
      </div>
      <pre className="learning-reader-code" dir="ltr" tabIndex={0} aria-label={"كود C#، " + arabicCount(lineCount, LINES)}>
        <span className="learning-reader-code-gutter" aria-hidden="true">{Array.from({ length: lineCount }, (_, i) => String(i + 1)).join("\n")}</span>
        <code dir="ltr" className="lang-csharp">{tokenizeCSharp(code).map((t, i) => (t.kind === "plain" ? <span key={i}>{t.text}</span> : <span key={i} className={"cs-tok-" + t.kind}>{t.text}</span>))}</code>
      </pre>
    </div>
  );
  // The same tree shape open or closed, so the toggle keeps its focus.
  return (
    <>
      {panel}
      {solving && solve && run && (
        <Suspense fallback={<p className="learning-run-loading" role="status">جارٍ فتح المحرر…</p>}>
          <SolvePanel id={solvePanelId} courseId={run.courseId} view={solve.view} available={solve.available} learner={run.access.learner}
            run={(a, stdin) => solveRun(run.access, run.courseId, solve.view.questionId, a, stdin)}
            check={a => solveCheck(run.access, run.courseId, solve.view.questionId, a)}
            solution={() => solveSolution(run.access, run.courseId, solve.view.questionId)} />
        </Suspense>
      )}
      {watching && traceState && run && (
        <Suspense fallback={<p className="learning-run-loading" role="status">جارٍ فتح التنفيذ…</p>}>
          <CodeTracePanel id={tracePanelId} target={run} load={() => traceSteps(run.access, run.courseId, run.pageId, run.blockId)}
            refresh={() => { void traceList(run.access, run.courseId, true).catch(() => undefined); }} />
        </Suspense>
      )}
      {trying && runnable && run && (
        <Suspense fallback={<p className="learning-run-loading" role="status">جارٍ فتح التجربة…</p>}>
          <CodeRunPanel id={panelId} code={code} target={run} />
        </Suspense>
      )}
    </>
  );
}
