import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { IconWarning } from "../icons";
import {
  ownerTeachersApi, ownerAccessApi, currentAccessOf, type ApiResult, type ManagedTeacher, type AccessPreset, type AccessCapability, type AccessMode,
  type AccessHistoryEntry, type EffectiveAccess, type CatalogCourse, type DashboardWidget, type EducationalGame, type AppearancePart, type AppearanceRestriction, type TeacherAction, type TeacherProfileFields
} from "./ownerApi";
import Tabs from "../ui/Tabs";
import TrialControls from "./TrialControls";
import DataTable, { type DataColumn } from "../ui/DataTable";
import DiffView from "../ui/DiffView";
import KpiStrip from "../ui/KpiStrip";
import { diffSets } from "../ui/diffSets";
import AccessSection from "./AccessSection";   // UX-O2
import Breadcrumb from "../ui/Breadcrumb";   // UX-O3
import { SAVE_STATE_LABELS } from "../teacher/saveLabels";   // UX-O2 — the one save-status vocabulary (21E.2 F)
import StepUpPrompt from "./StepUpPrompt";
import InvitationPanel, { type Issued } from "./InvitationPanel";
import OwnerTeacherClasses from "./OwnerTeacherClasses";   // Tadris+ P5-B2
import WidgetChoice from "./WidgetChoice";                 // Tadris+ P7-A2
import GameChoice from "./GameChoice";                     // Tadris+ P7-B2
import AppearanceChoice, { type AppearanceDraft } from "./AppearanceChoice";   // Tadris+ P8-A2
import OwnerTeacherExams from "./OwnerTeacherExams";   // Tadris+ P6-D
import OwnerTeacherCourses from "./OwnerTeacherCourses";   // «المواد»: the course entitlement in its own tab
import {
  STATUS_LABEL, ACTION_LABEL, CONFIRM_TEXT, formatDate, actionsFor, trialLabel, trialBadgeClass, accessLabel, startingPresetId, withCapability, withoutCapability,
  grantsAndDenies, actorLabel, settleReserved
} from "./teacherShared";

/**
 * Tadris+ P4-B1 — one teacher's page in the Owner Console (#/owner/teachers/<accountId>), in seven tabs (four since P4-B1, «الصفوف» since P5-B2, «الامتحانات» since P6-D, «المواد»):
 *   «البيانات»   the teacher's details (the username is the sign-in name and stays fixed);
 *   «الصفوف»     the teacher's classes: the owner creates them and edits / archives / restores / graduates them (P5-B2, D18 revised);
 *   «الامتحانات» the teacher's own exam bank: which library exams they see and assign (P6-D);
 *   «المواد»     the learning materials (courses) the teacher gets: the `courses` entitlement of the access revision, saved alone
 *                (the rest of the revision is sent back unchanged) — OwnerTeacherCourses;
 *   «الصلاحيات» a preset, then individual capabilities on or off (turning one on also turns on what it needs; turning one off also
 *                turns off what needs it), the difference from what the server gives the teacher NOW, and what the teacher will be
 *                able to do; saved as a new immutable revision against the revision this page was opened on (a stale page → 409);
 *   «السجل»      the revisions, newest first, re-validated by the server; «استعادة» makes a NEW revision with an older one's content;
 *   «الأمان»     state, suspension (with an optional reason for the owner's record), sessions, password reset, invitation.
 * Every change needs a recent second-factor check (asked inline, then retried). The server decides everything; a 401 signs out.
 */

type TabId = "profile" | "classes" | "exams" | "courses" | "access" | "history" | "security";
type Catalog = { presets: AccessPreset[]; capabilities: AccessCapability[]; mode: AccessMode; courses: CatalogCourse[] | null; widgets: DashboardWidget[] | null; games: EducationalGame[] | null; appearance: AppearancePart[] | null };
type History = { currentRevisionId: string | null; entries: AccessHistoryEntry[]; truncated: boolean };
type Loaded = { teacher: ManagedTeacher; others: ManagedTeacher[]; catalog: Catalog; history: History; effective: EffectiveAccess };
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "missing" } | ({ kind: "ready" } & Loaded);
export type AccessDraft = { presetId: string; presetVersion: number; grants: string[]; denies: string[]; reason: string; courses?: string[]; widgets?: string[]; games?: string[]; appearance?: AppearanceRestriction };

const presetKey = (p: { id: string; version: number } | null | undefined) => (p ? p.id + "@" + p.version : "");

async function loadAll(token: string, accountId: string): Promise<{ state: State; signedOut: boolean }> {
  const [list, catalog, history, effective, courseCatalog] = await Promise.all([
    ownerTeachersApi.list(token), ownerAccessApi.get(token), ownerAccessApi.history(token, accountId), ownerAccessApi.effective(token, accountId),
    ownerAccessApi.catalog(token)       // P5-A2 — optional: without it the course choice is not offered (and is kept unchanged)
  ]);
  const all = [list, catalog, history, effective] as ApiResult<unknown>[];
  if (all.some(r => !r.ok && r.status === 401)) return { state: { kind: "loading" }, signedOut: true };
  if (!list.ok) return { state: { kind: "error", message: list.error }, signedOut: false };
  const teacher = list.data.teachers.find(t => t.accountId === accountId);
  if (!teacher || (!history.ok && history.status === 404)) return { state: { kind: "missing" }, signedOut: false };
  const failed = all.find(r => !r.ok) as { error: string } | undefined;
  if (failed || !catalog.ok || !history.ok || !effective.ok) return { state: { kind: "error", message: failed ? failed.error : "" }, signedOut: false };
  return {
    signedOut: false,
    state: {
      kind: "ready", teacher, others: list.data.teachers.filter(t => t.accountId !== accountId),
      catalog: { presets: catalog.data.presets, capabilities: catalog.data.capabilities, mode: catalog.data.mode, courses: courseCatalog.ok ? courseCatalog.data.courses : null, widgets: Array.isArray(catalog.data.widgets) ? catalog.data.widgets : null, games: Array.isArray(catalog.data.games) ? catalog.data.games : null, appearance: Array.isArray(catalog.data.appearance) ? catalog.data.appearance : null },
      history: { currentRevisionId: history.data.currentRevisionId, entries: history.data.entries, truncated: history.data.truncated },
      effective: { accountStatus: effective.data.accountStatus, mode: effective.data.mode, enforced: effective.data.enforced, access: effective.data.access }
    }
  };
}

