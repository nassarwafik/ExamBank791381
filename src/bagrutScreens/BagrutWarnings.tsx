import { useMemo, useRef } from "react";
import type { CompiledRules } from "../bagrut/engine";
import type { BagrutHomeroom, BagrutSession } from "./bagrutApi";
import { INTERVENTION_LABEL } from "./bagrutText";
import type { DashboardRow } from "./bagrutView";
import { NO_WARNING_FILTER, URGENT_DAYS, WARNING_LABEL, WARNING_RULES, isUrgent, missingData, paperName, rowsOf, ruleText, shownWarned, warnedStudents, type NextExam, type WarnedStudent, type WarningFilter } from "./bagrutWarnings";
import { useSchoolDay } from "./useSchoolDay";

const examText = (exam: NextExam): string => (exam.days === 0 ? "الامتحان اليوم" : exam.days === 1 ? "الامتحان غدًا" : exam.days === 2 ? "الامتحان بعد يومين" : "الامتحان بعد " + exam.days + (exam.days % 100 >= 3 && exam.days % 100 <= 10 ? " أيام" : exam.days % 100 >= 11 ? " يومًا" : " يوم"));

function Names({ rows, onOpen }: { rows: DashboardRow[]; onOpen: (studentId: string) => void }) {
  return <ul className="eb-bg-warn-names">{rows.map(r => <li key={r.student.userId}><button type="button" className="eb-bg-link" onClick={() => onOpen(r.student.userId)}><bdi>{r.student.displayName}</bdi></button></li>)}</ul>;
}

function WarnedCard({ item, onOpen }: { item: WarnedStudent; onOpen: (studentId: string) => void }) {
  return (
    <li className={"eb-bg-warned" + (item.urgent ? " is-urgent" : "")}>
      <p className="eb-bg-warned-head">
        <button type="button" className="eb-bg-link eb-bg-student" onClick={() => onOpen(item.student.userId)}><bdi>{item.student.displayName}</bdi></button>
        <span className="eb-muted"><bdi>{item.className}</bdi></span>
        {item.urgent && <strong className="eb-bg-urgent">عاجل: {examText(item.urgent)}</strong>}
      </p>
      <ul className="eb-bg-warn-reasons">
        {item.warnings.map(w => (
          <li key={w.key}><strong><bdi>{w.subject}</bdi></strong> — {w.text}{w.exam && <span className={isUrgent(w.exam) ? "eb-bg-urgent" : "eb-muted"}> · {examText(w.exam)} (<bdi dir="ltr">{w.exam.date}</bdi>)</span>}</li>
        ))}
      </ul>
      <p className="eb-muted">{item.open.length ? "تدخّل مفتوح: " + [...new Set(item.open.map(iv => INTERVENTION_LABEL[iv.type] || "—"))].join("، ") : "لا تدخّل مفتوح"}</p>
    </li>
  );
}

/**
 * BGR49 — «بجروتي+»: «الإنذار المبكر» (design record §62): the students a teacher should look at before it is too late, each with every
 * rule that caught him, in words, and the exam ahead. The rules are fixed and shown on the screen; there is no score and no prediction.
 * What is not recorded is listed apart, as missing data, and never as a warning. The page keeps the choice while a card is open.
 */
