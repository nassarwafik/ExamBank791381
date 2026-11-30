import { useEffect, useId, useRef, useState, type ChangeEvent, type KeyboardEvent, type ReactNode } from "react";
import "./networkCli.css";

// Phase 20B — the accessible terminal SURFACE shared by every device CLI (extracted unchanged from the 18C NetworkCliTerminal, which now
// renders through it): a transcript, the live prompt and ONE text input; Enter executes through the caller's `onSubmit` (default
// prevented: never a form submission), ArrowUp / ArrowDown recall the history, the screen scrolls on its own, focus is visible,
// `disabled` turns it read-only with an explicit notice. The island is LTR inside an RTL page. Nothing here executes anything — the
// caller runs its own pure engine (networkCli@1 switch, router CLI v1) and hands back the entries; this component knows no device.
//
// CLI-R1 — optional, view-only typing help (`assist`, given by the switch CLI of networkTopology@2): Tab completes the line (and moves
// focus as usual when there is nothing to complete or the line is empty), «?» shows what may come next without running anything, and a
// result's `suggestion` («هل تقصد…؟») is offered with «استخدمها», which only puts it on the input line. Nothing here records a command.
export type CliTranscriptEntry = { input: string; prompt: string; result: { status: string; output: readonly string[]; hint?: string; suggestion?: string } };
export type CliAssist = {
  /** Tab: the completed line and, when several words fit, the words. */
  complete: (line: string) => { line: string; options: readonly string[] };
  /** «?»: the lines to show for what may come next on this line. */
  help: (line: string) => readonly string[];
};
export type CliTerminalSurfaceProps = {
  prompt: string;
  /** Arabic label of the current mode (announced with the input). */
  modeLabel: string;
  /** The device identity shown in the title bar (e.g. "switch", "R1"). */
  deviceName: string;
  entries: readonly CliTranscriptEntry[];
  onSubmit: (line: string) => void;
  disabled?: boolean;
  label: string;
  /** Commands still accepted before the bounded history is full. */
  remaining: number;
  /** The bounded history size (shown when the history is full). */
  maxCommands: number;
  /** Maximum characters of one line. */
  inputChars: number;
  readOnlyNote?: string;
  /** A transient message (e.g. a refused over-long line) shown under the input. */
  notice?: string;
  /** The device-specific note in the status line. */
  footnote: ReactNode;
  testId?: string;
  assist?: CliAssist;
};

