import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { errorText } from "../userFacingErrors";
import StatusBadge from "../ui/StatusBadge";
import { useConfirm } from "../ui/useConfirm";
import { GRADE_STATUSES, type CertificateReason, type CompiledRules, type GradeStatus, type ManualEstimate, type StudentGrades } from "../bagrut/engine";
import { SecondFactorCancelled, bagrutApi, type BagrutAttempt, type BagrutCard, type BagrutScopeRef, type BagrutSession, type RecordOp } from "./bagrutApi";
import { useSecondFactorRetry } from "./useSecondFactorRetry";
import BagrutWhatIf from "./BagrutWhatIf";   // BGR29 — «ماذا لو؟»
import { TASK_REFUSAL, responsibleName } from "./bagrutTasks";   // BGR52 — المهام
import BagrutInterventions from "./BagrutInterventions";
import BagrutMaterials from "./BagrutMaterials";   // BGR58 — مواد مقترحة للطالب
import { useTaskStaff } from "./useTaskStaff";   // BGR34 — التدخّلات والمتابعة
import {
  CERTIFICATE_LABEL, CERTIFICATE_TONE, ESTIMATE_LABEL, GRADE_STATUS_LABEL, STANDING_LABEL, attemptText, changeKindText, changeSourceText, changeValueText,
  labelOf, questionnaireName, reasonText, requiredText, subjectName, whenText
} from "./bagrutText";
import { liveAttempts, parseCell, sheetColumns, studentTakes, subjectCell, weightText } from "./bagrutView";

/**
 * BGR5 — «بجروتي+»: one student's card (design record §8, §19) — what is done and with which grade, what is missing for the
 * certificate, and the lowest grade still needed in every remaining component. The same card for the coordinator and the homeroom
 * teacher; the server decides who may open it and what each may do.
 *
 * Every attempt is kept and shown; the rule set's retake policy decides which one counts (the engine says which). A grade is removed
 * only by the coordinator, with a fresh second factor, and stays in the history. The manual estimate and the staff note are the
 * staff's: the student never sees them. Every change is saved against the revision the card was read at.
 *
 * Owner request 2026-12-09 — a simpler card for the homeroom teacher:
 *   • «حالة الشهادة» is a panel that stands out: what the student still has to complete, each with a button that takes the teacher to
 *     the place it is completed (the subject's grades, the track, the subjects, a school requirement);
 *   • «تعديل» / «إضافة محاولة» open the attempt's form IN the questionnaire's own row, its grade field focused (it used to open at
 *     the end of every subject, out of sight, so the buttons looked dead);
 *   • the school requirements a student «gets / does not get» (social involvement) are set where the subjects are, in one click;
 *   • the track and subjects, the staff's estimate and note, and the change history are folded until the teacher opens them.
 */
type Props = { token: string; scopeRef: BagrutScopeRef; compiled: CompiledRules | null; studentId: string; classIds?: readonly string[]; sessions: BagrutSession[]; canDelete: boolean; onBack: () => void; onChanged: () => void; onTasksChanged?: () => void };
type Plan = { trackId: string | null; subjects: string[]; schoolItemsDone: string[] };
type Draft = "plan" | "estimate" | "note";
const DRAFT_OF: Partial<Record<RecordOp["kind"], Draft>> = { "plan.set": "plan", "estimate.set": "estimate", "note.set": "note" };
const planOf = (record: BagrutCard["record"]): Plan => ({ trackId: record.plan.trackId, subjects: [...record.plan.subjects], schoolItemsDone: [...record.plan.schoolItemsDone] });
type AttemptForm = { subjectId: string; questionnaire: string; attemptId: string | null; status: GradeStatus; exam: string; magen: string; sessionId: string };
/** Where a «go to» of the certificate panel leads: the DOM id of the element focused there, and the folded part opened first. */
type Target = { id: string; open?: "plan" };
const subjectAnchor = (subjectId: string) => "eb-bg-subj-" + subjectId;
const itemAnchor = (itemId: string) => "eb-bg-item-" + itemId;
const PLAN_TRACK = "eb-bg-plan-track", PLAN_SUBJECTS = "eb-bg-plan-subjects";
const REFUSAL: Record<string, string> = { ...TASK_REFUSAL, BAGRUT_STALE: "تغيّر سجل الطالب منذ فتح البطاقة. حُدّثت البطاقة: راجعها ثم أعد المحاولة.", BAGRUT_GRADE_INVALID: "العلامة أو حالتها غير صالحة.", BAGRUT_PLAN_INVALID: "المسار أو المواد غير صالحة.", BAGRUT_NOT_FOUND: "الطالب لم يعد في هذا النطاق.",
  BAGRUT_INTERVENTION_INVALID: "نوع التدخّل أو تاريخه غير صالح.", BAGRUT_INTERVENTION_NOT_FOUND: "التدخّل غير موجود.", BAGRUT_TOO_MANY_INTERVENTIONS: "بلغ سجل الطالب الحدّ الأعلى من التدخّلات." };

