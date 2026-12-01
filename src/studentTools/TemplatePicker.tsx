import { useRef } from "react";
import type { EditorTemplate } from "./webLabTemplates/types";

// WL-T (docs/enterprise-883589-web-languages-plan.md §16) — «قوالب جاهزة» of the tool bar's SQL, XML and HTML + CSS editors: the
// templates in their groups, each a button that loads it into the editor at once. A press folds the list (on a phone it would
// cover the result) and keeps the focus on its heading, inside the tool's panel (Escape still closes the panel). The tool then says
// which template it loaded and offers «تراجع» (the text that was there before comes back): nothing the learner wrote is lost.
export type TemplateList = { kind: string; heading?: string; templates: readonly EditorTemplate[] };

type Props = {
  lists: readonly TemplateList[];
  onPick: (kind: string, t: EditorTemplate) => void;
  /** the title of the template loaded last, while «تراجع» can bring back what was there */
  applied: string | null;
  onUndo: () => void;
  label?: string;
};

export function TemplatePicker({ lists, onPick, applied, onUndo, label = "قوالب جاهزة" }: Props) {
  const details = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);
  const count = lists.reduce((n, l) => n + l.templates.length, 0);
  const fold = () => { if (details.current) details.current.open = false; summary.current?.focus(); };
  return (
    <>
      <details className="stt-tpl" data-testid="weblab-templates" ref={details}>
        <summary ref={summary}>{label} ({count})</summary>
        {lists.map(list => {
          const groups = [...new Set(list.templates.map(t => t.group))];
          return (
            <div key={list.kind} className="stt-tpl-kind">
              {list.heading && <p className="stt-tpl-heading">{list.heading}</p>}
              {groups.map(g => (
                <div key={g} role="group" aria-label={g}>
                  <p className="stt-tpl-group">{g}</p>
                  <ul className="stt-tpl-list">
                    {list.templates.filter(t => t.group === g).map(t => (
                      <li key={t.id}>
                        <button type="button" className="stt-tpl-item" data-template={list.kind + ":" + t.id} onClick={() => { onPick(list.kind, t); fold(); }}>
                          <span className="stt-tpl-title">{t.title}{t.mistake && <span className="stt-tpl-flag"> · فيه خطأ عن قصد</span>}</span>
                          <span className="stt-tpl-note" dir="auto">{t.note}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          );
        })}
      </details>
      {applied && (
        <p className="stt-tpl-status" role="status">
          <span>حُمّل «{applied}» في المحرّر.</span>
          <button type="button" className="stt-btn" onClick={() => { onUndo(); summary.current?.focus(); }}>تراجع</button>
        </p>
      )}
    </>
  );
}
