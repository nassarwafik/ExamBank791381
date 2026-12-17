import { useState } from "react";
import { attemptPolicyLabel } from "./attemptPolicy";
import ActionMenu from "../ui/ActionMenu";
import StatusBadge from "../ui/StatusBadge";
import EmptyState from "../ui/EmptyState";
import Dialog from "../ui/Dialog";
import { IconUpload, IconEyeOff, IconEdit, IconArchive, IconRestore, IconTrash, IconHistory, IconBell, IconAssignments, IconWarning, IconCheck } from "../icons";
import ProgressBar from "../ui/ProgressBar";
import { STATUS_LABEL, type AssignmentProgress, type Item } from "./types";
import { lifecycleOf, questionsLabel, marksLabel, attemptsLabel, minutesLabel, shortDate, groupAssignments, CLOSED_PREVIEW, canRemind, assignmentsLabel } from "./assignmentsHome";
import { SAVE_LABELS } from "../teacher/saveLabels";
import { ASSIGNMENT_TYPE_OPTIONS, assignmentTypeLabel, normalizeAssignmentType, type AssignmentType } from "./assignmentType";
import { useCan } from "../shell/teacherAccessContext";
import { ASSIGNMENT_ACTION_CAPS, ASSIGNMENT_CREATE_CAPS } from "./assignmentCaps";
import type { ListView } from "../ui/devicePrefs";
import "../ui/list-views.css";
import "./assignments-cards.css";   // AS1 — the toned assignment cards and summary (owner request 2026-12-17)

