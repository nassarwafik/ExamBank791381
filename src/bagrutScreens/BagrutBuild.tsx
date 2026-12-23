import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { errorText } from "../userFacingErrors";
import { TeacherHttpError } from "../teacherFetch";
import { useConfirm } from "../ui/useConfirm";
import { IMPORT_TEMPLATE_CSV, parseBulkStudents, readImportFileText } from "../bulkStudentsParse";
import { openCredentialBatch, type CredentialLite } from "../credentialBatch";
import { buildCredentialCardsHtml, buildCredentialsCsv, printHtmlDocument } from "../students/credentialSheets";
import { SecondFactorCancelled, bagrutBuildApi, type BuildClass, type BuildPreviewRow, type BuildStudent, type BuildStudentRow, type BuildView } from "./bagrutApi";
import { useSecondFactorRetry } from "./useSecondFactorRetry";

/**
 * BGR44 — «بناء الطبقة» (design record §58): the layer coordinator builds the layer as the owner does — new homeroom classes, their
 * teachers and students, and the subject teachers. Offered only where the owner turned it on for the layer; the server decides every
 * request again and asks a second factor of the last ten minutes for each change. One-time things (a teacher's invitation link, a
 * second-factor code, the students' first passwords) stay on screen until the coordinator closes them.
 */
type Props = { token: string; cohortId: string; onChanged: () => void; onOpenTab: (tab: string) => void; onSecrets: (shown: boolean) => void };
type Run = <T>(call: () => Promise<T>, onOk: (data: T) => void, fallback: string) => Promise<void>;