export default function OwnerTeacherDetails({ token, accountId, onSignedOut, onBack }: { token: string; accountId: string; onSignedOut: () => void; onBack: () => void }) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [nonce, setNonce] = useState(0);
  const [tab, setTab] = useState<TabId>("profile");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [stepUp, setStepUp] = useState<{ retry: () => Promise<void> } | null>(null);
  const [issued, setIssued] = useState<Issued | null>(null);
  const signedOut = useRef(onSignedOut);
  useEffect(() => { signedOut.current = onSignedOut; }, [onSignedOut]);
  // UX-O2 — the access draft's unsaved state (reported by the editor), «تراجع عن التغييرات» (a fresh editor on the same revision), and
  // the inline question before leaving the tab or the page with unsaved changes. Presentation only: nothing is saved automatically.
  const accessDirty = useRef(false);
  const reportDirty = useCallback((dirty: boolean) => { accessDirty.current = dirty; }, []);
  const [revertNonce, setRevertNonce] = useState(0);
  const [leaving, setLeaving] = useState<{ to: TabId } | { back: true } | null>(null);
  const coursesDirty = useRef(false);
  const reportCoursesDirty = useCallback((dirty: boolean) => { coursesDirty.current = dirty; }, []);

  useEffect(() => {
    let live = true;
    void loadAll(token, accountId).then(r => {
      if (!live) return;
      if (r.signedOut) signedOut.current();
      else setState(r.state);
    });
    return () => { live = false; };
  }, [token, accountId, nonce]);

  const reload = () => setNonce(n => n + 1);

  /** Sends a change; a STEP_UP_REQUIRED answer asks for the code and retries the same change. */
  async function send<T>(call: () => Promise<ApiResult<T>>, onOk: (data: T) => void, refreshOnConflict = false): Promise<void> {
    setBusy(true);
    setError("");
    setNotice("");
    const r = await call();
    setBusy(false);
    if (r.ok) { setStepUp(null); onOk(r.data); return; }
    if (r.status === 401) { onSignedOut(); return; }
    if (r.code === "STEP_UP_REQUIRED") { setStepUp({ retry: () => send(call, onOk, refreshOnConflict) }); return; }
    setStepUp(null);
    setError(r.error);
    if (refreshOnConflict && r.status === 409) reload();
  }

  const guarded = (go: { to: TabId } | { back: true }) => {
    if (tab === "access" && accessDirty.current && !("to" in go && go.to === "access")) { setLeaving(go); return; }
    if (tab === "courses" && coursesDirty.current && !("to" in go && go.to === "courses")) { setLeaving(go); return; }
    setLeaving(null);
    if ("to" in go) setTab(go.to); else onBack();
  };
  const discardAndLeave = () => {
    const go = leaving;
    accessDirty.current = false;
    coursesDirty.current = false;
    setLeaving(null);
    if (go && "to" in go) setTab(go.to); else if (go) onBack();
  };
  const back = <button type="button" className="eb-owner-secondary" onClick={() => guarded({ back: true })}>→ كل المعلمين</button>;
  if (state.kind === "loading") return <section className="eb-owner-panel" aria-label="صفحة المعلم"><p className="eb-owner-hint" role="status">جارٍ تحميل صفحة المعلم…</p></section>;
  if (state.kind === "missing") return (
    <section className="eb-owner-panel" aria-label="صفحة المعلم">
      <p className="eb-owner-hint" role="alert">حساب المعلم غير موجود.</p>
      <div className="eb-owner-actions">{back}</div>
    </section>
  );
  if (state.kind === "error") return (
    <section className="eb-owner-panel" aria-label="صفحة المعلم">
      <div className="auth-error" role="alert"><IconWarning size={16} aria-hidden="true" />{state.message || "تعذر تحميل صفحة المعلم."}</div>
      <div className="eb-owner-actions"><button type="button" className="eb-owner-secondary" onClick={reload}>إعادة المحاولة</button>{back}</div>
    </section>
  );

  const { teacher, others, catalog, history, effective } = state;
  const labels: Record<string, string> = Object.fromEntries(catalog.capabilities.map(c => [c.id, c.moduleLabel + " — " + c.label]));
  const head = history.currentRevisionId ? history.entries.find(e => e.revisionId === history.currentRevisionId) : undefined;
  const headBroken = Boolean(history.currentRevisionId) && (!head || !head.valid);
  const setTeacher = (t: ManagedTeacher) => setState(s => (s.kind === "ready" ? { ...s, teacher: t } : s));

  const tabs = [
    { id: "profile", label: "البيانات", content: (
      <ProfileForm key={teacher.updatedAt} teacher={teacher} busy={busy}
        onSave={fields => send(() => ownerTeachersApi.update(token, accountId, fields), d => { setTeacher(d.teacher); setNotice("حُفظت بيانات المعلم."); })} />
    ) },
    { id: "classes", label: "الصفوف", content: (
      <OwnerTeacherClasses token={token} accountId={accountId} teacherName={teacher.displayName} busy={busy} send={send} onSignedOut={onSignedOut} />
    ) },
    { id: "exams", label: "الامتحانات", content: (
      <OwnerTeacherExams token={token} accountId={accountId} teacherName={teacher.displayName} busy={busy} send={send} onSignedOut={onSignedOut} />
    ) },
    { id: "courses", label: "المواد", content: (
      <OwnerTeacherCourses key={(history.currentRevisionId || "none") + ":courses"} teacherName={teacher.displayName} courses={catalog.courses}
        head={head} headBroken={headBroken} effective={effective} busy={busy} onDirty={reportCoursesDirty} onOpenAccess={() => guarded({ to: "access" })}
        onSave={draft => send(() => ownerAccessApi.assign(token, { accountId, ...draft, baseRevisionId: history.currentRevisionId }), () => { setNotice("حُفظت المواد التعليمية للمعلم (نسخة جديدة في السجل)."); reload(); }, true)} />
    ) },
    { id: "access", label: "الصلاحيات", content: (
      <AccessEditor key={(history.currentRevisionId || "none") + ":" + revertNonce} onDirty={reportDirty} onRevert={() => setRevertNonce(n => n + 1)} teacher={teacher} catalog={catalog} history={history} effective={effective} labels={labels} busy={busy}
        others={others} onSignedOut={onSignedOut} loadSource={id => currentAccessOf(token, id)}
        onSave={draft => send(() => ownerAccessApi.assign(token, { accountId, ...draft, baseRevisionId: history.currentRevisionId }), () => { setNotice("حُفظت الصلاحيات (نسخة جديدة في السجل)."); reload(); }, true)} />
    ) },
    { id: "history", label: "السجل", content: (
      <AccessHistory history={history} effective={effective} presets={catalog.presets} labels={labels} busy={busy}
        onRestore={(entry, reason) => send(() => ownerAccessApi.rollback(token, { accountId, revisionId: entry.revisionId, baseRevisionId: history.currentRevisionId, reason }), () => { setNotice("استُعيدت النسخة (نسخة جديدة في السجل)."); reload(); }, true)} />
    ) },
    { id: "security", label: "الأمان", content: (
      <SecurityPanel teacher={teacher} busy={busy}
        onTrial={(action, days) => send(() => ownerTeachersApi.trial(token, action, accountId, days), d => {
          setTeacher(d.teacher);
          setNotice(action === "end-trial" ? "أصبح الحساب دائمًا." : "مُدّدت الفترة التجريبية.");
        })}
        onAct={(action, reason) => send(() => ownerTeachersApi.act(token, action, accountId, reason ? { reason } : {}), d => {
          setTeacher(d.teacher);
          if (d.invitation) setIssued({ teacher: d.teacher, invitation: d.invitation });
          setNotice("تم: " + ACTION_LABEL[action] + ".");
          reload();
        })} />
    ) }
  ];

  return (
    <section className="eb-owner-panel eb-owner-details" aria-labelledby="eb-owner-details-title">
      {/* UX-O3 — where the owner is; «المعلمون» goes through the same unsaved-changes question as «→ كل المعلمين» */}
      <Breadcrumb items={[{ label: "المعلمون", onSelect: () => guarded({ back: true }) }, { label: teacher.displayName }]} />
      <div className="eb-owner-panel-head">
        <div className="eb-owner-teacher-main">
          <h2 id="eb-owner-details-title" className="eb-owner-h2"><bdi>{teacher.displayName}</bdi></h2>
          <span className="eb-owner-teacher-user" dir="ltr">{teacher.username}</span>
          <span className={"eb-owner-status eb-owner-status--" + teacher.status}>{STATUS_LABEL[teacher.status]}</span>
          {teacher.origin === "shared-password-workspace" && <span className="eb-owner-status eb-owner-status--legacy">المساحة القديمة</span>}
          {teacher.trial && <span className={trialBadgeClass(teacher)}>{trialLabel(teacher)}</span>}
        </div>
        {back}
      </div>
      <p className="eb-owner-hint">الصلاحيات: <strong>{accessLabel(teacher, catalog.presets)}</strong></p>

      {stepUp && <StepUpPrompt token={token} onSignedOut={onSignedOut} onCancel={() => setStepUp(null)} onConfirmed={() => stepUp.retry()} />}
      {error && <div className="auth-error" role="alert"><IconWarning size={16} aria-hidden="true" />{error}</div>}
      {notice && <p className="eb-owner-hint eb-owner-done" role="status">{notice}</p>}
      {issued && <InvitationPanel issued={issued} onClose={() => setIssued(null)} />}

      {leaving && (
        <div className="eb-owner-confirm" role="group" aria-label={SAVE_STATE_LABELS.dirty}>
          <p>{tab === "courses" ? "لديك تغييرات غير محفوظة في المواد." : "لديك تغييرات غير محفوظة في الصلاحيات."} إن تابعت فلن تُحفظ.</p>
          <div className="eb-owner-actions">
            <button type="button" className="eb-owner-secondary" onClick={() => setLeaving(null)}>البقاء</button>
            <button type="button" className="eb-owner-secondary eb-owner-danger" onClick={discardAndLeave}>تجاهل التغييرات</button>
          </div>
        </div>
      )}
      <Tabs label={"صفحة " + teacher.displayName} tabs={tabs} selectedId={tab} onSelect={id => guarded({ to: id as TabId })} />
    </section>
  );
}

