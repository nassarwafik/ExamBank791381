import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { IconPlus, IconWarning } from "../icons";
import {
  ownerSchoolsApi, ownerTeachersApi, ownerVolunteerApi,
  type ApiResult, type ManagedSchool, type ManagedTeacher, type VolunteerCenter, type VolunteerSchoolClass, type VolunteerYear
} from "./ownerApi";
import StepUpPrompt from "./StepUpPrompt";
import { defaultSchoolYear, yearProblem } from "./ownerVolunteerYear";

/**
 * TV1 — «تطوعي+» in the Owner Console (#/owner/volunteer; /api/owner-volunteer, design record docs/enterprise-volunteer-tv-plan.md).
 * The owner SETS THE MODULE UP; the volunteering itself is run by the center's officers and the homeroom teachers:
 *   - a center: ONE per school (owner decision ق2), a name and the school year it counts hours in;
 *   - its classes: a class of a console teacher of that school (the homeroom teacher), each with the grade it volunteers in (10–12);
 *   - its officers («مسؤول التطوع»): a console account. Adding one answers a ONE-TIME enrolment code for the officer's second factor,
 *     shown once, here; «إعادة ضبط التحقق بخطوتين» is the recovery path (a new code);
 *   - every change needs a recent second-factor check (asked inline, then retried) and is recorded in the owner's audit log by the
 *     server BEFORE it happens. The server decides everything; a 401 signs the owner out.
 * The access an officer or a homeroom teacher needs (the «تطوعي+» presets) is assigned in «الصلاحيات», as for every teacher.
 */

const CONSOLE_ACCOUNT = /^t_[a-f0-9]{16}$/;
const GRADES: Array<{ value: number; label: string }> = [{ value: 10, label: "العاشر" }, { value: 11, label: "الحادي عشر" }, { value: 12, label: "الثاني عشر" }];
const gradeName = (n: number) => (GRADES.find(g => g.value === n) || { label: String(n) }).label;

type Issued = { name: string; code: string };
type Pending = { kind: "class"; centerId: string; classId: string; label: string } | { kind: "officer"; centerId: string; accountId: string; label: string } | { kind: "reset"; accountId: string; label: string };

function YearFields({ year, onChange }: { year: VolunteerYear; onChange: (y: VolunteerYear) => void }) {
  return (
    <>
      <label className="auth-field"><span>السنة الدراسية</span>
        <div className="auth-input"><input type="text" value={year.label} onChange={e => onChange({ ...year, label: e.target.value })} maxLength={20} /></div>
      </label>
      <label className="auth-field"><span>تبدأ في</span>
        <div className="auth-input"><input type="date" dir="ltr" value={year.startsOn} onChange={e => onChange({ ...year, startsOn: e.target.value })} /></div>
      </label>
      <label className="auth-field"><span>تنتهي في</span>
        <div className="auth-input"><input type="date" dir="ltr" value={year.endsOn} onChange={e => onChange({ ...year, endsOn: e.target.value })} /></div>
      </label>
    </>
  );
}