const newKey = () => "bgr44-" + crypto.randomUUID();
function download(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" })), a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
const rowName = (r: BuildStudentRow) => [r.firstName, r.familyName].filter(Boolean).join(" ") || "—";

export default function BagrutBuild({ token, cohortId, onChanged, onOpenTab, onSecrets }: Props) {
  const [view, setView] = useState<BuildView | null>(null);
  const [nonce, setNonce] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [link, setLink] = useState<{ name: string; username: string; url: string } | null>(null);
  const [code, setCode] = useState<{ name: string; code: string } | null>(null);
  const [passwords, setPasswords] = useState<{ classId: string; className: string; list: CredentialLite[] } | null>(null);
  const [openClass, setOpenClass] = useState("");
  const [teacher, setTeacher] = useState({ displayName: "", username: "" });
  const [room, setRoom] = useState({ accountId: "", name: "", grade: "", schoolYear: "" });
  const [subjectTeacher, setSubjectTeacher] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const classKey = useRef(newKey());   // the same class form sent again is the same class: a new key only after it was built
  const sending = useRef(false);
  const { run, prompt } = useSecondFactorRetry(token);
  const { confirm, confirmDialog } = useConfirm();

  useEffect(() => {
    let live = true;
    bagrutBuildApi.view(token, cohortId).then(v => { if (live) setView(v); }, e => { if (live) setError(errorText(e, "تعذّر تحميل بناء الطبقة.")); });
    return () => { live = false; };
  }, [token, cohortId, nonce]);

  // Shown once and kept nowhere: leaving the tab, the scope or the page asks first while any is on screen.
  const secrets = link !== null || code !== null || passwords !== null;
  useEffect(() => {
    onSecrets(secrets);
    if (!secrets) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => { window.removeEventListener("beforeunload", warn); onSecrets(false); };
  }, [secrets, onSecrets]);
  // The form that was sent may be far below: a refusal, or the first thing shown once, is brought into view.
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { if (error || secrets) top.current?.scrollIntoView?.({ block: "start" }); }, [error, secrets]);

  const act: Run = useCallback(async (call, onOk, fallback) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true); setError(""); setNotice("");
    try { onOk(await run(call)); } catch (e) { if (!(e instanceof SecondFactorCancelled)) setError(errorText(e, fallback)); }
    finally { sending.current = false; setBusy(false); }
  }, [run]);
  const changed = () => { setNonce(n => n + 1); onChanged(); };

  function createTeacher(e: FormEvent) {
    e.preventDefault();
    if (link) { setError("سلّم رابط الدعوة الظاهر وأخفِه أولًا، ثم أنشئ المعلم التالي."); return; }
    void act(() => bagrutBuildApi.createTeacher(token, cohortId, teacher), d => {
      setLink({ name: d.teacher.displayName, username: d.teacher.username, url: location.origin + location.pathname + d.invitation.invitationPath });
      setTeacher({ displayName: "", username: "" });
      setRoom(r => ({ ...r, accountId: d.teacher.accountId }));
      setNotice("أُنشئ حساب " + d.teacher.displayName + ". سلّمه رابط الدعوة، ثم أنشئ صفه."); setNonce(n => n + 1);
    }, "تعذّر إنشاء حساب المعلم.");
  }
  function createClass(e: FormEvent) {
    e.preventDefault();
    void act(() => bagrutBuildApi.createClass(token, cohortId, { ...room, requestKey: classKey.current }), d => {
      classKey.current = newKey();
      setNotice("أُنشئ الصف «" + room.name.trim() + "» في الطبقة. أضف طلابه.");
      setRoom(r => ({ ...r, accountId: "", name: "" })); setOpenClass(d.classId); changed();
    }, "تعذّر إنشاء الصف.");
  }
  function saveSubjectTeacher(e: FormEvent) {
    e.preventDefault();
    if (code) { setError("سلّم رمز التسجيل الظاهر وأخفِه أولًا، ثم عيّن المعلّم التالي."); return; }
    const name = view?.teachers.find(t => t.accountId === subjectTeacher)?.displayName || "";
    void act(() => bagrutBuildApi.setSubjectTeacher(token, cohortId, subjectTeacher, chosen), d => {
      if (d.enrolmentCode) setCode({ name, code: d.enrolmentCode });
      setNotice("حُفظ معلّم المادة " + name + "."); setSubjectTeacher(""); setChosen([]); setNonce(n => n + 1);
    }, "تعذّر حفظ معلّم المادة.");
  }
  async function removeSubjectTeacher(accountId: string, name: string) {
    if (!(await confirm({ title: "إزالة معلّم المادة", message: "لن يرى " + name + " علامات مواده في هذه الطبقة بعدها. العلامات المسجَّلة تبقى.", confirmLabel: "إزالة" }))) return;
    void act(() => bagrutBuildApi.removeSubjectTeacher(token, cohortId, accountId), () => { setNotice("أُزيل معلّم المادة."); setNonce(n => n + 1); }, "تعذّرت إزالة معلّم المادة.");
  }
  function pickSubjectTeacher(accountId: string) {
    setSubjectTeacher(accountId);
    setChosen(view?.subjectTeachers.find(t => t.accountId === accountId)?.subjectIds || []);
  }

  const teacherOptions = view?.teachers.map(t => <option key={t.accountId} value={t.accountId}>{t.displayName}</option>);
  const batch = passwords && openCredentialBatch(passwords.classId, passwords.className, passwords.list);
  return (
    <div className="eb-bg-build" ref={top}>
      {notice && <p className="eb-bg-done" role="status">{notice}</p>}
      {error && <p className="eb-bg-error" role="alert">{error}</p>}
      {link && (
        <div className="eb-bg-warning" role="group" aria-label="رابط الدعوة">
          <p><strong>رابط الدعوة لـ<bdi>{link.name}</bdi> يظهر الآن فقط.</strong> أرسله للمعلم بنفسك: يفتحه ويضع كلمة مروره، ويُستخدم مرة واحدة. اسم المستخدم: <bdi dir="ltr">{link.username}</bdi></p>
          <code className="eb-bg-secret" dir="ltr">{link.url}</code>
          <div className="eb-bg-actions">
            <button type="button" className="eb-button is-small" onClick={() => { void navigator.clipboard?.writeText(link.url).then(() => setNotice("نُسخ الرابط."), () => setError("تعذّر النسخ. حدّد الرابط وانسخه يدويًا.")); }}>نسخ الرابط</button>
            <button type="button" className="eb-button is-small" onClick={() => setLink(null)}>سلّمتُ الرابط، أخفِه</button>
          </div>
        </div>
      )}
      {code && (
        <div className="eb-bg-warning" role="group" aria-label="رمز تسجيل التحقق بخطوتين">
          <p><strong>رمز التسجيل لـ<bdi>{code.name}</bdi> يظهر الآن فقط.</strong> سلّمه شخصيًا: يكتبه المعلم عند أول دخول إلى «بجروتي+» ليربط تطبيق التحقق.</p>
          <code className="eb-bg-secret" dir="ltr">{code.code}</code>
          <div className="eb-bg-actions"><button type="button" className="eb-button is-small" onClick={() => setCode(null)}>سلّمتُ الرمز، أخفِه</button></div>
        </div>
      )}
      {passwords && batch && (
        <div className="eb-bg-warning" role="group" aria-label="كلمات المرور المؤقتة">
          <p><strong>كلمات مرور طلاب «<bdi>{passwords.className}</bdi>» تظهر الآن فقط.</strong> نزّل الملف أو اطبع البطاقات قبل الإخفاء، وسلّمها للمربّي.</p>
          <ul>{passwords.list.map(c => <li key={c.userId || c.code}><bdi>{c.displayName}</bdi> · <span dir="ltr">{c.code}</span> · <span dir="ltr">{c.password}</span></li>)}</ul>
          <div className="eb-bg-actions">
            <button type="button" className="eb-button is-small" onClick={() => download(buildCredentialsCsv(batch), "student-credentials.csv")}>تنزيل الملف</button>
            <button type="button" className="eb-button is-small" onClick={() => printHtmlDocument(buildCredentialCardsHtml(batch))}>طباعة بطاقات الدخول</button>
            <button type="button" className="eb-button is-small" onClick={() => setPasswords(null)}>إخفاء</button>
          </div>
        </div>
      )}

      {!view ? !error && <p className="eb-muted" role="status">جارٍ التحميل...</p> : (
        <>
          <section className="eb-bg-section" aria-labelledby="eb-bg-build-subjects">
            <h3 id="eb-bg-build-subjects">1. المواضيع التعليمية</h3>
            <p className="eb-bg-hint">{view.subjects.length
              ? "في الطبقة " + view.subjects.length + " موضوعًا مفعَّلًا. تعدّلها من «القواعد والمواعيد»، وتختار مواضيع كل صف من «الصفوف والعلامات»."
              : "لم تُفعَّل مواضيع لهذه الطبقة بعد. أنشئ قائمتها من «القواعد والمواعيد» وانشرها وفعّلها."}</p>
            <div className="eb-bg-actions">
              <button type="button" className="eb-button" onClick={() => onOpenTab("rules")}>مواضيع الطبقة</button>
              {view.homerooms.length > 0 && <button type="button" className="eb-button" onClick={() => onOpenTab("table")}>مواضيع كل صف</button>}
            </div>
          </section>

          <section className="eb-bg-section" aria-labelledby="eb-bg-build-teachers">
            <h3 id="eb-bg-build-teachers">2. معلم جديد</h3>
            <p className="eb-bg-hint">لمعلم ليس له حساب بعد. يأخذ صلاحيات مربّي صف، وتحصل على رابط دعوة تسلّمه إياه. المعلم الذي له حساب تجده مباشرة في قائمة المربّين.</p>
            <form className="eb-bg-build-form" onSubmit={createTeacher} aria-label="معلم جديد">
              <label className="eb-bg-field"><span>اسم المعلم</span><input required maxLength={60} value={teacher.displayName} onChange={e => setTeacher(t => ({ ...t, displayName: e.target.value }))} /></label>
              <label className="eb-bg-field"><span>اسم المستخدم (بالإنجليزية)</span><input required dir="ltr" autoComplete="off" maxLength={64} value={teacher.username} onChange={e => setTeacher(t => ({ ...t, username: e.target.value }))} /></label>
              <button type="submit" className="eb-button" disabled={busy}>إنشاء الحساب</button>
            </form>
          </section>

          <section className="eb-bg-section" aria-labelledby="eb-bg-build-classes">
            <h3 id="eb-bg-build-classes">3. الصفوف وطلابها</h3>
            <form className="eb-bg-build-form" onSubmit={createClass} aria-label="صف جديد">
              <label className="eb-bg-field"><span>المربّي</span><select required value={room.accountId} onChange={e => setRoom(r => ({ ...r, accountId: e.target.value }))}><option value="">اختر المربّي</option>{teacherOptions}</select></label>
              <label className="eb-bg-field"><span>اسم الصف</span><input required maxLength={80} value={room.name} onChange={e => setRoom(r => ({ ...r, name: e.target.value }))} /></label>
              <label className="eb-bg-field"><span>المرحلة (اختياري)</span><input maxLength={40} value={room.grade} onChange={e => setRoom(r => ({ ...r, grade: e.target.value }))} /></label>
              <label className="eb-bg-field"><span>السنة الدراسية (اختياري)</span><input maxLength={40} value={room.schoolYear} onChange={e => setRoom(r => ({ ...r, schoolYear: e.target.value }))} /></label>
              <button type="submit" className="eb-button is-primary" disabled={busy}>إنشاء الصف</button>
            </form>
            {view.homerooms.length === 0 && <p className="eb-muted">لا صفوف في الطبقة بعد.</p>}
            <ul className="eb-bg-build-list" aria-label="صفوف الطبقة">
              {view.homerooms.map(c => (
                <li key={c.classId}>
                  <div className="eb-bg-build-row">
                    <span><strong><bdi>{c.name}</bdi></strong>{c.teacherName && <> · المربّي: <bdi>{c.teacherName}</bdi></>} · الطلاب: {c.students}{c.archived && " · مؤرشف"}</span>
                    <button type="button" className="eb-button is-small" aria-expanded={openClass === c.classId} aria-label={"إدارة الصف " + c.name} onClick={() => setOpenClass(openClass === c.classId ? "" : c.classId)}>{openClass === c.classId ? "إغلاق" : "إدارة الصف"}</button>
                  </div>
                  {openClass === c.classId && <ClassPanel token={token} cohortId={cohortId} room={c} busy={busy} act={act} onNotice={setNotice} onChanged={changed}
                    onPasswords={list => setPasswords(p => ({ classId: c.classId, className: c.name, list: [...(p && p.classId === c.classId ? p.list : []), ...list] }))} passwordsElsewhere={passwords !== null && passwords.classId !== c.classId} />}
                </li>
              ))}
            </ul>
          </section>

          <section className="eb-bg-section" aria-labelledby="eb-bg-build-subject-teachers">
            <h3 id="eb-bg-build-subject-teachers">4. معلّمو المواد</h3>
            <p className="eb-bg-hint">يُدخل معلّم المادة علامات مواده فقط، لكل طلاب الطبقة، بعد التحقق بخطوتين.</p>
            {view.subjectTeachers.length > 0 && (
              <ul className="eb-bg-build-list" aria-label="معلّمو المواد">
                {view.subjectTeachers.map(t => (
                  <li key={t.accountId} className="eb-bg-build-row">
                    <span><strong><bdi>{t.displayName}</bdi></strong>: {t.subjectIds.map(id => view.subjects.find(s => s.subjectId === id)?.label || id).join("، ")}</span>
                    <button type="button" className="eb-button is-small" disabled={busy} aria-label={"إزالة معلّم المادة " + t.displayName} onClick={() => void removeSubjectTeacher(t.accountId, t.displayName)}>إزالة</button>
                  </li>
                ))}
              </ul>
            )}
            {view.subjects.length === 0 ? <p className="eb-muted">فعّل مواضيع الطبقة أولًا، ثم عيّن معلّميها.</p> : (
              <form onSubmit={saveSubjectTeacher} aria-label="تعيين معلّم مادة">
                <label className="eb-bg-field is-inline"><span>المعلّم</span><select required value={subjectTeacher} onChange={e => pickSubjectTeacher(e.target.value)}><option value="">اختر المعلّم</option>{teacherOptions}</select></label>
                {subjectTeacher && <div className="eb-bg-checks is-columns" role="group" aria-label="مواد المعلّم">
                  {view.subjects.map(s => <label key={s.subjectId}><input type="checkbox" checked={chosen.includes(s.subjectId)} onChange={() => setChosen(l => (l.includes(s.subjectId) ? l.filter(x => x !== s.subjectId) : [...l, s.subjectId]))} /> <bdi>{s.label}</bdi></label>)}
                </div>}
                <div className="eb-bg-actions"><button type="submit" className="eb-button" disabled={busy || !subjectTeacher || chosen.length === 0 || chosen.length > 10}>حفظ معلّم المادة</button></div>
              </form>
            )}
          </section>
        </>
      )}
      {prompt}{confirmDialog}
    </div>
  );
}