function ProfileForm({ teacher, busy, onSave }: { teacher: ManagedTeacher; busy: boolean; onSave: (f: TeacherProfileFields) => void }) {
  const [displayName, setDisplayName] = useState(teacher.displayName);
  const [fullName, setFullName] = useState(teacher.fullName);
  const [email, setEmail] = useState(teacher.email);
  const [phone, setPhone] = useState(teacher.phone);
  const [subjects, setSubjects] = useState(teacher.subjects.join("، "));
  const [notes, setNotes] = useState(teacher.notes);
  const [error, setError] = useState("");
  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!displayName.trim()) { setError("اسم العرض مطلوب."); return; }
    setError("");
    onSave({ displayName: displayName.trim(), fullName: fullName.trim(), email: email.trim(), phone: phone.trim(), subjects: subjects.split(/[,،]/).map(s => s.trim()).filter(Boolean), notes: notes.trim() });
  }
  return (
    <form className="auth-form eb-owner-create" onSubmit={submit} noValidate aria-label="بيانات المعلم">
      <div className="eb-owner-grid">
        <label className="auth-field"><span>اسم المستخدم (لا يتغير)</span>
          <div className="auth-input"><input type="text" value={teacher.username} readOnly dir="ltr" /></div>
        </label>
        <label className="auth-field"><span>اسم العرض</span>
          <div className="auth-input"><input type="text" value={displayName} onChange={e => setDisplayName(e.target.value)} maxLength={60} /></div>
        </label>
        <label className="auth-field"><span>الاسم الكامل</span>
          <div className="auth-input"><input type="text" value={fullName} onChange={e => setFullName(e.target.value)} maxLength={120} /></div>
        </label>
        <label className="auth-field"><span>البريد الإلكتروني</span>
          <div className="auth-input"><input type="email" value={email} onChange={e => setEmail(e.target.value)} dir="ltr" maxLength={160} /></div>
        </label>
        <label className="auth-field"><span>الهاتف</span>
          <div className="auth-input"><input type="tel" value={phone} onChange={e => setPhone(e.target.value)} dir="ltr" maxLength={40} /></div>
        </label>
        <label className="auth-field"><span>المواد (افصل بفاصلة)</span>
          <div className="auth-input"><input type="text" value={subjects} onChange={e => setSubjects(e.target.value)} /></div>
        </label>
      </div>
      <label className="auth-field"><span>ملاحظات إدارية (لا يراها المعلم)</span>
        <textarea className="eb-owner-textarea" value={notes} onChange={e => setNotes(e.target.value)} maxLength={1000} rows={3} />
      </label>
      {error && <div className="auth-error" role="alert"><IconWarning size={16} aria-hidden="true" />{error}</div>}
      <p className="eb-owner-hint">أُنشئ الحساب <bdi>{formatDate(teacher.createdAt) || "—"}</bdi> · آخر تعديل <bdi>{formatDate(teacher.updatedAt) || "—"}</bdi></p>
      <div className="eb-owner-actions">
        <button type="submit" className="auth-submit" disabled={busy}>{busy ? "جارٍ الحفظ…" : "حفظ البيانات"}</button>
      </div>
    </form>
  );
}

