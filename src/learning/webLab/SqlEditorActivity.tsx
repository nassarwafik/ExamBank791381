import { useDeferredValue, useMemo, useState } from "react";
import type { LearningActivityProps } from "../activities/engine";
import { describeDatabase, tableSnapshot, type StatementResult } from "./sql/engine";
import { freshChequeDb } from "./sql/chequeDb.build";
import { readSqlConfig, injectedSql, runSqlExercise, SQL_MAX, type SqlConfig, type SqlRun } from "./sql/sqlExercise";
import CodeArea from "./ui/CodeArea";
import ExercisePanel from "./ui/ExercisePanel";
import ResultGrid from "./ui/ResultGrid";
import { countWord, ROWS } from "./ui/countWord";
import { useDone } from "./ui/useDone";
import type { PanelProps } from "./ui/panelProps";
import "./ui/webLab.css";

/**
 * WL — the SQL editor itself, used by the learning activity (`simulation / sql-editor / v1`) and by the tool «محرّر SQL» of the tool
 * bar. The learner writes SQL and sees the result AT ONCE, on the training database «ChequeDB» (five tables). Every change of the
 * text runs the whole script again on a FRESH copy of the database in the teaching engine (sql/engine.ts) — in this page, on this
 * device: nothing is sent or marked, and what is typed is only ever read by the engine's closed grammar (no eval). A mistake is said
 * in Arabic with its line; the last good result stays under it, dimmed. An exercise's goals are ticked as they come true.
 * `onText` (the tool bar in a book) is told the text so it can keep a draft on this device; the activity passes none.
 */

const VERB: Record<"insert" | "update" | "delete", [string, string, string]> = { insert: ["INSERT", "أُضيف", "لم يُضف أيّ صف"], update: ["UPDATE", "تغيّر", "لم يتغيّر أيّ صف"], delete: ["DELETE", "حُذف", "لم يُحذف أيّ صف"] };
const nowText = () => { const d = new Date(); const p = (n: number) => String(n).padStart(2, "0"); return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes()) + ":00"; };