/** One class of the layer: its labels, its students, one new student, and a list (previewed by the server before anything is created). */
function ClassPanel({ token, cohortId, room, busy, act, onNotice, onChanged, onPasswords, passwordsElsewhere }: {
  token: string; cohortId: string; room: BuildClass; busy: boolean; act: Run; onNotice: (text: string) => void; onChanged: () => void; onPasswords: (list: CredentialLite[]) => void; passwordsElsewhere: boolean;
}) {
  const classId = room.classId;
  const [students, setStudents] = useState<BuildStudent[] | null>(null);
  const [failed, setFailed] = useState("");
  const [nonce, setNonce] = useState(0);
  const [labels, setLabels] = useState({ name: room.name, grade: room.grade, schoolYear: room.schoolYear });
  const [one, setOne] = useState<BuildStudentRow>({ firstName: "", familyName: "", identityNumber: "" });
  const [preview, setPreview] = useState<BuildPreviewRow[] | null>(null);
  const [importId, setImportId] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const { confirm, confirmDialog } = useConfirm();
  useEffect(() => {
    let live = true;
    bagrutBuildApi.students(token, cohortId, classId).then(r => { if (live) { setStudents(r.students); setFailed(""); } }, e => { if (live) setFailed(errorText(e, "تعذّر تحميل طلاب الصف.")); });
    return () => { live = false; };
  }, [token, cohortId, classId, nonce]);
  const done = (text: string) => { onNotice(text); setNonce(n => n + 1); onChanged(); };
  const valid = (preview || []).filter(r => r.status === "valid"), existing = (preview || []).filter(r => r.status === "existing"), other = (preview || []).filter(r => r.status === "duplicate" || r.status === "invalid");
  const look = (rows: BuildStudentRow[]) => act(() => bagrutBuildApi.previewImport(token, cohortId, classId, rows), d => { setPreview(d.preview); setImportId("bgr44-" + crypto.randomUUID()); }, "تعذّرت معاينة القائمة.");

  async function addOne(e: FormEvent) {
    e.preventDefault();
    setProblems([]);
    let taken = false;
    await act(async () => {
      try { return await bagrutBuildApi.addStudent(token, cohortId, classId, one); } catch (err) {
        if (!(err instanceof TeacherHttpError) || err.status !== 409) throw err;
        taken = true; return null;   // an identity number in use: the server's preview says whether that account can join this class
      }
    }, d => {
      if (!d) return;
      setOne({ firstName: "", familyName: "", identityNumber: "" });
      onPasswords([{ ...d.student, password: d.temporaryPassword }]); done("أُضيف الطالب " + d.student.displayName + ".");
    }, "تعذّرت إضافة الطالب.");
    if (taken) await look([one]);
  }
  async function pickFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    setProblems([]); setPreview(null);
    if (!file) return;
    let rows: BuildStudentRow[];
    try { rows = parseBulkStudents(await readImportFileText(file), file.name).students; } catch (err) { setProblems([err instanceof Error ? err.message : "الملف غير صالح."]); return; }
    if (!rows.length) { setProblems(["لم أجد بيانات طلاب في الملف."]); return; }
    await look(rows);
  }
  const left = (status: string) => setPreview(p => { const rest = (p || []).filter(r => r.status !== status); return rest.some(r => r.status === "valid" || r.status === "existing") ? rest : null; });
  const importNew = () => act(() => bagrutBuildApi.importStudents(token, cohortId, classId, valid.map(({ firstName, familyName, identityNumber }) => ({ firstName, familyName, identityNumber })), importId), d => {
    left("valid"); setProblems(d.errors.map(x => x.displayName + ": " + x.error));
    if (d.credentials.length) onPasswords(d.credentials);
    done("استُورد " + d.imported + " طالبًا" + (d.failed ? "، وتعذّر " + d.failed + "." : "."));
  }, "تعذّر استيراد الطلاب.");
  const enroll = () => act(() => bagrutBuildApi.enrollStudents(token, cohortId, classId, existing.map(r => r.identityNumber)), d => {
    left("existing"); setProblems(d.errors.map(x => x.identityNumber + ": " + x.error)); setOne({ firstName: "", familyName: "", identityNumber: "" });
    done("أُضيف " + d.enrolled + " طالبًا بحساباتهم نفسها. يدخل كل طالب بكلمة مروره الحالية.");
  }, "تعذّرت إضافة الطلاب.");
  async function unenroll(s: BuildStudent) {
    if (!(await confirm({ title: "إزالة الطالب من الصف", message: "يخرج " + s.displayName + " من هذا الصف. حسابه وصفه الأصلي ونتائجه هناك لا تتغيّر.", confirmLabel: "إزالة" }))) return;
    await act(() => bagrutBuildApi.unenrollStudent(token, cohortId, classId, s.userId), () => done("أُزيل " + s.displayName + " من الصف."), "تعذّرت إزالة الطالب.");
  }

  if (room.archived) return <p className="eb-bg-hint">الصف مؤرشف، فلا يُعدَّل من هنا.</p>;
  const blocked = busy || passwordsElsewhere;
  return (
    <div className="eb-bg-build-class" role="region" aria-label={"إدارة " + room.name}>
      <form className="eb-bg-build-form" aria-label="بيانات الصف" onSubmit={e => { e.preventDefault(); void act(() => bagrutBuildApi.updateClass(token, cohortId, classId, labels), () => done("حُفظت بيانات الصف."), "تعذّر حفظ بيانات الصف."); }}>
        <label className="eb-bg-field"><span>اسم الصف</span><input required maxLength={80} value={labels.name} onChange={e => setLabels(l => ({ ...l, name: e.target.value }))} /></label>
        <label className="eb-bg-field"><span>المرحلة</span><input maxLength={40} value={labels.grade} onChange={e => setLabels(l => ({ ...l, grade: e.target.value }))} /></label>
        <label className="eb-bg-field"><span>السنة الدراسية</span><input maxLength={40} value={labels.schoolYear} onChange={e => setLabels(l => ({ ...l, schoolYear: e.target.value }))} /></label>
        <button type="submit" className="eb-button" disabled={busy}>حفظ بيانات الصف</button>
      </form>

      {passwordsElsewhere && <p className="eb-bg-warning" role="status">في أعلى الصفحة كلمات مرور صف آخر. احفظها ثم أخفِها لتضيف طلابًا هنا.</p>}
      <h4 className="eb-bg-subhead">إضافة طالب</h4>
      <form className="eb-bg-build-form" aria-label="إضافة طالب" onSubmit={e => void addOne(e)}>
        <label className="eb-bg-field"><span>الاسم الشخصي</span><input required maxLength={80} value={one.firstName} onChange={e => setOne(v => ({ ...v, firstName: e.target.value }))} /></label>
        <label className="eb-bg-field"><span>اسم العائلة</span><input required maxLength={80} value={one.familyName} onChange={e => setOne(v => ({ ...v, familyName: e.target.value }))} /></label>
        <label className="eb-bg-field"><span>رقم الهوية</span><input required dir="ltr" inputMode="numeric" maxLength={9} value={one.identityNumber} onChange={e => setOne(v => ({ ...v, identityNumber: e.target.value }))} /></label>
        <button type="submit" className="eb-button is-primary" disabled={blocked}>إضافة الطالب</button>
      </form>

      <h4 className="eb-bg-subhead">إضافة قائمة طلاب من ملف</h4>
      <p className="eb-bg-hint">الأعمدة: الاسم، اسم العائلة، رقم الهوية. تظهر معاينة أولًا، ولا يُنشأ أي طالب قبل موافقتك.</p>
      <div className="eb-bg-actions">
        <input type="file" accept=".csv,.json,text/csv,application/json" aria-label="ملف الطلاب" disabled={blocked} onChange={e => void pickFile(e)} />
        <button type="button" className="eb-button is-small" onClick={() => download(IMPORT_TEMPLATE_CSV, "students-import-template.csv")}>تنزيل نموذج</button>
      </div>
      {problems.length > 0 && <div className="eb-bg-error" role="alert"><ul>{problems.map((t, i) => <li key={i}>{t}</li>)}</ul></div>}
      {preview && (
        <div role="group" aria-label="معاينة القائمة">
          <p role="status">جديد: {valid.length} · له حساب سابق: {existing.length} · لا يُضاف: {other.length}</p>
          {existing.length > 0 && <ul aria-label="لهم حساب سابق">{existing.map((r, i) => <li key={i}><bdi>{rowName(r)}</bdi> · <span dir="ltr">{r.identityNumber}</span>: {r.message}</li>)}</ul>}
          {other.length > 0 && <ul aria-label="لا يُضافون">{other.map((r, i) => <li key={i}><bdi>{rowName(r)}</bdi> · <span dir="ltr">{r.identityNumber}</span>: {r.error}</li>)}</ul>}
          <div className="eb-bg-actions">
            {valid.length > 0 && <button type="button" className="eb-button is-primary" disabled={blocked} onClick={() => void importNew()}>إنشاء {valid.length} طالبًا جديدًا</button>}
            {existing.length > 0 && <button type="button" className="eb-button is-primary" disabled={busy} onClick={() => void enroll()}>إضافة {existing.length} بحساباتهم نفسها</button>}
            <button type="button" className="eb-button" onClick={() => setPreview(null)}>إلغاء</button>
          </div>
        </div>
      )}

      <h4 className="eb-bg-subhead">طلاب الصف</h4>
      {failed && <p className="eb-bg-error" role="alert">{failed}</p>}
      {students === null ? !failed && <p className="eb-muted" role="status">جارٍ التحميل...</p> : students.length === 0 ? <p className="eb-muted">لا طلاب في الصف بعد.</p> : (
        <ul className="eb-bg-build-list" aria-label="طلاب الصف">
          {students.map(s => (
            <li key={s.userId} className="eb-bg-build-row">
              <span><bdi>{s.displayName}</bdi>{s.shared && " · أُضيف بحسابه السابق"}</span>
              {s.shared && <button type="button" className="eb-button is-small" disabled={busy} aria-label={"إزالة " + s.displayName + " من الصف"} onClick={() => void unenroll(s)}>إزالة من الصف</button>}
            </li>
          ))}
        </ul>
      )}
      <p className="eb-bg-hint">تعديل بيانات طالب أو كلمة مروره يتم من صفحة مربّيه أو من المالك.</p>
      {confirmDialog}
    </div>
  );
}
