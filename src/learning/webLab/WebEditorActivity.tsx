import { useDeferredValue, useMemo, useState } from "react";
import type { LearningActivityProps } from "../activities/engine";
import { buildPreview, type WebFiles } from "./web/webPreview";
import { readWebConfig, runWebExercise, WEB_MAX, type WebConfig } from "./web/webExercise";
import CodeArea from "./ui/CodeArea";
import ExercisePanel from "./ui/ExercisePanel";
import { useDone } from "./ui/useDone";
import type { PanelProps } from "./ui/panelProps";
import "./ui/webLab.css";

/**
 * WL (docs/enterprise-883589-web-languages-plan.md §5) — the HTML + CSS editor itself, used by the learning activity (`simulation /
 * web-editor / v1`) and by the tool «محرّر HTML و CSS» of the tool bar. The learner writes HTML (and CSS, in its own file style.css)
 * and sees the page AT ONCE. The page is drawn by the browser inside an <iframe sandbox=""> written from text: no script runs in it,
 * it has no origin, sends no form, opens no window and fetches nothing (web/webPreview.ts cleans the document and writes a
 * `default-src 'none'` policy first). The notes under it name a beginner's mistakes in Arabic. Nothing is sent or marked; goals are
 * checked on the STRUCTURE of what was written, never on the drawn page.
 */
export function WebEditorPanel({ config, title, fullscreen, onEvent, onText, startFile = "html" }: PanelProps<WebConfig, WebFiles> & { startFile?: "html" | "css" }) {
  const hasCss = config.css !== undefined;
  const [html, setHtmlState] = useState(config.html);
  const [css, setCssState] = useState(config.css ?? "");
  const setHtml = (next: string) => { setHtmlState(next); onText?.({ html: next, css }); };
  const setCss = (next: string) => { setCssState(next); onText?.({ html, css: next }); };
  // the file shown first: the tool bar opens style.css after it loaded a ready theme (WL-T)
  const [file, setFile] = useState<"html" | "css">(hasCss ? startFile : "html");
  const [width, setWidth] = useState<"desktop" | "phone">("desktop");
  const typedHtml = useDeferredValue(html), typedCss = useDeferredValue(css);
  const files = useMemo(() => ({ html: typedHtml, css: typedCss }), [typedHtml, typedCss]);
  const preview = useMemo(() => buildPreview(files), [files]);
  const run = useMemo(() => runWebExercise(config, files), [config, files]);
  useDone(run.done, () => onEvent("weblab-done", { editor: "web" }));
  const notes = [...run.notes, ...preview.notes];
  const errorLine = (which: "html" | "css") => notes.find(n => n.level === "error" && n.line > 0 && n.message.startsWith("style.css") === (which === "css"))?.line;
  const rows = Math.min(16, Math.max(6, (file === "html" ? config.html : config.css ?? "").split("\n").length + 1));

  return (
    <div className="weblab" dir="rtl" data-fullscreen={fullscreen ? "" : undefined} data-editor="web">
      {config.intro && <p className="weblab-intro">{config.intro}</p>}
      <div className="weblab-split">
        <div>
          {hasCss && (
            <div className="weblab-tabs" role="group" aria-label="الملف">
              <button type="button" className="weblab-tab weblab-tab-file" aria-pressed={file === "html"} onClick={() => setFile("html")}>index.html</button>
              <button type="button" className="weblab-tab weblab-tab-file" aria-pressed={file === "css"} onClick={() => setFile("css")}>style.css</button>
            </div>
          )}
          {file === "html" || !hasCss
            ? <CodeArea key="html" value={html} onChange={setHtml} language="html" label={"محرّر HTML: " + title} errorLine={errorLine("html")} rows={rows} maxLength={WEB_MAX} />
            : <CodeArea key="css" value={css} onChange={setCss} language="css" label={"محرّر CSS: " + title} errorLine={errorLine("css")} rows={rows} maxLength={WEB_MAX} />}
        </div>
        <div>
          <div className="weblab-preview">
            <div className="weblab-tabs">
              <p className="weblab-label">المعاينة: هكذا يعرض المتصفّح صفحتك</p>
              <span className="weblab-spacer" />
              {hasCss && (
                <span role="group" aria-label="عرض المعاينة" className="weblab-tabs">
                  <button type="button" className="weblab-tab" aria-pressed={width === "desktop"} onClick={() => setWidth("desktop")}>حاسوب</button>
                  <button type="button" className="weblab-tab" aria-pressed={width === "phone"} onClick={() => setWidth("phone")}>هاتف</button>
                </span>
              )}
            </div>
            <div className="weblab-frame-wrap" data-width={width}>
              <iframe className="weblab-frame" title={"معاينة الصفحة: " + title} sandbox="" referrerPolicy="no-referrer" srcDoc={preview.srcdoc} style={{ height: fullscreen ? Math.max(config.height, 420) : config.height }} />
            </div>
          </div>
          {notes.length > 0 && (
            <ul className="weblab-notes" aria-live="polite">
              {notes.map((n, i) => <li key={i} className={n.level === "error" ? "weblab-error" : "weblab-warn"}>{n.line > 0 && <strong>السطر {n.line}: </strong>}{n.message}</li>)}
            </ul>
          )}
        </div>
      </div>
      <ExercisePanel goals={config.goals} met={run.goals} hints={config.hints}
        solution={config.solution ? (
          <>
            <pre className="weblab-solution-code">{config.solution.html}</pre>
            {config.solution.css.trim() && <><p className="weblab-solution-title weblab-tab-file">style.css</p><pre className="weblab-solution-code">{config.solution.css}</pre></>}
          </>
        ) : undefined}
        onEvent={onEvent} />
    </div>
  );
}

/**
 * WL (docs/enterprise-883589-web-languages-plan.md) — `simulation / web-editor / v1`: one HTML + CSS editor block of a lesson. The
 * block's config is read strictly (anything unexpected → «غير متوفر»); the editor itself is WebEditorPanel.
 */
export default function WebEditorActivity({ block, commands, emit, fullscreen }: LearningActivityProps) {
  const config = useMemo(() => readWebConfig(block.config), [block.config]);
  if (!config) return <p className="weblab-empty" role="note">هذا النشاط التفاعلي غير متوفر حاليًا.</p>;
  return <WebEditorPanel key={commands.reset} config={config} title={block.title} fullscreen={fullscreen} onEvent={(name, detail) => emit({ type: "interaction", activityId: block.id, name, detail })} />;
}
