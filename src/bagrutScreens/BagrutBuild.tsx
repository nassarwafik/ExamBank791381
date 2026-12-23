import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { errorText } from "../userFacingErrors";
import { TeacherHttpError } from "../teacherFetch";
import { useConfirm } from "../ui/useConfirm";
import { IMPORT_TEMPLATE_CSV, parseBulkStudents, readImportFileText } from "../bulkStudentsParse";
import { openCredentialBatch, type CredentialBatch, type CredentialLite } from "../credentialBatch";
import { buildCredentialCardsHtml, buildCredentialsCsv, printHtmlDocument } from "../students/credentialSheets";
import { SecondFactorCancelled, bagrutBuildApi, type BuildClass, type BuildInvitation, type BuildPreviewRow, type BuildStudent, type BuildStudentRow, type BuildView } from "./bagrutApi";
import BagrutBuildMissing, { type MissingPlace, type StudentTwice } from "./BagrutBuildMissing";
import BagrutBuildStudent from "./BagrutBuildStudent";
import BagrutLayerImport from "./BagrutLayerImport";
import PreviewRefusals from "./BagrutPreviewRefusals";
import { download } from "./buildText";
import { useSecondFactorRetry } from "./useSecondFactorRetry";

/**
 * BGR44 — «بناء الطبقة» (design record §58): the layer coordinator builds the layer as the owner does — new homeroom classes, their
 * teachers and students, and the subject teachers. Offered only where the owner turned it on for the layer; the server decides every
 * request again and asks a second factor of the last ten minutes for each change. One-time things (a teacher's invitation link, a
 * second-factor code, the students' first passwords) stay on screen until the coordinator closes them.
 * BGR45 (§59): what the layer lacks, a new link for a teacher who has not started, a request for an existing class, an empty class
 * taken back, a student moved or renamed, and one file for the whole layer.
 */
type Props = { token: string; cohortId: string; withoutSubjects: readonly string[]; twice: readonly StudentTwice[]; onChanged: (here: boolean) => void; onOpenTab: (tab: string) => void; onSecrets: (shown: boolean) => void };
/** `once`: the answer holds something shown once — leaving before it arrives asks first. */
export type Run = <T>(call: () => Promise<T>, onOk: (data: T) => void, fallback: string, once?: boolean) => Promise<void>;

