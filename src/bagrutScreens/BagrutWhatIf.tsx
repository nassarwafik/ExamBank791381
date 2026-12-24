import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { CompiledRules } from "../bagrut/engine";
import { printReport } from "../reports/printReport";
import type { BagrutRecord } from "./bagrutApi";
import { EMPTY_SCENARIO, MAX_SCENARIOS, ROUTE_NOTE, compareScenarios, isEmpty, paperName, planChangeTexts, routeExamText, routeOf, routeTitle, scenarioName, scenarioPlan, scenariosPrint, upToDate, withRoute, type Plan, type Scenario } from "./bagrutScenarios";
import { CERTIFICATE_LABEL, labelOf, reasonText, subjectName } from "./bagrutText";
import { levelFamilies, levelText, parseCell } from "./bagrutView";
import { MAX_ASSUMPTIONS, whatIf, whatIfChoices, type Assumption } from "./bagrutWhatIf";

/**
 * BGR29 — «ماذا لو؟» (design record §43): assumed grades on a student's card, computed on this device by the same engine and rules as
 * the server. Nothing is saved and nothing is sent: the section says so, and the card's real status stays where it was.
 *
 * BGR51 (§66; owner decisions 2026-12-24) — the simulator, for the homeroom teacher and the coordinator only: up to three scenarios side by
 * side, another plan or level tried in a scenario, the shortest route to the certificate, and a sheet to print for the talk with the student.
 */
type Props = { compiled: CompiledRules; record: BagrutRecord; studentName: string };
const nowText = () => new Date().toLocaleString("ar", { numberingSystem: "latn", dateStyle: "medium", timeStyle: "short" } as Intl.DateTimeFormatOptions);

/** Another plan for one scenario: the track, one level of each subject that has levels, and the other subjects. The student's plan is untouched. */
function PlanTrial({ compiled, own, scenario, onChange }: { compiled: CompiledRules; own: Plan; scenario: Scenario; onChange: (plan: Plan | null) => void }) {
  const plan = scenario.plan ?? own, families = useMemo(() => levelFamilies(compiled), [compiled]);
  const inFamily = new Set(families.flatMap(f => f.members));
  const put = (next: Partial<Plan>) => onChange(scenarioPlan(compiled, own, { ...plan, ...next }));
  return (
    <details className="eb-bg-trial">
      <summary>خطة أخرى في هذا السيناريو{scenario.plan && <span className="eb-bg-fold-hint">{planChangeTexts(compiled, own, scenario).join(" · ")}</span>}</summary>
      <div className="eb-bg-whatif-form" role="group" aria-label="خطة السيناريو">
        <label>المسار
          <select value={plan.trackId || ""} onChange={e => put({ trackId: e.target.value || null })}>
            <option value="">بلا مسار</option>
            {compiled.rules.tracks.map(t => <option key={t.trackId} value={t.trackId}>{labelOf(t.labels, t.trackId)}</option>)}
          </select>
        </label>
        {families.map(f => (
          <label key={f.key}><bdi>{f.name}</bdi>
            <select value={[...f.members].reverse().find(id => plan.subjects.includes(id)) || ""} onChange={e => put({ subjects: [...plan.subjects.filter(id => !f.members.includes(id)), ...(e.target.value ? [e.target.value] : [])] })}>
              <option value="">لا يأخذها</option>
              {f.members.map(id => <option key={id} value={id}>{levelText(compiled, id)}</option>)}
            </select>
          </label>
        ))}
      </div>
      <fieldset className="eb-bg-checks"><legend>مواد أخرى في السيناريو</legend>
        {compiled.rules.subjects.filter(x => !inFamily.has(x.subjectId)).map(x => <label key={x.subjectId}><input type="checkbox" checked={plan.subjects.includes(x.subjectId)} onChange={e => put({ subjects: e.target.checked ? [...plan.subjects, x.subjectId] : plan.subjects.filter(id => id !== x.subjectId) })} /> <bdi>{subjectName(compiled, x.subjectId)}</bdi></label>)}
      </fieldset>
      {scenario.plan && <button type="button" className="eb-button is-small" onClick={() => onChange(null)}>العودة إلى خطة الطالب</button>}
    </details>
  );
}

