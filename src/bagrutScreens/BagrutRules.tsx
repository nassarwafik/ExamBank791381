import { dateText } from "../student/studentBagrutView";
import { useState } from "react";
import { errorText } from "../userFacingErrors";
import { TeacherHttpError } from "../teacherFetch";
import StatusBadge from "../ui/StatusBadge";
import { useConfirm } from "../ui/useConfirm";
import { validateRuleSet, type RuleProblem, type RuleSet } from "../bagrut/engine";
import { SecondFactorCancelled, bagrutApi, type BagrutRulesView, type BagrutScopeRef, type BagrutSession, type RuleSetDoc, type RuleSetSummary } from "./bagrutApi";
import BagrutRuleEditor from "./BagrutRuleEditor";
import { useSecondFactorRetry } from "./useSecondFactorRetry";
import { impactText, labelOf, problemText, whenText } from "./bagrutText";
import { weightText } from "./bagrutView";

/**
 * BGR5 — «بجروتي+»: «القواعد والمواعيد» (design record §4.5, §19). Everyone in the scope reads the ACTIVE rules: what each subject is
 * made of and with which weights. The coordinator alone drafts a rule set (a copy of the seed weights or of one of the cohort's
 * sets), publishes it — which freezes it for good — and activates a published one; publishing and activating ask for a fresh second
 * factor. A published set is never edited: a change is a new set. The coordinator also keeps the exam sessions and their dates.
 */
type Props = { token: string; scopeRef: BagrutScopeRef; view: BagrutRulesView; canManage: boolean; onChanged: () => void };

