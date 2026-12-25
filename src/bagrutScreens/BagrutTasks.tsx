import { useEffect, useMemo, useRef, useState } from "react";
import { errorText } from "../userFacingErrors";
import { dateText, nameOf } from "../student/studentBagrutView";
import { SecondFactorCancelled, bagrutApi, type BagrutHomeroom, type BagrutScopeRef, type RecordOp, type TaskExam } from "./bagrutApi";
import { INTERVENTION_LABEL, OUTCOME_LABEL } from "./bagrutText";
import { OUTCOME_DAYS, TASK_OUTCOMES, TASK_REFUSAL, TASK_STATE_LABEL, canEditTask, openByState, recentOutcomes, responsibleName, responsibleOf, staffOf, taskDayText, taskRows, taskState, type TaskRow } from "./bagrutTasks";
import BagrutReviews from "./BagrutReviews";
import { CloseTask, EditTask } from "./BagrutTaskParts";
import { daysBetween, inDays } from "./examDays";
import { useSchoolDay } from "./useSchoolDay";
import { useSecondFactorRetry } from "./useSecondFactorRetry";
import { useTaskStaff } from "./useTaskStaff";

/** Whose tasks are shown; the page keeps the choice while a card is open. */
export type TaskFilter = "mine" | "all" | "nobody";
const monthText = (day: string): string => new Intl.DateTimeFormat("ar-u-nu-latn", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(day + "T00:00:00Z"));
const waitingText = (n: number): string => (n === 1 ? "ينتظره طالب واحد" : n === 2 ? "ينتظره طالبان" : "ينتظره " + n + (n % 100 >= 3 && n % 100 <= 10 ? " طلاب" : " طالبًا"));

