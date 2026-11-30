import { useEffect, useId, useRef, useState, type ChangeEvent, type KeyboardEvent, type ReactNode } from "react";
import "../networkCli/networkCli.css";
import "./net2.css";

// CLI-R1 — the networkTopology@2 device terminal. The shared 18C / 20B surface (src/networkCli/CliTerminalSurface.tsx) is frozen with
// networkCli@1 and networkTopology@1 (src/networkTopologyV1Freeze.20c.test.ts pins its bytes), so v2 renders its own: the same
// transcript, prompt, single input, history (ArrowUp / ArrowDown), LTR island and read-only states, with the same classes, plus an
// optional VIEW-ONLY typing help (`assist`, given by the switch):
//   • Tab completes the line; on an empty line, or when there is nothing to complete, Tab moves focus as usual (no keyboard trap);
//   • «?» shows what may come next and is not typed (also when a phone keyboard inserts it); «إكمال» / «الخيارات» do the same by touch;
//   • a result's `suggestion` («هل تقصد…؟») is offered on the latest line with «استخدمها», which only puts it on the input line.
// Nothing here runs or records a command: the caller's `onSubmit` is the only path to an action.
export type Net2CliEntry = { input: string; prompt: string; result: { status: string; output: readonly string[]; hint?: string; suggestion?: string } };
export type Net2CliAssist = {
  /** Tab: the completed line and, when several words fit, the words. */
  complete: (line: string) => { line: string; options: readonly string[] };
  /** «?»: the lines to show for what may come next on this line. */
  help: (line: string) => readonly string[];
};
export type Net2CliTerminalProps = {
  prompt: string;
  modeLabel: string;
  deviceName: string;
  entries: readonly Net2CliEntry[];
  onSubmit: (line: string) => void;
  disabled?: boolean;
  label: string;
  remaining: number;
  maxCommands: number;
  inputChars: number;
  notice?: string;
  footnote: ReactNode;
  testId?: string;
  assist?: Net2CliAssist;
};

export default function Net2CliTerminal({ prompt, modeLabel, deviceName, entries, onSubmit, disabled, label, remaining, maxCommands, inputChars, notice, footnote, testId, assist }: Net2CliTerminalProps) {
  const [draft, setDraft] = useState("");
  const [recall, setRecall] = useState<number | null>(null);
  const [help, setHelp] = useState<{ title: string; lines: readonly string[] } | null>(null);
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
    setDraft(""); setRecall(null); setHelp(null);
  };
  /** Tab / «إكمال»: true when the line changed or options are shown (then Tab stays in the input). */
  const complete = (): boolean => {
    if (!assist || locked || !draft.trim()) return false;
    const r = assist.complete(draft);
    const changed = r.line !== draft && r.line.length <= inputChars;
    if (changed) { setDraft(r.line); setRecall(null); }
    if (r.options.length) setHelp({ title: "الكلمات الممكنة هنا:", lines: r.options.map(o => "  " + o) });
    else if (changed) setHelp(null);
    return changed || r.options.length > 0;
  };
  const showHelp = () => { if (assist && !locked) setHelp({ title: "ما يمكن كتابته هنا (?):", lines: assist.help(draft) }); };
  const takeSuggestion = (s: string) => { if (locked) return; setDraft(s); setRecall(null); setHelp(null); inputRef.current?.focus(); };
  const history = entries.map(e => e.input);
  const onChange = (e: ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value;
    // «?» as on a real switch: it shows help and is not typed (also when a phone keyboard inserts it instead of sending a key event)
    if (assist && v.length === draft.length + 1 && v.endsWith("?") && v.slice(0, -1) === draft) { showHelp(); return; }
    setDraft(v); setRecall(null);
    if (!v) setHelp(null);
  };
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
                <p className="ncli-hint net2-cli-suggest" dir="rtl" data-testid="ncli-suggestion">
                  <span>هل تقصد: <code dir="ltr">{e.result.suggestion}</code>؟</span>
                  {!locked && i === entries.length - 1 && <button type="button" className="ncli-run" onClick={() => takeSuggestion(e.result.suggestion!)}>استخدمها</button>}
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
          <div className="net2-cli-assist" dir="rtl">
            <div className="net2-cli-assist-bar">
              <button type="button" className="ncli-run" onClick={() => { complete(); inputRef.current?.focus(); }} disabled={!draft.trim()} aria-keyshortcuts="Tab">إكمال <kbd dir="ltr">Tab</kbd></button>
              <button type="button" className="ncli-run" onClick={() => { showHelp(); inputRef.current?.focus(); }} aria-keyshortcuts="?">الخيارات <kbd dir="ltr">?</kbd></button>
            </div>
            <div role="status" aria-live="polite" data-testid="ncli-assist-out">
              {help && <><p className="ncli-hint">{help.title}</p><pre className="ncli-output net2-cli-help" dir="ltr">{help.lines.join("\n")}</pre></>}
            </div>
          </div>
        )}
      </div>
      {notice && <p className="ncli-readonly" role="status">{notice}</p>}
      {disabled && <p className="ncli-readonly" data-testid="ncli-readonly">الطرفية للعرض فقط الآن؛ لا يمكن إدخال أوامر جديدة.</p>}
      {!disabled && full && <p className="ncli-readonly" role="status">اكتمل الحد الأقصى لعدد الأوامر في هذا السؤال ({maxCommands}). الإعداد الحالي محفوظ ويُقيَّم كما هو.</p>}
      <p className="ncli-status">
        <span>الوضع الحالي: <strong>{modeLabel}</strong></span>
        <span className={remaining <= 20 ? "is-warn" : undefined}>الأوامر المتبقية: {remaining}</span>
        <span>{footnote}</span>
      </p>
    </div>
  );
}