export default function CliTerminalSurface({ prompt, modeLabel, deviceName, entries, onSubmit, disabled, label, remaining, maxCommands, inputChars, readOnlyNote, notice, footnote, testId, assist }: CliTerminalSurfaceProps) {
  const [draft, setDraft] = useState("");
  const [recall, setRecall] = useState<number | null>(null);
  const [assistLines, setAssistLines] = useState<{ title: string; lines: readonly string[] } | null>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const inputId = "ncli-in-" + uid;
  const full = remaining <= 0;
  const locked = !!disabled || full;

  useEffect(() => { const el = screenRef.current; if (el) el.scrollTop = el.scrollHeight; }, [entries.length]);

  const run = () => {
    if (locked) return;
    const line = draft;
    if (!line.trim()) return;
    onSubmit(line);
    setDraft(""); setRecall(null); setAssistLines(null);
  };
  /** Tab / «إكمال»: true when the line changed or options are shown (then Tab stays in the input). */
  const complete = (): boolean => {
    if (!assist || locked || !draft.trim()) return false;
    const r = assist.complete(draft);
    const changed = r.line !== draft && r.line.length <= inputChars;
    if (changed) { setDraft(r.line); setRecall(null); }
    if (r.options.length) setAssistLines({ title: "الكلمات الممكنة هنا:", lines: r.options.map(o => "  " + o) });
    else if (changed) setAssistLines(null);
    return changed || r.options.length > 0;
  };
  const showHelp = () => { if (assist && !locked) setAssistLines({ title: "? ما يمكن كتابته هنا:", lines: assist.help(draft) }); };
  const takeSuggestion = (s: string) => { if (locked) return; setDraft(s); setRecall(null); setAssistLines(null); inputRef.current?.focus(); };
  const onChange = (e: ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value;
    // «?» as on a real switch: it shows help and is not typed (also when a phone keyboard inserts it instead of sending a key event)
    if (assist && v.length === draft.length + 1 && v.endsWith("?") && v.slice(0, -1) === draft) { showHelp(); return; }
    setDraft(v); setRecall(null);
    if (!v) setAssistLines(null);
  };
  const history = entries.map(e => e.input);
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") { e.preventDefault(); run(); return; }
    if (assist && e.key === "?" && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); showHelp(); return; }
    if (assist && e.key === "Tab" && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) { if (complete()) e.preventDefault(); return; }
    if (e.key === "ArrowUp" && history.length) {
      e.preventDefault();
      const idx = recall === null ? history.length - 1 : Math.max(0, recall - 1);
      setRecall(idx); setDraft(history[idx]);
    } else if (e.key === "ArrowDown" && recall !== null) {
      e.preventDefault();
      const idx = recall + 1;
      if (idx >= history.length) { setRecall(null); setDraft(""); } else { setRecall(idx); setDraft(history[idx]); }
    }
  };

  return (
    <div className="ncli" data-testid={testId}>
      <div className="ncli-terminal" dir="ltr" data-disabled={locked ? "true" : "false"}>
        <div className="ncli-titlebar" aria-hidden="true"><span>SmartAssess · network CLI simulator</span><span>{deviceName}</span></div>
        <div ref={screenRef} className="ncli-screen" role="log" aria-live="polite" aria-label={label + " — شاشة الطرفية"} dir="ltr" data-testid="ncli-screen">
          {entries.length === 0 && <p className="ncli-line ncli-muted">{prompt}</p>}
          {entries.map((e, i) => (
            <div key={i} className="ncli-entry" data-status={e.result.status}>
              <p className="ncli-line"><span className="ncli-prompt">{e.prompt}</span> <span className="ncli-typed">{e.input}</span></p>
              {e.result.output.length > 0 && <pre className="ncli-output">{e.result.output.join("\n")}</pre>}
              {e.result.hint && <p className="ncli-hint" dir="rtl">{e.result.hint}</p>}
              {e.result.suggestion && (
                <p className="ncli-suggest" dir="rtl" data-testid="ncli-suggestion">
                  <span>هل تقصد: <code dir="ltr">{e.result.suggestion}</code>؟</span>
                  {!locked && i === entries.length - 1 && <button type="button" className="ncli-suggest-use" onClick={() => takeSuggestion(e.result.suggestion!)}>استخدمها</button>}
                </p>
              )}
            </div>
          ))}
        </div>
        <div className="ncli-inputrow">
          <label htmlFor={inputId} className="ncli-prompt ncli-liveprompt" data-testid="ncli-prompt">{prompt}</label>
          <input
            ref={inputRef} id={inputId} className="ncli-input" type="text" dir="ltr" value={draft} maxLength={inputChars}
            autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} enterKeyHint="send"
            placeholder={locked ? "" : "اكتب الأمر ثم Enter"} disabled={locked} aria-disabled={locked || undefined}
            aria-label={label + " — سطر الأوامر، الوضع الحالي: " + modeLabel}
            onChange={onChange} onKeyDown={onKeyDown}
          />
          <button type="button" className="ncli-run" onClick={run} disabled={locked || !draft.trim()}>تنفيذ</button>
        </div>
        {assist && !locked && (
          <div className="ncli-assist" dir="rtl">
            <div className="ncli-assist-bar">
              <button type="button" className="ncli-assist-btn" onClick={() => { complete(); inputRef.current?.focus(); }} disabled={!draft.trim()} aria-keyshortcuts="Tab">إكمال <kbd dir="ltr">Tab</kbd></button>
              <button type="button" className="ncli-assist-btn" onClick={() => { showHelp(); inputRef.current?.focus(); }} aria-keyshortcuts="?">الخيارات <kbd dir="ltr">?</kbd></button>
            </div>
            <div role="status" aria-live="polite" data-testid="ncli-assist-out">
              {assistLines && <><p className="ncli-assist-title">{assistLines.title}</p><pre className="ncli-assist-lines" dir="ltr">{assistLines.lines.join("\n")}</pre></>}
            </div>
          </div>
        )}
      </div>
      {notice && <p className="ncli-readonly" role="status">{notice}</p>}
      {disabled && <p className="ncli-readonly" data-testid="ncli-readonly">{readOnlyNote ?? "الطرفية للعرض فقط الآن؛ لا يمكن إدخال أوامر جديدة."}</p>}
      {!disabled && full && <p className="ncli-readonly" role="status">اكتمل الحد الأقصى لعدد الأوامر في هذا السؤال ({maxCommands}). الإعداد الحالي محفوظ ويُقيَّم كما هو.</p>}
      <p className="ncli-status">
        <span>الوضع الحالي: <strong>{modeLabel}</strong></span>
        <span className={remaining <= 20 ? "is-warn" : undefined}>الأوامر المتبقية: {remaining}</span>
        <span>{footnote}</span>
      </p>
    </div>
  );
}