/** What the server gives the teacher NOW (the «before» of every comparison): its capabilities, or none when it cannot be trusted. */
const nowCapabilities = (effective: EffectiveAccess) => (effective.access.status === "ok" ? effective.access.capabilities : []);

function modeNote(effective: EffectiveAccess): string {
  if (effective.accountStatus === "suspended") return "الحساب موقوف: لا وصول للمعلم مهما كانت صلاحياته، حتى تعيد تفعيله.";
  return effective.enforced
    ? "التطبيق مفعّل: يسري التغيير من الطلب التالي للمعلم."
    : "لن يتغير شيء الآن عند المعلم: تُطبَّق الصلاحيات حين تفعّل «التطبيق» في قسم «الصلاحيات».";
}

type SectionId = "preset" | "details" | "content" | "appearance" | "review";

/** UX-O2 — the «يسري» cell of the summary: when a saved change reaches the teacher (the long form stays in `modeNote`). */
function whenText(effective: EffectiveAccess): string {
  if (effective.accountStatus === "suspended") return "الحساب موقوف";
  return effective.enforced ? "من الطلب التالي" : "حين تفعّل «التطبيق»";
}

function AccessEditor({ teacher, catalog, history, effective, labels, busy, onSave, others, loadSource, onSignedOut, onDirty, onRevert }: {
  teacher: ManagedTeacher; catalog: Catalog; history: History; effective: EffectiveAccess; labels: Record<string, string>; busy: boolean; onSave: (d: AccessDraft) => void;
  others: ManagedTeacher[]; loadSource: (accountId: string) => Promise<ApiResult<AccessHistoryEntry>>; onSignedOut: () => void;
  onDirty: (dirty: boolean) => void; onRevert: () => void;
}) {
  const head = history.currentRevisionId ? history.entries.find(e => e.revisionId === history.currentRevisionId) : undefined;
  const headBroken = Boolean(history.currentRevisionId) && (!head || !head.valid);
  const initialKey = head && head.valid ? presetKey(head.preset) : headBroken ? "" : presetKey(catalog.presets.find(p => p.id === startingPresetId(teacher)));
  const initialSet = useMemo(() => {
    if (head && head.valid) return new Set(head.capabilities);
    const p = catalog.presets.find(x => presetKey(x) === initialKey);
    return new Set(p ? p.capabilities : []);
  }, [head, catalog.presets, initialKey]);
  // P5-A2 — the course entitlement: «all» = every published course (nothing sent); «some» = only the checked ones.
  const initialCourses = head && head.valid && Array.isArray(head.courses) ? head.courses : null;
  const [courseMode, setCourseMode] = useState<"all" | "some">(initialCourses ? "some" : "all");
  const [chosenCourses, setChosenCourses] = useState<Set<string>>(() => new Set(initialCourses || []));
  // P7-A2 — the dashboard widgets, the same rule: «all» = every widget (nothing sent); «some» = only the checked ones. Untouched, the
  // current choice is sent back unchanged (a capability change never resets it).
  const initialWidgets = head && head.valid && Array.isArray(head.widgets) ? head.widgets : null;
  const [widgetMode, setWidgetMode] = useState<"all" | "some">(initialWidgets ? "some" : "all");
  const [chosenWidgets, setChosenWidgets] = useState<Set<string>>(() => new Set(initialWidgets || []));
  // P7-B2 — the games, the same rule: «all» = every game (nothing sent); «some» = only the checked ones; untouched = sent back unchanged.
  const initialGames = head && head.valid && Array.isArray(head.games) ? head.games : null;
  const [gameMode, setGameMode] = useState<"all" | "some">(initialGames ? "some" : "all");
  const [chosenGames, setChosenGames] = useState<Set<string>>(() => new Set(initialGames || []));
  // P8-A2 — the appearance restriction: per part, every value (nothing sent) or only the checked ones; untouched = sent back unchanged.
  const initialAppearance: AppearanceDraft = head && head.valid && head.appearance ? { ...head.appearance } : {};
  const [appearanceDraft, setAppearanceDraft] = useState<AppearanceDraft>(initialAppearance);
  const [key, setKey] = useState(initialKey);
  const [chosen, setChosen] = useState<Set<string>>(initialSet);
  const [reason, setReason] = useState("");
  const [copyFrom, setCopyFrom] = useState("");
  const [copyNote, setCopyNote] = useState<{ error: boolean; text: string } | null>(null);
  const [open, setOpen] = useState<Partial<Record<SectionId, boolean>>>({});   // UX-O2 — a section the owner opened or folded
  const [changedOnly, setChangedOnly] = useState(false);
  const picked = catalog.presets.find(p => presetKey(p) === key);
  const copyable = others.filter(t => t.access);

  // P4-B2 — «ابدأ من صلاحيات معلم آخر»: loads that teacher's CURRENT access (re-validated by the server) into this editor; the
  // owner can adjust it, and nothing is saved until «حفظ الصلاحيات» (validated again by the server like any assignment).
  async function copyFromTeacher(id: string) {
    setCopyFrom(id);
    setCopyNote(null);
    if (!id) return;
    const source = others.find(t => t.accountId === id);
    const r = await loadSource(id);
    if (!r.ok) { if (r.status === 401) { onSignedOut(); return; } setCopyNote({ error: true, text: r.error }); return; }
    const p = r.data.preset ? catalog.presets.find(x => x.id === r.data.preset!.id && x.version === r.data.preset!.version) : undefined;
    if (!p) { setCopyNote({ error: true, text: "حزمة ذلك المعلم غير معروفة هنا، فلا يمكن نسخها." }); return; }
    setKey(presetKey(p));
    setChosen(settleReserved(new Set(r.data.capabilities), p.capabilities, catalog.capabilities));   // P10-K
    setCourseMode(Array.isArray(r.data.courses) ? "some" : "all");
    setChosenCourses(new Set(Array.isArray(r.data.courses) ? r.data.courses : []));
    setWidgetMode(Array.isArray(r.data.widgets) ? "some" : "all");
    setChosenWidgets(new Set(Array.isArray(r.data.widgets) ? r.data.widgets : []));
    setGameMode(Array.isArray(r.data.games) ? "some" : "all");
    setChosenGames(new Set(Array.isArray(r.data.games) ? r.data.games : []));
    setAppearanceDraft(r.data.appearance ? { ...r.data.appearance } : {});
    if (source) setReason("نسخ من " + source.username);
    setOpen(o => ({ ...o, details: true, review: true }));   // UX-O2 — show what was loaded
    setCopyNote({ error: false, text: "حُمّلت صلاحيات " + (source ? source.displayName : "") + ". راجعها ثم احفظ." });
  }
  const modules = useMemo(() => {
    const out: { module: string; label: string; caps: AccessCapability[] }[] = [];
    for (const c of catalog.capabilities.filter(x => !x.ownerOnly)) {
      let m = out.find(x => x.module === c.module);
      if (!m) { m = { module: c.module, label: c.moduleLabel, caps: [] }; out.push(m); }
      m.caps.push(c);
    }
    return out;
  }, [catalog.capabilities]);
  const { grants, denies } = picked ? grantsAndDenies(picked.capabilities, chosen) : { grants: [], denies: [] };
  const coursesUnchanged = courseMode === (initialCourses ? "some" : "all") && (courseMode === "all" || (chosenCourses.size === (initialCourses || []).length && (initialCourses || []).every(c => chosenCourses.has(c))));
  const widgetsUnchanged = widgetMode === (initialWidgets ? "some" : "all") && (widgetMode === "all" || (chosenWidgets.size === (initialWidgets || []).length && (initialWidgets || []).every(w => chosenWidgets.has(w))));
  const gamesUnchanged = gameMode === (initialGames ? "some" : "all") && (gameMode === "all" || (chosenGames.size === (initialGames || []).length && (initialGames || []).every(g => chosenGames.has(g))));
  const appearanceOut = (d: AppearanceDraft) => { const out: AppearanceRestriction = {}; for (const [k, v] of Object.entries(d)) if (Array.isArray(v)) out[k] = [...v]; return out; };
  const appearanceUnchanged = JSON.stringify(appearanceOut(appearanceDraft)) === JSON.stringify(appearanceOut(initialAppearance));
  const unchanged = Boolean(head && head.valid && key === initialKey && chosen.size === initialSet.size && [...chosen].every(c => initialSet.has(c)) && coursesUnchanged && widgetsUnchanged && gamesUnchanged && appearanceUnchanged);
  const reachable = modules.filter(m => m.caps.some(c => !c.reserved && chosen.has(c.id)));   // P10-K: a reserved one grants nothing

  // UX-O2 — presentation only: what differs from what this page was opened on (the saved revision, or the starting preset), and the
  // summaries of the sections. Nothing here changes what «حفظ الصلاحيات» sends.
  const capsChanged = chosen.size !== initialSet.size || [...chosen].some(c => !initialSet.has(c));
  const contentChanged = !coursesUnchanged || !widgetsUnchanged || !gamesUnchanged;
  const dirty = key !== initialKey || capsChanged || contentChanged || !appearanceUnchanged;
  useEffect(() => { onDirty(dirty); }, [dirty, onDirty]);
  const changedModule = (m: { caps: AccessCapability[] }) => m.caps.some(c => chosen.has(c.id) !== initialSet.has(c.id));
  const changedModules = modules.filter(changedModule);
  const grantable = modules.flatMap(m => m.caps.filter(c => !c.reserved));
  const enabledCount = grantable.filter(c => chosen.has(c.id)).length;
  const { added, removed } = diffSets(nowCapabilities(effective), [...chosen]);
  const isOpen = (id: SectionId) => (id === "preset" && (headBroken || !picked)) || (open[id] ?? (id === "preset" ? true : id === "review" ? dirty : false));
  const toggle = (id: SectionId) => setOpen(o => ({ ...o, [id]: !isOpen(id) }));
  const shownModules = changedOnly ? changedModules : modules;
  const choice = (mode: "all" | "some", n: number) => (mode === "all" ? "كلها" : String(n));
  const contentSummary = [
    catalog.courses ? "المقررات: " + choice(courseMode, chosenCourses.size) : "",
    catalog.games ? "الألعاب: " + choice(gameMode, chosenGames.size) : "",
    catalog.widgets ? "البطاقات: " + choice(widgetMode, chosenWidgets.size) : ""
  ].filter(Boolean).join(" · ");
  const restrictedParts = Object.keys(appearanceOut(appearanceDraft)).length;
  const save = () => picked && onSave({ presetId: picked.id, presetVersion: picked.version, grants, denies, reason: reason.trim(), ...(courseMode === "some" ? { courses: [...chosenCourses].sort() } : {}), ...(widgetMode === "some" ? { widgets: [...chosenWidgets].sort() } : {}), ...(gameMode === "some" ? { games: [...chosenGames].sort() } : {}), ...(Object.keys(appearanceOut(appearanceDraft)).length ? { appearance: appearanceOut(appearanceDraft) } : {}) });

  return (
    <div className="eb-owner-access-editor">
      {headBroken && <div className="auth-error" role="alert"><IconWarning size={16} aria-hidden="true" />نسخة الصلاحيات الحالية غير صالحة، فالخادم يمنع هذا المعلم أثناء التطبيق. اختر حزمة واحفظ لإصلاحها.</div>}
      <KpiStrip className="eb-owner-access-kpis" label="ملخص الصلاحيات" items={[
        { label: "الحزمة", value: picked ? picked.label : "—" },
        { label: "صلاحيات مفعّلة", value: picked ? String(enabledCount) : "—", hint: picked ? "من " + grantable.length : undefined },
        { label: "مقارنة بالحزمة", value: picked ? <span className="eb-owner-access-delta"><span className="is-added">{grants.length} مضافة</span> · <span className="is-removed">{denies.length} محجوبة</span></span> : "—" },
        { label: "يسري", value: <span className="eb-owner-access-when">{whenText(effective)}</span> }
      ]} />

      <AccessSection title="الحزمة الأساسية" summary={picked ? picked.label : "لم تُختر حزمة"} changed={key !== initialKey} open={isOpen("preset")} onToggle={() => toggle("preset")}>
        {copyable.length > 0 && (
          <label className="auth-field"><span>ابدأ من صلاحيات معلم آخر</span>
            <div className="auth-input">
              <select value={copyFrom} onChange={e => void copyFromTeacher(e.target.value)}>
                <option value="">—</option>
                {copyable.map(t => <option key={t.accountId} value={t.accountId}>{t.displayName + " (" + t.username + ")"}</option>)}
              </select>
            </div>
          </label>
        )}
        {copyNote && (copyNote.error
          ? <div className="auth-error" role="alert"><IconWarning size={16} aria-hidden="true" />{copyNote.text}</div>
          : <p className="eb-owner-hint" role="status">{copyNote.text}</p>)}
        <fieldset className="eb-owner-access-options eb-owner-presets">
          <legend>الحزمة الأساسية</legend>
          {catalog.presets.filter(p => p.current !== false || presetKey(p) === initialKey).map(p => (   /* P5-B4: superseded versions only for the teacher already on one */
            <label key={presetKey(p)} className={"eb-owner-access-option" + (key === presetKey(p) ? " is-selected" : "")}>
              <input type="radio" name={"preset-" + teacher.accountId} value={presetKey(p)} checked={key === presetKey(p)} onChange={() => { setKey(presetKey(p)); setChosen(new Set(p.capabilities)); }} />
              <span><strong>{p.label}{p.current === false ? " (نسخة سابقة)" : ""}</strong><small>{p.current === false ? "حزمة هذا المعلم الحالية. توجد نسخة أحدث منها في القائمة. " : ""}{p.description}</small></span>
            </label>
          ))}
        </fieldset>
      </AccessSection>
      {picked ? (
        <>
          <AccessSection title="الصلاحيات التفصيلية" summary={modules.length + " قسمًا" + (changedModules.length ? " · " + changedModules.length + " معدّلة" : "")} changed={capsChanged} open={isOpen("details")} onToggle={() => toggle("details")}>
            <div className="eb-owner-toolbar">
              <div className="eb-owner-chips" role="group" aria-label="عرض الأقسام">
                <button type="button" className={"eb-owner-chip" + (!changedOnly ? " is-on" : "")} aria-pressed={!changedOnly} onClick={() => setChangedOnly(false)}>كل الأقسام</button>
                <button type="button" className={"eb-owner-chip" + (changedOnly ? " is-on" : "")} aria-pressed={changedOnly} onClick={() => setChangedOnly(true)}>المعدّلة فقط<span className="eb-owner-chip-count">{changedModules.length}</span></button>
              </div>
              <p className="eb-owner-hint">عدّل الصلاحيات واحدة واحدة. تشغيل صلاحية يشغّل ما تحتاجه، وإيقافها يوقف ما يعتمد عليها. تغيير الحزمة يلغي التعديلات.</p>
            </div>
            {changedOnly && changedModules.length === 0 && <p className="eb-owner-hint">لا قسم معدّل عمّا فُتحت عليه الصفحة.</p>}
            <div className="eb-owner-cap-groups">
              {modules.map(m => (
                <fieldset key={m.module} className={"eb-owner-cap-group" + (changedModule(m) ? " is-changed" : "")} hidden={!shownModules.includes(m)}>
                  <legend>{m.label} <small>({m.caps.filter(c => !c.reserved && chosen.has(c.id)).length}/{m.caps.filter(c => !c.reserved).length})</small></legend>
                  {m.caps.map(c => (
                    <Fragment key={c.id}>
                      <label className={"eb-owner-check" + (c.reserved ? " is-reserved" : "")}>
                        {/* Tadris+ P10-K — a reserved capability is not a choice: no route enforces it, so its box follows the preset */}
                        <input type="checkbox" checked={chosen.has(c.id)} disabled={c.reserved} aria-describedby={c.reserved ? "reserved-" + c.id : c.paid ? "paid-" + c.id : undefined} onChange={e => setChosen(s => (e.target.checked ? withCapability(s, c.id, catalog.capabilities) : withoutCapability(s, c.id, catalog.capabilities)))} />
                        <span>{c.label}</span>
                      </label>
                      {c.reserved && <small id={"reserved-" + c.id} className="eb-owner-reserved"><span className="eb-chip is-muted">محجوزة</span> لا تُطبَّق بعد. {c.reservedNote}</small>}
                      {/* PS1 — a paid service is named as one, with what is paid for (the box itself works as every other) */}
                      {c.paid && !c.reserved && <small id={"paid-" + c.id} className="eb-owner-reserved eb-owner-paid-note"><span className="eb-chip is-warn">خدمة مدفوعة</span> {c.paidNote}</small>}
                    </Fragment>
                  ))}
                </fieldset>
              ))}
            </div>
          </AccessSection>
          {(catalog.courses || catalog.games || catalog.widgets) && (
            <AccessSection title="المحتوى المخوَّل" summary={contentSummary} changed={contentChanged} open={isOpen("content")} onToggle={() => toggle("content")}>
              {catalog.courses && (
                <fieldset className="eb-owner-access-options eb-owner-courses-choice">
                  <legend>المقررات المخوَّلة</legend>
                  <label className="eb-owner-access-option">
                    <input type="radio" name={"courses-" + teacher.accountId} checked={courseMode === "all"} onChange={() => setCourseMode("all")} />
                    <span><strong>كل المقررات المنشورة</strong><small>ومعها كل مقرر يُنشر لاحقًا.</small></span>
                  </label>
                  <label className="eb-owner-access-option">
                    <input type="radio" name={"courses-" + teacher.accountId} checked={courseMode === "some"} onChange={() => setCourseMode("some")} />
                    <span><strong>مقررات محددة فقط</strong><small>لا يرى المعلم غيرها، ولا يقرؤها طلابه.</small></span>
                  </label>
                  {courseMode === "some" && catalog.courses.map(c => (
                    <label key={c.courseId} className="eb-owner-check">
                      <input type="checkbox" checked={chosenCourses.has(c.courseId)} onChange={e => setChosenCourses(set => { const n = new Set(set); if (e.target.checked) n.add(c.courseId); else n.delete(c.courseId); return n; })} />
                      <span><bdi>{c.title}</bdi>{c.status === "archived" ? " (مؤرشف: مغلق للجميع حاليًا)" : ""}</span>
                    </label>
                  ))}
                  {courseMode === "some" && chosenCourses.size === 0 && <p className="eb-owner-hint">لم تختر أي مقرر: لن يتمكن المعلم وطلابه من أي مقرر أثناء التطبيق.</p>}
                </fieldset>
              )}
              {catalog.games && <GameChoice teacherId={teacher.accountId} games={catalog.games} chosenCapabilities={chosen} mode={gameMode} onMode={setGameMode} chosen={chosenGames} onChosen={setChosenGames} />}
              {catalog.widgets && <WidgetChoice teacherId={teacher.accountId} widgets={catalog.widgets} chosenCapabilities={chosen} mode={widgetMode} onMode={setWidgetMode} chosen={chosenWidgets} onChosen={setChosenWidgets} />}
            </AccessSection>
          )}
          {catalog.appearance && (
            <AccessSection title="المظهر" summary={restrictedParts ? "مقيّد في " + restrictedParts : "كل الخيارات"} changed={!appearanceUnchanged} open={isOpen("appearance")} onToggle={() => toggle("appearance")}>
              <AppearanceChoice teacherId={teacher.accountId} parts={catalog.appearance} draft={appearanceDraft} onDraft={setAppearanceDraft} />
            </AccessSection>
          )}
          <AccessSection title="مراجعة التغيير" summary={"سيكسب " + added.length + " · سيفقد " + removed.length} open={isOpen("review")} onToggle={() => toggle("review")}>
            <DiffView label={"تغيّر صلاحيات " + teacher.displayName} before={nowCapabilities(effective)} after={[...chosen]} labelOf={id => labels[id] || id}
              addedTitle="سيكسبها المعلم" removedTitle="سيفقدها المعلم" emptyText="لا فرق عمّا يملكه المعلم الآن." />
            <div className="eb-owner-preview" role="region" aria-label="ما سيتمكن منه المعلم">
              <strong>ما سيتمكن منه المعلم:</strong>
              {reachable.length === 0 ? <p className="eb-owner-hint">لا شيء: لن تظهر له أي أداة أثناء التطبيق.</p> : (
                <ul>{reachable.map(m => <li key={m.module}>{m.label}: {m.caps.filter(c => !c.reserved && chosen.has(c.id)).length} من {m.caps.filter(c => !c.reserved).length}</li>)}</ul>
              )}
            </div>
          </AccessSection>
        </>
      ) : <p className="eb-owner-hint">اختر حزمة أساسية أولًا.</p>}
      <p className="eb-owner-hint">{modeNote(effective)}</p>
      <div className={"eb-owner-savebar" + (dirty ? " is-dirty" : "") + (unchanged ? "" : " can-save")} role="region" aria-label="حفظ الصلاحيات">
        <p className="eb-owner-savebar-state" aria-live="polite">
          {dirty ? <><strong>{SAVE_STATE_LABELS.dirty}</strong>{picked && <span> · سيكسب <bdi>{added.length}</bdi> وسيفقد <bdi>{removed.length}</bdi></span>}</>
            : unchanged ? "لا تغييرات غير محفوظة" : "لم تُحفظ صلاحيات لهذا المعلم بعد"}
        </p>
        {picked && (
          <label className="auth-field eb-owner-savebar-reason"><span>سبب التغيير (اختياري، يظهر في السجل)</span>
            <div className="auth-input"><input type="text" value={reason} onChange={e => setReason(e.target.value)} maxLength={300} placeholder="سبب التغيير (اختياري)" /></div>
          </label>
        )}
        <div className="eb-owner-actions">
          {dirty && <button type="button" className="eb-owner-secondary" disabled={busy} onClick={onRevert}>تراجع عن التغييرات</button>}
          <button type="button" className="auth-submit" disabled={busy || !picked || unchanged}
            onClick={save}>حفظ الصلاحيات</button>
        </div>
      </div>
    </div>
  );
}