// ISO → <input type="datetime-local"> value (local wall-clock). Empty/invalid → "" (no crash).
const toLocalInput = (iso: string) => { if (!iso) return ""; const d = new Date(iso); if (Number.isNaN(d.getTime())) return ""; return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

export type AssignmentListProps = {
  items: Item[];                       // rows for the current view (already class-filtered / searched / archived-switched by AssignmentsPanel)
  showArchived: boolean;
  hasAnyInScope: boolean;              // false → "no assignments" empty state, true with no rows → "no matches"
  selectedId: string;
  busy: boolean;
  loading: boolean;
  onOpen: (item: Item, trigger: HTMLElement | null) => void;
  onPublish: (item: Item) => void;
  onUnpublish: (item: Item) => void;
  onEditAttempts: (item: Item) => void;
  onEditTiming: (item: Item) => void;
  /** Phase 21G.0 — edit the title and instructions (absent → not offered). */
  onEditDetails?: (item: Item) => void;
  onArchive: (item: Item) => void;
  onRestore: (item: Item) => void;
  onPurge: (item: Item) => void;
  onCreate: () => void;
  fmt: (value: string) => string;
  /** Phase 21G.2 — the server progress per assignment (null = unavailable) and the clock the time chips are judged at. */
  progress?: ReadonlyMap<string, AssignmentProgress> | null;
  now?: number;
  /** Phase 21G.3 — hidden (still mounted) while an assignment page is open. */
  hidden?: boolean;
  /** Tadris+ P8-B2b — «بطاقات» (default, the look before) or «قائمة مضغوطة» (the teacher's choice on this device). */
  view?: ListView;
  /** Assignments home P2 — group the rows by what the teacher has to do (the «الكل» view of current assignments). */
  grouped?: boolean;
  /** Assignments home P2 — open the assignment with its gradebook filtered to «بانتظار التصحيح» (absent → not offered). */
  onReview?: (item: Item, trigger: HTMLElement | null) => void;
  /** Assignments home P3 — the multi-selection and its bulk actions (current view only; absent → no checkboxes). */
  selection?: { picked: ReadonlySet<string>; onToggle: (id: string) => void; onAll: (ids: string[], on: boolean) => void; onClear: () => void; onRemind: (list: Item[]) => void; onArchive: (list: Item[]) => void };
};

/** The actions one assignment offers (status, edits, archive / restore / purge). */
export type AssignmentActions = Pick<AssignmentListProps, "busy" | "onPublish" | "onUnpublish" | "onEditAttempts" | "onEditTiming" | "onEditDetails" | "onArchive" | "onRestore" | "onPurge">;

/**
 * The assignment's action menu — the SAME menu on its list row and (Phase 21G.3) in its full-width page header, so an open
 * page offers every action the hidden row did. Each button calls the workspace's own handler; nothing is decided here.
 */
export function AssignmentActionMenu({ item, actions: p, onRemind }: { item: Item; actions: AssignmentActions; /** P3 — «تذكير من لم يسلّم» (absent → not offered). */ onRemind?: () => void }) {
  const can = useCan();
  const archived = item.status === "archived";
  // Tadris+ P8-B1 — only the actions the teacher's access allows (presentation only: the server refuses the others anyway); a
  // menu with nothing in it is not shown.
  const schedule = can(ASSIGNMENT_ACTION_CAPS.schedule), details = !!p.onEditDetails && can(ASSIGNMENT_ACTION_CAPS.details), purge = can(ASSIGNMENT_ACTION_CAPS.purge);
  if (archived ? !schedule && !purge : !schedule && !details) return null;
  return (
    <ActionMenu label={"إجراءات الواجب " + item.title}>
      {archived ? <>
        {schedule && <button type="button" className="eb-menu-item" onClick={() => p.onRestore(item)} disabled={p.busy}><IconRestore size={16} />استعادة</button>}
        {schedule && purge && <hr className="eb-menu-sep" />}
        {purge && <button type="button" className="eb-menu-item is-danger assignment-delete-button" onClick={() => p.onPurge(item)} disabled={p.busy}><IconTrash size={16} />حذف نهائي</button>}
      </> : <>
        {schedule && (item.status !== "published"
          ? <button type="button" className="eb-menu-item" onClick={() => p.onPublish(item)} disabled={p.busy}><IconUpload size={16} />نشر</button>
          : <button type="button" className="eb-menu-item" onClick={() => p.onUnpublish(item)} disabled={p.busy}><IconEyeOff size={16} />إيقاف النشر</button>)}
        {schedule && onRemind && <button type="button" className="eb-menu-item" onClick={onRemind} disabled={p.busy}><IconBell size={16} />تذكير من لم يسلّم</button>}
        {details && <button type="button" className="eb-menu-item" onClick={() => p.onEditDetails?.(item)} disabled={p.busy}><IconEdit size={16} />تعديل العنوان والتعليمات</button>}
        {schedule && <>
          <button type="button" className="eb-menu-item" onClick={() => p.onEditAttempts(item)} disabled={p.busy}><IconEdit size={16} />تعديل عدد المحاولات</button>
          <button type="button" className="eb-menu-item assignment-timing-button" onClick={() => p.onEditTiming(item)} disabled={p.busy}><IconHistory size={16} />تعديل الوقت والموعد</button>
          <hr className="eb-menu-sep" />
          <button type="button" className="eb-menu-item" onClick={() => p.onArchive(item)} disabled={p.busy}><IconArchive size={16} />أرشفة</button>
        </>}
      </>}
    </ActionMenu>
  );
}

/** AS1 — the card's decorative cover: the assignment's state at a glance (its badge and chips still say it in words). */
const COVER_ICON: Record<string, (size: number) => React.ReactNode> = {
  open: n => <IconAssignments size={n} />, published: n => <IconAssignments size={n} />, closingSoon: n => <IconWarning size={n} />,
  scheduled: n => <IconHistory size={n} />, draft: n => <IconEdit size={n} />, closed: n => <IconCheck size={n} />, archived: n => <IconArchive size={n} />,
};

export default function AssignmentList(p: AssignmentListProps) {
  const can = useCan();
  const [showAllClosed, setShowAllClosed] = useState(false);
  const grade = can("assignments.grading.grade");   // presentation only: the gradebook's own capability for «تصحيح الآن»
  // Assignments home P3 — selection and reminders need the schedule capability (the server's own for both requests).
  const schedule = can(ASSIGNMENT_ACTION_CAPS.schedule);
  const sel = !p.showArchived && schedule ? p.selection : undefined;
  const remindable = (item: Item) => p.now !== undefined && canRemind(item, p.progress, p.now);
  function renderRow(item: Item) {
    const selected = item.assignmentId === p.selectedId;
    const archived = item.status === "archived";
    // Assignments home P1 — ONE lifecycle badge (مسودة / مجدول / مفتوح / يُغلق قريبًا / مغلق / تسليم متأخر / مؤرشف), counted
    // Arabic wording and a date without seconds. Without the home clock the row keeps the stored status and the full date.
    const life = p.now !== undefined ? lifecycleOf(item, p.now) : null;
    const date = (v: string) => (p.now !== undefined ? shortDate(v, p.now) : p.fmt(v));
    const prog = p.progress?.get(item.assignmentId) || null;
    // Assignments home P2 — «صحّح (N)»: the server's pending count of a published assignment, for a teacher who may grade.
    const pending = !archived && item.status === "published" && prog ? prog.pendingReview : 0;
    const state = life ? life.status : item.status;   // AS1 — the card's tone (data-state) and cover
    return (
      <li key={item.assignmentId} className={"assignment-row eb-assign-row" + (selected ? " selected" : "") + (archived ? " archived" : "") + (sel ? " has-pick" : "") + (sel?.picked.has(item.assignmentId) ? " is-picked" : "")} data-state={state}>
        {sel && <input type="checkbox" className="eb-assign-pick" aria-label={"تحديد «" + item.title + "»"} checked={sel.picked.has(item.assignmentId)} onChange={() => sel.onToggle(item.assignmentId)} disabled={p.busy} />}
        <span className="eb-assign-cover" aria-hidden="true">{(COVER_ICON[state] || COVER_ICON.published)(20)}</span>
        <div className="eb-assign-row-main">
          {/* AS1 — the title opens the assignment, as «فتح» does (the same handler; «فتح» stays the row's named action) */}
          <div className="eb-assign-row-title"><button type="button" className="eb-assign-title-open" onClick={e => p.onOpen(item, e.currentTarget)} disabled={p.busy}><strong>{item.title}</strong></button>{assignmentTypeLabel(item.assignmentType) && <span className={"eb-assign-type is-" + normalizeAssignmentType(item.assignmentType)}>{assignmentTypeLabel(item.assignmentType)}</span>}<StatusBadge tone={life ? life.tone : item.status === "published" ? "success" : item.status === "archived" ? "neutral" : "warn"} className={"assignment-status " + item.status}>{life ? life.badge : STATUS_LABEL[item.status]}</StatusBadge></div>
          <span className="eb-assign-row-meta">{item.className}{item.className ? " · " : ""}{questionsLabel(item.questionCount)} · {marksLabel(item.totalMarks)} · {attemptsLabel(item.maxAttempts || 1)} · {item.durationMinutes ? minutesLabel(item.durationMinutes) : "بدون مؤقت"}{item.attemptPolicy && item.attemptPolicy !== "continuous" ? " · " + attemptPolicyLabel(item.attemptPolicy) : ""}</span>
          <small className="eb-assign-row-due">التسليم: {date(item.dueAt)}{archived && item.archivedAt ? " · أُرشف: " + date(item.archivedAt) : ""}</small>
          {life && <RowProgress life={life} progress={prog} />}
        </div>
        <div className="eb-assign-row-actions">
          {pending > 0 && grade && p.onReview && <button type="button" className="eb-button is-small is-primary eb-assign-review" onClick={e => p.onReview?.(item, e.currentTarget)} disabled={p.busy}>صحّح ({pending})</button>}
          <button type="button" className="eb-button is-small" aria-pressed={selected} onClick={e => p.onOpen(item, e.currentTarget)} disabled={p.busy}>فتح</button>
          <AssignmentActionMenu item={item} actions={p} onRemind={p.selection && remindable(item) ? () => p.selection?.onRemind([item]) : undefined} />
        </div>
      </li>
    );
  }
  let empty: React.ReactNode = null;
  if (!p.loading && p.items.length === 0) {
    if (p.showArchived) empty = <EmptyState compact title="لا توجد واجبات مؤرشفة." description="الواجبات المؤرشفة تحتفظ بكل التسليمات والنتائج ويمكن استعادتها في أي وقت." />;
    else if (!p.hasAnyInScope) empty = <EmptyState title="لا توجد واجبات بعد." description="أنشئ أول واجب من امتحان محفوظ أو من المكتبة الرسمية." action={can(ASSIGNMENT_CREATE_CAPS) ? <button type="button" className="eb-button is-primary is-small" onClick={p.onCreate}>إنشاء واجب</button> : undefined} />;
    else empty = <EmptyState compact title="لا توجد واجبات مطابقة." description="جرّب كلمة بحث أخرى أو غيّر مرشح الصف." />;
  }
  return (
    <section className="eb-assign-list" aria-labelledby="eb-assign-list-title" hidden={p.hidden}>
      <h2 id="eb-assign-list-title" className="eb-visually-hidden">{p.showArchived ? "الواجبات المؤرشفة" : "الواجبات الحالية"}</h2>
      {p.loading && p.items.length === 0 && <div className="platform-loading" role="status">جارٍ تحميل الواجبات...</div>}
      {sel && p.items.length > 0 && <SelectionBar items={p.items} sel={sel} busy={p.busy} remindable={remindable} />}
      {p.grouped && p.now !== undefined
        ? <ul className={"assignment-list eb-assign-rows is-grouped" + (p.view === "compact" ? " is-compact" : "")}>
            {groupAssignments(p.items, p.progress, p.now).map(g => {
              // The closed group is the long tail: its first rows, then «عرض كل المغلقة» (always all when the open row is further down).
              const selectedAt = g.items.findIndex(x => x.assignmentId === p.selectedId);
              const all = g.key !== "closed" || showAllClosed || g.items.length <= CLOSED_PREVIEW || selectedAt >= CLOSED_PREVIEW;
              const shown = all ? g.items : g.items.slice(0, CLOSED_PREVIEW);
              return (
                <li key={g.key} className={"eb-assign-group is-" + g.key}>
                  <h3 id={"eb-assign-group-" + g.key} className="eb-assign-group-head" tabIndex={-1}>{g.label} <span className="eb-assign-group-n">{g.items.length}</span></h3>
                  <ul className="eb-assign-group-rows">{shown.map(renderRow)}</ul>
                  {!all && <button type="button" className="eb-button is-small eb-assign-group-more" onClick={() => setShowAllClosed(true)}>عرض كل المغلقة ({g.items.length})</button>}
                </li>
              );
            })}
          </ul>
        : <ul className={"assignment-list eb-assign-rows" + (p.view === "compact" ? " is-compact" : "")}>{p.items.map(renderRow)}</ul>}
      {empty}
    </section>
  );
}

/**
 * Assignments home P3 — the selection bar over the list: «تحديد الكل (N)» (every assignment of the current list, also the closed
 * ones a grouped view shortens), then — once something is selected — the count and the bulk actions. «تذكير» counts only the
 * selected assignments still accepting submissions; «أرشفة» takes them all (the server keeps one with an active attempt).
 */
function SelectionBar({ items, sel, busy, remindable }: { items: Item[]; sel: NonNullable<AssignmentListProps["selection"]>; busy: boolean; remindable: (item: Item) => boolean }) {
  const chosen = items.filter(x => sel.picked.has(x.assignmentId)), toRemind = chosen.filter(remindable);
  const all = chosen.length === items.length, some = chosen.length > 0 && !all;
  return (
    <div className={"eb-assign-selection" + (chosen.length ? " is-active" : "")} role="group" aria-label="تحديد الواجبات">
      <label className="eb-assign-select-all">
        <input type="checkbox" checked={all} ref={el => { if (el) el.indeterminate = some; }} onChange={() => sel.onAll(items.map(x => x.assignmentId), !all)} disabled={busy} />
        تحديد الكل ({items.length})
      </label>
      {chosen.length > 0 && <>
        <strong className="eb-assign-selection-n" role="status">محدد: {assignmentsLabel(chosen.length)}</strong>
        <button type="button" className="eb-button is-small" onClick={() => sel.onRemind(toRemind)} disabled={busy || toRemind.length === 0}><IconBell size={16} />تذكير من لم يسلّم ({toRemind.length})</button>
        <button type="button" className="eb-button is-small" onClick={() => sel.onArchive(chosen)} disabled={busy}><IconArchive size={16} />أرشفة ({chosen.length})</button>
        <button type="button" className="eb-button is-small is-quiet" onClick={sel.onClear} disabled={busy}>إلغاء التحديد</button>
      </>}
    </div>
  );
}

/**
 * Phase 21G.2 — a row's time detail and progress: the time chip (published only; a draft / archived row's badge already says it),
 * «بانتظار التصحيح» / «يحاولون الآن» counts when there are any, and the submission bar (submitted of the class's students). Every
 * figure is the server's (GET /api/assignment-progress, the gradebook's own rules); when progress is unavailable nothing is guessed
 * and nothing is repeated on the row (assignments home P1: the page says it ONCE, with a retry).
 */
function RowProgress({ life, progress: g }: { life: ReturnType<typeof lifecycleOf>; progress: AssignmentProgress | null }) {
  if (!life.detail) return null;
  return (
    <div className="eb-assign-row-progress">
      <div className="eb-assign-row-chips">
        <span className={"eb-time-chip tone-" + life.detailTone} data-time={life.status}>{life.detail}</span>
        {g && g.pendingReview > 0 && <span className="eb-count-chip tone-attention">بانتظار التصحيح: {g.pendingReview}</span>}
        {g && g.active > 0 && <span className="eb-count-chip tone-info">يحاولون الآن: {g.active}</span>}
      </div>
      {g && (g.expected > 0
        ? <ProgressBar value={g.submitted / g.expected * 100} label={"سلّم " + g.submitted + " من " + g.expected} size="sm" tone={g.submitted === g.expected ? "success" : "primary"} />
        : <small className="eb-muted">لا يوجد طلاب في هذا الصف بعد.</small>)}
    </div>
  );
}

/** Explicit max-attempts editor: cancel → no request, save → exactly one setMaxAttempts request (owned by AssignmentsPanel). */
export function MaxAttemptsDialog({ item, busy, onSave, onClose }: { item: Item | null; busy: boolean; onSave: (item: Item, maxAttempts: number) => void; onClose: () => void }) {
  return (
    <Dialog open={item !== null} title="تعديل عدد المحاولات" onClose={onClose} size="sm" hideClose>
      {item && <MaxAttemptsForm key={item.assignmentId} item={item} busy={busy} onSave={onSave} onClose={onClose} />}
    </Dialog>
  );
}
function MaxAttemptsForm({ item, busy, onSave, onClose }: { item: Item; busy: boolean; onSave: (item: Item, maxAttempts: number) => void; onClose: () => void }) {
  const [value, setValue] = useState(item.maxAttempts || 1);   // keyed by assignment → fresh per item
  return (
    <>
      <p className="eb-dialog-lead">الواجب: <strong>{item.title}</strong></p>
      <div className="eb-form-grid">
        <label>عدد المحاولات المسموح بها<select value={value} onChange={e => setValue(Number(e.target.value))}>{[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n} {n === 1 ? "محاولة" : "محاولات"}</option>)}</select></label>
      </div>
      <div className="eb-dialog-foot eb-dialog-foot-inline"><button type="button" className="eb-button" onClick={onClose}>إلغاء</button><button type="button" className="eb-button is-primary" onClick={() => onSave(item, value)} disabled={busy || value === (item.maxAttempts || 1)}>{SAVE_LABELS.saveChanges}</button></div>
    </>
  );
}