/** The exams ahead in this scope, by month (the server's reading: only exams that a student here still waits for). */
function ExamCalendar({ token, scopeRef, today, run }: { token: string; scopeRef: BagrutScopeRef; today: string; run: <T>(action: () => Promise<T>) => Promise<T> }) {
  const [read, setRead] = useState<{ exams: TaskExam[]; days: number } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    bagrutApi.taskExams(token, scopeRef).then(r => { if (live) { setRead(r); setError(""); } }, e => { if (live) setError(errorText(e, "تعذّر تحميل مواعيد الامتحانات.")); });
    return () => { live = false; };
  }, [token, scopeRef, today]);
  const retry = () => { run(() => bagrutApi.taskExams(token, scopeRef)).then(r => { setRead(r); setError(""); }, e => { if (!(e instanceof SecondFactorCancelled)) setError(errorText(e, "تعذّر تحميل مواعيد الامتحانات.")); }); };
  const ahead = (read ? read.exams : []).filter(e => e.date >= today), months = [...new Set(ahead.map(e => e.date.slice(0, 7)))];
  return (
    <section aria-labelledby="eb-bg-exam-calendar">
      <h3 id="eb-bg-exam-calendar">مواعيد الامتحانات القادمة</h3>
      {error ? <p className="eb-bg-error" role="alert">{error} <button type="button" className="eb-bg-link" onClick={retry}>إعادة المحاولة</button></p>
        : !read ? <p className="eb-muted" role="status">جارٍ التحميل...</p>
        : ahead.length === 0 ? <p className="eb-muted">لا موعد قادم لامتحان ينتظره طلاب هذا النطاق. تُسجَّل المواعيد في «القواعد والمواعيد».</p>
        : months.map(m => (
          <div key={m}>
            <h4>{monthText(m + "-01")}</h4>
            <ul className="eb-bg-exam-days" aria-label={"امتحانات " + monthText(m + "-01")}>
              {ahead.filter(e => e.date.startsWith(m)).map(e => {
                const days = daysBetween(today, e.date);
                return (
                  <li key={e.date + e.questionnaire}>
                    <bdi dir="ltr">{dateText(e.date)}</bdi> <strong className={days <= read.days ? "eb-bg-urgent" : undefined}>{inDays(days)}</strong>
                    <span><bdi>{nameOf(e.labels, e.questionnaire)}</bdi>{e.codes.length > 0 && <> <bdi dir="ltr">{e.codes.join(" · ")}</bdi></>}{e.session && <> — <bdi>{e.session}</bdi></>}</span>
                    <span className="eb-muted">{waitingText(e.waiting)}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
    </section>
  );
}

/**
 * BGR52 — «بجروتي+»: «المهام والمواعيد» (design record §64): the students' review requests (BGR57, §65), the open tasks of the scope — the teacher's own first — by what is late,
 * today, ahead or undated; how the tasks of the last month ended; and the exams ahead. A task is an intervention of the student's record:
 * «أُنجز» asks how it ended, and the coordinator gives a task to somebody else or moves it. The server decides and records each change.
 */
export default function BagrutTasks({ token, scopeRef, homerooms, archived, filter, onFilter, onOpenStudent, onSaved, onAnswered }: {
  token: string; scopeRef: BagrutScopeRef; homerooms: BagrutHomeroom[]; archived: boolean; filter: TaskFilter; onFilter: (f: TaskFilter) => void; onOpenStudent: (studentId: string) => void; onSaved: () => Promise<void>; onAnswered?: () => void;
}) {
  const today = useSchoolDay();
  const { run, prompt } = useSecondFactorRetry(token);
  const { answer, error: staffError, retry } = useTaskStaff(token, scopeRef, run);
  const [editing, setEditing] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const said = useRef<HTMLParagraphElement>(null);
  const layer = scopeRef.scope === "layer", me = answer ? answer.me : "", staff = answer ? answer.staff : [];
  const rows = useMemo(() => taskRows(homerooms), [homerooms]);
  // A task whose responsible left the layer or the class is nobody's: it is listed apart, so it is given to somebody.
  const nobody = (r: TaskRow) => layer && answer !== null && !staffOf(staff, r.classIds).some(s => s.accountId === responsibleOf(r.task)) && responsibleOf(r.task) !== me;
  const of = (f: TaskFilter) => (f === "mine" ? rows.filter(r => responsibleOf(r.task) === me) : f === "nobody" ? rows.filter(nobody) : rows);
  const open = (list: TaskRow[]) => list.filter(r => r.task.status === "open").length;
  const orphans = open(of("nobody"));
  // Without the server's answer nobody knows which tasks are «mine»: all are shown, never «you have none».
  const shown: TaskFilter = !answer ? "all" : filter === "nobody" && !orphans ? "all" : filter;
  const list = of(shown), groups = openByState(list, today), ended = recentOutcomes(list, today);

  async function send(row: TaskRow, op: RecordOp, done: string) {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const r = (await run(() => bagrutApi.save(token, scopeRef, [{ studentId: row.studentId, expectedRev: row.rev, ops: [op] }]))).results[0];
      if (r && r.ok) { setNotice(r.changed ? done : "لا تغيير: القيمة هي المحفوظة."); if (op.kind === "intervention.update") setEditing(""); }
      else setError(r && r.code === "BAGRUT_STALE" ? "تغيّر سجل الطالب منذ فتح الصفحة. حُدّثت القائمة: راجعها ثم أعد المحاولة." : TASK_REFUSAL[(r && r.code) || ""] || "تعذّر الحفظ.");
      await onSaved();
      if (r && r.ok) said.current?.focus();   // the row may be gone: the keyboard goes to what was done, not to the top of the page
    } catch (e) { if (!(e instanceof SecondFactorCancelled)) setError(errorText(e, "تعذّر الحفظ.")); }
    finally { setBusy(false); }
  }
  const choice = (f: TaskFilter, label: string) => <li key={f}><button type="button" aria-pressed={shown === f} disabled={!answer && f !== "all"} onClick={() => onFilter(f)}><strong>{answer || f === "all" ? open(of(f)) : "—"}</strong><span>{label}</span></button></li>;

  return (
    <div className="eb-bg-dashboard">
      <BagrutReviews token={token} scopeRef={scopeRef} archived={archived} run={run} onOpenStudent={onOpenStudent} onAnswered={onAnswered} />
      <p className="eb-muted">المهمة تدخّل مسجَّل لطالب، وله مسؤول وموعد. تُضاف من بطاقة الطالب، ولا يراها الطالب.</p>
      {staffError && <p className="eb-bg-warning" role="alert">أسماء المسؤولين غير محمّلة، فتظهر كل المهام. {staffError} <button type="button" className="eb-bg-link" onClick={retry}>إعادة المحاولة</button></p>}
      <ul className="eb-bg-counts" aria-label="المهام المفتوحة">
        {choice("mine", "مهامي")}{choice("all", layer ? "كل مهام الطبقة" : "كل مهام الصف")}{orphans > 0 && choice("nobody", "بلا مسؤول الآن")}
      </ul>
      <p role="status" ref={said} tabIndex={-1} className="eb-bg-only">{notice}</p>
      {error && <p className="eb-bg-error" role="alert">{error}</p>}
      {groups.length === 0 && <p className="eb-muted">{shown === "mine" ? "لا مهمة مفتوحة عليك في هذا النطاق." : "لا مهمة مفتوحة في هذا النطاق."}</p>}
      {groups.map(g => (
        <section key={g.state} aria-labelledby={"eb-bg-tasks-" + g.state}>
          <h3 id={"eb-bg-tasks-" + g.state}>{TASK_STATE_LABEL[g.state]} ({g.rows.length})</h3>
          <ul className="eb-bg-warned-list">
            {g.rows.map(r => {
              const key = r.studentId + "|" + r.task.interventionId, label = (INTERVENTION_LABEL[r.task.type] || "—"), late = taskState(r.task, today) === "late";
              return (
                <li key={key} className={"eb-bg-warned eb-bg-task" + (late ? " is-urgent" : r.task.priority === "high" ? "" : " is-calm")}>
                  <p className="eb-bg-warned-head">
                    <button type="button" className="eb-bg-link eb-bg-student" onClick={() => onOpenStudent(r.studentId)}><bdi>{r.displayName}</bdi></button>
                    <span className="eb-muted"><bdi>{r.className}</bdi></span>
                    {r.task.priority === "high" && <strong>أولوية عالية</strong>}
                  </p>
                  <p>{label} · {r.task.followUp && <><bdi dir="ltr">{dateText(r.task.followUp)}</bdi> </>}<span className={late ? "eb-bg-urgent" : undefined}>{taskDayText(r.task, today)}</span>{answer && <> · المسؤول: <bdi>{responsibleName(responsibleOf(r.task), me, staffOf(staff, r.classIds), scopeRef.scope)}</bdi></>}</p>
                  {!archived && (editing === key
                    ? <EditTask task={r.task} staff={layer && answer ? staffOf(staff, r.classIds) : null} me={me} busy={busy} onCancel={() => setEditing("")} onSave={op => void send(r, op, "حُفظ تعديل المهمة.")} />
                    : <p className="eb-bg-task-actions">
                        <CloseTask name={label + " — " + r.displayName} busy={busy} onClose={outcome => void send(r, { kind: "intervention.close", interventionId: r.task.interventionId, outcome }, "أُنجزت المهمة: " + OUTCOME_LABEL[outcome] + ".")} />
                        {answer && canEditTask(r.task, scopeRef.scope, me) && <button type="button" className="eb-bg-link" disabled={busy} onClick={() => setEditing(key)} aria-label={"تعديل: " + label + " — " + r.displayName}>تعديل</button>}
                      </p>)}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {ended.total > 0 && <p>أُنجز في آخر {OUTCOME_DAYS} يومًا: <strong>{ended.total}</strong> — {[...TASK_OUTCOMES.filter(o => ended.by[o] > 0).map(o => OUTCOME_LABEL[o] + ": " + ended.by[o]), ...(ended.unsaid ? ["بلا نتيجة مسجَّلة: " + ended.unsaid] : [])].join("، ")}.</p>}
      <ExamCalendar token={token} scopeRef={scopeRef} today={today} run={run} />
      {prompt}
    </div>
  );
}
