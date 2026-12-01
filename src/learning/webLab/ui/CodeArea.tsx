import { useMemo, useRef, type KeyboardEvent } from "react";
import { highlight, type CodeLanguage } from "./highlight";

/**
 * WL — the editors' code box: a plain <textarea> (what the learner types, on a desktop and on a phone alike) over a coloured copy of
 * the same text, with line numbers. Left-to-right always (code), whatever the page's direction. No autocomplete and no correction:
 * the learner writes the code. Enter keeps the indentation of the line above; Tab is left alone, so the keyboard can leave the box.
 */
type Props = {
  value: string; onChange: (next: string) => void; language: CodeLanguage; label: string;
  /** A line to mark in the margin (where the engine found the mistake). */
  errorLine?: number; rows?: number; maxLength: number; readOnly?: boolean; id?: string;
};

export default function CodeArea({ value, onChange, language, label, errorLine, rows = 6, maxLength, readOnly = false, id }: Props) {
  const back = useRef<HTMLPreElement>(null);
  const gutter = useRef<HTMLDivElement>(null);
  const pieces = useMemo(() => highlight(language, value), [language, value]);
  const lines = value.split("\n").length;
  const shown = Math.max(rows, Math.min(lines, 22));

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter" || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || readOnly) return;
    const el = e.currentTarget;
    const start = el.selectionStart, end = el.selectionEnd;
    const lineStart = value.lastIndexOf("\n", start - 1) + 1;
    const indent = /^[ \t]*/.exec(value.slice(lineStart, start))![0];
    if (!indent) return;
    e.preventDefault();
    const next = (value.slice(0, start) + "\n" + indent + value.slice(end)).slice(0, maxLength);
    onChange(next);
    const caret = Math.min(start + 1 + indent.length, next.length);
    queueMicrotask(() => { el.selectionStart = el.selectionEnd = caret; });
  };

  return (
    <div className="weblab-code" dir="ltr" data-language={language} style={{ ["--weblab-rows" as string]: String(shown) }}>
      <div className="weblab-code-gutter" ref={gutter} aria-hidden="true">
        {Array.from({ length: lines }, (_, i) => <span key={i} data-error={errorLine === i + 1 ? "true" : undefined}>{i + 1}</span>)}
      </div>
      <div className="weblab-code-body">
        <pre className="weblab-code-back" ref={back} aria-hidden="true">
          {pieces.map(([cls, text], i) => (cls ? <span key={i} className={"weblab-t-" + cls}>{text}</span> : text))}
          {"\n"}
        </pre>
        <textarea
          id={id} className="weblab-code-input" dir="ltr" value={value} readOnly={readOnly} aria-label={label} maxLength={maxLength}
          spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" wrap="off"
          onChange={e => onChange(e.target.value)} onKeyDown={onKeyDown}
          onScroll={e => {
            if (back.current) { back.current.scrollTop = e.currentTarget.scrollTop; back.current.scrollLeft = e.currentTarget.scrollLeft; }
            if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop;
          }}
        />
      </div>
    </div>
  );
}