const finalText = (v: number | null) => (v === null ? "بلا علامة نهائية" : String(v));

export default function BagrutWhatIf({ compiled, record, studentName }: Props) {
  const [kept, setScenarios] = useState<Scenario[]>([EMPTY_SCENARIO]);
  const scenarios = useMemo(() => upToDate(compiled, record, kept), [compiled, record, kept]);   // the card may have been read again
  const [current, setCurrent] = useState(0);
  const [failed, setFailed] = useState("");   // of the buttons below the form
  const [routeOpen, setRouteOpen] = useState(false);
  const scenario = scenarios[current], assumptions = scenario.assumptions;
  const setScenario = (next: Scenario) => setScenarios(scenarios.map((s, i) => (i === current ? next : s)));
  const setAssumptions = (next: Assumption[]) => setScenario({ ...scenario, assumptions: next });
  const choices = useMemo(() => whatIfChoices(compiled, scenario.plan ? { ...record, plan: scenario.plan } : record), [compiled, record, scenario.plan]);
  // Folded, and its form is not even rendered until the teacher opens it: the card keeps ONE form at a time (the attempt's).
  const [open, setOpen] = useState(false);
  const [questionnaire, setQuestionnaire] = useState("");
  const [exam, setExam] = useState("");
  const [magen, setMagen] = useState("");
  const [problem, setProblem] = useState("");
  const chosen = choices.find(c => c.questionnaire === questionnaire) || null;
  const result = useMemo(() => (isEmpty(scenario) ? null : whatIf(compiled, record, scenario.assumptions, scenario.plan ?? record.plan)), [compiled, record, scenario]);
  const route = useMemo(() => (open && routeOpen ? routeOf(compiled, record, scenario) : null), [compiled, record, scenario, open, routeOpen]);
  const table = useMemo(() => (open && scenarios.length > 1 ? compareScenarios(compiled, record, scenarios) : null), [compiled, record, scenarios, open]);
  const outside = assumptions.filter(a => !choices.some(c => c.questionnaire === a.questionnaire));
  // The button that was pressed may be gone after it («حذف», the third «جديد»): the focus goes to the scenario on the screen.
  const bar = useRef<HTMLDivElement | null>(null), move = useRef(false), fold = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!move.current) return;
    move.current = false;
    (bar.current?.querySelector<HTMLElement>("[aria-pressed=true]") ?? fold.current)?.focus();
  }, [current, kept]);
  const pick = (i: number) => { setCurrent(i); setProblem(""); setFailed(""); };

  const add = (e: FormEvent) => {
    e.preventDefault();
    const g = parseCell(exam), m = parseCell(magen);
    if (!chosen) { setProblem("اختر استمارة."); return; }
    if (g.kind !== "grade") { setProblem("اكتب علامة افتراضية من 0 إلى 100."); return; }
    if (chosen.needsMagen && m.kind !== "grade") { setProblem("هذه الاستمارة لها علامة مدرسة (מגן) لم تُسجَّل بعد: اكتب علامة افتراضية لها أيضًا."); return; }
    if (assumptions.length >= MAX_ASSUMPTIONS) { setProblem("بلغت الحدّ الأعلى للافتراضات (" + MAX_ASSUMPTIONS + ")."); return; }
    setAssumptions([...assumptions.filter(a => a.questionnaire !== chosen.questionnaire), { questionnaire: chosen.questionnaire, exam: g.value, ...(chosen.needsMagen && m.kind === "grade" ? { magen: m.value } : {}) }]);
    setExam(""); setMagen(""); setProblem("");
  };
  // A new scenario starts as a copy of the one on the screen: usually one thing differs.
  const addScenario = () => { if (scenarios.length < MAX_SCENARIOS) { move.current = true; setScenarios([...scenarios, scenario]); pick(scenarios.length); } };
  const dropScenario = () => { move.current = true; setScenarios(scenarios.filter((_, i) => i !== current)); pick(Math.max(0, current - 1)); };
  const tryRoute = () => {
    const next = route && withRoute(scenario, route);
    setFailed("");
    if (next) setScenario(next); else setFailed("الافتراضات أكثر من الحدّ (" + MAX_ASSUMPTIONS + "). أزل بعضها ثم أعد المحاولة.");
  };
  const print = () => setFailed(printReport(scenariosPrint(compiled, record, scenarios, studentName, nowText())) ? "" : "تعذّرت الطباعة في هذا المتصفح.");

  return (
    <details className="eb-bg-section eb-bg-fold eb-bg-whatif" open={open} onToggle={e => setOpen(e.currentTarget.open)}>
      <summary ref={fold}><h3 id="eb-bg-card-whatif">ماذا لو؟</h3><span className="eb-bg-fold-hint">جرّب علامات وخططًا وقارن بينها، واعرف أقصر طريق إلى الشهادة. حساب افتراضي على هذا الجهاز: لا يُحفظ شيء ولا يُرسل.</span></summary>
      {open && scenarios.length > 1 && (
        <div ref={bar} className="eb-bg-scenarios" role="group" aria-label="السيناريوهات">
          {scenarios.map((_, i) => <button key={i} type="button" className={"eb-button is-small" + (i === current ? " is-primary" : "")} aria-pressed={i === current} onClick={() => pick(i)}>{scenarioName(i)}</button>)}
          <button type="button" className="eb-bg-link" onClick={dropScenario}>حذف {scenarioName(current)}</button>
        </div>
      )}
      {!open ? null : choices.length === 0 ? <p>لا استمارات في مواد الطالب بحسب قواعد الطبقة.</p> : (
        <form className="eb-bg-whatif-form" onSubmit={add} noValidate aria-label="افتراض علامة">
          <label>الاستمارة
            <select value={questionnaire} onChange={e => { setQuestionnaire(e.target.value); setProblem(""); }}>
              <option value="">— اختر —</option>
              {choices.map(c => <option key={c.questionnaire} value={c.questionnaire}>{subjectName(compiled, c.subjectId) + " — " + paperName(compiled, c.questionnaire)}</option>)}
            </select>
          </label>
          <label>علامة افتراضية<input inputMode="numeric" dir="ltr" value={exam} onChange={e => setExam(e.target.value)} /></label>
          {chosen?.needsMagen && <label>علامة المدرسة الافتراضية (מגן)<input inputMode="numeric" dir="ltr" value={magen} onChange={e => setMagen(e.target.value)} /></label>}
          <button type="submit" className="eb-button is-small">أضف الافتراض</button>
          {problem && <p className="eb-bg-error" role="alert">{problem}</p>}
        </form>
      )}
      {open && assumptions.length > 0 && (
        <>
          <ul className="eb-bg-whatif-list" aria-label="الافتراضات">
            {assumptions.map(a => (
              <li key={a.questionnaire}>
                <span><bdi>{paperName(compiled, a.questionnaire)}</bdi>: <bdi>{a.exam}</bdi>{a.magen !== undefined && a.magen !== null ? <> (מגן <bdi>{a.magen}</bdi>)</> : null}</span>
                <button type="button" className="eb-bg-link" onClick={() => setAssumptions(assumptions.filter(x => x.questionnaire !== a.questionnaire))} aria-label={"إزالة افتراض «" + paperName(compiled, a.questionnaire) + "»"}>إزالة</button>
              </li>
            ))}
          </ul>
          <button type="button" className="eb-button is-small" onClick={() => setAssumptions([])}>مسح الافتراضات</button>
          {outside.length > 0 && <p className="eb-bg-warning">ليست في مواد هذا السيناريو، فلا أثر لها: {outside.map((a, i) => <span key={a.questionnaire}>{i > 0 && "، "}<bdi>{paperName(compiled, a.questionnaire)}</bdi></span>)}.</p>}
        </>
      )}
      {open && <PlanTrial key={current} compiled={compiled} own={record.plan} scenario={scenario} onChange={plan => setScenario({ ...scenario, plan })} />}
      {open && result && (
        <div className="eb-bg-whatif-result" role="status" aria-live="polite" aria-label="نتيجة الافتراض">
          <p>حالة الشهادة الآن: <strong>{CERTIFICATE_LABEL[result.before.status]}</strong> ← مع الافتراضات: <strong>{CERTIFICATE_LABEL[result.after.status]}</strong></p>
          <p>الوحدات: <bdi>{result.before.units.earned}</bdi> ← <strong><bdi>{result.after.units.earned}</bdi></strong> من <bdi>{result.after.units.min}</bdi> · مواد 5 وحدات: <bdi>{result.before.fiveUnitSubjects.earned}</bdi> ← <strong><bdi>{result.after.fiveUnitSubjects.earned}</bdi></strong></p>
          {scenario.plan && <p>الخطة: {planChangeTexts(compiled, record.plan, scenario).join(" · ")}</p>}
          {result.changed.length > 0
            ? <ul aria-label="المواد التي تتغيّر">{result.changed.map(s => <li key={s.subjectId}>{subjectName(compiled, s.subjectId)}: {finalText(s.before)} ← <strong>{finalText(s.after)}</strong></li>)}</ul>
            : <p>لا تتغيّر العلامة النهائية لأي مادة في الخطة بهذه الافتراضات.</p>}
          {result.refused.length > 0 && <p className="eb-bg-warning">لم يُحسب افتراض لا يمكن قراءته: {result.refused.map(k => paperName(compiled, k)).join("، ")}.</p>}
        </div>
      )}
      {open && (
        <div className="eb-bg-actions">
          <button type="button" className="eb-button is-small" aria-expanded={routeOpen} onClick={() => setRouteOpen(!routeOpen)}>أقصر طريق إلى الشهادة</button>
          {scenarios.length < MAX_SCENARIOS && !isEmpty(scenario) && <button type="button" className="eb-button is-small" onClick={addScenario}>سيناريو جديد للمقارنة</button>}
          {scenarios.some(s => !isEmpty(s)) && <button type="button" className="eb-button is-small" onClick={print}>طباعة ورقة للجلسة</button>}
        </div>
      )}
      {open && failed && <p className="eb-bg-error" role="alert">{failed}</p>}
      <div aria-live="polite">{route && (
        <section className="eb-bg-whatif-result" aria-label="أقصر طريق إلى الشهادة">
          <p><strong>{routeTitle(route)}</strong></p>
          {route.exams.length > 0 && (
            <>
              <ul className="eb-bg-whatif-list" aria-label="امتحانات الطريق">{route.exams.map(e => <li key={e.questionnaire}><span><strong><bdi>{paperName(compiled, e.questionnaire)}</bdi></strong>: {routeExamText(e)}.</span></li>)}</ul>
              {route.remaining.length > 0 && <p>ويبقى بعدها ما لا يحلّه امتحان:</p>}
            </>
          )}
          {route.remaining.length > 0 && <ul aria-label="ما لا يحلّه امتحان">{route.remaining.map((r, i) => <li key={i}>{reasonText(compiled, r, (scenario.plan ?? record.plan).trackId)}</li>)}</ul>}
          {route.exams.length > 0 && (
            <>
              <p className="eb-bg-hint">{ROUTE_NOTE}</p>
              <button type="button" className="eb-button is-small" onClick={tryRoute}>جرّب هذه العلامات في {scenarios.length > 1 ? scenarioName(current) : "السيناريو"}</button>
            </>
          )}
        </section>
      )}</div>
      {table && (
        <div className="eb-bg-scroll" role="region" aria-label="مقارنة السيناريوهات" tabIndex={0}>
          <table className="eb-bg-table is-compare">
            <caption className="eb-visually-hidden">مقارنة السيناريوهات بما هو مسجَّل</caption>
            <thead><tr><th scope="col">البند</th>{table.columns.map(x => <th key={x} scope="col">{x}</th>)}</tr></thead>
            <tbody>{table.rows.map(r => <tr key={r.key}><th scope="row"><bdi>{r.head}</bdi></th>{r.cells.map((x, i) => <td key={i}>{i > 0 && x !== r.cells[0] ? <strong>{x}</strong> : x}</td>)}</tr>)}</tbody>
          </table>
        </div>
      )}
    </details>
  );
}