export default function BagrutWarnings({ compiled, homerooms, sessions, filter, onFilter, onOpenStudent }: {
  compiled: CompiledRules | null; homerooms: BagrutHomeroom[]; sessions: BagrutSession[]; filter: WarningFilter; onFilter: (filter: WarningFilter) => void; onOpenStudent: (studentId: string) => void;
}) {
  const today = useSchoolDay(), allButton = useRef<HTMLButtonElement>(null);
  const classId = homerooms.some(h => h.classId === filter.classId) ? filter.classId : "";
  const rows = useMemo(() => rowsOf(homerooms, classId), [homerooms, classId]);
  const warned = useMemo(() => (compiled ? warnedStudents(compiled, rows, sessions, today) : []), [compiled, rows, sessions, today]);
  const missing = useMemo(() => (compiled ? missingData(compiled, rows, sessions, today) : { unjudged: [], past: [] }), [compiled, rows, sessions, today]);
  if (!compiled) return <p className="eb-bg-warning" role="status">لم تُفعَّل قواعد لهذه الطبقة بعد، فلا إنذار: القواعد هي التي تقول ما المطلوب.</p>;
  if (!rowsOf(homerooms, "").length) return <p className="eb-muted">لا يوجد طلاب في هذا النطاق بعد.</p>;

  // Each number is what its button shows: the class and «بلا تدخّل مفتوح» are already in it.
  const within = shownWarned(warned, { ...filter, rule: "" }), list = shownWarned(warned, filter), urgent = list.filter(w => w.urgent).length;
  const rule = (id: WarningFilter["rule"], label: string, n: number) => (
    <li key={id || "all"}><button type="button" ref={id ? undefined : allButton} disabled={!n && Boolean(id) && filter.rule !== id} aria-pressed={filter.rule === id} onClick={() => onFilter({ ...filter, rule: filter.rule === id ? "" : id })}><strong>{n}</strong><span>{label}</span></button></li>
  );
  return (
    <div className="eb-bg-dashboard">
      <p className="eb-muted">كل إنذار مبني على ما هو مسجَّل، وسببه مكتوب بجانبه. لا يغيّر حالة ولا علامة، ولا يراه الطالب.</p>
      <details className="eb-bg-fold">
        <summary>كيف يُحسب الإنذار؟</summary>
        <ul>{WARNING_RULES.map(id => <li key={id}><strong>{WARNING_LABEL[id]}</strong>: {ruleText(compiled, id)}</li>)}</ul>
        <p>«عاجل» يعني أن الامتحان بعد {URGENT_DAYS} يومًا أو أقل، بحسب المواعيد في «القواعد والمواعيد». وما لم يُسجَّل لا يُحسب إنذارًا أبدًا. وأسفل الصفحة، تحت «بيانات ناقصة»: من لا شيء مسجَّل لهم، والامتحانات التي مرّ موعدها بلا علامة.</p>
      </details>
      <ul className="eb-bg-counts" aria-label="الطلاب بحسب سبب الإنذار">
        {rule("", "كل الإنذارات", within.length)}
        {WARNING_RULES.map(id => rule(id, WARNING_LABEL[id], shownWarned(warned, { ...filter, rule: id }).length))}
      </ul>
      <div className="eb-bg-warn-choice">
        {homerooms.length > 1 && (
          <label className="eb-bg-field is-inline"><span>الصف</span>
            <select value={classId} onChange={e => onFilter({ ...filter, classId: e.target.value })}><option value="">كل الصفوف</option>{homerooms.map(h => <option key={h.classId} value={h.classId}>{h.name}</option>)}</select>
          </label>
        )}
        <label className="eb-bg-check"><input type="checkbox" checked={filter.alone} onChange={e => onFilter({ ...filter, alone: e.target.checked })} /> من لا تدخّل مفتوح لهم فقط</label>
      </div>
      <p role="status" className="eb-bg-only">المعروض: {list.length} من {rows.length}{urgent > 0 && <> · <strong>عاجل: {urgent}</strong></>}</p>
      {list.length === 0
        ? <p className="eb-muted">{within.length || warned.length ? "لا طالب بهذا الاختيار الآن." : "لا إنذار الآن بحسب ما هو مسجَّل."}{warned.length > 0 && <> <button type="button" className="eb-bg-link" onClick={() => { onFilter({ ...NO_WARNING_FILTER, classId }); allButton.current?.focus(); }}>عرض كل الإنذارات</button></>}</p>
        : <ul className="eb-bg-warned-list" aria-label="الطلاب الذين عليهم إنذار">{list.map(w => <WarnedCard key={w.student.userId} item={w} onOpen={onOpenStudent} />)}</ul>}

      {(missing.unjudged.length > 0 || missing.past.length > 0) && (
        <section aria-labelledby="eb-bg-missing-data">
          <h3 id="eb-bg-missing-data">بيانات ناقصة (ليست إنذارًا)</h3>
          {missing.unjudged.length > 0 && (
            <details className="eb-bg-fold">
              <summary>لا شيء مسجَّل يُحكم به: {missing.unjudged.length}</summary>
              <p className="eb-muted">لا مواضيع في خطتهم، أو لا علامة ولا مجين في أيٍّ منها.</p>
              <Names rows={missing.unjudged} onOpen={onOpenStudent} />
            </details>
          )}
          {missing.past.map(p => (
            <details key={p.questionnaire} className="eb-bg-fold">
              <summary><bdi>{paperName(compiled, p.questionnaire)}</bdi> مرّ موعده (<bdi dir="ltr">{p.date}</bdi>) وعلامته غير مسجَّلة: {p.students.length}</summary>
              {p.next && <p className="eb-muted">وله موعد لاحق: <bdi dir="ltr">{p.next.date}</bdi>.</p>}
              <Names rows={p.students} onOpen={onOpenStudent} />
            </details>
          ))}
        </section>
      )}
    </div>
  );
}
