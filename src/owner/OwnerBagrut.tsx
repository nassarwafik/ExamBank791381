import { dateText } from "../student/studentBagrutView";
import { Suspense, lazy, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { IconPlus, IconWarning } from "../icons";
import {
  ownerBagrutApi, ownerClassesApi, ownerSchoolsApi, ownerTeachersApi,
  type ApiResult, type BagrutClassRequest, type BagrutCohort, type BagrutMissingAccess, type BagrutRetention, type BagrutUnfinishedDeletion, type ManagedSchool, type ManagedTeacher, type OwnerClass
} from "./ownerApi";
import StepUpPrompt from "./StepUpPrompt";
import OwnerBagrutRetention from "./OwnerBagrutRetention";
import { ownerTeacherHash } from "./ownerRoute";
import { lazyWithRetry } from "../lazyWithRetry";

// BGR7 — the layer's report is its own lazy chunk: the console downloads it only when the owner opens a report.
const OwnerBagrutReport = lazy(lazyWithRetry(() => import("./OwnerBagrutReport"), "owner-bagrut-report"));

/**
 * BGR5 — «بجروتي+» in the Owner Console (#/owner/bagrut; /api/owner-bagrut, design record §4.1, §4.2, §4.4, §19).
 * The owner SETS THE MODULE UP, and — BGR7, owner decision 3 — READS a layer's report on request («تقرير الطبقة», OwnerBagrutReport.tsx:
 * read only, a recent second-factor check, no identity number); a grade is edited only by the coordinator and the homeroom teacher:
 *   - a layer (cohort): a name and a graduation year, optionally the school it belongs to (presentation only);
 *   - its homeroom classes: a class of a teacher who has a console account — that teacher becomes the homeroom teacher of its students;
 *   - its coordinators: a console account. Adding one answers a ONE-TIME enrolment code for the coordinator's second factor: it is shown
 *     once, on this screen, and the owner hands it over in person. «إعادة ضبط التحقق بخطوتين» is the recovery path (a new code);
 *   - BGR9 — «حذف الطبقة»: only an EMPTY layer (no homeroom, no coordinator), its name typed again. Its grades, rules, settings and
 *     imports are deleted; its change log and the owner's audit log stay. A deletion that did not finish is listed and finished here;
 *   - BGR40 — «تنزيل نسخة»: the server's copy of the layer (its students' records with their names, its rules; no identity number, no
 *     staff note), saved as a JSON file for the owner to keep before he deletes it. A recent second-factor check; recorded in the audit;
 *   - every change needs a recent second-factor check (asked inline, then retried) and is recorded in the owner's audit log by the
 *     server BEFORE it happens. The server decides everything; a 401 signs the owner out.
 * The access a coordinator or a homeroom teacher needs (the «بجروتي+» presets) is assigned in «الصلاحيات», as for every teacher;
 * BGR61 — what a member's account lacks for his role is said beside his name (MissingAccess).
 */

/** An account the Owner Console issued: the only kind that can coordinate a layer or own a homeroom class (the server checks again). */
const CONSOLE_ACCOUNT = /^t_[a-f0-9]{16}$/;
const THIS_YEAR = new Date().getFullYear();

type Issued = { name: string; code: string };
type Pending = { kind: "homeroom"; cohortId: string; classId: string; label: string } | { kind: "coordinator"; cohortId: string; accountId: string; label: string } | { kind: "principal"; cohortId: string; accountId: string; label: string } | { kind: "subjectTeacher"; cohortId: string; accountId: string; label: string } | { kind: "reset"; accountId: string; label: string };

/** BGR38 — a calendar day of an ISO moment (the date the owner reads on a card). */
const dayText = (iso: string) => dateText(iso.slice(0, 10));
/** BGR40 — saves a JSON document as a file on the owner's device. */
function saveJson(doc: unknown, name: string) {
  const blob = new Blob([JSON.stringify(doc, null, 2) + "\n"], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export default function OwnerBagrut({ token, onSignedOut }: { token: string; onSignedOut: () => void }) {
  const [cohorts, setCohorts] = useState<BagrutCohort[] | null>(null);
  const [unfinished, setUnfinished] = useState<BagrutUnfinishedDeletion[]>([]);
  const [retention, setRetention] = useState<BagrutRetention | null | undefined>(undefined);   // BGR38: null = stored but not understood
  const [teachers, setTeachers] = useState<ManagedTeacher[]>([]);
  const [schools, setSchools] = useState<ManagedSchool[]>([]);
  const [nonce, setNonce] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [enforced, setEnforced] = useState(false);
  const [stepUp, setStepUp] = useState<{ retry: () => Promise<void> } | null>(null);
  const [issued, setIssued] = useState<Issued | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [label, setLabel] = useState("");
  const [year, setYear] = useState(String(THIS_YEAR + 1));
  const [schoolId, setSchoolId] = useState("");

  useEffect(() => {
    let live = true;
    void Promise.all([ownerBagrutApi.list(token), ownerTeachersApi.list(token), ownerSchoolsApi.list(token)]).then(([c, t, s]) => {
      if (!live) return;
      if ((!c.ok && c.status === 401) || (!t.ok && t.status === 401)) { onSignedOut(); return; }
      if (!c.ok) { setError(c.error); return; }
      setCohorts(c.data.cohorts);
      setEnforced(c.data.accessMode === "enforce");
      setUnfinished(c.data.unfinished || []);
      setRetention(c.data.retention === undefined ? undefined : c.data.retention);
      if (t.ok) setTeachers(t.data.teachers.filter(x => CONSOLE_ACCOUNT.test(x.accountId)));
      if (s.ok) setSchools(s.data.schools);
    });
    return () => { live = false; };
  }, [token, nonce, onSignedOut]);
  const reload = () => setNonce(n => n + 1);

  async function send<T>(call: () => Promise<ApiResult<T>>, onOk: (data: T) => void): Promise<void> {
    setBusy(true);
    setError("");
    setNotice("");
    const r = await call();
    setBusy(false);
    if (r.ok) { setStepUp(null); onOk(r.data); return; }
    if (r.status === 401) { onSignedOut(); return; }
    if (r.code === "STEP_UP_REQUIRED") { setStepUp({ retry: () => send(call, onOk) }); return; }
    setStepUp(null);
    setError(r.error);
  }

  function create(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const name = label.trim(), graduationYear = Number(year);
    if (!name) { setError("اكتب اسم الطبقة."); return; }
    if (!Number.isInteger(graduationYear) || graduationYear < 2020 || graduationYear > 2100) { setError("سنة التخرّج غير صالحة."); return; }
    void send(() => ownerBagrutApi.create(token, { label: name, graduationYear, ...(schoolId ? { schoolId } : {}) }), () => { setLabel(""); setShowCreate(false); setNotice("أُنشئت الطبقة. أضف صفوفها التربوية ومركّزها."); reload(); });
  }

  function confirmPending() {
    const p = pending;
    if (!p) return;
    setPending(null);
    if (p.kind === "homeroom") void send(() => ownerBagrutApi.removeHomeroom(token, p.cohortId, p.classId), () => { setNotice("أُزيل الصف من الطبقة. علامات طلابه محفوظة."); reload(); });
    else if (p.kind === "coordinator") void send(() => ownerBagrutApi.removeCoordinator(token, p.cohortId, p.accountId), () => { setNotice("أُزيل المركّز من الطبقة."); reload(); });
    else if (p.kind === "subjectTeacher") void send(() => ownerBagrutApi.removeSubjectTeacher(token, p.cohortId, p.accountId), () => { setNotice("أُزيل معلّم المادة من الطبقة."); reload(); });
    else if (p.kind === "principal") void send(() => ownerBagrutApi.removePrincipal(token, p.cohortId, p.accountId), () => { setNotice("أُزيل المدير من الطبقة."); reload(); });
    else void send(() => ownerBagrutApi.resetMfa(token, p.accountId), d => { setIssued({ name: p.label, code: d.enrolmentCode }); reload(); });
  }

  const deleteCohort = (cohortId: string, confirmLabel: string) => send(() => ownerBagrutApi.deleteCohort(token, cohortId, confirmLabel), () => {
    setNotice("حُذفت الطبقة. سجلّ تغييرات علاماتها وسجلّ التدقيق محفوظان.");
    reload();
  });

  // BGR40 — the server's copy, saved as it came (the owner keeps it; nothing is written but the owner audit).
  const exportCohort = (cohortId: string) => send(() => ownerBagrutApi.exportCohort(token, cohortId), d => {
    const label = d.export.cohort.label.replace(/[\\/:*?"<>|]+/g, " ").trim();
    saveJson(d.export, "بجروتي - " + label + " - " + d.export.exportedAt.slice(0, 10) + ".json");
    setNotice("نُزّلت نسخة من بيانات الطبقة. احفظ الملف في مكان آمن: فيه أسماء الطلاب وعلاماتهم.");
  });

  const teacherName = (accountId: string) => { const t = teachers.find(x => x.accountId === accountId); return t ? t.displayName : ""; };
  const schoolName = (id: string | null) => { const s = schools.find(x => x.schoolId === id); return s ? s.name : ""; };

  return (
    <section className="eb-owner-panel eb-owner-bagrut" aria-labelledby="eb-owner-bagrut-title">
      <div className="eb-owner-panel-head">
        <h2 id="eb-owner-bagrut-title" className="eb-owner-h2">بجروتي+</h2>
        {!showCreate && <button type="button" className="eb-owner-secondary" onClick={() => setShowCreate(true)}><IconPlus size={16} aria-hidden="true" /> طبقة جديدة</button>}
      </div>
      <p className="eb-owner-hint">متابعة استحقاق شهادة البجروت. أنشئ الطبقة، ثم أضف صفوفها التربوية ومركّزها. العلامات لا تُحرَّر هنا: يحرّرها المركّز بعد التحقق بخطوتين، ومربّي الصف لطلاب صفه فقط. «تقرير الطبقة» يعرضها للقراءة عند طلبك. صلاحيات «بجروتي+» تُمنح للمعلّم من قسم «الصلاحيات».</p>

      {stepUp && <StepUpPrompt token={token} onSignedOut={onSignedOut} onCancel={() => setStepUp(null)} onConfirmed={() => stepUp.retry()} />}
      {error && <div className="auth-error" role="alert"><IconWarning size={16} aria-hidden="true" />{error}</div>}
      {notice && <p className="eb-owner-hint eb-owner-done" role="status">{notice}</p>}

      {issued && (
        <div className="eb-owner-secret" role="group" aria-label="رمز تسجيل التحقق بخطوتين">
          <strong>رمز التسجيل لـ<bdi>{issued.name}</bdi></strong>
          <code dir="ltr">{issued.code}</code>
          <span>يظهر هذا الرمز مرة واحدة فقط. سلّمه للمركّز شخصيًّا: يكتبه عند أول دخول إلى «بجروتي+» ليربط تطبيق التحقق. لا ترسله في رسالة.</span>
          <div className="eb-owner-actions"><button type="button" className="eb-owner-secondary" onClick={() => setIssued(null)}>سلّمتُ الرمز، أخفِه</button></div>
        </div>
      )}

      {pending && (
        <div className="eb-owner-confirm" role="group" aria-label="تأكيد الإجراء">
          <p>{pending.kind === "homeroom" ? "إزالة «" + pending.label + "» من الطبقة: لن يرى مربّيه طلابه في «بجروتي+» بعدها. علامات الطلاب تبقى محفوظة."
            : pending.kind === "coordinator" ? "إزالة " + pending.label + " من مركّزي الطبقة: لن يرى علاماتها بعدها."
            : pending.kind === "principal" ? "إزالة " + pending.label + " من مديري الطبقة: لن يرى أعدادها بعدها."
            : pending.kind === "subjectTeacher" ? "إزالة " + pending.label + " من معلّمي المواد في الطبقة: لن يرى علامات مواده فيها بعدها."
            : "إعادة ضبط التحقق بخطوتين لـ" + pending.label + ": يتوقف تطبيقه الحالي ورموز الاسترداد فورًا، ويصدر رمز تسجيل جديد."}</p>
          <div className="eb-owner-actions">
            <button type="button" className="eb-owner-secondary eb-owner-danger" disabled={busy} onClick={confirmPending}>تأكيد</button>
            <button type="button" className="eb-owner-secondary" onClick={() => setPending(null)}>إلغاء</button>
          </div>
        </div>
      )}

      {showCreate && (
        <form className="auth-form eb-owner-create" onSubmit={create} noValidate aria-label="طبقة جديدة">
          <label className="auth-field"><span>اسم الطبقة</span>
            <div className="auth-input"><input type="text" value={label} onChange={e => setLabel(e.target.value)} maxLength={80} /></div>
          </label>
          <label className="auth-field"><span>سنة التخرّج</span>
            <div className="auth-input"><input type="text" inputMode="numeric" dir="ltr" value={year} onChange={e => setYear(e.target.value)} maxLength={4} /></div>
          </label>
          {schools.length > 0 && (
            <label className="auth-field"><span>المدرسة (اختياري)</span>
              <div className="auth-input"><select value={schoolId} onChange={e => setSchoolId(e.target.value)}><option value="">بلا مدرسة</option>{schools.map(s => <option key={s.schoolId} value={s.schoolId}>{s.name}</option>)}</select></div>
            </label>
          )}
          <div className="eb-owner-actions">
            <button type="submit" className="auth-submit" disabled={busy}>إنشاء الطبقة</button>
            <button type="button" className="eb-owner-secondary" onClick={() => setShowCreate(false)}>إلغاء</button>
          </div>
        </form>
      )}

      {unfinished.length > 0 && (
        <div className="eb-owner-confirm" role="group" aria-label="طبقات لم يكتمل حذفها">
          <p>لم يكتمل حذف هذه الطبقات (انقطع الطلب). لا يراها أحد الآن. أكمل الحذف:</p>
          <ul className="eb-owner-bagrut-list">
            {unfinished.map(u => (
              <li key={u.cohortId}>
                <span><bdi>{u.label}</bdi></span>
                <button type="button" className="eb-owner-secondary eb-owner-danger" disabled={busy} onClick={() => void deleteCohort(u.cohortId, u.label)} aria-label={"أكمل حذف «" + u.label + "»"}>أكمل الحذف</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {cohorts && retention !== undefined && (
        <>
          <h3 className="eb-owner-h3">مدة الاحتفاظ بالطبقات المؤرشفة</h3>
          <OwnerBagrutRetention key={retention ? retention.rev : "unreadable"} retention={retention} unreadable={retention === null} due={cohorts.filter(c => c.retentionDue).length} busy={busy}
            onSave={(keepYears, expectedRev) => void send(() => ownerBagrutApi.setRetention(token, keepYears, expectedRev), () => {
              setNotice(keepYears === null ? "أُزيلت مدة الاحتفاظ: لا تُعرض طبقة مستحقة للحذف." : "حُفظت مدة الاحتفاظ. لا يُحذف شيء تلقائيًّا.");
              reload();
            })} />
        </>
      )}
      {cohorts === null && !error && <p className="eb-owner-hint" role="status">جارٍ تحميل الطبقات…</p>}
      {cohorts && cohorts.length === 0 && <p className="eb-owner-hint">لا توجد طبقات بعد. «بجروتي+» لا يظهر لأي معلّم قبل أن تنشئ طبقة وتضيف إليها صفًّا تربويًّا أو مركّزًا.</p>}
      {cohorts && cohorts.length > 0 && (
        <ul className="eb-owner-teacher-list" aria-label="الطبقات">
          {cohorts.map(c => (
            <CohortCard enforced={enforced} key={c.cohortId} cohort={c} token={token} teachers={teachers} busy={busy} school={schoolName(c.schoolId)} teacherName={teacherName} onSignedOut={onSignedOut}
              onRename={name => send(() => ownerBagrutApi.rename(token, c.cohortId, name), () => { setNotice("حُفظ اسم الطبقة."); reload(); })}
              onApproveClass={(classId, requestId) => send(() => ownerBagrutApi.addHomeroom(token, c.cohortId, classId, requestId), () => { setNotice("ضُمّ الصف إلى الطبقة. يراه المركّز الآن مع طلابه."); reload(); })}
              onDeclineClass={requestId => send(() => ownerBagrutApi.declineClassRequest(token, c.cohortId, requestId), () => { setNotice("رُفض الطلب. يظهر الرفض للمركّز."); reload(); })}
              onAddHomeroom={classId => send(() => ownerBagrutApi.addHomeroom(token, c.cohortId, classId), () => { setNotice("أُضيف الصف التربوي."); reload(); })}
              onAddCoordinator={(accountId, name) => send(() => ownerBagrutApi.addCoordinator(token, c.cohortId, accountId), d => {
                if (d.enrolmentCode) setIssued({ name, code: d.enrolmentCode }); else setNotice("أُضيف المركّز. حسابه مسجَّل في التحقق بخطوتين من قبل.");
                reload();
              })}
              onAddPrincipal={(accountId, name) => send(() => ownerBagrutApi.addPrincipal(token, c.cohortId, accountId), d => {
                if (d.enrolmentCode) setIssued({ name, code: d.enrolmentCode }); else setNotice("أُضيف المدير. حسابه مسجَّل في التحقق بخطوتين من قبل.");
                reload();
              })}
              onAddSubjectTeacher={(accountId, subjectIds, name) => send(() => ownerBagrutApi.addSubjectTeacher(token, c.cohortId, accountId, subjectIds), d => {
                if (d.enrolmentCode) setIssued({ name, code: d.enrolmentCode }); else setNotice("حُفظ معلّم المادة وموادّه. حسابه مسجَّل في التحقق بخطوتين من قبل.");
                reload();
              })}
              onArchive={archived => send(() => (archived ? ownerBagrutApi.archive(token, c.cohortId) : ownerBagrutApi.unarchive(token, c.cohortId)), () => {
                setNotice(archived ? "أُرشفت الطبقة: تُقرأ كما هي، ولا يعدّل فيها أي معلّم. لم يُحذف شيء." : "أُعيدت الطبقة إلى النشاط.");
                reload();
              })}
              onTwoPerson={on => send(() => ownerBagrutApi.twoPerson(token, c.cohortId, on), () => {
                setNotice(on ? "صار تفعيل القواعد في الطبقة يحتاج موافقة مركّز ثانٍ." : "صار مركّز واحد يفعّل القواعد في الطبقة.");
                reload();
              })}
              onTwoPersonImport={on => send(() => ownerBagrutApi.twoPersonImport(token, c.cohortId, on), () => {
                setNotice(on ? "صار تطبيق الاستيراد في الطبقة يحتاج موافقة مركّز ثانٍ." : "صار مركّز واحد يطبّق الاستيراد في الطبقة.");
                reload();
              })}
              onBuild={on => send(() => ownerBagrutApi.coordinatorBuild(token, c.cohortId, on), () => {
                setNotice(on ? "صار مركّز الطبقة يبنيها: ينشئ الصفوف والمعلمين ويضيف الطلاب ومعلّمي المواد." : "توقف بناء المركّز للطبقة. ما أنشأه يبقى كما هو.");
                reload();
              })}
              onAsk={setPending} onExport={() => void exportCohort(c.cohortId)} onDelete={confirmLabel => deleteCohort(c.cohortId, confirmLabel)} />
          ))}
        </ul>
      )}
    </section>
  );
}

/** BGR45 — a coordinator's request: the class he named, or — when no class of that teacher has the name — the owner's choice of one. */
function ClassRequest({ request, teacher, busy, onApprove, onDecline }: { request: BagrutClassRequest; teacher: string; busy: boolean; onApprove: (classId: string, requestId: string) => void; onDecline: (requestId: string) => void }) {
  const plain = (text: string) => text.trim().replace(/\s+/g, " ");
  const named = request.classes.filter(k => plain(k.name) === plain(request.className));
  const [chosen, setChosen] = useState("");
  const classId = named.length === 1 ? named[0].classId : chosen;
  return (
    <li>
      <span>يطلب المركّز ضمّ الصف <strong><bdi>{request.className}</bdi></strong> للمعلّم <bdi>{teacher || "—"}</bdi><small className="eb-owner-hint"> — بعد الموافقة يرى المركّز طلابه وعلاماتهم في «بجروتي+».</small></span>
      <span className="eb-owner-actions">
        {named.length !== 1 && (request.classes.length === 0 ? <small className="eb-owner-hint">لا صف متاح لهذا المعلّم.</small> : (
          <select aria-label={"صف الطلب " + request.className} value={chosen} onChange={e => setChosen(e.target.value)}><option value="">اختر الصف المقصود</option>{request.classes.map(k => <option key={k.classId} value={k.classId}>{k.name}</option>)}</select>
        ))}
        <button type="button" className="eb-owner-secondary" disabled={busy || !classId} onClick={() => onApprove(classId, request.requestId)} aria-label={"موافقة على ضمّ " + request.className}>موافقة وضمّ</button>
        <button type="button" className="eb-owner-secondary eb-owner-danger" disabled={busy} onClick={() => onDecline(request.requestId)} aria-label={"رفض ضمّ " + request.className}>رفض</button>
      </span>
    </li>
  );
}

/** BGR61 (§68) — a role in the layer does not give the account its permissions: what is missing, said where the owner names the staff. */
function MissingAccess({ accountId, name, missing, enforced }: { accountId: string; name: string; missing?: BagrutMissingAccess; enforced: boolean }) {
  if (missing === undefined || (missing && missing.length === 0)) return null;
  return (
    <p className="eb-owner-bagrut-missing" role="note">
      <IconWarning size={16} aria-hidden="true" />
      <span>
        {missing === null ? "تعذّر التحقق من صلاحيات هذا الحساب." : <>تنقص الحساب صلاحيات لهذا الدور: {missing.map((m, i) => <span key={m.id}>{i > 0 && "، "}«<bdi>{m.label}</bdi>»</span>)}. {enforced ? "ما ينقص يُرفض عنده الآن." : "لا يُرفض شيء الآن، ويُرفض حين تفعّل «التطبيق»."}</>}{" "}
        <a href={ownerTeacherHash(accountId)} aria-label={"افتح صفحة المعلم " + name}>افتح صفحة المعلم</a> ثم تبويب «الصلاحيات».
      </span>
    </p>
  );
}

function CohortCard({ cohort, enforced, token, teachers, busy, school, teacherName, onSignedOut, onRename, onAddHomeroom, onApproveClass, onDeclineClass, onAddCoordinator, onAddPrincipal, onAddSubjectTeacher, onArchive, onTwoPerson, onTwoPersonImport, onBuild, onAsk, onExport, onDelete }: {
  cohort: BagrutCohort; enforced: boolean; token: string; teachers: ManagedTeacher[]; busy: boolean; school: string; teacherName: (accountId: string) => string; onSignedOut: () => void;
  onRename: (name: string) => void; onAddHomeroom: (classId: string) => void; onApproveClass: (classId: string, requestId: string) => void; onDeclineClass: (requestId: string) => void; onAddCoordinator: (accountId: string, name: string) => void;
  onAddPrincipal: (accountId: string, name: string) => void; onAddSubjectTeacher: (accountId: string, subjectIds: string[], name: string) => void; onAsk: (p: Pending) => void;
  onArchive: (archived: boolean) => void; onTwoPerson: (on: boolean) => void; onTwoPersonImport: (on: boolean) => void; onBuild: (on: boolean) => void; onExport: () => void; onDelete: (confirmLabel: string) => void;
}) {
  const [deleting, setDeleting] = useState(false);
  const [typed, setTyped] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [reading, setReading] = useState(false);
  const [name, setName] = useState(cohort.label);
  const [homeroomTeacher, setHomeroomTeacher] = useState("");
  const [classes, setClasses] = useState<OwnerClass[] | null>(null);
  const [classId, setClassId] = useState("");
  const [coordinator, setCoordinator] = useState("");
  const [principal, setPrincipal] = useState("");
  const [subjectTeacher, setSubjectTeacher] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);

  // The classes of the chosen teacher (the owner picks the teacher first: a homeroom class is a class of a console teacher).
  useEffect(() => {
    if (!homeroomTeacher) return;
    let live = true;
    void ownerClassesApi.list(token, homeroomTeacher).then(r => {
      if (!live) return;
      if (!r.ok) { if (r.status === 401) onSignedOut(); setClasses([]); return; }
      setClasses(r.data.classes.filter(k => k.status === "active"));
    });
    return () => { live = false; };
  }, [token, homeroomTeacher, onSignedOut]);

  const taken = new Set(cohort.homerooms.map(h => h.classId));
  const free = (classes || []).filter(k => !taken.has(k.classId));
  const candidates = teachers.filter(t => !cohort.coordinators.some(c => c.accountId === t.accountId));
  const who = "«" + cohort.label + "»";
  const principals = cohort.principals || [];   // BGR35
  const principalCandidates = teachers.filter(t => !principals.some(c => c.accountId === t.accountId));
  const subjectTeachers = cohort.subjectTeachers || [];   // BGR36
  const layerSubjects = cohort.subjects || [];
  const subjectName = (id: string) => layerSubjects.find(s => s.subjectId === id)?.label || id;
  const empty = cohort.homerooms.length === 0 && cohort.coordinators.length === 0 && principals.length === 0 && subjectTeachers.length === 0;
  // BGR30 — the server refuses every write to an archived layer; the card only reflects it (no «add» form, the restore button).
  const archived = cohort.status === "archived";
  const twoPerson = cohort.twoPersonActivation === true;   // BGR37
  const twoPersonImport = cohort.twoPersonImport === true;   // BGR41
  const build = cohort.coordinatorBuild === true;   // BGR44

  return (
    <li className="eb-owner-teacher" aria-label={cohort.label}>
      <div className="eb-owner-teacher-main">
        <strong><bdi>{cohort.label}</bdi></strong>
        <span className="eb-owner-status eb-owner-status--active">خرّيجو <bdi dir="ltr">{cohort.graduationYear}</bdi></span>
        {archived && <span className="eb-owner-status eb-owner-status--invited">مؤرشفة</span>}
        {archived && cohort.retentionDue && <span className="eb-owner-status eb-owner-status--invited">مستحقة للحذف</span>}
        {school && <small className="eb-owner-hint"><bdi>{school}</bdi></small>}
      </div>
      {archived && <p className="eb-owner-hint">طبقة مؤرشفة: تُقرأ علاماتها وتقريرها كما هي، ولا يعدّل فيها أي معلّم، ولا يُضاف إليها صف أو مركّز. لم يُحذف منها شيء.</p>}
      {/* BGR38 — the server says when it is due; nothing is deleted automatically. */}
      {archived && cohort.retentionDueAt && <p className="eb-owner-hint">{cohort.retentionDue
        ? "انتهت مدة الاحتفاظ بها في " + dayText(cohort.retentionDueAt) + ". لا يُحذف شيء تلقائيًّا: إن قرّرت حذفها فأزل صفوفها ومركّزيها ثم «حذف الطبقة»."
        : "تستحق الحذف في " + dayText(cohort.retentionDueAt) + " (بحسب مدة الاحتفاظ). لا يُحذف شيء تلقائيًّا."}</p>}
      {renaming ? (
        <form className="eb-owner-actions" onSubmit={e => { e.preventDefault(); const n = name.trim(); if (n) { onRename(n); setRenaming(false); } }} aria-label={"تعديل اسم " + who}>
          <label className="auth-field"><span>الاسم الجديد</span>
            <div className="auth-input"><input type="text" value={name} onChange={e => setName(e.target.value)} maxLength={80} /></div>
          </label>
          <button type="submit" className="eb-owner-secondary" disabled={busy || !name.trim()}>حفظ الاسم</button>
          <button type="button" className="eb-owner-secondary" onClick={() => { setRenaming(false); setName(cohort.label); }}>إلغاء</button>
        </form>
      ) : (
        <div className="eb-owner-actions">
          <button type="button" className="eb-owner-secondary" disabled={busy} onClick={() => setRenaming(true)}>تعديل الاسم</button>
          {!reading && <button type="button" className="eb-owner-secondary" onClick={() => setReading(true)} aria-label={"تقرير الطبقة " + who}>تقرير الطبقة</button>}
          <button type="button" className="eb-owner-secondary" disabled={busy} onClick={() => onArchive(!archived)} aria-label={(archived ? "إعادة الطبقة إلى النشاط " : "أرشفة الطبقة ") + who}>{archived ? "إعادة إلى النشاط" : "أرشفة الطبقة"}</button>
          <button type="button" className="eb-owner-secondary" disabled={busy} onClick={onExport} aria-label={"تنزيل نسخة من بيانات الطبقة " + who}>تنزيل نسخة</button>
          {!deleting && <button type="button" className="eb-owner-secondary eb-owner-danger" disabled={busy || !empty} onClick={() => { setTyped(""); setDeleting(true); }} aria-label={"حذف الطبقة " + who}>حذف الطبقة</button>}
        </div>
      )}
      {!empty && !deleting && <p className="eb-owner-hint">لحذف الطبقة أزل أولًا صفوفها التربوية ومركّزيها ومديريها ومعلّمي موادها. نزّل نسخة من بيانات الطبقة قبل حذفها إن أردت الاحتفاظ بها.</p>}
      {deleting && empty && (
        <form className="eb-owner-confirm" aria-label={"تأكيد حذف " + who} onSubmit={e => { e.preventDefault(); if (!busy && typed.trim() === cohort.label) { onDelete(typed.trim()); setDeleting(false); } }}>
          <p>حذف {who} نهائيًّا: تُحذف علامات طلابها في «بجروتي+» وطلبات مراجعتها وقواعدها وإعداداتها وملفات الاستيراد، ولا يمكن التراجع. يبقى سجلّ تغييرات العلامات وسجلّ التدقيق. الطلاب والصفوف والمعلّمون لا يتأثرون. نزّل نسخة من بيانات الطبقة قبل حذفها إن أردت الاحتفاظ بها («تنزيل نسخة»).</p>
          <label className="auth-field"><span>اكتب اسم الطبقة للتأكيد</span>
            <div className="auth-input"><input type="text" value={typed} onChange={e => setTyped(e.target.value)} maxLength={80} autoComplete="off" /></div>
          </label>
          <div className="eb-owner-actions">
            <button type="submit" className="eb-owner-secondary eb-owner-danger" disabled={busy || typed.trim() !== cohort.label}>احذف الطبقة نهائيًّا</button>
            <button type="button" className="eb-owner-secondary" onClick={() => setDeleting(false)}>إلغاء</button>
          </div>
        </form>
      )}
      {reading && (
        <Suspense fallback={<p className="eb-owner-hint" role="status">جارٍ تحميل التقرير…</p>}>
          <OwnerBagrutReport token={token} cohortId={cohort.cohortId} onClose={() => setReading(false)} onSignedOut={onSignedOut} />
        </Suspense>
      )}

      <h3 className="eb-owner-h3">الصفوف التربوية</h3>
      {cohort.homerooms.length === 0 && <p className="eb-owner-hint">لا صفوف تربوية بعد.</p>}
      {cohort.homerooms.length > 0 && (
        <ul className="eb-owner-bagrut-list" aria-label={"الصفوف التربوية في " + who}>
          {cohort.homerooms.map(h => (
            <li key={h.classId}>
              <span><bdi>{h.missing ? "صف لم يعد موجودًا" : h.name}</bdi>{!h.missing && teacherName(h.teacherId) && <small className="eb-owner-hint"> — المربّي: <bdi>{teacherName(h.teacherId)}</bdi></small>}</span>
              <button type="button" className="eb-owner-secondary eb-owner-danger" disabled={busy} onClick={() => onAsk({ kind: "homeroom", cohortId: cohort.cohortId, classId: h.classId, label: h.name || "الصف" })}
                aria-label={"إزالة الصف " + (h.name || "") + " من " + who}>إزالة</button>
              <MissingAccess enforced={enforced} accountId={h.teacherId} missing={h.missingAccess} name={teacherName(h.teacherId)} />
            </li>
          ))}
        </ul>
      )}
      {(cohort.classRequests || []).length > 0 && (
        <ul className="eb-owner-bagrut-list" aria-label={"طلبات ضمّ صفوف إلى " + who}>
          {(cohort.classRequests || []).map(r => <ClassRequest key={r.requestId} request={r} teacher={teacherName(r.accountId)} busy={busy} onApprove={onApproveClass} onDecline={onDeclineClass} />)}
        </ul>
      )}
      {!archived && (
      <form className="eb-owner-actions" aria-label={"إضافة صف تربوي إلى " + who} onSubmit={e => { e.preventDefault(); if (classId && !busy) { onAddHomeroom(classId); setClassId(""); } }}>
        <label className="auth-field"><span>المربّي</span>
          <div className="auth-input"><select value={homeroomTeacher} onChange={e => { setHomeroomTeacher(e.target.value); setClasses(null); setClassId(""); }}><option value="">اختر المعلّم</option>{teachers.map(t => <option key={t.accountId} value={t.accountId}>{t.displayName}</option>)}</select></div>
        </label>
        <label className="auth-field"><span>صفّه التربوي</span>
          <div className="auth-input"><select value={classId} disabled={!homeroomTeacher || !classes} onChange={e => setClassId(e.target.value)}>
            <option value="">{!homeroomTeacher ? "اختر المعلّم أولًا" : !classes ? "جارٍ التحميل…" : free.length ? "اختر الصف" : "لا صفوف متاحة لهذا المعلّم"}</option>
            {free.map(k => <option key={k.classId} value={k.classId}>{k.name}</option>)}
          </select></div>
        </label>
        <button type="submit" className="eb-owner-secondary" disabled={busy || !classId}>إضافة الصف</button>
      </form>
      )}

      <h3 className="eb-owner-h3">المركّزون</h3>
      {cohort.coordinators.length === 0 && <p className="eb-owner-hint">لا مركّز بعد.</p>}
      {cohort.coordinators.length > 0 && (
        <ul className="eb-owner-bagrut-list" aria-label={"مركّزو " + who}>
          {cohort.coordinators.map(c => (
            <li key={c.accountId}>
              <span><bdi>{c.displayName || c.username || "حساب محذوف"}</bdi> <span className={"eb-owner-status " + (c.enrolled ? "eb-owner-status--active" : "eb-owner-status--invited")}>{c.enrolled ? "التحقق بخطوتين مفعَّل" : "لم يسجّل التحقق بخطوتين بعد"}</span></span>
              <span className="eb-owner-actions">
                <button type="button" className="eb-owner-secondary" disabled={busy} onClick={() => onAsk({ kind: "reset", accountId: c.accountId, label: c.displayName || c.username })}
                  aria-label={"إعادة ضبط التحقق بخطوتين لـ" + (c.displayName || c.username)}>إعادة ضبط التحقق بخطوتين</button>
                <button type="button" className="eb-owner-secondary eb-owner-danger" disabled={busy} onClick={() => onAsk({ kind: "coordinator", cohortId: cohort.cohortId, accountId: c.accountId, label: c.displayName || c.username })}
                  aria-label={"إزالة المركّز " + (c.displayName || c.username) + " من " + who}>إزالة</button>
              </span>
              <MissingAccess enforced={enforced} accountId={c.accountId} missing={c.missingAccess} name={c.displayName || c.username} />
            </li>
          ))}
        </ul>
      )}
      {!archived && (
      <form className="eb-owner-actions" aria-label={"إضافة مركّز إلى " + who} onSubmit={e => { e.preventDefault(); if (coordinator && !busy) { onAddCoordinator(coordinator, teacherName(coordinator)); setCoordinator(""); } }}>
        <label className="auth-field"><span>المركّز</span>
          <div className="auth-input"><select value={coordinator} onChange={e => setCoordinator(e.target.value)}><option value="">اختر الحساب</option>{candidates.map(t => <option key={t.accountId} value={t.accountId}>{t.displayName}</option>)}</select></div>
        </label>
        <button type="submit" className="eb-owner-secondary" disabled={busy || !coordinator}>إضافة المركّز</button>
      </form>
      )}

      <h3 className="eb-owner-h3">موافقة مركّز ثانٍ على تفعيل القواعد</h3>
      {/* BGR37 — the server decides (it refuses «on» with fewer than two coordinators, or on an archived layer); the card reflects it. */}
      <p className="eb-owner-hint">{twoPerson
        ? "مفعّلة: يطلب مركّز تفعيل مجموعة قواعد، ويوافق عليها مركّز آخر بالتحقق بخطوتين خلال 72 ساعة، ولا يوافق أحد على طلبه."
        : "غير مفعّلة: يفعّل أي مركّز في الطبقة مجموعة قواعد منشورة وحده."}</p>
      {twoPerson && cohort.coordinators.length < 2 && <p className="eb-owner-hint" role="status">للطبقة مركّز واحد الآن: لن يوافق أحد على طلب تفعيل حتى تضيف مركّزًا ثانيًا أو توقف الموافقة الثانية.</p>}
      <div className="eb-owner-actions">
        {twoPerson
          ? <button type="button" className="eb-owner-secondary" disabled={busy} onClick={() => onTwoPerson(false)} aria-label={"إيقاف الموافقة الثانية في " + who}>إيقاف الموافقة الثانية</button>
          : !archived && <button type="button" className="eb-owner-secondary" disabled={busy || cohort.coordinators.length < 2} onClick={() => onTwoPerson(true)} aria-label={"تشغيل الموافقة الثانية في " + who}>تشغيل الموافقة الثانية</button>}
      </div>
      {!twoPerson && !archived && cohort.coordinators.length < 2 && <p className="eb-owner-hint">تحتاج مركّزَين على الأقل.</p>}

      <h3 className="eb-owner-h3">موافقة مركّز ثانٍ على تطبيق الاستيراد</h3>
      {/* BGR41 — the same rules as above, for applying an import batch (the module's one bulk write of grades). */}
      <p className="eb-owner-hint">{twoPersonImport
        ? "مفعّلة: يطلب مركّز تطبيق استيراد بعد معاينته، ويوافق عليه مركّز آخر بالتحقق بخطوتين خلال 72 ساعة، ولا يوافق أحد على طلبه."
        : "غير مفعّلة: يطبّق أي مركّز في الطبقة استيرادًا عاينه وحده."}</p>
      {twoPersonImport && cohort.coordinators.length < 2 && <p className="eb-owner-hint" role="status">للطبقة مركّز واحد الآن: لن يوافق أحد على طلب تطبيق حتى تضيف مركّزًا ثانيًا أو توقف الموافقة الثانية.</p>}
      <div className="eb-owner-actions">
        {twoPersonImport
          ? <button type="button" className="eb-owner-secondary" disabled={busy} onClick={() => onTwoPersonImport(false)} aria-label={"إيقاف الموافقة الثانية على الاستيراد في " + who}>إيقاف الموافقة الثانية</button>
          : !archived && <button type="button" className="eb-owner-secondary" disabled={busy || cohort.coordinators.length < 2} onClick={() => onTwoPersonImport(true)} aria-label={"تشغيل الموافقة الثانية على الاستيراد في " + who}>تشغيل الموافقة الثانية</button>}
      </div>

      <h3 className="eb-owner-h3">المركّز يبني الطبقة</h3>
      <p className="eb-owner-hint">{build
        ? "مفعّل: ينشئ مركّز الطبقة صفوفًا جديدة وحسابات مربّيها، ويضيف الطلاب وينقلهم بين صفوف الطبقة، ويعيّن معلّمي المواد، بعد التحقق بخطوتين. ضمّ صف قائم يحتاج موافقتك. كل عملية تُسجَّل في سجلّك باسمه."
        : "غير مفعّل: أنت وحدك تنشئ الصفوف والمعلمين وتضيف الطلاب. عند التشغيل يرى المركّز أسماء معلمي المنصة ليختار منهم، واسم طالب له حساب سابق إذا كتب رقم هويته."}</p>
      <div className="eb-owner-actions">
        {build
          ? <button type="button" className="eb-owner-secondary" disabled={busy} onClick={() => onBuild(false)} aria-label={"إيقاف بناء المركّز للطبقة " + who}>إيقاف بناء المركّز</button>
          : !archived && <button type="button" className="eb-owner-secondary" disabled={busy} onClick={() => onBuild(true)} aria-label={"تشغيل بناء المركّز للطبقة " + who}>تشغيل بناء المركّز</button>}
      </div>

      <h3 className="eb-owner-h3">المديرون (أعداد فقط)</h3>
      <p className="eb-owner-hint">يرى المدير عدد الطلاب في كل حالة، لكل صف ولكل مادة، بعد التحقق بخطوتين. لا أسماء طلاب ولا علامات، ولا يعدّل شيئًا.</p>
      {principals.length > 0 && (
        <ul className="eb-owner-bagrut-list" aria-label={"مديرو " + who}>
          {principals.map(c => (
            <li key={c.accountId}>
              <span><bdi>{c.displayName || c.username || "حساب محذوف"}</bdi> <span className={"eb-owner-status " + (c.enrolled ? "eb-owner-status--active" : "eb-owner-status--invited")}>{c.enrolled ? "التحقق بخطوتين مفعَّل" : "لم يسجّل التحقق بخطوتين بعد"}</span></span>
              <span className="eb-owner-actions">
                <button type="button" className="eb-owner-secondary" disabled={busy} onClick={() => onAsk({ kind: "reset", accountId: c.accountId, label: c.displayName || c.username })}
                  aria-label={"إعادة ضبط التحقق بخطوتين لـ" + (c.displayName || c.username)}>إعادة ضبط التحقق بخطوتين</button>
                <button type="button" className="eb-owner-secondary eb-owner-danger" disabled={busy} onClick={() => onAsk({ kind: "principal", cohortId: cohort.cohortId, accountId: c.accountId, label: c.displayName || c.username })}
                  aria-label={"إزالة المدير " + (c.displayName || c.username) + " من " + who}>إزالة</button>
              </span>
              <MissingAccess enforced={enforced} accountId={c.accountId} missing={c.missingAccess} name={c.displayName || c.username} />
            </li>
          ))}
        </ul>
      )}
      {!archived && (
      <form className="eb-owner-actions" aria-label={"إضافة مدير إلى " + who} onSubmit={e => { e.preventDefault(); if (principal && !busy) { onAddPrincipal(principal, teacherName(principal)); setPrincipal(""); } }}>
        <label className="auth-field"><span>المدير</span>
          <div className="auth-input"><select value={principal} onChange={e => setPrincipal(e.target.value)}><option value="">اختر الحساب</option>{principalCandidates.map(t => <option key={t.accountId} value={t.accountId}>{t.displayName}</option>)}</select></div>
        </label>
        <button type="submit" className="eb-owner-secondary" disabled={busy || !principal}>إضافة المدير</button>
      </form>
      )}

      <h3 className="eb-owner-h3">معلّمو المواد</h3>
      <p className="eb-owner-hint">يرى معلّم المادة ويُدخل علامات استمارات مواده فقط، لكل طلاب الطبقة، بعد التحقق بخطوتين. لا مسار ولا ملاحظات ولا حالة شهادة.</p>
      {subjectTeachers.length > 0 && (
        <ul className="eb-owner-bagrut-list" aria-label={"معلّمو المواد في " + who}>
          {subjectTeachers.map(c => (
            <li key={c.accountId}>
              <span><bdi>{c.displayName || c.username || "حساب محذوف"}</bdi> — <bdi>{c.subjectIds.map(subjectName).join("، ")}</bdi> <span className={"eb-owner-status " + (c.enrolled ? "eb-owner-status--active" : "eb-owner-status--invited")}>{c.enrolled ? "التحقق بخطوتين مفعَّل" : "لم يسجّل التحقق بخطوتين بعد"}</span></span>
              <span className="eb-owner-actions">
                <button type="button" className="eb-owner-secondary" disabled={busy} onClick={() => onAsk({ kind: "reset", accountId: c.accountId, label: c.displayName || c.username })}
                  aria-label={"إعادة ضبط التحقق بخطوتين لـ" + (c.displayName || c.username)}>إعادة ضبط التحقق بخطوتين</button>
                <button type="button" className="eb-owner-secondary eb-owner-danger" disabled={busy} onClick={() => onAsk({ kind: "subjectTeacher", cohortId: cohort.cohortId, accountId: c.accountId, label: c.displayName || c.username })}
                  aria-label={"إزالة معلّم المادة " + (c.displayName || c.username) + " من " + who}>إزالة</button>
              </span>
              <MissingAccess enforced={enforced} accountId={c.accountId} missing={c.missingAccess} name={c.displayName || c.username} />
            </li>
          ))}
        </ul>
      )}
      {!archived && layerSubjects.length === 0 && <p className="eb-owner-hint">تُختار المواد من القواعد الفعّالة للطبقة: فعّلها أولًا.</p>}
      {!archived && layerSubjects.length > 0 && (
      <form className="eb-owner-actions" aria-label={"إضافة معلّم مادة إلى " + who} onSubmit={e => { e.preventDefault(); if (subjectTeacher && chosen.length && !busy) { onAddSubjectTeacher(subjectTeacher, chosen, teacherName(subjectTeacher)); setSubjectTeacher(""); setChosen([]); } }}>
        <label className="auth-field"><span>معلّم المادة</span>
          <div className="auth-input"><select value={subjectTeacher} onChange={e => setSubjectTeacher(e.target.value)}><option value="">اختر الحساب</option>{teachers.map(t => <option key={t.accountId} value={t.accountId}>{t.displayName}</option>)}</select></div>
        </label>
        <fieldset className="eb-owner-subjects"><legend>موادّه (حتى 10)</legend>
          {layerSubjects.map(s => (
            <label key={s.subjectId}><input type="checkbox" checked={chosen.includes(s.subjectId)} disabled={!chosen.includes(s.subjectId) && chosen.length >= 10}
              onChange={e => setChosen(c => (e.target.checked ? [...c, s.subjectId] : c.filter(x => x !== s.subjectId)))} /> <bdi>{s.label}</bdi></label>
          ))}
        </fieldset>
        <button type="submit" className="eb-owner-secondary" disabled={busy || !subjectTeacher || chosen.length === 0}>حفظ معلّم المادة</button>
      </form>
      )}
    </li>
  );
}