const newKey = () => "bgr44-" + crypto.randomUUID();
export default function BagrutBuild({ token, cohortId, withoutSubjects, twice, onChanged, onOpenTab, onSecrets }: Props) {
  const [view, setView] = useState<BuildView | null>(null);
  const [nonce, setNonce] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [link, setLink] = useState<{ name: string; username: string; url: string } | null>(null);
  const [code, setCode] = useState<{ name: string; code: string } | null>(null);
  const [batches, setBatches] = useState<CredentialBatch[]>([]);   // one per class
  const [awaited, setAwaited] = useState(false);
  const [wanted, setWanted] = useState({ accountId: "", className: "" });
  const [openClass, setOpenClass] = useState("");
  const [teacher, setTeacher] = useState({ displayName: "", username: "" });
  const [room, setRoom] = useState({ accountId: "", name: "", grade: "", schoolYear: "" });
  const [subjectTeacher, setSubjectTeacher] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const classKey = useRef({ form: "", key: "" });   // the same class form sent again is the same class; a changed one is another class
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const sending = useRef(false);
  const { run, prompt } = useSecondFactorRetry(token);
  const { confirm, confirmDialog } = useConfirm();

  useEffect(() => {
    let live = true;
    bagrutBuildApi.view(token, cohortId).then(v => { if (live) setView(v); }, e => { if (live) setError(errorText(e, "تعذّر تحميل بناء الطبقة.")); });
    return () => { live = false; };
  }, [token, cohortId, nonce]);

  // Shown once and kept nowhere: leaving the tab, the scope or the page asks first while any is on screen.
  const secrets = link !== null || code !== null || batches.length > 0, guarded = secrets || awaited;
  useLayoutEffect(() => {   // in the commit that shows it: a click right after must already ask
    onSecrets(guarded);
    if (!guarded) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => { window.removeEventListener("beforeunload", warn); onSecrets(false); };
  }, [guarded, onSecrets]);
  // The form that was sent may be far below: a refusal, or the first thing shown once, is brought into view.
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { if (error || secrets) top.current?.scrollIntoView?.({ block: "start" }); }, [error, secrets]);

  const act: Run = useCallback(async (call, onOk, fallback, once = false) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true); setAwaited(once); setError(""); setNotice("");
    try { onOk(await run(call)); } catch (e) { if (!(e instanceof SecondFactorCancelled)) setError(errorText(e, fallback)); }
    finally { sending.current = false; setBusy(false); setAwaited(false); }
  }, [run]);
  const changed = () => { setNonce(n => n + 1); onChanged(alive.current); };
  const addPasswords = (room: BuildClass, list: CredentialLite[]) => setBatches(all => (all.some(b => b.classId === room.classId)
    ? all.map(b => (b.classId === room.classId ? { ...b, credentials: [...b.credentials, ...list] } : b)) : [...all, openCredentialBatch(room.classId, room.name, list)]));
  const showLink = (d: BuildInvitation) => setLink({ name: d.teacher.displayName, username: d.teacher.username, url: location.origin + location.pathname + d.invitation.invitationPath });
  function go(place: MissingPlace) {
    if ("tab" in place) { onOpenTab(place.tab); return; }
    if ("classId" in place) setOpenClass(place.classId);
    document.getElementById("eb-bg-build-" + ("section" in place ? place.section : "classes"))?.scrollIntoView?.({ block: "start" });
  }

  function createTeacher(e: FormEvent) {
    e.preventDefault();
    if (link) { setError("سلّم رابط الدعوة الظاهر وأخفِه أولًا، ثم أنشئ المعلم التالي."); return; }
    void act(() => bagrutBuildApi.createTeacher(token, cohortId, teacher), d => {
      showLink(d);
      setTeacher({ displayName: "", username: "" });
      setRoom(r => ({ ...r, accountId: d.teacher.accountId }));
      setNotice("أُنشئ حساب " + d.teacher.displayName + ". سلّمه رابط الدعوة، ثم أنشئ صفه."); setNonce(n => n + 1);
    }, "تعذّر إنشاء حساب المعلم.", true);
  }
  async function reinvite(accountId: string, name: string) {
    if (link) { setError("سلّم رابط الدعوة الظاهر وأخفِه أولًا، ثم أصدر الرابط التالي."); return; }
    if (!(await confirm({ title: "رابط دعوة جديد", message: "يصدر رابط جديد لـ" + name + "، ويتوقف رابطه السابق.", confirmLabel: "إصدار الرابط" }))) return;
    void act(() => bagrutBuildApi.reinviteTeacher(token, cohortId, accountId), d => { showLink(d); setNonce(n => n + 1); }, "تعذّر إصدار رابط جديد.", true);
  }
  function requestClass(e: FormEvent) {
    e.preventDefault();
    void act(() => bagrutBuildApi.requestClass(token, cohortId, wanted.accountId, wanted.className), () => { setWanted({ accountId: "", className: "" }); setNotice("أُرسل الطلب إلى المالك. ينضمّ الصف عندما يوافق."); setNonce(n => n + 1); }, "تعذّر إرسال الطلب.");
  }
  function createClass(e: FormEvent) {
    e.preventDefault();
    const form = JSON.stringify(room);
    if (classKey.current.form !== form) classKey.current = { form, key: newKey() };
    void act(async () => {
      try { return await bagrutBuildApi.createClass(token, cohortId, { ...room, requestKey: classKey.current.key }); } catch (err) {
        if (err instanceof TeacherHttpError && err.status === 409) classKey.current = { form: "", key: "" };   // that request is over: the next one is a new class
        throw err;
      }
    }, d => {
      classKey.current = { form: "", key: "" };
      setNotice("أُنشئ الصف «" + d.name + "» في الطبقة. أضف طلابه.");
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
    }, "تعذّر حفظ معلّم المادة.", true);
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
  const invited = view?.teachers.filter(t => t.reinvite) || [];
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
      {batches.length > 0 && (
        <div className="eb-bg-warning" role="group" aria-label="كلمات المرور المؤقتة">
          <p><strong>كلمات مرور الطلاب تظهر الآن فقط.</strong> نزّل الملف أو اطبع البطاقات قبل الإخفاء، وسلّمها للمربّي.</p>
          {batches.map(b => (
            <div key={b.classId}>
              <p>الصف «<bdi>{b.className}</bdi>»: <button type="button" className="eb-button is-small" aria-label={"طباعة بطاقات الدخول للصف " + b.className} onClick={() => printHtmlDocument(buildCredentialCardsHtml(b))}>طباعة بطاقات الدخول</button></p>
              <ul>{b.credentials.map(c => <li key={c.userId || c.code}><bdi>{c.displayName}</bdi> · <span dir="ltr">{c.code}</span> · <span dir="ltr">{c.password}</span></li>)}</ul>
            </div>
          ))}
          <div className="eb-bg-actions">
            <button type="button" className="eb-button is-small" onClick={() => download(buildCredentialsCsv(batches), "student-credentials.csv")}>تنزيل الملف</button>
            <button type="button" className="eb-button is-small" onClick={() => setBatches([])}>إخفاء</button>
          </div>
        </div>
      )}

      {!view ? !error && <p className="eb-muted" role="status">جارٍ التحميل...</p> : (
        <>
          <BagrutBuildMissing view={view} withoutSubjects={withoutSubjects} twice={twice} onGo={go} />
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
            {invited.length > 0 && (
              <ul className="eb-bg-build-list" aria-label="معلمون لم يفعّلوا حساباتهم">
                {invited.map(t => <li key={t.accountId} className="eb-bg-build-row"><span><bdi>{t.displayName}</bdi> · لم يفعّل حسابه بعد</span><button type="button" className="eb-button is-small" disabled={busy} aria-label={"رابط دعوة جديد لـ" + t.displayName} onClick={() => void reinvite(t.accountId, t.displayName)}>رابط دعوة جديد</button></li>)}
              </ul>
            )}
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
                  {openClass === c.classId && <ClassPanel token={token} cohortId={cohortId} room={c} busy={busy} act={act} onNotice={setNotice} onChanged={changed} classes={view.homerooms} onPasswords={list => addPasswords(c, list)} />}
                </li>
              ))}
            </ul>
            <h4 className="eb-bg-subhead">طلب ضمّ صف قائم</h4>
            <p className="eb-bg-hint">للصف الموجود عند معلمه قبل الطبقة. يصل الطلب إلى المالك، ولا ينضمّ الصف ولا يظهر طلابه إلا بعد موافقته.</p>
            <form className="eb-bg-build-form" onSubmit={requestClass} aria-label="طلب ضمّ صف قائم">
              <label className="eb-bg-field"><span>معلم الصف</span><select required value={wanted.accountId} onChange={e => setWanted(w => ({ ...w, accountId: e.target.value }))}><option value="">اختر المعلم</option>{teacherOptions}</select></label>
              <label className="eb-bg-field"><span>اسم الصف عند معلمه</span><input required maxLength={80} value={wanted.className} onChange={e => setWanted(w => ({ ...w, className: e.target.value }))} /></label>
              <button type="submit" className="eb-button" disabled={busy}>إرسال الطلب</button>
            </form>
            {view.classRequests.length > 0 && (
              <ul className="eb-bg-build-list" aria-label="طلبات ضمّ الصفوف">
                {view.classRequests.map(r => <li key={r.requestId} className="eb-bg-build-row"><span><strong><bdi>{r.className}</bdi></strong> · <bdi>{r.teacherName}</bdi> · {r.declined ? "رفضه المالك" : "ينتظر موافقة المالك"}</span><button type="button" className="eb-button is-small" disabled={busy} aria-label={(r.declined ? "إخفاء طلب " : "إلغاء طلب ") + r.className} onClick={() => void act(() => bagrutBuildApi.cancelClassRequest(token, cohortId, r.requestId), () => setNonce(n => n + 1), "تعذّر إلغاء الطلب.")}>{r.declined ? "إخفاء" : "إلغاء الطلب"}</button></li>)}
              </ul>
            )}
          </section>

          {view.homerooms.some(c => !c.archived) && <BagrutLayerImport token={token} cohortId={cohortId} rooms={view.homerooms} busy={busy} act={act} onPasswords={addPasswords} onChanged={changed} onDone={text => { changed(); setNotice(text); }} />}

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
function ClassPanel({ token, cohortId, room, classes, busy, act, onNotice, onChanged, onPasswords }: {
  classes: BuildClass[];
  token: string; cohortId: string; room: BuildClass; busy: boolean; act: Run; onNotice: (text: string) => void; onChanged: () => void; onPasswords: (list: CredentialLite[]) => void;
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
    }, "تعذّرت إضافة الطالب.", true);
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
  }, "تعذّر استيراد الطلاب.", true);
  const enroll = () => act(() => bagrutBuildApi.enrollStudents(token, cohortId, classId, existing.map(r => r.identityNumber)), d => {
    left("existing"); setProblems(d.errors.map(x => x.identityNumber + ": " + x.error)); setOne({ firstName: "", familyName: "", identityNumber: "" });
    done("أُضيف " + d.enrolled + " طالبًا بحساباتهم نفسها. يدخل كل طالب بكلمة مروره الحالية.");
  }, "تعذّرت إضافة الطلاب.");
  async function cancelClass() {
    if (!(await confirm({ title: "إلغاء الصف", message: "يُؤرشف الصف «" + room.name + "» ويخرج من الطبقة. لا يُحذف شيء نهائيًا، ويستعيده معلمه من صفوفه المؤرشفة.", confirmLabel: "إلغاء الصف" }))) return;
    await act(() => bagrutBuildApi.cancelClass(token, cohortId, classId), () => { onNotice("أُلغي الصف «" + room.name + "»."); onChanged(); }, "تعذّر إلغاء الصف.");
  }

  const cancel = room.mine && students !== null && students.length === 0 && <div className="eb-bg-actions"><button type="button" className="eb-button is-small" disabled={busy} onClick={() => void cancelClass()}>إلغاء هذا الصف</button></div>;
  if (room.archived) return <><p className="eb-bg-hint">الصف مؤرشف، فلا يُعدَّل من هنا.</p>{cancel}{confirmDialog}</>;
  return (
    <div className="eb-bg-build-class" role="region" aria-label={"إدارة " + room.name}>
      <form className="eb-bg-build-form" aria-label="بيانات الصف" onSubmit={e => { e.preventDefault(); void act(() => bagrutBuildApi.updateClass(token, cohortId, classId, labels), () => done("حُفظت بيانات الصف."), "تعذّر حفظ بيانات الصف."); }}>
        <label className="eb-bg-field"><span>اسم الصف</span><input required maxLength={80} value={labels.name} onChange={e => setLabels(l => ({ ...l, name: e.target.value }))} /></label>
        <label className="eb-bg-field"><span>المرحلة</span><input maxLength={40} value={labels.grade} onChange={e => setLabels(l => ({ ...l, grade: e.target.value }))} /></label>
        <label className="eb-bg-field"><span>السنة الدراسية</span><input maxLength={40} value={labels.schoolYear} onChange={e => setLabels(l => ({ ...l, schoolYear: e.target.value }))} /></label>
        <button type="submit" className="eb-button" disabled={busy}>حفظ بيانات الصف</button>
      </form>

      <h4 className="eb-bg-subhead">إضافة طالب</h4>
      <form className="eb-bg-build-form" aria-label="إضافة طالب" onSubmit={e => void addOne(e)}>
        <label className="eb-bg-field"><span>الاسم الشخصي</span><input required maxLength={80} value={one.firstName} onChange={e => setOne(v => ({ ...v, firstName: e.target.value }))} /></label>
        <label className="eb-bg-field"><span>اسم العائلة</span><input required maxLength={80} value={one.familyName} onChange={e => setOne(v => ({ ...v, familyName: e.target.value }))} /></label>
        <label className="eb-bg-field"><span>رقم الهوية</span><input required dir="ltr" inputMode="numeric" maxLength={9} value={one.identityNumber} onChange={e => setOne(v => ({ ...v, identityNumber: e.target.value }))} /></label>
        <button type="submit" className="eb-button is-primary" disabled={busy}>إضافة الطالب</button>
      </form>

      <h4 className="eb-bg-subhead">إضافة قائمة طلاب من ملف</h4>
      <p className="eb-bg-hint">الأعمدة: الاسم، اسم العائلة، رقم الهوية. تظهر معاينة أولًا، ولا يُنشأ أي طالب قبل موافقتك.</p>
      <div className="eb-bg-actions">
        <input type="file" accept=".csv,.json,text/csv,application/json" aria-label="ملف الطلاب" disabled={busy} onChange={e => void pickFile(e)} />
        <button type="button" className="eb-button is-small" onClick={() => download(IMPORT_TEMPLATE_CSV, "students-import-template.csv")}>تنزيل نموذج</button>
      </div>
      {problems.length > 0 && <div className="eb-bg-error" role="alert"><ul>{problems.map((t, i) => <li key={i}>{t}</li>)}</ul></div>}
      {preview && (
        <div role="group" aria-label="معاينة القائمة">
          <p role="status">جديد: {valid.length} · له حساب سابق: {existing.length} · لا يُضاف: {other.length}</p>
          <PreviewRefusals existing={existing} refused={other} />
          <div className="eb-bg-actions">
            {valid.length > 0 && <button type="button" className="eb-button is-primary" disabled={busy} onClick={() => void importNew()}>إنشاء {valid.length} طالبًا جديدًا</button>}
            {existing.length > 0 && <button type="button" className="eb-button is-primary" disabled={busy} onClick={() => void enroll()}>إضافة {existing.length} بحساباتهم نفسها</button>}
            <button type="button" className="eb-button" onClick={() => setPreview(null)}>إلغاء</button>
          </div>
        </div>
      )}

      <h4 className="eb-bg-subhead">طلاب الصف</h4>
      {failed && <p className="eb-bg-error" role="alert">{failed}</p>}
      {students === null ? !failed && <p className="eb-muted" role="status">جارٍ التحميل...</p> : students.length === 0 ? <p className="eb-muted">لا طلاب في الصف بعد.</p> : (
        <ul className="eb-bg-build-list" aria-label="طلاب الصف">
          {students.map(s => <BagrutBuildStudent key={s.userId} token={token} cohortId={cohortId} room={room} classes={classes} student={s} busy={busy} act={act} confirm={confirm} onDone={done} />)}
        </ul>
      )}
      <p className="eb-bg-hint">رقم الهوية وكلمة المرور يغيّرهما المربّي أو المالك.</p>
      {cancel}
      {confirmDialog}
    </div>
  );
}