function AccessHistory({ history, effective, presets, labels, busy, onRestore }: {
  history: History; effective: EffectiveAccess; presets: AccessPreset[]; labels: Record<string, string>; busy: boolean; onRestore: (e: AccessHistoryEntry, reason: string) => void;
}) {
  const [restoring, setRestoring] = useState<AccessHistoryEntry | null>(null);
  const [reason, setReason] = useState("");
  const presetName = (p: AccessHistoryEntry["preset"]) => (p ? presets.find(x => x.id === p.id && x.version === p.version)?.label || p.id : "—");
  const columns: DataColumn<AccessHistoryEntry>[] = [
    { id: "date", header: "التاريخ", cell: e => <bdi>{formatDate(e.createdAt) || "—"}</bdi> },
    { id: "preset", header: "الحزمة", cell: e => <>{presetName(e.preset)}{(e.grants.length || e.denies.length) ? <small> (+{e.grants.length} / −{e.denies.length})</small> : null}{Array.isArray(e.courses) ? <small> · {e.courses.length} مقرر فقط</small> : null}{Array.isArray(e.widgets) ? <small> · {e.widgets.length} بطاقة فقط</small> : null}{Array.isArray(e.games) ? <small> · {e.games.length} لعبة فقط</small> : null}{e.appearance && Object.keys(e.appearance).length ? <small> · مظهر مقيّد</small> : null}</> },
    { id: "reason", header: "السبب", cell: e => e.reason || "—" },
    { id: "by", header: "بواسطة", cell: e => actorLabel(e.createdBy) },
    { id: "state", header: "الحالة", cell: e => (!e.valid ? <span className="eb-owner-status eb-owner-status--suspended">غير صالحة</span> : e.revisionId === history.currentRevisionId ? <span className="eb-owner-status eb-owner-status--active">الحالية</span> : "—") },
    { id: "act", header: "إجراء", cell: e => (e.valid && e.revisionId !== history.currentRevisionId
      ? <button type="button" className="eb-owner-secondary" disabled={busy} aria-label={"استعادة نسخة " + (formatDate(e.createdAt) || e.revisionId)} onClick={() => { setRestoring(e); setReason(""); }}>استعادة</button>
      : null) }
  ];
  return (
    <div className="eb-owner-history">
      <DataTable caption="سجل نسخ الصلاحيات (الأحدث أولًا)" columns={columns} rows={history.entries} rowKey={e => e.revisionId}
        emptyText="لا توجد نسخ صلاحيات بعد. أول حفظ في «الصلاحيات» ينشئ النسخة الأولى." />
      {history.truncated && <p className="eb-owner-hint">يُعرض أحدث {history.entries.length} نسخة فقط.</p>}
      {restoring && (
        <div className="eb-owner-confirm eb-owner-access" role="group" aria-label="تأكيد الاستعادة">
          <p>ستُنشأ نسخة جديدة بمحتوى نسخة <bdi>{formatDate(restoring.createdAt)}</bdi>. السجل لا يُحذف منه شيء.</p>
          <DiffView label="تغيّر الصلاحيات عند الاستعادة" before={nowCapabilities(effective)} after={restoring.capabilities} labelOf={id => labels[id] || id}
            addedTitle="سيكسبها المعلم" removedTitle="سيفقدها المعلم" emptyText="لا فرق عمّا يملكه المعلم الآن." />
          <label className="auth-field"><span>سبب الاستعادة (اختياري)</span>
            <div className="auth-input"><input type="text" value={reason} onChange={e => setReason(e.target.value)} maxLength={200} /></div>
          </label>
          <p className="eb-owner-hint">{modeNote(effective)}</p>
          <div className="eb-owner-actions">
            <button type="button" className="eb-owner-secondary eb-owner-danger" disabled={busy} onClick={() => { onRestore(restoring, reason.trim()); setRestoring(null); }}>تأكيد الاستعادة</button>
            <button type="button" className="eb-owner-secondary" onClick={() => setRestoring(null)}>إلغاء</button>
          </div>
        </div>
      )}
    </div>
  );
}