/**
 * Phase 5A — class-wide time & deadline editor. A focused dialog (not the full assignment editor): it moves
 * the submission deadline (primarily an EXTENSION of an expired assignment) and optionally the default attempt
 * duration. It changes TIME AVAILABILITY only — it never resets attempts or grants an exhausted student a new
 * attempt; that is decided entirely by the server-authoritative attempt lifecycle. cancel → no request; save →
 * exactly one updateTiming request (owned by AssignmentsPanel). Keyed by assignment → fresh fields per item.
 */
export function AssignmentTimingDialog({ item, busy, onSave, onClose, fmt }: { item: Item | null; busy: boolean; onSave: (item: Item, dueAtIso: string, durationMinutes: number) => void; onClose: () => void; fmt: (value: string) => string }) {
  return (
    <Dialog open={item !== null} title="تعديل الوقت والموعد" onClose={onClose} size="sm" className="assignment-timing-dialog" hideClose>
      {item && <AssignmentTimingForm key={item.assignmentId} item={item} busy={busy} onSave={onSave} onClose={onClose} fmt={fmt} />}
    </Dialog>
  );
}
function AssignmentTimingForm({ item, busy, onSave, onClose, fmt }: { item: Item; busy: boolean; onSave: (item: Item, dueAtIso: string, durationMinutes: number) => void; onClose: () => void; fmt: (value: string) => string }) {
  const [dueLocal, setDueLocal] = useState(toLocalInput(item.dueAt));   // keyed by assignment → fresh per item
  const [duration, setDuration] = useState<number>(item.durationMinutes || 0);
  const dueMs = dueLocal ? new Date(dueLocal).getTime() : 0;
  const validDate = !!dueMs && Number.isFinite(dueMs);
  const inFuture = validDate && dueMs > Date.now();
  const dueIso = validDate ? new Date(dueLocal).toISOString() : "";
  return (
    <>
      <p className="eb-dialog-lead">الواجب: <strong>{item.title}</strong></p>
      <dl className="eb-dl">
        <div><dt>موعد التسليم الحالي</dt><dd>{fmt(item.dueAt)}</dd></div>
        <div><dt>مدة المحاولة الحالية</dt><dd>{item.durationMinutes ? item.durationMinutes + " دقيقة" : "بدون مؤقت"}</dd></div>
      </dl>
      <div className="eb-form-grid">
        <label>موعد التسليم الجديد<input type="datetime-local" className="assignment-timing-due" value={dueLocal} onChange={e => setDueLocal(e.target.value)} /></label>
        <label>مدة المحاولة الجديدة (دقائق · 0 = بدون مؤقت)<input type="number" min={0} max={1440} step={1} className="assignment-timing-duration" value={duration} onChange={e => setDuration(Math.max(0, Math.min(1440, Math.floor(Number(e.target.value) || 0))))} /></label>
      </div>
      {dueLocal && !inFuture && <p className="platform-warning assignment-timing-future-warning" role="status">يجب أن يكون موعد التسليم الجديد في المستقبل.</p>}
      <p className="eb-muted assignment-timing-eligibility-hint">تمديد الموعد يعيد إتاحة الواجب فقط للطلاب الذين ما زالت لديهم محاولات متبقية.</p>
      <p className="eb-muted assignment-timing-exhausted-hint">الطلاب الذين استنفدوا جميع المحاولات لن يحصلوا على محاولة إضافية.</p>
      <p className="eb-muted assignment-timing-active-hint">تغيير مدة المحاولة يسري على المحاولات الجديدة فقط، ولا يعيد ضبط محاولة مؤقتة بدأت بالفعل.</p>
      <div className="eb-dialog-foot eb-dialog-foot-inline">
        <button type="button" className="eb-button" onClick={onClose}>إلغاء</button>
        <button type="button" className="eb-button is-primary assignment-timing-save" onClick={() => onSave(item, dueIso, duration)} disabled={busy || !inFuture}>{SAVE_LABELS.saveChanges}</button>
      </div>
    </>
  );
}