export default function OwnerVolunteer({ token, onSignedOut }: { token: string; onSignedOut: () => void }) {
  const [centers, setCenters] = useState<VolunteerCenter[] | null>(null);
  const [teachers, setTeachers] = useState<ManagedTeacher[]>([]);
  const [schools, setSchools] = useState<ManagedSchool[]>([]);
  const [nonce, setNonce] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [stepUp, setStepUp] = useState<{ retry: () => Promise<void> } | null>(null);
  const [issued, setIssued] = useState<Issued | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [label, setLabel] = useState("");
  const [schoolId, setSchoolId] = useState("");
  const [year, setYear] = useState<VolunteerYear>(() => defaultSchoolYear());

  useEffect(() => {
    let live = true;
    void Promise.all([ownerVolunteerApi.list(token), ownerTeachersApi.list(token), ownerSchoolsApi.list(token)]).then(([c, t, s]) => {
      if (!live) return;
      if ((!c.ok && c.status === 401) || (!t.ok && t.status === 401)) { onSignedOut(); return; }
      if (!c.ok) { setError(c.error); return; }
      setCenters(c.data.centers);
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

  const withCenter = new Set((centers || []).map(c => c.schoolId));
  const freeSchools = schools.filter(s => !withCenter.has(s.schoolId));

  function create(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const name = label.trim();
    if (!schoolId) { setError("اختر المدرسة."); return; }
    if (!name) { setError("اكتب اسم المركز."); return; }
    const problem = yearProblem(year);
    if (problem) { setError(problem); return; }
    void send(() => ownerVolunteerApi.create(token, { label: name, schoolId, year: { ...year, label: year.label.trim() } }), () => {
      setLabel(""); setSchoolId(""); setShowCreate(false); setNotice("أُنشئ مركز التطوع. أضف صفوفه ومسؤول التطوع."); reload();
    });
  }

  function confirmPending() {
    const p = pending;
    if (!p) return;
    setPending(null);
    if (p.kind === "class") void send(() => ownerVolunteerApi.removeClass(token, p.centerId, p.classId), () => { setNotice("أُزيل الصف من المركز. ساعات طلابه محفوظة."); reload(); });
    else if (p.kind === "officer") void send(() => ownerVolunteerApi.removeOfficer(token, p.centerId, p.accountId), () => { setNotice("أُزيل مسؤول التطوع من المركز."); reload(); });
    else void send(() => ownerVolunteerApi.resetMfa(token, p.accountId), d => { setIssued({ name: p.label, code: d.enrolmentCode }); reload(); });
  }

  const teacherName = (accountId: string) => { const t = teachers.find(x => x.accountId === accountId); return t ? t.displayName : ""; };

  return (
    <section className="eb-owner-panel eb-owner-volunteer" aria-labelledby="eb-owner-volunteer-title">
      <div className="eb-owner-panel-head">
        <h2 id="eb-owner-volunteer-title" className="eb-owner-h2">تطوعي+</h2>
        {!showCreate && <button type="button" className="eb-owner-secondary" onClick={() => setShowCreate(true)}><IconPlus size={16} aria-hidden="true" /> مركز تطوع جديد</button>}
      </div>
      <p className="eb-owner-hint">مركز تطوع واحد لكل مدرسة. أنشئ المركز، ثم أضف صفوفه (لكل صف طبقته) ومسؤول التطوع. الساعات لا تُحرَّر هنا: يعتمدها مسؤول التطوع بعد التحقق بخطوتين، ويتابع مربّي الصف طلاب صفه. صلاحيات «تطوعي+» تُمنح للمعلّم من قسم «الصلاحيات».</p>

      {stepUp && <StepUpPrompt token={token} onSignedOut={onSignedOut} onCancel={() => setStepUp(null)} onConfirmed={() => stepUp.retry()} />}
      {error && <div className="auth-error" role="alert"><IconWarning size={16} aria-hidden="true" />{error}</div>}
      {notice && <p className="eb-owner-hint eb-owner-done" role="status">{notice}</p>}

      {issued && (
        <div className="eb-owner-secret" role="group" aria-label="رمز تسجيل التحقق بخطوتين">
          <strong>رمز التسجيل لـ<bdi>{issued.name}</bdi></strong>
          <code dir="ltr">{issued.code}</code>
          <span>يظهر هذا الرمز مرة واحدة فقط. سلّمه لمسؤول التطوع شخصيًّا: يكتبه عند أول دخول إلى «التطوع» ليربط تطبيق التحقق. لا ترسله في رسالة.</span>
          <div className="eb-owner-actions"><button type="button" className="eb-owner-secondary" onClick={() => setIssued(null)}>سلّمتُ الرمز، أخفِه</button></div>
        </div>
      )}

      {pending && (
        <div className="eb-owner-confirm" role="group" aria-label="تأكيد الإجراء">
          <p>{pending.kind === "class" ? "إزالة «" + pending.label + "» من المركز: لن يرى طلابه «تطوعي» بعدها. ساعاتهم المسجّلة تبقى محفوظة."
            : pending.kind === "officer" ? "إزالة " + pending.label + " من مسؤولي التطوع: لن يفتح المركز بعدها."
            : "إعادة ضبط التحقق بخطوتين لـ" + pending.label + ": يتوقف تطبيقه الحالي ورموز الاسترداد فورًا، ويصدر رمز تسجيل جديد. (التحقق نفسه مشترك مع «بجروتي+».)"}</p>
          <div className="eb-owner-actions">
            <button type="button" className="eb-owner-secondary eb-owner-danger" disabled={busy} onClick={confirmPending}>تأكيد</button>
            <button type="button" className="eb-owner-secondary" onClick={() => setPending(null)}>إلغاء</button>
          </div>
        </div>
      )}

      {showCreate && (
        <form className="auth-form eb-owner-create" onSubmit={create} noValidate aria-label="مركز تطوع جديد">
          <label className="auth-field"><span>المدرسة</span>
            <div className="auth-input"><select value={schoolId} onChange={e => setSchoolId(e.target.value)}>
              <option value="">{freeSchools.length ? "اختر المدرسة" : "لكل المدارس مركز تطوع"}</option>
              {freeSchools.map(s => <option key={s.schoolId} value={s.schoolId}>{s.name}</option>)}
            </select></div>
          </label>
          <label className="auth-field"><span>اسم المركز</span>
            <div className="auth-input"><input type="text" value={label} onChange={e => setLabel(e.target.value)} maxLength={80} /></div>
          </label>
          <YearFields year={year} onChange={setYear} />
          <div className="eb-owner-actions">
            <button type="submit" className="auth-submit" disabled={busy}>إنشاء المركز</button>
            <button type="button" className="eb-owner-secondary" onClick={() => setShowCreate(false)}>إلغاء</button>
          </div>
        </form>
      )}

      {centers === null && !error && <p className="eb-owner-hint" role="status">جارٍ تحميل مراكز التطوع…</p>}
      {centers && centers.length === 0 && <p className="eb-owner-hint">لا توجد مراكز تطوع بعد. «تطوعي» لا يظهر لأي طالب أو معلّم قبل أن تنشئ مركزًا وتضيف إليه صفًّا.</p>}
      {centers && centers.length > 0 && (
        <ul className="eb-owner-teacher-list" aria-label="مراكز التطوع">
          {centers.map(c => (
            <CenterCard key={c.centerId} center={c} token={token} busy={busy} teacherName={teacherName} onSignedOut={onSignedOut}
              officers={teachers.filter(t => t.schoolId === c.schoolId && !c.officers.some(o => o.accountId === t.accountId))}
              onRename={name => send(() => ownerVolunteerApi.rename(token, c.centerId, name), () => { setNotice("حُفظ اسم المركز."); reload(); })}
              onSetYear={y => send(() => ownerVolunteerApi.setYear(token, c.centerId, y), () => { setNotice("حُفظت السنة الدراسية."); reload(); })}
              onAddClasses={list => send(() => ownerVolunteerApi.addClasses(token, c.centerId, list), d => {
                setNotice(d.refused.length ? "أُضيف " + d.added.length + " صف. " + d.refused.length + " صف تابع لمركز آخر ولم يُضَف." : "أُضيفت الصفوف إلى المركز.");
                reload();
              })}
              onAddOfficer={(accountId, name) => send(() => ownerVolunteerApi.addOfficer(token, c.centerId, accountId), d => {
                if (d.enrolmentCode) setIssued({ name, code: d.enrolmentCode }); else setNotice("أُضيف مسؤول التطوع. حسابه مسجَّل في التحقق بخطوتين من قبل.");
                reload();
              })}
              onAsk={setPending} />
          ))}
        </ul>
      )}
    </section>
  );
}

function CenterCard({ center, token, busy, officers, teacherName, onSignedOut, onRename, onSetYear, onAddClasses, onAddOfficer, onAsk }: {
  center: VolunteerCenter; token: string; busy: boolean; officers: ManagedTeacher[]; teacherName: (accountId: string) => string; onSignedOut: () => void;
  onRename: (name: string) => void; onSetYear: (y: VolunteerYear) => void; onAddClasses: (list: Array<{ classId: string; gradeLevel: number }>) => void;
  onAddOfficer: (accountId: string, name: string) => void; onAsk: (p: Pending) => void;
}) {
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(center.label);
  const [editingYear, setEditingYear] = useState(false);
  const [year, setYear] = useState<VolunteerYear>(center.year);
  const [yearError, setYearError] = useState("");
  const [picking, setPicking] = useState(false);
  const [schoolClasses, setSchoolClasses] = useState<VolunteerSchoolClass[] | null>(null);
  const [chosen, setChosen] = useState<Record<string, number>>({});
  const [officer, setOfficer] = useState("");

  useEffect(() => {
    if (!picking) return;
    let live = true;
    void ownerVolunteerApi.schoolClasses(token, center.centerId).then(r => {
      if (!live) return;
      if (!r.ok) { if (r.status === 401) onSignedOut(); setSchoolClasses([]); return; }
      setSchoolClasses(r.data.classes.filter(k => !k.inCenter));
    });
    return () => { live = false; };
  }, [token, center.centerId, picking, onSignedOut]);

  const who = "«" + center.label + "»";
  const chosenList = Object.entries(chosen).map(([classId, gradeLevel]) => ({ classId, gradeLevel }));
  const guessGrade = (grade: string) => { const n = Number(String(grade).replace(/[^\d]/g, "")); return n >= 10 && n <= 12 ? n : 10; };

  return (
    <li className="eb-owner-teacher" aria-label={center.label}>
      <div className="eb-owner-teacher-main">
        <strong><bdi>{center.label}</bdi></strong>
        <span className="eb-owner-status eb-owner-status--active">السنة <bdi dir="ltr">{center.year.label}</bdi></span>
        {center.schoolName && <small className="eb-owner-hint"><bdi>{center.schoolName}</bdi></small>}
      </div>
      {renaming ? (
        <form className="eb-owner-actions" onSubmit={e => { e.preventDefault(); const n = name.trim(); if (n) { onRename(n); setRenaming(false); } }} aria-label={"تعديل اسم " + who}>
          <label className="auth-field"><span>الاسم الجديد</span>
            <div className="auth-input"><input type="text" value={name} onChange={e => setName(e.target.value)} maxLength={80} /></div>
          </label>
          <button type="submit" className="eb-owner-secondary" disabled={busy || !name.trim()}>حفظ الاسم</button>
          <button type="button" className="eb-owner-secondary" onClick={() => { setRenaming(false); setName(center.label); }}>إلغاء</button>
        </form>
      ) : editingYear ? (
        <form className="eb-owner-actions" aria-label={"السنة الدراسية لـ" + who} onSubmit={e => {
          e.preventDefault();
          const problem = yearProblem(year);
          if (problem) { setYearError(problem); return; }
          setYearError(""); onSetYear({ ...year, label: year.label.trim() }); setEditingYear(false);
        }}>
          <YearFields year={year} onChange={setYear} />
          {yearError && <p className="auth-error" role="alert">{yearError}</p>}
          <button type="submit" className="eb-owner-secondary" disabled={busy}>حفظ السنة</button>
          <button type="button" className="eb-owner-secondary" onClick={() => { setEditingYear(false); setYear(center.year); setYearError(""); }}>إلغاء</button>
        </form>
      ) : (
        <div className="eb-owner-actions">
          <button type="button" className="eb-owner-secondary" disabled={busy} onClick={() => setRenaming(true)}>تعديل الاسم</button>
          <button type="button" className="eb-owner-secondary" disabled={busy} onClick={() => setEditingYear(true)}>السنة الدراسية</button>
        </div>
      )}

      <h3 className="eb-owner-h3">صفوف المركز</h3>
      {center.classes.length === 0 && <p className="eb-owner-hint">لا صفوف بعد.</p>}
      {center.classes.length > 0 && (
        <ul className="eb-owner-bagrut-list" aria-label={"صفوف " + who}>
          {center.classes.map(k => (
            <li key={k.classId}>
              <span><bdi>{k.missing ? "صف لم يعد موجودًا" : k.name}</bdi> <small className="eb-owner-hint">— الصف {gradeName(k.gradeLevel)}{!k.missing && teacherName(k.teacherId) ? " — المربّي: " : ""}{!k.missing && teacherName(k.teacherId) && <bdi>{teacherName(k.teacherId)}</bdi>}</small></span>
              <button type="button" className="eb-owner-secondary eb-owner-danger" disabled={busy} onClick={() => onAsk({ kind: "class", centerId: center.centerId, classId: k.classId, label: k.name || "الصف" })}
                aria-label={"إزالة الصف " + (k.name || "") + " من " + who}>إزالة</button>
            </li>
          ))}
        </ul>
      )}
      {!picking && <div className="eb-owner-actions"><button type="button" className="eb-owner-secondary" disabled={busy} onClick={() => { setChosen({}); setSchoolClasses(null); setPicking(true); }}>إضافة صفوف</button></div>}
      {picking && (
        <form className="eb-owner-confirm" aria-label={"إضافة صفوف إلى " + who} onSubmit={e => { e.preventDefault(); if (!busy && chosenList.length) { onAddClasses(chosenList); setPicking(false); } }}>
          {schoolClasses === null && <p className="eb-owner-hint" role="status">جارٍ تحميل صفوف المدرسة…</p>}
          {schoolClasses && schoolClasses.length === 0 && <p className="eb-owner-hint">لا صفوف أخرى لمعلّمي هذه المدرسة. الصف يجب أن يكون لمعلّم له حساب في لوحة المالك ومرتبط بالمدرسة.</p>}
          {schoolClasses && schoolClasses.length > 0 && (
            <ul className="eb-owner-bagrut-list" aria-label="صفوف المدرسة">
              {schoolClasses.map(k => {
                const on = k.classId in chosen;
                return (
                  <li key={k.classId}>
                    <label><input type="checkbox" checked={on} onChange={e => setChosen(prev => { const next = { ...prev }; if (e.target.checked) next[k.classId] = guessGrade(k.grade); else delete next[k.classId]; return next; })} />
                      {" "}<bdi>{k.name}</bdi> <small className="eb-owner-hint">— <bdi>{k.teacherName}</bdi></small></label>
                    {on && (
                      <label className="auth-field"><span>طبقة الصف</span>
                        <div className="auth-input"><select aria-label={"طبقة " + k.name} value={chosen[k.classId]} onChange={e => setChosen(prev => ({ ...prev, [k.classId]: Number(e.target.value) }))}>
                          {GRADES.map(g => <option key={g.value} value={g.value}>{g.label}</option>)}
                        </select></div>
                      </label>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <div className="eb-owner-actions">
            <button type="submit" className="eb-owner-secondary" disabled={busy || !chosenList.length}>إضافة {chosenList.length ? "(" + chosenList.length + ")" : ""}</button>
            <button type="button" className="eb-owner-secondary" onClick={() => setPicking(false)}>إلغاء</button>
          </div>
        </form>
      )}

      <h3 className="eb-owner-h3">مسؤولو التطوع</h3>
      {center.officers.length === 0 && <p className="eb-owner-hint">لا مسؤول تطوع بعد.</p>}
      {center.officers.length > 0 && (
        <ul className="eb-owner-bagrut-list" aria-label={"مسؤولو " + who}>
          {center.officers.map(o => (
            <li key={o.accountId}>
              <span><bdi>{o.displayName || o.username || "حساب محذوف"}</bdi> <span className={"eb-owner-status " + (o.enrolled ? "eb-owner-status--active" : "eb-owner-status--invited")}>{o.enrolled ? "التحقق بخطوتين مفعَّل" : "لم يسجّل التحقق بخطوتين بعد"}</span></span>
              <span className="eb-owner-actions">
                <button type="button" className="eb-owner-secondary" disabled={busy} onClick={() => onAsk({ kind: "reset", accountId: o.accountId, label: o.displayName || o.username })}
                  aria-label={"إعادة ضبط التحقق بخطوتين لـ" + (o.displayName || o.username)}>إعادة ضبط التحقق بخطوتين</button>
                <button type="button" className="eb-owner-secondary eb-owner-danger" disabled={busy} onClick={() => onAsk({ kind: "officer", centerId: center.centerId, accountId: o.accountId, label: o.displayName || o.username })}
                  aria-label={"إزالة مسؤول التطوع " + (o.displayName || o.username) + " من " + who}>إزالة</button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <form className="eb-owner-actions" aria-label={"إضافة مسؤول تطوع إلى " + who} onSubmit={e => { e.preventDefault(); if (officer && !busy) { onAddOfficer(officer, teacherName(officer)); setOfficer(""); } }}>
        <label className="auth-field"><span>مسؤول التطوع</span>
          <div className="auth-input"><select value={officer} onChange={e => setOfficer(e.target.value)}>
            <option value="">{officers.length ? "اختر الحساب" : "لا معلّمين آخرين في هذه المدرسة"}</option>
            {officers.map(t => <option key={t.accountId} value={t.accountId}>{t.displayName}</option>)}
          </select></div>
        </label>
        <button type="submit" className="eb-owner-secondary" disabled={busy || !officer}>إضافة المسؤول</button>
      </form>
    </li>
  );
}