function SecurityPanel({ teacher, busy, onAct, onTrial }: { teacher: ManagedTeacher; busy: boolean; onAct: (a: TeacherAction, reason?: string) => void; onTrial: (a: "extend-trial" | "end-trial", days?: number) => void }) {
  const [confirming, setConfirming] = useState<TeacherAction | null>(null);
  const [reason, setReason] = useState("");
  return (
    <div className="eb-owner-security">
      <dl className="eb-owner-facts">
        <div><dt>الحالة</dt><dd>{STATUS_LABEL[teacher.status]}</dd></div>
        <div><dt>كلمة المرور</dt><dd>{teacher.hasPassword ? "وضعها المعلم" : "لم توضع بعد"}</dd></div>
        <div><dt>آخر دخول</dt><dd><bdi>{formatDate(teacher.lastLoginAt) || "لم يدخل بعد"}</bdi></dd></div>
        {teacher.invitation && <div><dt>رابط {teacher.invitation.purpose === "reset" ? "إعادة التعيين" : "الدعوة"}</dt><dd>صالح حتى <bdi>{formatDate(teacher.invitation.expiresAt)}</bdi></dd></div>}
        {teacher.status === "suspended" && <div><dt>أوقف في</dt><dd><bdi>{formatDate(teacher.suspendedAt || "") || "—"}</bdi></dd></div>}
        {teacher.status === "suspended" && <div><dt>سبب الإيقاف</dt><dd>{teacher.suspendedReason || "لم يُذكر"}</dd></div>}
        <div><dt>نوع الحساب</dt><dd>{teacher.trial ? (teacher.trial.ended ? "تجريبي (انتهت التجربة)" : "تجريبي") : "دائم"}</dd></div>
      </dl>
      {teacher.trial && <TrialControls teacher={teacher} busy={busy} onExtend={days => onTrial("extend-trial", days)} onMakePermanent={() => onTrial("end-trial")} />}
      {confirming ? (
        <div className="eb-owner-confirm" role="group" aria-label={"تأكيد " + ACTION_LABEL[confirming]}>
          <p>{CONFIRM_TEXT[confirming]}</p>
          {confirming === "suspend" && (
            <label className="auth-field"><span>سبب الإيقاف (اختياري، لك وحدك، لا يراه المعلم)</span>
              <textarea className="eb-owner-textarea" value={reason} onChange={e => setReason(e.target.value)} maxLength={200} rows={2} />
            </label>
          )}
          <div className="eb-owner-actions">
            <button type="button" className="eb-owner-secondary eb-owner-danger" disabled={busy} onClick={() => { onAct(confirming, confirming === "suspend" ? reason.trim() : undefined); setConfirming(null); setReason(""); }}>تأكيد: {ACTION_LABEL[confirming]}</button>
            <button type="button" className="eb-owner-secondary" onClick={() => setConfirming(null)}>إلغاء</button>
          </div>
        </div>
      ) : (
        <div className="eb-owner-actions">
          {actionsFor(teacher).map(action => (
            <button key={action} type="button" className={"eb-owner-secondary" + (action === "suspend" ? " eb-owner-danger" : "")} disabled={busy}
              onClick={() => (CONFIRM_TEXT[action] ? setConfirming(action) : onAct(action))}>{ACTION_LABEL[action]}</button>
          ))}
        </div>
      )}
    </div>
  );
}
