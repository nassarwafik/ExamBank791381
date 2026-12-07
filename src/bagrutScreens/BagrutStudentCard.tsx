import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { errorText } from "../userFacingErrors";
import StatusBadge from "../ui/StatusBadge";
import { useConfirm } from "../ui/useConfirm";
import { GRADE_STATUSES, type CompiledRules, type GradeStatus, type ManualEstimate, type StudentGrades } from "../bagrut/engine";
import { SecondFactorCancelled, bagrutApi, type BagrutAttempt, type BagrutCard, type BagrutScopeRef, type BagrutSession, type RecordOp } from "./bagrutApi";
import { useSecondFactorRetry } from "./useSecondFactorRetry";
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
 */
type Props = { token: string; scopeRef: BagrutScopeRef; compiled: CompiledRules | null; studentId: string; sessions: BagrutSession[]; canDelete: boolean; onBack: () => void; onChanged: () => void };
type Plan = { trackId: string | null; subjects: string[]; schoolItemsDone: string[] };
type Draft = "plan" | "estimate" | "note";
const DRAFT_OF: Partial<Record<RecordOp["kind"], Draft>> = { "plan.set": "plan", "estimate.set": "estimate", "note.set": "note" };
const planOf = (record: BagrutCard["record"]): Plan => ({ trackId: record.plan.trackId, subjects: [...record.plan.subjects], schoolItemsDone: [...record.plan.schoolItemsDone] });
type AttemptForm = { questionnaire: string; attemptId: string | null; status: GradeStatus; exam: string; magen: string; sessionId: string };
const REFUSAL: Record<string, string> = { BAGRUT_STALE: "تغيّر سجل الطالب منذ فتح البطاقة. حُدّثت البطاقة: راجعها ثم أعد المحاولة.", BAGRUT_GRADE_INVALID: "العلامة أو حالتها غير صالحة.", BAGRUT_PLAN_INVALID: "المسار أو المواد غير صالحة.", BAGRUT_NOT_FOUND: "الطالب لم يعد في هذا النطاق." };