export function SqlEditorPanel({ config, title, fullscreen, onEvent, onText }: PanelProps<SqlConfig, string>) {
  const [text, setTextState] = useState(config.inject ? config.inject.value : config.starter);
  const setText = (next: string) => { setTextState(next); onText?.(next); };
  const [now] = useState(nowText);
  const typed = useDeferredValue(text);
  const sql = config.inject ? injectedSql(config.inject, typed) : typed;
  const run = useMemo(() => runSqlExercise(config, sql, now), [config, sql, now]);
  // the last run that had no mistake: kept under the message while the learner is in the middle of a word
  const [good, setGood] = useState<SqlRun | null>(null);
  if (!run.result.error && good !== run) setGood(run);
  const shown = run.result.error ? good : run;
  useDone(run.done, () => onEvent("weblab-done", { editor: "sql" }));
  const schema = useMemo(() => describeDatabase(freshChequeDb()), []);
  const empty = !sql.trim();
  const error = run.result.error;

  return (
    <div className="weblab" dir="rtl" data-fullscreen={fullscreen ? "" : undefined} data-editor="sql">
      {config.intro && <p className="weblab-intro">{config.intro}</p>}
      {config.schema && (
        <details className="weblab-schema">
          <summary>جداول قاعدة البيانات ChequeDB (عددها {schema.length})</summary>
          <div className="weblab-schema-tables">
            {schema.map(t => (
              <div className="weblab-schema-table" key={t.name}>
                <p className="weblab-schema-name">{t.name} <small>({t.rowCount})</small></p>
                <ul className="weblab-schema-cols">
                  {t.columns.map(c => (
                    <li key={c.name} data-key={c.primaryKey ? "pk" : c.references ? "fk" : undefined} title={c.references ? "→ " + c.references : undefined}>
                      <span className="weblab-schema-col">{c.primaryKey ? "🔑 " : c.references ? "🔗 " : ""}{c.name}</span>
                      <span className="weblab-schema-type">{c.type}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="weblab-schema-legend">🔑 مفتاح أساسي · 🔗 مفتاح أجنبي (يشير إلى جدول آخر) · العدد بين قوسين: عدد الصفوف</p>
        </details>
      )}
      <div className="weblab-split">
        <div>
          {config.inject ? (
            <>
              <label className="weblab-inject">
                <span className="weblab-label">{config.inject.label}</span>
                <input className="weblab-input" type="text" value={text} maxLength={200} spellCheck={false} autoComplete="off" autoCapitalize="off" onChange={e => setText(e.target.value)} />
              </label>
              <p className="weblab-label">الاستعلام الذي يبنيه البرنامج من هذا النص:</p>
              <CodeArea value={sql} onChange={() => {}} language="sql" label="الاستعلام المبني" rows={3} maxLength={SQL_MAX} readOnly />
            </>
          ) : (
            <CodeArea value={text} onChange={setText} language="sql" label={"محرّر SQL: " + title} errorLine={error?.line} rows={Math.min(12, Math.max(4, config.starter.split("\n").length + 1))} maxLength={SQL_MAX} />
          )}
        </div>
        <div aria-live="polite">
          {error && <p className="weblab-error" role="alert"><strong>السطر {error.line}:</strong> {error.message}</p>}
          {empty && <p className="weblab-result-caption">اكتب أمر SQL في المحرّر، والنتيجة تظهر هنا مباشرة.</p>}
          {shown && !empty && (
            <div className="weblab-output" data-stale={error ? "true" : undefined}>
              {error && shown.result.results.length > 0 && <p className="weblab-result-caption">آخر نتيجة صحيحة:</p>}
              {shown.result.results.map((r, i) => <Result key={i} r={r} n={shown.result.results.length > 1 ? i + 1 : 0} />)}
              {shown.changedTables.map(name => {
                const t = tableSnapshot(shown.db, name, 60);
                return t ? <ResultGrid key={name} columns={t.columns} rows={t.rows} numeric={t.numeric} total={t.total} max={60} caption={"الجدول " + name + " بعد التنفيذ"} /> : null;
              })}
              {shown.result.warnings.map((w, i) => <p className="weblab-warn" key={i}>{w}</p>)}
            </div>
          )}
        </div>
      </div>
      <ExercisePanel goals={config.goals} met={run.goals} hints={config.hints}
        solution={config.solution ? <pre className="weblab-solution-code">{config.solution}</pre> : undefined}
        onEvent={onEvent} />
    </div>
  );
}

function Result({ r, n }: { r: StatementResult; n: number }) {
  const which = n ? "الأمر " + n + ": " : "";
  if (r.kind === "rows") return <ResultGrid columns={r.columns} rows={r.rows} numeric={r.numeric} caption={which + "النتيجة"} />;
  if (r.kind === "changed") {
    return (
      <>
        <p className="weblab-ok">{which}<span className="weblab-code-inline">{VERB[r.verb][0]}</span> — {r.count === 0 ? VERB[r.verb][2] : VERB[r.verb][1] + " " + countWord(r.count, ROWS)} في الجدول <span className="weblab-code-inline">{r.table}</span>.</p>
        {r.warning && <p className="weblab-warn">⚠ {r.warning}</p>}
      </>
    );
  }
  return <p className="weblab-ok">{which}{r.message}</p>;
}

/**
 * WL (docs/enterprise-883589-web-languages-plan.md) — `simulation / sql-editor / v1`: one SQL editor block of a lesson. The block's
 * config is read strictly (anything unexpected → «غير متوفر»); the editor itself is SqlEditorPanel. Nothing is stored; the events
 * it emits carry a status only, never what was typed. The shell's reset brings the first text back (a new panel).
 */
export default function SqlEditorActivity({ block, commands, emit, fullscreen }: LearningActivityProps) {
  const config = useMemo(() => readSqlConfig(block.config), [block.config]);
  if (!config) return <p className="weblab-empty" role="note">هذا النشاط التفاعلي غير متوفر حاليًا.</p>;
  return <SqlEditorPanel key={commands.reset} config={config} title={block.title} fullscreen={fullscreen} onEvent={(name, detail) => emit({ type: "interaction", activityId: block.id, name, detail })} />;
}