export default function BagrutStudentCard({ token, scopeRef, compiled, studentId, classIds, sessions, canDelete, onBack, onChanged, onTasksChanged }: Props) {
  const [card, setCard] = useState<BagrutCard | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [nonce, setNonce] = useState(0);
  const [form, setForm] = useState<AttemptForm | null>(null);
  const [planOpen, setPlanOpen] = useState<boolean | null>(null);
  const [, setGoalTick] = useState(0);
  const goal = useRef<string | null>(null);
  const examInput = useRef<HTMLInputElement | null>(null);
  // What the teacher changed in the plan, the estimate and the note and has NOT saved: kept apart from the stored record, so reading
  // the card again (after any save, an accepted or a refused one) never replaces what she typed. A draft is dropped only when the
  // card is read again after ITS OWN save was accepted — and not even then if she typed in it again meanwhile.
  const [planDraft, setPlanDraft] = useState<Plan | null>(null);
  const [estimateDraft, setEstimateDraft] = useState<ManualEstimate | "" | null>(null);
  const [noteDraft, setNoteDraft] = useState<string | null>(null);
  const settled = useRef(new Set<Draft>());
  // The revision the next save is sent against: the one the card was read at, or the one her last save answered — her own save is
  // never the «someone changed the record» of the next.
  const [rev, setRev] = useState<number | null>(null);
  const { run, prompt } = useSecondFactorRetry(token);
  const { confirm, confirmDialog } = useConfirm();

  useEffect(() => {
    let live = true;
    bagrutApi.card(token, scopeRef, studentId).then(c => {
      if (!live) return;
      setCard(c); setRev(c.record.rev);
      if (settled.current.has("plan")) setPlanDraft(null);
      if (settled.current.has("estimate")) setEstimateDraft(null);
      if (settled.current.has("note")) setNoteDraft(null);
      settled.current.clear();
    }, e => { if (live) setError(errorText(e, "تعذّر تحميل بطاقة الطالب.")); });
    return () => { live = false; };
  }, [token, scopeRef, studentId, nonce]);

  const send = useCallback(async (ops: RecordOp[], done: string, keepDrafts = false): Promise<boolean> => {
    if (!card || busy) return false;
    setBusy(true); setError(""); setNotice("");
    try {
      const r = (await run(() => bagrutApi.save(token, scopeRef, [{ studentId, expectedRev: rev ?? card.record.rev, ops }]))).results[0];   // BGR52: the layer's factor may have run out
      if (r && r.ok) {
        if (typeof r.rev === "number") setRev(r.rev);
        if (!keepDrafts) for (const op of ops) { const draft = DRAFT_OF[op.kind]; if (draft) settled.current.add(draft); }
        setNotice(r.changed ? done : "لا تغيير: القيمة هي المحفوظة."); setForm(null); onChanged();
        if (ops.some(op => op.kind.startsWith("intervention."))) onTasksChanged?.();   // BGR52: the number on the button
      }
      else setError(REFUSAL[(r && r.code) || ""] || "تعذّر الحفظ.");
      setNonce(n => n + 1);
      return Boolean(r && r.ok);
    } catch (e) { if (!(e instanceof SecondFactorCancelled)) setError(errorText(e, "تعذّر الحفظ.")); return false; }
    finally { setBusy(false); }
  }, [card, rev, busy, token, scopeRef, studentId, onChanged, onTasksChanged, run]);
  // BGR52: the names of the responsible people, once the tasks are opened or the history tells of one.
  const [tasksOpen, setTasksOpen] = useState(false);
  const staffRead = useTaskStaff(token, scopeRef, run, tasksOpen || Boolean(card?.history?.some(h => h.kind.startsWith("intervention."))));
  const staffName = (id: string) => (staffRead.answer ? responsibleName(id, staffRead.answer.me, staffRead.answer.staff, scopeRef.scope) : "—");

  const taken = useMemo(() => (compiled && card ? compiled.rules.subjects.filter(s => studentTakes(compiled, card.record, s.subjectId)).map(s => s.subjectId) : []), [compiled, card]);

  // The attempt's form opens in its own row: its grade field takes the focus, in view.
  const formKey = form ? form.subjectId + "|" + form.questionnaire + "|" + (form.attemptId || "") : "";
  useEffect(() => {
    if (!formKey || !examInput.current) return;
    const input = examInput.current;
    if (typeof input.scrollIntoView === "function") input.scrollIntoView({ block: "center", behavior: "smooth" });
    input.focus({ preventScroll: true });
  }, [formKey]);
  // A «go to» of the certificate panel: once the part it opens is rendered, the place is brought into view and focused.
  useEffect(() => {
    const id = goal.current;
    if (!id) return;
    const el = document.getElementById(id);
    if (!el) return;
    goal.current = null;
    if (typeof el.scrollIntoView === "function") el.scrollIntoView({ block: "center", behavior: "smooth" });
    el.focus({ preventScroll: true });
  });

  if (error && !card) return <div className="eb-bg-state" role="alert"><p>{error}</p><button type="button" className="eb-button" onClick={onBack}>رجوع</button></div>;
  if (!card) return <p className="eb-muted" role="status">جارٍ التحميل...</p>;
  const { record, results } = card;
  const plan = planDraft ?? planOf(record);
  const estimate = estimateDraft ?? (record.estimate || "");
  const note = noteDraft ?? (record.staffNote || "");
  // A change she makes after her save was accepted is a new draft: the next reading of the card must not drop it.
  const setPlan = (next: Plan) => { settled.current.delete("plan"); setPlanDraft(next); };
  const setEstimate = (next: ManualEstimate | "") => { settled.current.delete("estimate"); setEstimateDraft(next); };
  const setNote = (next: string) => { settled.current.delete("note"); setNoteDraft(next); };
  const grades = record.grades as StudentGrades;
  const planShown = planOpen ?? (!record.plan.trackId || record.plan.subjects.length === 0);
  const go = (target: Target) => {
    goal.current = target.id;
    if (target.open === "plan") setPlanOpen(true);
    setGoalTick(t => t + 1);   // a render, so the effect above runs once the target is in the page
  };

  function submitAttempt(event: FormEvent) {
    event.preventDefault();
    if (!form) return;
    const exam = parseCell(form.exam), magen = parseCell(form.magen);
    const graded = form.status === "graded" || form.status === "appeal";
    if ((graded && exam.kind !== "grade") || (!graded && exam.kind !== "empty") || (magen.kind !== "empty" && magen.kind !== "grade")) { setError("اكتب علامة صحيحة من 0 إلى 100. الحالة التي ليست «علامة» أو «استئناف» لا تحمل علامة."); return; }
    void send([{ kind: "grade.set", questionnaire: form.questionnaire, ...(form.attemptId ? { attemptId: form.attemptId } : {}), status: form.status, exam: exam.kind === "grade" ? exam.value : null, magen: magen.kind === "grade" ? magen.value : null, sessionId: form.sessionId || null }], "حُفظت العلامة.");
  }
  async function remove(questionnaire: string, attempt: BagrutAttempt) {
    if (!card || !compiled) return;
    const ok = await confirm({ title: "حذف علامة", message: "تُحذف «" + attemptText(attempt) + "» من «" + questionnaireName(compiled, questionnaire) + "». تبقى في سجل التغييرات ويمكن التراجع عن الحذف.", confirmLabel: "حذف العلامة", tone: "danger" });
    if (!ok) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const deleted = await run(() => bagrutApi.deleteGrade(token, scopeRef.cohortId, { studentId, expectedRev: rev ?? card.record.rev, questionnaire, attemptId: attempt.attemptId }));
      if (typeof deleted.rev === "number") setRev(deleted.rev);
      setNotice("حُذفت العلامة."); onChanged();
    } catch (e) { if (!(e instanceof SecondFactorCancelled)) setError(errorText(e, "تعذّر حذف العلامة.")); }
    finally { setBusy(false); setNonce(n => n + 1); }
  }
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter(x => x !== id) : [...list, id]);
  const openForm = (subjectId: string, questionnaire: string, attempt: BagrutAttempt | null) => setForm({
    subjectId, questionnaire, attemptId: attempt ? attempt.attemptId : null, status: attempt ? attempt.status : "graded",
    exam: attempt && typeof attempt.exam === "number" ? String(attempt.exam) : "", magen: attempt && typeof attempt.magen === "number" ? String(attempt.magen) : "", sessionId: (attempt && attempt.sessionId) || ""
  });
  /** A subject's grades, with the form of its first questionnaire that has no grade yet open (nothing opens when all have one). */
  const goSubject = (subjectId: string, enter: boolean) => {
    if (!compiled || !taken.includes(subjectId)) { go({ id: PLAN_SUBJECTS, open: "plan" }); return; }
    const empty = enter ? sheetColumns(compiled, subjectId).find(col => col.kind === "questionnaire" && liveAttempts(record, col.key).length === 0) : undefined;
    if (empty && empty.kind === "questionnaire") { setForm(null); openForm(subjectId, empty.key, null); return; }
    go({ id: subjectAnchor(subjectId) });
  };
  /** What completes one missing thing, and where: the button beside it in the certificate panel (its label; null: no place to go). */
  const actionLabel = (reason: CertificateReason): string | null => {
    switch (reason.kind) {
      case "trackNotChosen": case "trackUnknown": return "اختيار المسار";
      case "subjectUnknown": case "slotNotChosen": return "اختيار المادة";
      case "unitsShort": case "fiveUnitShort": return "مراجعة المواد";
      case "slotOpen": return "إدخال العلامة";
      case "slotUnreachable": return reason.subjectIds[0] ? "عرض العلامات" : null;
      case "subjectNeedsDecision": case "subjectInvalid": case "unitsUnknown": return "عرض المادة";
      case "schoolItemMissing": return "تسجيل الإنجاز";
    }
  };
  const follow = (reason: CertificateReason) => {
    switch (reason.kind) {
      case "trackNotChosen": case "trackUnknown": go({ id: PLAN_TRACK, open: "plan" }); return;
      case "subjectUnknown": case "slotNotChosen": case "unitsShort": case "fiveUnitShort": go({ id: PLAN_SUBJECTS, open: "plan" }); return;
      case "slotOpen": goSubject(reason.subjectId, true); return;
      case "slotUnreachable": if (reason.subjectIds[0]) goSubject(reason.subjectIds[0], false); return;
      case "subjectNeedsDecision": case "subjectInvalid": case "unitsUnknown": goSubject(reason.subjectId, false); return;
      case "schoolItemMissing": go({ id: itemAnchor(reason.itemId) }); return;
    }
  };
  /** A school requirement («حصل / لم يحصل»), saved at once on the stored plan: the track and subjects she may be editing stay her draft. */
  const setItem = (itemId: string, done: boolean) => {
    const now = record.plan.schoolItemsDone;
    if (now.includes(itemId) === done) return;
    void send([{ kind: "plan.set", trackId: record.plan.trackId, subjects: record.plan.subjects, schoolItemsDone: done ? [...now, itemId] : now.filter(x => x !== itemId) }], done ? "سُجّل: حصل." : "سُجّل: لم يحصل.", true);
  };
  const schoolItems = compiled ? compiled.rules.eligibility.schoolItems : [];

  const attemptForm = (f: AttemptForm) => compiled && (
    <form className="eb-bg-attempt-form" onSubmit={submitAttempt} noValidate aria-label={(f.attemptId ? "تعديل محاولة في «" : "محاولة جديدة في «") + questionnaireName(compiled, f.questionnaire) + "»"}>
      <strong>{f.attemptId ? "تعديل محاولة" : "محاولة جديدة"}: <bdi>{questionnaireName(compiled, f.questionnaire)}</bdi></strong>
      <label className="eb-bg-field is-inline"><span>علامة الامتحان</span><input ref={examInput} type="text" inputMode="numeric" dir="ltr" maxLength={3} placeholder="0–100" value={f.exam} onChange={e => setForm({ ...f, exam: e.target.value })} /></label>
      {compiled.questionnaire.get(f.questionnaire)?.magen && <label className="eb-bg-field is-inline"><span>المجين (علامة المدرسة)</span><input type="text" inputMode="numeric" dir="ltr" maxLength={3} value={f.magen} onChange={e => setForm({ ...f, magen: e.target.value })} /></label>}
      <label className="eb-bg-field is-inline"><span>الحالة</span>
        <select value={f.status} onChange={e => setForm({ ...f, status: e.target.value as GradeStatus })}>{GRADE_STATUSES.map(st => <option key={st} value={st}>{GRADE_STATUS_LABEL[st]}</option>)}</select>
      </label>
      {sessions.length > 0 && (
        <label className="eb-bg-field is-inline"><span>الموعد</span>
          <select value={f.sessionId} onChange={e => setForm({ ...f, sessionId: e.target.value })}><option value="">بلا موعد</option>{sessions.map(x => <option key={x.sessionId} value={x.sessionId}>{x.label}</option>)}</select>
        </label>
      )}
      <div className="eb-bg-actions">
        <button type="submit" className="eb-button is-primary" disabled={busy}>حفظ المحاولة</button>
        <button type="button" className="eb-button" onClick={() => setForm(null)}>إلغاء</button>
      </div>
    </form>
  );

  return (
    <article className="eb-bg-card" aria-labelledby="eb-bg-card-title">
      <header className="eb-bg-card-head">
        <button type="button" className="eb-button is-small" onClick={onBack}>→ رجوع</button>
        <h2 id="eb-bg-card-title"><bdi>{card.student.displayName}</bdi></h2>
        {card.student.identityNumber && <span className="eb-bg-identity">رقم الهوية: <bdi dir="ltr">{card.student.identityNumber}</bdi></span>}
        {results && <StatusBadge tone={CERTIFICATE_TONE[results.certificate.status]}>{CERTIFICATE_LABEL[results.certificate.status]}</StatusBadge>}
      </header>
      {notice && <p className="eb-bg-done" role="status">{notice}</p>}
      {error && <p className="eb-bg-error" role="alert">{error}</p>}
      {!compiled && <p className="eb-bg-warning" role="status">لم تُفعَّل قواعد لهذه الطبقة بعد، فلا تُحسب نتائج ولا تُدخَل علامات.</p>}

      {compiled && results && (
        <section className={"eb-bg-section eb-bg-status-panel is-" + CERTIFICATE_TONE[results.certificate.status]} aria-labelledby="eb-bg-card-status">
          <div className="eb-bg-status-head">
            <h3 id="eb-bg-card-status">حالة الشهادة</h3>
            <strong className="eb-bg-status-word">{CERTIFICATE_LABEL[results.certificate.status]}</strong>
          </div>
          <p>الوحدات: <strong>{results.certificate.units.earned}</strong> من {results.certificate.units.min} (الممكن بلوغه {results.certificate.units.reachable}) · مواد 5 وحدات: <strong>{results.certificate.fiveUnitSubjects.earned}</strong> من {results.certificate.fiveUnitSubjects.min}</p>
          {results.certificate.reasons.length > 0 ? (
            <>
              <p className="eb-bg-status-todo">ما يلزم الطالب لإكمال الشهادة ({results.certificate.reasons.length}):</p>
              <ul className="eb-bg-reasons is-actions">
                {results.certificate.reasons.map((r, i) => {
                  const label = actionLabel(r);
                  const text = reasonText(compiled, r, card.record.plan.trackId);
                  return (
                    <li key={i}>
                      <span>{text}</span>
                      {label && <button type="button" className="eb-button is-small" disabled={busy} onClick={() => follow(r)} aria-label={label + ": " + text}>{label} ←</button>}
                    </li>
                  );
                })}
              </ul>
            </>
          ) : <p>لا ينقصه شيء للشهادة بحسب قواعد الطبقة.</p>}
          {results.estimateDisagrees && <p className="eb-bg-warning">تقدير المربّي اليدوي لا يتفق مع الحالة المحسوبة. راجِع أحدهما.</p>}
        </section>
      )}
      {compiled && results && <BagrutWhatIf compiled={compiled} record={record} studentName={card.student.displayName} />}

      {compiled && (
        <section className="eb-bg-section" aria-labelledby="eb-bg-card-subjects">
          <h3 id="eb-bg-card-subjects">المواد والعلامات</h3>
          {taken.length === 0 && <p className="eb-muted">لا مادة في خطة الطالب ولا علامة مسجَّلة بعد. اختر مواده من «المسار والمواد» أدناه.</p>}
          {taken.map(subjectId => {
            const cell = subjectCell(compiled, grades, subjectId);
            const units = compiled.subject.get(subjectId)?.units ?? null;
            const standing = results && results.subjects[subjectId] ? STANDING_LABEL[results.subjects[subjectId].standing] : null;
            return (
              <div key={subjectId} id={subjectAnchor(subjectId)} tabIndex={-1} className="eb-bg-subject">
                <h4><bdi>{subjectName(compiled, subjectId)}</bdi>{units !== null && <span className="eb-bg-weight">{units} وحدات</span>}</h4>
                <p className="eb-bg-subject-line">النهائي: <strong>{cell.result.final !== null ? cell.result.final : "—"}</strong>{standing ? " · " + standing : ""} · {requiredText(cell.required)}</p>
                <table className="eb-bg-parts">
                  <thead><tr><th scope="col">المكوّن</th><th scope="col">الوزن</th><th scope="col">المحاولات</th><th scope="col">إجراء</th></tr></thead>
                  <tbody>
                    {sheetColumns(compiled, subjectId).map(col => {
                      if (col.kind === "subject") { const source = subjectCell(compiled, grades, col.subjectId); return <tr key={"s:" + col.subjectId}><th scope="row">نهائي <bdi>{subjectName(compiled, col.subjectId)}</bdi></th><td>{weightText(col.weightPermille)}</td><td>{source.text}</td><td /></tr>; }
                      const attempts = liveAttempts(record, col.key);
                      // which attempt counts is the answer of the subject the questionnaire belongs to (a lower level for a `via` column)
                      const counted = (col.via ? subjectCell(compiled, grades, col.via) : cell).result.components.find(part => part.ref === "q:" + col.key);
                      const name = questionnaireName(compiled, col.key);
                      const here = form && form.subjectId === subjectId && form.questionnaire === col.key ? form : null;
                      return [
                        <tr key={col.key} className={here ? "is-editing" : undefined}>
                          <th scope="row"><bdi>{name}</bdi></th>
                          <td>{weightText(col.weightPermille)}{col.via ? <> من <bdi>{subjectName(compiled, col.via)}</bdi></> : null}</td>
                          <td>
                            {attempts.length === 0 ? <span className="eb-muted">لا علامة</span> : (
                              <ul className="eb-bg-attempts">
                                {attempts.map(a => (
                                  <li key={a.attemptId}>
                                    <span>{attemptText(a)}{a.sessionId ? " · " + (sessions.find(x => x.sessionId === a.sessionId)?.label || a.sessionId) : ""}{a.source && a.source.startsWith("import:") ? " · من المصنّف" : ""}{counted && counted.attemptId === a.attemptId && attempts.length > 1 ? " · المحتسبة" : ""}</span>
                                    <button type="button" className="eb-bg-link" disabled={busy} onClick={() => openForm(subjectId, col.key, a)} aria-label={"تعديل " + attemptText(a) + " في «" + name + "»"}>تعديل</button>
                                    {canDelete && <button type="button" className="eb-bg-link is-danger" disabled={busy} onClick={() => void remove(col.key, a)} aria-label={"حذف " + attemptText(a) + " من «" + name + "»"}>حذف</button>}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </td>
                          <td><button type="button" className="eb-button is-small" disabled={busy} onClick={() => openForm(subjectId, col.key, null)} aria-label={(attempts.length === 0 ? "إدخال علامة" : "إضافة محاولة") + " في «" + name + "»"}>{attempts.length === 0 ? "إدخال علامة" : "إضافة محاولة"}</button></td>
                        </tr>,
                        here ? <tr key={col.key + ":form"} className="eb-bg-form-row"><td colSpan={4}>{attemptForm(here)}</td></tr> : null
                      ];
                    })}
                  </tbody>
                </table>
              </div>
            );
          })}

          {schoolItems.length > 0 && (
            <div className="eb-bg-subject eb-bg-items" role="group" aria-labelledby="eb-bg-card-items">
              <h4 id="eb-bg-card-items">متطلبات مدرسية للشهادة (حصل / لم يحصل)</h4>
              <p className="eb-bg-hint">بدونها لا يحصل الطالب على شهادة بجروت كاملة.</p>
              <ul className="eb-bg-item-list">
                {schoolItems.map(item => {
                  const done = record.plan.schoolItemsDone.includes(item.itemId);
                  const label = labelOf(item.labels, item.itemId);
                  return (
                    <li key={item.itemId} className={done ? "is-done" : "is-missing"}>
                      <bdi className="eb-bg-item-name">{label}</bdi>
                      <span className="eb-bg-item-choice" role="radiogroup" aria-label={label}>
                        <label><input id={itemAnchor(item.itemId)} type="radio" name={"eb-bg-item-" + item.itemId} checked={done} disabled={busy} onChange={() => setItem(item.itemId, true)} /> حصل</label>
                        <label><input type="radio" name={"eb-bg-item-" + item.itemId} checked={!done} disabled={busy} onChange={() => setItem(item.itemId, false)} /> لم يحصل</label>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>
      )}

      {compiled && (
        <details className="eb-bg-section eb-bg-fold" open={planShown} onToggle={e => setPlanOpen((e.currentTarget as HTMLDetailsElement).open)}>
          <summary><h3 id="eb-bg-card-plan">المسار والمواد</h3><span className="eb-bg-fold-hint">{record.plan.trackId ? labelOf(compiled.track.get(record.plan.trackId)?.labels, record.plan.trackId) : "لم يُحدَّد المسار"} · {record.plan.subjects.length} مواد</span></summary>
          <label className="eb-bg-field is-inline"><span>المسار</span>
            <select id={PLAN_TRACK} value={plan.trackId || ""} onChange={e => setPlan({ ...plan, trackId: e.target.value || null })}>
              <option value="">لم يُحدَّد</option>
              {compiled.rules.tracks.map(t => <option key={t.trackId} value={t.trackId}>{labelOf(t.labels, t.trackId)}</option>)}
            </select>
          </label>
          <fieldset id={PLAN_SUBJECTS} tabIndex={-1} className="eb-bg-checks"><legend>مواد الطالب</legend>
            {compiled.rules.subjects.map(x => <label key={x.subjectId}><input type="checkbox" checked={plan.subjects.includes(x.subjectId)} onChange={() => setPlan({ ...plan, subjects: toggle(plan.subjects, x.subjectId) })} /> <bdi>{labelOf(x.labels, x.subjectId)}</bdi>{x.mainCode && <span className="eb-bg-code" dir="ltr">{x.mainCode}</span>}</label>)}
          </fieldset>
          <div className="eb-bg-actions"><button type="button" className="eb-button is-primary" disabled={busy} onClick={() => void send([{ kind: "plan.set", trackId: plan.trackId, subjects: plan.subjects, schoolItemsDone: record.plan.schoolItemsDone }], "حُفظ المسار والمواد.")}>حفظ المسار والمواد</button></div>
        </details>
      )}

      {compiled && (
        <details className="eb-bg-section eb-bg-fold">
          <summary><h3 id="eb-bg-card-staff">تقدير المربّي وملاحظة الطاقم</h3><span className="eb-bg-fold-hint">للطاقم فقط: لا يظهران للطالب.</span></summary>
          <label className="eb-bg-field is-inline"><span>التقدير اليدوي</span>
            <select value={estimate} onChange={e => setEstimate(e.target.value as ManualEstimate | "")}>
              <option value="">بلا تقدير</option>
              {(Object.keys(ESTIMATE_LABEL) as ManualEstimate[]).map(k => <option key={k} value={k}>{ESTIMATE_LABEL[k]}</option>)}
            </select>
          </label>
          <label className="eb-bg-field"><span>ملاحظة الطاقم</span><textarea rows={3} maxLength={500} value={note} onChange={e => setNote(e.target.value)} /></label>
          <div className="eb-bg-actions"><button type="button" className="eb-button is-primary" disabled={busy} onClick={() => void send([{ kind: "estimate.set", estimate: estimate || null }, { kind: "note.set", staffNote: note }], "حُفظ التقدير والملاحظة.")}>حفظ التقدير والملاحظة</button></div>
        </details>
      )}

      {compiled && <BagrutInterventions scope={scopeRef.scope} classIds={classIds ?? [card.student.classId]} staffRead={staffRead} open={tasksOpen} onOpen={setTasksOpen} record={record} busy={busy} onSend={send} />}

      {compiled && <BagrutMaterials token={token} scopeRef={scopeRef} studentId={studentId} run={run} rev={record.rev} />}

      <details className="eb-bg-section eb-bg-fold">
        <summary><h3 id="eb-bg-card-history">سجل تغييرات الطالب</h3><span className="eb-bg-fold-hint">{card.history.length === 0 ? "لا تغييرات بعد" : card.history.length + " تغييرات — اضغط للعرض"}</span></summary>
        {card.history.length === 0 ? <p className="eb-muted">لا تغييرات بعد.</p> : (
          <ol className="eb-bg-history">
            {card.history.map(h => (
              <li key={h.key}>
                <span className="eb-bg-history-when"><bdi dir="ltr">{whenText(h.at)}</bdi> · <bdi>{h.actorName || "—"}</bdi> · {changeSourceText(h.source)}</span>
                <span>{changeKindText(h.kind)}{h.questionnaire && compiled ? " «" + questionnaireName(compiled, h.questionnaire) + "»" : ""}: {changeValueText(h, h.before, staffName)} ← {changeValueText(h, h.after, staffName)}</span>
              </li>
            ))}
          </ol>
        )}
      </details>
      {prompt}
      {confirmDialog}
    </article>
  );
}