export default function BagrutRules({ token, scopeRef, view, canManage, onChanged }: Props) {
  const [draft, setDraft] = useState<RuleSetDoc | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [problems, setProblems] = useState<RuleProblem[]>([]);
  // The rules the listed problems belong to, so each one names its subject («עברית»: عدد الوحدات غير محدَّد).
  const [problemRules, setProblemRules] = useState<RuleSet | null>(null);
  const [notice, setNotice] = useState("");
  const { run, prompt } = useSecondFactorRetry(token);
  const { confirm, confirmDialog } = useConfirm();
  const cohortId = scopeRef.cohortId;
  const active = view.active;
  // BGR37 — two-person activation: the server decides (a request, another coordinator's approval); the screen reflects it.
  const twoPerson = view.twoPerson === true;
  const pending = view.pending ?? null;
  const pendingOpen = pending !== null && !pending.expired;
  const pendingLabel = pending ? view.ruleSets.find(s => s.ruleSetId === pending.ruleSetId)?.label || "مجموعة قواعد" : "";

  async function act(action: () => Promise<void>, fallback: string) {
    if (busy) return;
    setBusy(true); setError(""); setNotice(""); setProblems([]); setProblemRules(null);
    try { await action(); } catch (e) {
      if (e instanceof SecondFactorCancelled) return;
      setError(e instanceof TeacherHttpError && e.code === "BAGRUT_STALE" ? "عُدّلت في نافذة أخرى. حُدّثت الصفحة: أعد المحاولة." : errorText(e, fallback));
      onChanged();
    } finally { setBusy(false); }
  }
  const openDraft = (ruleSetId: string) => act(async () => { setDraft((await bagrutApi.ruleSet(token, scopeRef, ruleSetId)).ruleSet); }, "تعذّر فتح المسودة.");
  const createDraft = (from: string | null) => act(async () => { const r = await bagrutApi.draftCreate(token, cohortId, from); setDraft(r.ruleSet); setProblems(r.unconfirmed); setNotice("أُنشئت مسودة جديدة."); onChanged(); }, "تعذّر إنشاء المسودة.");
  const saveDraft = (rules: RuleSet) => act(async () => {
    if (!draft) return;
    const r = await bagrutApi.draftSave(token, cohortId, draft.ruleSetId, draft.rev, rules);
    setDraft({ ...draft, ...r.ruleSet, rules }); setProblems(r.unconfirmed); setNotice("حُفظت المسودة."); onChanged();
  }, "تعذّر حفظ المسودة.");
  const publish = (set: RuleSetSummary) => act(async () => {
    if (!(await confirm({ title: "نشر مجموعة القواعد", message: "بعد النشر لا تُعدَّل «" + set.label + "» أبدًا: أي تغيير لاحق مجموعة جديدة. هل تنشرها؟", confirmLabel: "نشر" }))) return;
    try {
      await run(() => bagrutApi.publish(token, cohortId, set.ruleSetId, set.rev));
    } catch (e) {
      // BGR10 — the server refused because something is not stated yet (units): say WHAT, subject by subject. The list is the engine's
      // reading of the same set; the server's refusal stays the decision.
      if (e instanceof TeacherHttpError && e.code === "BAGRUT_RULES_UNCONFIRMED") {
        const doc = (await bagrutApi.ruleSet(token, scopeRef, set.ruleSetId).catch(() => null))?.ruleSet;
        if (doc) { setProblemRules(doc.rules); setProblems(validateRuleSet(doc.rules).filter(p => p.severity === "unconfirmed")); }
      }
      throw e;
    }
    setDraft(null); setNotice("نُشرت المجموعة. فعّلها لتُحسب بها نتائج الطبقة."); onChanged();
  }, "تعذّر نشر مجموعة القواعد.");
  // BGR24 (§38): the effect on the layer first — the server reads every student under both sets and writes nothing. If it cannot be
  // read, the confirmation says so and the coordinator still decides.
  async function effectOf(ruleSetId: string) {
    try { return impactText((await run(() => bagrutApi.impact(token, cohortId, ruleSetId))).impact); } catch (e) {
      if (e instanceof SecondFactorCancelled) throw e;
      return "تعذّر حساب أثر التفعيل على الطلاب.";
    }
  }
  const activate = (set: RuleSetSummary) => act(async () => {
    const effect = await effectOf(set.ruleSetId);
    if (twoPerson) {
      if (!(await confirm({ title: "طلب تفعيل مجموعة القواعد", message: "تفعيل «" + set.label + "» في هذه الطبقة يحتاج موافقة مركّز آخر خلال 72 ساعة. لا يتغيّر شيء حتى يوافق. " + effect, confirmLabel: "إرسال الطلب" }))) return;
      await run(() => bagrutApi.activate(token, cohortId, set.ruleSetId, view.settings.rev));
      setNotice("أُرسل طلب التفعيل. تُفعَّل المجموعة حين يوافق مركّز آخر في الطبقة."); onChanged();
      return;
    }
    if (!(await confirm({ title: "تفعيل مجموعة القواعد", message: "تُحسب نتائج كل طلاب الطبقة بـ«" + set.label + "» من الآن. العلامات المسجَّلة لا تتغيّر. " + effect, confirmLabel: "تفعيل" }))) return;
    await run(() => bagrutApi.activate(token, cohortId, set.ruleSetId, view.settings.rev));
    setNotice("فُعِّلت المجموعة."); onChanged();
  }, "تعذّر تفعيل مجموعة القواعد.");
  const approve = () => act(async () => {
    if (!pending) return;
    const effect = await effectOf(pending.ruleSetId);
    if (!(await confirm({ title: "الموافقة على طلب التفعيل", message: "تُحسب نتائج كل طلاب الطبقة بـ«" + pendingLabel + "» من الآن. العلامات المسجَّلة لا تتغيّر. " + effect, confirmLabel: "موافقة وتفعيل" }))) return;
    await run(() => bagrutApi.approve(token, cohortId, pending.ruleSetId, view.settings.rev));
    setNotice("وافقتَ على الطلب، فُعِّلت المجموعة."); onChanged();
  }, "تعذّرت الموافقة على طلب التفعيل.");
  const cancelRequest = () => act(async () => {
    if (!pending) return;
    const title = pending.expired ? "إزالة الطلب المنتهي" : pending.mine ? "سحب طلب التفعيل" : "رفض طلب التفعيل";
    if (!(await confirm({ title, message: "يُزال طلب تفعيل «" + pendingLabel + "»، وتبقى القواعد المفعَّلة كما هي.", confirmLabel: pending.expired ? "إزالة" : pending.mine ? "سحب الطلب" : "رفض الطلب" }))) return;
    await run(() => bagrutApi.cancelActivation(token, cohortId, view.settings.rev));
    setNotice("أُزيل طلب التفعيل."); onChanged();
  }, "تعذّر إلغاء طلب التفعيل.");

  return (
    <div className="eb-bg-rules">
      {notice && <p className="eb-bg-done" role="status">{notice}</p>}
      {error && <p className="eb-bg-error" role="alert">{error}</p>}
      {problems.length > 0 && (!draft || problemRules !== null) && (
        <div className="eb-bg-warning" role="status">
          <p>{problems.length} معلومة لم تُحدَّد بعد. افتح المسودة بـ«تعديل»، واكتب عدد الوحدات لكل موضوع مذكور هنا، أو احذف الموضوع الذي لا يُتعلَّم في المدرسة، ثم احفظ المسودة وانشرها:</p>
          <ul>{problems.slice(0, 20).map((p, i) => <li key={i}>{problemText(p, problemRules)}</li>)}{problems.length > 20 && <li>و{problems.length - 20} أخرى</li>}</ul>
        </div>
      )}

      <section className="eb-bg-section" aria-labelledby="eb-bg-rules-active">
        <h3 id="eb-bg-rules-active">القواعد المفعَّلة</h3>
        {!active ? <p className="eb-bg-warning" role="status">لم تُفعَّل قواعد لهذه الطبقة بعد. {canManage ? "أنشئ مسودة، حدّد وحدات المواد والمسارات، انشرها ثم فعّلها." : "يفعّلها مركّز الطبقة."}</p> : (
          <>
            <p><strong><bdi>{active.label}</bdi></strong> · علامة النجاح {active.rules.passMark} · {active.rules.retakePolicy === "highest" ? "تُحتسب أعلى محاولة" : "تُحتسب آخر محاولة"} · الحد الأدنى {active.rules.eligibility.minUnits} وحدة · نُشرت <bdi dir="ltr">{whenText(active.publishedAt)}</bdi></p>
            <details><summary>المواد ومكوّناتها ({active.rules.subjects.length})</summary>
              <div className="eb-bg-scroll" role="region" aria-label="مواد القواعد المفعَّلة" tabIndex={0}>
                <table className="eb-bg-table is-cards is-rules">
                  <thead><tr><th scope="col" className="eb-bg-sticky">المادة</th><th scope="col">الوحدات</th><th scope="col">المكوّنات والأوزان</th></tr></thead>
                  <tbody>
                    {active.rules.subjects.map(s => (
                      <tr key={s.subjectId}>
                        <th scope="row" className="eb-bg-sticky"><bdi>{labelOf(s.labels, s.subjectId)}</bdi></th>
                        <td data-label="الوحدات">{s.units === null ? "غير محدَّدة" : s.units}</td>
                        <td data-label="المكوّنات والأوزان">{s.components.map((part, i) => {
                          const name = "questionnaire" in part ? labelOf(active.rules.questionnaires.find(q => q.key === part.questionnaire)?.labels, part.questionnaire) : "نهائي " + labelOf(active.rules.subjects.find(x => x.subjectId === part.fromSubject)?.labels, part.fromSubject);
                          return <span key={i} className="eb-bg-part"><bdi>{name}</bdi> {weightText(part.weightPermille)}</span>;
                        })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
            <details><summary>المسارات ({active.rules.tracks.length})</summary>
              <ul>{active.rules.tracks.map(t => <li key={t.trackId}><bdi>{labelOf(t.labels, t.trackId)}</bdi>: {t.slots.map(slot => labelOf(slot.labels, slot.slotId)).join("، ") || "بلا متطلبات"}</li>)}</ul>
            </details>
          </>
        )}
      </section>

      {canManage && pending && (
        <section className="eb-bg-section" aria-labelledby="eb-bg-rules-pending">
          <h3 id="eb-bg-rules-pending">طلب تفعيل بانتظار الموافقة</h3>
          <p>تفعيل <strong><bdi>{pendingLabel}</bdi></strong> · طُلب <bdi dir="ltr">{whenText(pending.requestedAt)}</bdi> · {pending.expired ? "انتهت مدته" : "ينتهي"} <bdi dir="ltr">{whenText(pending.expiresAt)}</bdi></p>
          <p className={pending.expired ? "eb-bg-warning" : "eb-muted"} role="status">{pending.expired ? "انتهت مدة هذا الطلب ولم يُفعَّل شيء. يمكن طلب التفعيل من جديد." : pending.mine ? "طلبتَه أنت: يوافق عليه مركّز آخر في الطبقة." : "طلبه مركّز آخر في الطبقة: راجع الأثر ثم وافق أو ارفض."}</p>
          <div className="eb-bg-actions">
            {pendingOpen && !pending.mine && <button type="button" className="eb-button is-primary" disabled={busy} onClick={() => void approve()}>موافقة وتفعيل</button>}
            <button type="button" className="eb-button is-quiet" disabled={busy} onClick={() => void cancelRequest()}>{pending.expired ? "إزالة الطلب" : pending.mine ? "سحب الطلب" : "رفض الطلب"}</button>
          </div>
        </section>
      )}

      {canManage && (
        <section className="eb-bg-section" aria-labelledby="eb-bg-rules-sets">
          <h3 id="eb-bg-rules-sets">مجموعات القواعد</h3>
          {view.ruleSets.length === 0 ? <p className="eb-muted">لا مجموعة بعد.</p> : (
            <ul className="eb-bg-sets">
              {view.ruleSets.map(set => {
                const isActive = view.settings.ruleSetId === set.ruleSetId;
                return (
                  <li key={set.ruleSetId}>
                    <span><bdi>{set.label}</bdi></span>
                    <StatusBadge tone={set.state === "draft" ? "warn" : isActive ? "success" : "neutral"}>{set.state === "draft" ? "مسودة" : isActive ? "منشورة ومفعَّلة" : "منشورة"}</StatusBadge>
                    {set.state === "draft" && <button type="button" className="eb-button is-small" disabled={busy} onClick={() => void openDraft(set.ruleSetId)} aria-label={"تعديل المسودة «" + set.label + "»"}>تعديل</button>}
                    {set.state === "draft" && <button type="button" className="eb-button is-small" disabled={busy} onClick={() => void publish(set)} aria-label={"نشر «" + set.label + "»"}>نشر</button>}
                    {set.state === "published" && !isActive && !pendingOpen && <button type="button" className="eb-button is-small is-primary" disabled={busy} onClick={() => void activate(set)} aria-label={(twoPerson ? "طلب تفعيل «" : "تفعيل «") + set.label + "»"}>{twoPerson ? "طلب التفعيل" : "تفعيل"}</button>}
                    <button type="button" className="eb-button is-small is-quiet" disabled={busy} onClick={() => void createDraft(set.ruleSetId)} aria-label={"مسودة جديدة من «" + set.label + "»"}>مسودة جديدة منها</button>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="eb-bg-actions"><button type="button" className="eb-button" disabled={busy} onClick={() => void createDraft(null)}>مسودة جديدة من الأوزان الأساسية</button></div>
          {draft && draft.state === "draft" && <BagrutRuleEditor key={draft.ruleSetId + "@" + draft.rev} rules={draft.rules} busy={busy} onSave={rules => void saveDraft(rules)} onClose={() => setDraft(null)} />}
        </section>
      )}

      <Sessions key={view.settings.rev} token={token} cohortId={cohortId} view={view} canManage={canManage} onSaved={() => { setError(""); setNotice("حُفظت المواعيد."); onChanged(); }} />
      {prompt}
      {confirmDialog}
    </div>
  );
}

const slug = (n: number) => "moed-" + n;
function Sessions({ token, cohortId, view, canManage, onSaved }: { token: string; cohortId: string; view: BagrutRulesView; canManage: boolean; onSaved: () => void }) {
  const [sessions, setSessions] = useState<BagrutSession[]>(view.settings.sessions);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const questionnaires = view.active ? view.active.rules.questionnaires : [];
  const change = (next: BagrutSession[]) => { setSessions(next); setDirty(true); };
  const patch = (i: number, p: Partial<BagrutSession>) => change(sessions.map((s, k) => (k === i ? { ...s, ...p } : s)));

  async function save() {
    if (busy) return;
    if (sessions.some(s => !s.label.trim() || s.exams.some(e => !e.questionnaire || !/^\d{4}-\d{2}-\d{2}$/.test(e.date)))) { setError("لكل موعد اسم، ولكل امتحان استمارة وتاريخ."); return; }
    setBusy(true); setError("");
    try { await bagrutApi.sessionsSave(token, cohortId, view.settings.rev, sessions); setDirty(false); onSaved(); }
    catch (e) { setError(errorText(e, "تعذّر حفظ المواعيد.")); }
    finally { setBusy(false); }
  }

  return (
    <section className="eb-bg-section" aria-labelledby="eb-bg-sessions">
      <h3 id="eb-bg-sessions">مواعيد الامتحانات</h3>
      {error && <p className="eb-bg-error" role="alert">{error}</p>}
      {sessions.length === 0 && <p className="eb-muted">لا مواعيد بعد.</p>}
      {sessions.map((s, i) => (
        <fieldset key={s.sessionId} className="eb-bg-track"><legend><bdi>{s.label || "موعد"}</bdi></legend>
          {canManage && <label className="eb-bg-field is-inline"><span>اسم الموعد</span><input type="text" maxLength={80} value={s.label} onChange={e => patch(i, { label: e.target.value })} /></label>}
          <ul className="eb-bg-components">
            {s.exams.map((exam, j) => (
              <li key={j}>
                {canManage ? (
                  <>
                    <select aria-label={"استمارة الامتحان " + (j + 1) + " في " + s.label} value={exam.questionnaire} onChange={e => patch(i, { exams: s.exams.map((x, k) => (k === j ? { ...x, questionnaire: e.target.value } : x)) })}>
                      <option value="">اختر الاستمارة</option>
                      {questionnaires.map(q => <option key={q.key} value={q.key}>{labelOf(q.labels, q.key)}</option>)}
                    </select>
                    <input type="date" aria-label={"تاريخ الامتحان " + (j + 1) + " في " + s.label} value={exam.date} onChange={e => patch(i, { exams: s.exams.map((x, k) => (k === j ? { ...x, date: e.target.value } : x)) })} />
                    <button type="button" className="eb-bg-link is-danger" onClick={() => patch(i, { exams: s.exams.filter((_, k) => k !== j) })}>حذف</button>
                  </>
                ) : <span><bdi>{labelOf(questionnaires.find(q => q.key === exam.questionnaire)?.labels, exam.questionnaire)}</bdi> · <bdi dir="ltr">{dateText(exam.date)}</bdi></span>}
              </li>
            ))}
          </ul>
          {canManage && (
            <div className="eb-bg-actions">
              <button type="button" className="eb-button is-small" onClick={() => patch(i, { exams: [...s.exams, { questionnaire: "", date: "" }] })}>إضافة امتحان</button>
              <button type="button" className="eb-button is-small" onClick={() => change(sessions.filter((_, k) => k !== i))}>حذف الموعد</button>
            </div>
          )}
        </fieldset>
      ))}
      {canManage && (
        <div className="eb-bg-actions">
          <button type="button" className="eb-button" onClick={() => { let n = sessions.length + 1; while (sessions.some(s => s.sessionId === slug(n))) n++; change([...sessions, { sessionId: slug(n), label: "موعد " + n, exams: [] }]); }}>إضافة موعد</button>
          <button type="button" className="eb-button is-primary" disabled={busy || !dirty} onClick={() => void save()}>حفظ المواعيد</button>
        </div>
      )}
    </section>
  );
}