export default function BagrutStudentCard({ token, scopeRef, compiled, studentId, sessions, canDelete, onBack, onChanged }: Props) {
  const [card, setCard] = useState<BagrutCard | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [nonce, setNonce] = useState(0);
  const [form, setForm] = useState<AttemptForm | null>(null);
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

  const send = useCallback(async (ops: RecordOp[], done: string) => {
    if (!card || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const r = (await bagrutApi.save(token, scopeRef, [{ studentId, expectedRev: rev ?? card.record.rev, ops }])).results[0];
      if (r && r.ok) {
        if (typeof r.rev === "number") setRev(r.rev);
        for (const op of ops) { const draft = DRAFT_OF[op.kind]; if (draft) settled.current.add(draft); }
        setNotice(r.changed ? done : "لا تغيير: القيمة هي المحفوظة."); setForm(null); onChanged();
      }
      else setError(REFUSAL[(r && r.code) || ""] || "تعذّر الحفظ.");
      setNonce(n => n + 1);
    } catch (e) { setError(errorText(e, "تعذّر الحفظ.")); }
    finally { setBusy(false); }
  }, [card, rev, busy, token, scopeRef, studentId, onChanged]);

  const taken = useMemo(() => (compiled && card ? compiled.rules.subjects.filter(s => studentTakes(compiled, card.record, s.subjectId)).map(s => s.subjectId) : []), [compiled, card]);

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
  const openForm = (questionnaire: string, attempt: BagrutAttempt | null) => setForm({
    questionnaire, attemptId: attempt ? attempt.attemptId : null, status: attempt ? attempt.status : "graded",
    exam: attempt && typeof attempt.exam === "number" ? String(attempt.exam) : "", magen: attempt && typeof attempt.magen === "number" ? String(attempt.magen) : "", sessionId: (attempt && attempt.sessionId) || ""
  });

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
        <section className="eb-bg-section" aria-labelledby="eb-bg-card-status">
          <h3 id="eb-bg-card-status">حالة الشهادة</h3>
          <p>الوحدات: <strong>{results.certificate.units.earned}</strong> من {results.certificate.units.min} (الممكن بلوغه {results.certificate.units.reachable}) · مواد 5 وحدات: <strong>{results.certificate.fiveUnitSubjects.earned}</strong> من {results.certificate.fiveUnitSubjects.min}</p>
          {results.certificate.reasons.length > 0
            ? <ul className="eb-bg-reasons">{results.certificate.reasons.map((r, i) => <li key={i}>{reasonText(compiled, r)}</li>)}</ul>
            : <p>لا ينقصه شيء للشهادة بحسب قواعد الطبقة.</p>}
          {results.estimateDisagrees && <p className="eb-bg-warning">تقدير المربّي اليدوي لا يتفق مع الحالة المحسوبة. راجِع أحدهما.</p>}
        </section>
      )}

      {compiled && (
        <section className="eb-bg-section" aria-labelledby="eb-bg-card-subjects">
          <h3 id="eb-bg-card-subjects">المواد والعلامات</h3>
          {taken.length === 0 && <p className="eb-muted">لا مادة في خطة الطالب ولا علامة مسجَّلة بعد. اختر مواده من «المسار والمواد» أدناه.</p>}
          {taken.map(subjectId => {
            const cell = subjectCell(compiled, grades, subjectId);
            const units = compiled.subject.get(subjectId)?.units ?? null;
            const standing = results && results.subjects[subjectId] ? STANDING_LABEL[results.subjects[subjectId].standing] : null;
            return (
              <div key={subjectId} className="eb-bg-subject">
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
                      return (
                        <tr key={col.key}>
                          <th scope="row"><bdi>{name}</bdi></th>
                          <td>{weightText(col.weightPermille)}{col.via ? <> من <bdi>{subjectName(compiled, col.via)}</bdi></> : null}</td>
                          <td>
                            {attempts.length === 0 ? <span className="eb-muted">لا علامة</span> : (
                              <ul className="eb-bg-attempts">
                                {attempts.map(a => (
                                  <li key={a.attemptId}>
                                    <span>{attemptText(a)}{a.sessionId ? " · " + (sessions.find(s => s.sessionId === a.sessionId)?.label || a.sessionId) : ""}{a.source && a.source.startsWith("import:") ? " · من المصنّف" : ""}{counted && counted.attemptId === a.attemptId && attempts.length > 1 ? " · المحتسبة" : ""}</span>
                                    <button type="button" className="eb-bg-link" disabled={busy} onClick={() => openForm(col.key, a)} aria-label={"تعديل " + attemptText(a) + " في «" + name + "»"}>تعديل</button>
                                    {canDelete && <button type="button" className="eb-bg-link is-danger" disabled={busy} onClick={() => void remove(col.key, a)} aria-label={"حذف " + attemptText(a) + " من «" + name + "»"}>حذف</button>}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </td>
                          <td><button type="button" className="eb-button is-small" disabled={busy} onClick={() => openForm(col.key, null)} aria-label={"إضافة محاولة في «" + name + "»"}>إضافة محاولة</button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            );
          })}
          {form && (
            <form className="eb-bg-attempt-form" onSubmit={submitAttempt} noValidate aria-label={(form.attemptId ? "تعديل محاولة في «" : "محاولة جديدة في «") + questionnaireName(compiled, form.questionnaire) + "»"}>
              <strong>{form.attemptId ? "تعديل محاولة" : "محاولة جديدة"}: <bdi>{questionnaireName(compiled, form.questionnaire)}</bdi></strong>
              <label className="eb-bg-field is-inline"><span>الحالة</span>
                <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value as GradeStatus })}>{GRADE_STATUSES.map(s => <option key={s} value={s}>{GRADE_STATUS_LABEL[s]}</option>)}</select>
              </label>
              <label className="eb-bg-field is-inline"><span>علامة الامتحان</span><input type="text" inputMode="numeric" dir="ltr" maxLength={3} value={form.exam} onChange={e => setForm({ ...form, exam: e.target.value })} /></label>
              {compiled.questionnaire.get(form.questionnaire)?.magen && <label className="eb-bg-field is-inline"><span>المجين (علامة المدرسة)</span><input type="text" inputMode="numeric" dir="ltr" maxLength={3} value={form.magen} onChange={e => setForm({ ...form, magen: e.target.value })} /></label>}
              {sessions.length > 0 && (
                <label className="eb-bg-field is-inline"><span>الموعد</span>
                  <select value={form.sessionId} onChange={e => setForm({ ...form, sessionId: e.target.value })}><option value="">بلا موعد</option>{sessions.map(s => <option key={s.sessionId} value={s.sessionId}>{s.label}</option>)}</select>
                </label>
              )}
              <div className="eb-bg-actions">
                <button type="submit" className="eb-button is-primary" disabled={busy}>حفظ المحاولة</button>
                <button type="button" className="eb-button" onClick={() => setForm(null)}>إلغاء</button>
              </div>
            </form>
          )}
        </section>
      )}

      {compiled && (
        <section className="eb-bg-section" aria-labelledby="eb-bg-card-plan">
          <h3 id="eb-bg-card-plan">المسار والمواد</h3>
          <label className="eb-bg-field is-inline"><span>المسار</span>
            <select value={plan.trackId || ""} onChange={e => setPlan({ ...plan, trackId: e.target.value || null })}>
              <option value="">لم يُحدَّد</option>
              {compiled.rules.tracks.map(t => <option key={t.trackId} value={t.trackId}>{labelOf(t.labels, t.trackId)}</option>)}
            </select>
          </label>
          <fieldset className="eb-bg-checks"><legend>مواد الطالب</legend>
            {compiled.rules.subjects.map(s => <label key={s.subjectId}><input type="checkbox" checked={plan.subjects.includes(s.subjectId)} onChange={() => setPlan({ ...plan, subjects: toggle(plan.subjects, s.subjectId) })} /> <bdi>{labelOf(s.labels, s.subjectId)}</bdi>{s.mainCode && <span className="eb-bg-code" dir="ltr">{s.mainCode}</span>}</label>)}
          </fieldset>
          {compiled.rules.eligibility.schoolItems.length > 0 && (
            <fieldset className="eb-bg-checks"><legend>التقييم المدرسي المنجَز</legend>
              {compiled.rules.eligibility.schoolItems.map(i => <label key={i.itemId}><input type="checkbox" checked={plan.schoolItemsDone.includes(i.itemId)} onChange={() => setPlan({ ...plan, schoolItemsDone: toggle(plan.schoolItemsDone, i.itemId) })} /> <bdi>{labelOf(i.labels, i.itemId)}</bdi></label>)}
            </fieldset>
          )}
          <div className="eb-bg-actions"><button type="button" className="eb-button is-primary" disabled={busy} onClick={() => void send([{ kind: "plan.set", trackId: plan.trackId, subjects: plan.subjects, schoolItemsDone: plan.schoolItemsDone }], "حُفظ المسار والمواد.")}>حفظ المسار والمواد</button></div>
        </section>
      )}

      {compiled && (
        <section className="eb-bg-section" aria-labelledby="eb-bg-card-staff">
          <h3 id="eb-bg-card-staff">تقدير المربّي وملاحظة الطاقم</h3>
          <p className="eb-bg-hint">للطاقم فقط: لا يظهران للطالب.</p>
          <label className="eb-bg-field is-inline"><span>التقدير اليدوي</span>
            <select value={estimate} onChange={e => setEstimate(e.target.value as ManualEstimate | "")}>
              <option value="">بلا تقدير</option>
              {(Object.keys(ESTIMATE_LABEL) as ManualEstimate[]).map(k => <option key={k} value={k}>{ESTIMATE_LABEL[k]}</option>)}
            </select>
          </label>
          <label className="eb-bg-field"><span>ملاحظة الطاقم</span><textarea rows={3} maxLength={500} value={note} onChange={e => setNote(e.target.value)} /></label>
          <div className="eb-bg-actions"><button type="button" className="eb-button is-primary" disabled={busy} onClick={() => void send([{ kind: "estimate.set", estimate: estimate || null }, { kind: "note.set", staffNote: note }], "حُفظ التقدير والملاحظة.")}>حفظ التقدير والملاحظة</button></div>
        </section>
      )}

      <section className="eb-bg-section" aria-labelledby="eb-bg-card-history">
        <h3 id="eb-bg-card-history">سجل تغييرات الطالب</h3>
        {card.history.length === 0 ? <p className="eb-muted">لا تغييرات بعد.</p> : (
          <ol className="eb-bg-history">
            {card.history.map(h => (
              <li key={h.key}>
                <span className="eb-bg-history-when"><bdi dir="ltr">{whenText(h.at)}</bdi> · <bdi>{h.actorName || "—"}</bdi> · {changeSourceText(h.source)}</span>
                <span>{changeKindText(h.kind)}{h.questionnaire && compiled ? " «" + questionnaireName(compiled, h.questionnaire) + "»" : ""}: {changeValueText(h, h.before)} ← {changeValueText(h, h.after)}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
      {prompt}
      {confirmDialog}
    </article>
  );
}
