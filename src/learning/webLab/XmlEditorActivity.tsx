import { useDeferredValue, useMemo, useState } from "react";
import type { LearningActivityProps } from "../activities/engine";
import { childElements, ownText, xmlRecords, type XmlElement } from "./xml/xmlParse";
import { readXmlConfig, runXmlExercise, XML_MAX, type XmlConfig } from "./xml/xmlExercise";
import CodeArea from "./ui/CodeArea";
import ExercisePanel from "./ui/ExercisePanel";
import ResultGrid from "./ui/ResultGrid";
import { countWord, ELEMENTS } from "./ui/countWord";
import { useDone } from "./ui/useDone";
import type { PanelProps } from "./ui/panelProps";
import "./ui/webLab.css";

/**
 * WL — the XML editor itself, used by the learning activity (`simulation / xml-editor / v1`) and by the tool «محرّر XML» of the tool
 * bar. The learner writes an XML document and sees AT ONCE whether it is well-formed — if not, why and on which line (in Arabic) —
 * and, when it is, its TREE; a document that is a list of records is also shown as a TABLE. The text is only ever read by the
 * editor's own parser (xml/xmlParse.ts: no DTD, no entity expansion, no eval); nothing is sent or marked.
 */
export function XmlEditorPanel({ config, title, fullscreen, onEvent, onText }: PanelProps<XmlConfig, string>) {
  const [text, setTextState] = useState(config.starter);
  const setText = (next: string) => { setTextState(next); onText?.(next); };
  const [view, setView] = useState<"tree" | "table">("tree");
  const typed = useDeferredValue(text);
  const run = useMemo(() => runXmlExercise(config, typed), [config, typed]);
  useDone(run.done, () => onEvent("weblab-done", { editor: "xml" }));
  const result = run.result;
  const records = useMemo(() => (result.ok ? xmlRecords(result.root) : null), [result]);
  const showTable = view === "table" && !!records;

  return (
    <div className="weblab" dir="rtl" data-fullscreen={fullscreen ? "" : undefined} data-editor="xml">
      {config.intro && <p className="weblab-intro">{config.intro}</p>}
      <div className="weblab-split">
        <div>
          <CodeArea value={text} onChange={setText} language="xml" label={"محرّر XML: " + title} errorLine={result.ok ? undefined : result.error.line} rows={Math.min(14, Math.max(5, config.starter.split("\n").length + 1))} maxLength={XML_MAX} />
        </div>
        <div aria-live="polite">
          {!result.ok && <p className="weblab-error" role="alert"><strong>السطر {result.error.line}:</strong> {result.error.message}</p>}
          {result.ok && (
            <>
              <p className="weblab-ok">✓ الوثيقة سليمة (well-formed)، فيها {countWord(result.elements, ELEMENTS)}، والجذر <span className="weblab-code-inline">&lt;{result.root.name}&gt;</span>.</p>
              {records && (
                <div className="weblab-tabs" role="group" aria-label="طريقة العرض">
                  <button type="button" className="weblab-tab" aria-pressed={!showTable} onClick={() => setView("tree")}>شجرة</button>
                  <button type="button" className="weblab-tab" aria-pressed={showTable} onClick={() => setView("table")}>جدول</button>
                </div>
              )}
              {showTable
                ? <ResultGrid columns={records.columns.map(c => (c.startsWith("@") ? c.slice(1) + " (خاصية)" : c))} rows={records.rows} caption={"السجلّات <" + records.record + "> كجدول"} />
                : <div className="weblab-tree" tabIndex={0} role="group" aria-label="شجرة الوثيقة"><ul><Node el={result.root} /></ul></div>}
            </>
          )}
        </div>
      </div>
      <ExercisePanel goals={config.goals} met={run.goals} hints={config.hints}
        solution={config.solution ? <pre className="weblab-solution-code">{config.solution}</pre> : undefined}
        onEvent={onEvent} />
    </div>
  );
}

function Node({ el }: { el: XmlElement }) {
  const kids = childElements(el);
  const text = ownText(el);
  return (
    <li>
      <span className="weblab-node-name">{el.name}</span>
      {el.attributes.map(a => <span className="weblab-node-attr" key={a.name}>{a.name}="{a.value}"</span>)}
      {text && <span className="weblab-node-text" dir="auto">{text}</span>}
      {!text && !kids.length && <span className="weblab-node-empty">(فارغ)</span>}
      {kids.length > 0 && <ul>{kids.map((k, i) => <Node el={k} key={i} />)}</ul>}
    </li>
  );
}

/**
 * WL (docs/enterprise-883589-web-languages-plan.md) — `simulation / xml-editor / v1`: one XML editor block of a lesson. The block's
 * config is read strictly (anything unexpected → «غير متوفر»); the editor itself is XmlEditorPanel.
 */
export default function XmlEditorActivity({ block, commands, emit, fullscreen }: LearningActivityProps) {
  const config = useMemo(() => readXmlConfig(block.config), [block.config]);
  if (!config) return <p className="weblab-empty" role="note">هذا النشاط التفاعلي غير متوفر حاليًا.</p>;
  return <XmlEditorPanel key={commands.reset} config={config} title={block.title} fullscreen={fullscreen} onEvent={(name, detail) => emit({ type: "interaction", activityId: block.id, name, detail })} />;
}