/**
 * Phase 21G.0 — edit the title and instructions. Allowed at any time (also after students started): they are presentation only;
 * the questions, marks, timing and attempts are not touched. cancel → no request; save → exactly one updateDetails request
 * (owned by AssignmentsPanel). Keyed by assignment → fresh fields per item.
 */
export const MAX_ASSIGNMENT_TITLE = 200;
export const MAX_ASSIGNMENT_INSTRUCTIONS = 5000;
export function AssignmentDetailsDialog({ item, busy, onSave, onClose }: { item: Item | null; busy: boolean; onSave: (item: Item, title: string, instructions: string, assignmentType: AssignmentType | "") => void; onClose: () => void }) {
  return (
    <Dialog open={item !== null} title="تعديل العنوان والتعليمات" onClose={onClose} size="sm" hideClose>
      {item && <AssignmentDetailsForm key={item.assignmentId} item={item} busy={busy} onSave={onSave} onClose={onClose} />}
    </Dialog>
  );
}
function AssignmentDetailsForm({ item, busy, onSave, onClose }: { item: Item; busy: boolean; onSave: (item: Item, title: string, instructions: string, assignmentType: AssignmentType | "") => void; onClose: () => void }) {
  const [title, setTitle] = useState(item.title || "");
  const [instructions, setInstructions] = useState(item.instructions || "");
  const [type, setType] = useState<AssignmentType | "">(normalizeAssignmentType(item.assignmentType));   // P4 — a label, editable at any time
  const cleanTitle = title.trim(), cleanInstructions = instructions.trim();
  const titleError = !cleanTitle ? "عنوان الواجب مطلوب." : cleanTitle.length > MAX_ASSIGNMENT_TITLE ? "عنوان الواجب أطول من " + MAX_ASSIGNMENT_TITLE + " حرفًا." : "";
  const instructionsError = cleanInstructions.length > MAX_ASSIGNMENT_INSTRUCTIONS ? "التعليمات أطول من " + MAX_ASSIGNMENT_INSTRUCTIONS + " حرف." : "";
  const unchanged = cleanTitle === (item.title || "").trim() && cleanInstructions === (item.instructions || "").trim() && type === normalizeAssignmentType(item.assignmentType);
  return (
    <>
      <p className="eb-dialog-lead">يمكن تعديل العنوان والنوع والتعليمات في أي وقت؛ لا يتغير شيء في الأسئلة أو العلامات أو المحاولات.</p>
      <div className="eb-form-grid">
        <label>عنوان الواجب<input value={title} onChange={e => setTitle(e.target.value)} aria-invalid={titleError ? true : undefined} aria-describedby={titleError ? "eb-details-title-error" : undefined} /></label>
        {titleError && <p id="eb-details-title-error" className="eb-field-error" role="alert">{titleError}</p>}
        <label>نوع الواجب<select value={type} onChange={e => setType(normalizeAssignmentType(e.target.value))}><option value="">بدون نوع</option>{ASSIGNMENT_TYPE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
        <label>التعليمات<textarea value={instructions} onChange={e => setInstructions(e.target.value)} rows={5} aria-invalid={instructionsError ? true : undefined} aria-describedby={instructionsError ? "eb-details-instructions-error" : undefined} /></label>
        {instructionsError && <p id="eb-details-instructions-error" className="eb-field-error" role="alert">{instructionsError}</p>}
      </div>
      <div className="eb-dialog-foot eb-dialog-foot-inline">
        <button type="button" className="eb-button" onClick={onClose}>إلغاء</button>
        <button type="button" className="eb-button is-primary" onClick={() => onSave(item, cleanTitle, cleanInstructions, type)} disabled={busy || unchanged || !!titleError || !!instructionsError}>{SAVE_LABELS.saveChanges}</button>
      </div>
    </>
  );
}
