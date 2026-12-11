import { useCSharpOpener } from "../../studentTools/csharpEditorHandoff";

/**
 * CS-B1 / CS-B2 (docs/enterprise-csharp-simulator-to-editor-csb.md; owner request 2026-12-11) — «افتح في محرر C#» under a trace of the
 * book: the button and one line of what it does. Shown only where the page's tool bar holds a C# editor that runs (a course book;
 * never an exam — its tool bar provides no opener) and the trace has a program the editor can run (`source`). A COPY opens there,
 * with the input the trace was recorded with; the trace stays as it is. Text only crosses over: no editor code is loaded here.
 * `onOpen` runs first (the solution window closes itself; an activity records the press).
 * CS-B3 (§10): a «مختبر المبنى» has no program of its own — what opens is a starter that builds its first structure, and the line
 * under the button says so (`note`).
 */
export const TRACE_TO_EDITOR_NOTE = "نسخة من هذا البرنامج للتجربة: شغّله وغيّره كما تشاء. المحاكاة هنا لا تتغيّر.";
export default function TraceToEditor({ source, stdin, onOpen, note = TRACE_TO_EDITOR_NOTE }: { source: string | undefined; stdin?: string; onOpen?: () => void; note?: string }) {
  const open = useCSharpOpener();
  if (!open || !source) return null;
  return (
    <p className="learning-trace-toeditor" data-testid="trace-to-editor">
      <button type="button" className="learning-trace-btn" onClick={() => { onOpen?.(); open({ source, ...(stdin !== undefined ? { stdin } : {}) }); }}>افتح في محرر C#</button>
      <span className="learning-trace-toeditor-note">{note}</span>
    </p>
  );
}
