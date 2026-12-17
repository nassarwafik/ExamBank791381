import { useState, type MouseEvent, type ReactNode } from "react";
import { useCan } from "../shell/teacherAccessContext";   // Tadris+ P8-B1
import SectionHeader from "../ui/SectionHeader";
import StatusBadge from "../ui/StatusBadge";
import EmptyState from "../ui/EmptyState";
import VisuallyHidden from "../ui/VisuallyHidden";
import ActionMenu from "../ui/ActionMenu";
import BulkActionBar from "./BulkActionBar";
import StudentAvatar from "./StudentAvatar";
import { relativeTime, maskIdentity } from "./rosterText";
import { arabicCount, arabicCountParts, STUDENTS, STUDENTS_AFTER_DIGITS } from "../learning/arabicCount";
import { IconSearch, IconDownload, IconUpload, IconPlus, IconRefresh, IconEdit, IconCopy, IconTrash, IconArchive, IconRestore, IconHistory, IconHeart, IconSort, IconChevronDown, IconClose, IconChevronUp, IconPrint, IconKey, IconCheck } from "../icons";
import { type CredentialBatch } from "../credentialBatch";
import { PasswordText, RevealToggle } from "./MaskedPassword";
import { isReady, progressSentence, progressTone } from "./assignmentProgress";
import { classTone } from "./classTone";
import type { BulkError, BulkOperation, Classroom, Credential, SortKey, StatusFilter, Student } from "./types";

export type RosterPaneProps = {
  classroom: Classroom | null;
  classActive: boolean;
  students: Student[];
  visibleStudents: Student[];
  stats: { total: number; active: number; disabled: number; archived: number; neverLogged: number; missedAssignment?: number };
  /** The selected class's roster is not loaded yet (or, with no class selected, the classes are still loading). */
  loading: boolean;
  /** A read of the already loaded roster is in flight (the rows stay; only «تحديث» waits). */
  refreshing?: boolean;
  /** Phase S.0 — the roster read failed: shown as an error with «إعادة المحاولة», never as an empty class. */
  loadError?: string;
  onRetry?: () => void;
  busy: boolean;
  searchText: string; onSearch: (v: string) => void;
  statusFilter: StatusFilter; onStatusFilter: (v: StatusFilter) => void;
  sortKey: SortKey; sortAsc: boolean; onSort: (key: SortKey) => void;
  selectedIds: string[]; onToggleSelected: (id: string) => void; onToggleSelectVisible: () => void; onClearSelection: () => void;
  onAddStudent: () => void; onImport: () => void; onRefresh: () => void; onExportCsv: () => void;
  onOpenProfile: (student: Student) => void; onOpenHistory: (student: Student) => void; onEdit: (student: Student) => void;
  onCopyIdentity: (student: Student) => void; onToggleActive: (student: Student) => void; onArchive: (student: Student) => void; onDelete: (student: Student) => void;
  /** Tadris+ P11-A — «إزالة من صفي» for a student shared from another teacher (the only change this teacher may make to that student). */
  onUnenroll?: (student: Student) => void;
  /** Roster polish R2 — select every student of this class who never logged in (not archived, not shared), show only them and
   *  clear the search, so the bulk bar's «كلمات مرور جديدة» → «طباعة بطاقات الدخول» reaches exactly them. Omitted → no button. */
  onSelectNeverLogged?: () => void;
  bulk: { targetClasses: Classroom[]; targetClassId: string; onTargetChange: (id: string) => void; onAction: (operation: BulkOperation) => void };
  credentialBox: { name: string; identityNumber: string; password: string } | null;
  onCopyCredentialBox: () => void; onHideCredentialBox: () => void;
  credentialBatch: CredentialBatch | null;   // already filtered to the selected class by TeacherPlatform
  onToggleBatch: () => void; onDownloadBatch: () => void; onDiscardBatch: () => void; onCopyCredential: (credential: Credential) => void;
  /** Hand-out formats of the same in-memory batch (optional: older hosts show the JSON download only). */
  onDownloadBatchCsv?: () => void; onPrintBatch?: () => void;
  bulkErrors: BulkError[];
  statusLabel: (student: Student) => string;
  fmtDate: (value: string) => string;
  splitName: (value: unknown) => { firstName: string; familyName: string };
  /** Session token for the row avatars' authenticated photo reads. Omitted → preset / letter avatars only. */
  token?: string;
};

// The summary strip doubles as the status filter: each figure filters the roster to the students it counts.
const STAT_FILTERS: Array<{ key: keyof RosterPaneProps["stats"]; filter: StatusFilter; label: string; tone: string }> = [
  { key: "total", filter: "all", label: "إجمالي", tone: "neutral" },
  { key: "active", filter: "active", label: "فعّال", tone: "success" },
  { key: "disabled", filter: "disabled", label: "معطّل", tone: "attention" },
  { key: "archived", filter: "archived", label: "مؤرشف", tone: "neutral" },
  { key: "neverLogged", filter: "neverLogged", label: "لم يدخلوا بعد", tone: "info" },
  // Roster polish R5 (decision 7) — present only when the server sent assignment counts (stats.missedAssignment is then a number).
  { key: "missedAssignment", filter: "missedAssignment", label: "فاتهم واجب", tone: "danger" }
];
const SKELETON_ROWS = 5;

// Roster polish R1 — ONE name column (first + family name); its header sorts by either, so the family-name column is gone.
const NAME_SORTS: Array<{ key: SortKey; label: string }> = [{ key: "firstName", label: "الاسم" }, { key: "familyName", label: "العائلة" }];
const SORT_COLUMNS: Array<{ key: SortKey; label: string }> = [{ key: "identityNumber", label: "رقم الهوية" }, { key: "status", label: "الحالة" }];
// A click on these inside a row is the control's own; only a click on the row's empty space opens the student.
const ROW_CONTROLS = "button, a, input, select, textarea, label";

export default function RosterPane(p: RosterPaneProps) {
  const can = useCan();   // Tadris+ P8-B1 — only the tools the teacher's access allows
  // Roster polish R1 — identity numbers are masked on screen until the teacher asks (a projector, a shared screen); search, copy
  // and export keep the real value. Not remembered: the roster opens masked again.
  const [showIdentity, setShowIdentity] = useState(false);
  // Roster polish R2 — the «لم يدخلوا بعد» notice can be hidden for a class until the page is opened again.
  const [nudgeHidden, setNudgeHidden] = useState<ReadonlySet<string>>(() => new Set());
  const { classroom } = p;
  if (!classroom) {
    return (
      <section className="eb-roster-pane" aria-labelledby="eb-roster-title">
        <SectionHeader level={2} id="eb-roster-title" title="الطلاب" />
        {p.loading
          ? <div className="platform-loading" role="status">جارٍ التحميل...</div>
          : <EmptyState title="اختر صفًا لإدارة طلابه" description="أنشئ صفًا أو اختر صفًا من القائمة لعرض قائمة الطلاب وإدارتها." />}
      </section>
    );
  }
  // Phase S.0 — figures are shown only for a loaded roster; until then (or after a failed read) they read «—», never 0.
  const ready = !p.loading && !p.loadError;
  const shown = (n: number) => (ready ? String(n) : "—");
  const allVisibleSelected = p.visibleStudents.length > 0 && p.visibleStudents.every(s => p.selectedIds.includes(s.userId));
  const sortTh = (key: SortKey, label: string) => (
    <th key={key} scope="col" aria-sort={p.sortKey === key ? (p.sortAsc ? "ascending" : "descending") : undefined}>
      <button type="button" className={"eb-th-sort" + (p.sortKey === key ? " is-active" : "")} onClick={() => p.onSort(key)}>{label}<IconSort size={14} aria-hidden="true" />{p.sortKey === key && <VisuallyHidden>{p.sortAsc ? "، مرتّب تصاعديًا" : "، مرتّب تنازليًا"}</VisuallyHidden>}</button>
    </th>
  );
  const sortButton = (key: SortKey, label: string) => (
    <button key={key} type="button" className={"eb-th-sort" + (p.sortKey === key ? " is-active" : "")} onClick={() => p.onSort(key)}>{label}<IconSort size={14} aria-hidden="true" />{p.sortKey === key && <VisuallyHidden>{p.sortAsc ? "، مرتّب تصاعديًا" : "، مرتّب تنازليًا"}</VisuallyHidden>}</button>
  );
  const nameSorted = NAME_SORTS.some(n => n.key === p.sortKey);
  // Roster polish R4 — «الواجبات» sorts only when the server sent counts (a teacher without assignment access sees the old column).
  const hasProgress = p.students.some(s => isReady(s.assignmentProgress));
  const tasksCell = (student: Student) => {
    const progress = student.assignmentProgress;
    const history = student.submittedAssignmentsCount > 0;
    if (progress && progress.unavailable === true) {
      return <span className="eb-muted" title="تعذّر حساب الواجبات الآن — «تحديث» يعيد المحاولة">تعذّر الحساب</span>;
    }
    if (isReady(progress)) {
      const sentence = progressSentence(progress, p.fmtDate);
      const share = progress.due > 0 ? Math.round((progress.submitted / progress.due) * 100) : 0;
      const body = progress.due === 0
        ? <span className="eb-roster-progress-none" aria-hidden="true">لا مستحقّ بعد</span>
        : <span className={"eb-roster-progress is-" + progressTone(progress)} aria-hidden="true">
            <bdi dir="ltr" className="eb-roster-progress-figure">{progress.submitted} / {progress.due}</bdi>
            <span className="eb-roster-progress-track"><span className="eb-roster-progress-fill" style={{ inlineSize: share + "%" }} /></span>
          </span>;
      return history
        ? <button type="button" className="eb-link-button eb-roster-progress-button" onClick={() => p.onOpenHistory(student)} disabled={p.busy} title={sentence}>{body}<VisuallyHidden>{sentence} — سجلّ واجبات {student.displayName}</VisuallyHidden></button>
        : <span className="eb-roster-progress-cell" title={sentence}>{body}<VisuallyHidden>{sentence}</VisuallyHidden></span>;
    }
    return history
      ? <button type="button" className="eb-link-button" onClick={() => p.onOpenHistory(student)} disabled={p.busy}><IconHistory size={14} />الواجبات ({student.submittedAssignmentsCount})<VisuallyHidden> — {student.displayName}</VisuallyHidden></button>
      : <span className="eb-muted"><span aria-hidden="true">—</span><VisuallyHidden>لا واجبات مسلّمة</VisuallyHidden></span>;
  };
  // A click on the row's empty space opens the student's details, like the name button. Never a click on a control in the row,
  // nor one that reaches the row through a portal (the action menu's panel lives outside the row), nor a text selection.
  const onRowClick = (e: MouseEvent<HTMLTableRowElement>, student: Student) => {
    const target = e.target as Element;
    if (p.busy || !e.currentTarget.contains(target) || target.closest(ROW_CONTROLS)) return;
    if (typeof window !== "undefined" && window.getSelection?.()?.toString()) return;
    p.onOpenProfile(student);
  };
  // Roster polish R2 — the students who never logged in, as the notice counts and selects them (a shared student's account is
  // not this teacher's to change, so it is counted but never selected).
  const neverLoggedIds = p.students.filter(s => !s.archived && !s.lastLoginAt && !s.shared).map(s => s.userId);
  const neverLoggedPicked = neverLoggedIds.length > 0 && neverLoggedIds.every(id => p.selectedIds.includes(id));
  const showNudge = ready && p.classActive && p.stats.neverLogged > 0 && !p.credentialBatch && !nudgeHidden.has(classroom.classId);
  const statFilters = STAT_FILTERS.filter(f => p.stats[f.key] !== undefined);
  const activeFilter = p.statusFilter === "all" ? null : statFilters.find(f => f.filter === p.statusFilter) ?? null;
  const statusTone = (s: Student) => s.archived ? "neutral" : s.active ? "success" : "warn";
  let tableBody: ReactNode;
  if (p.loadError) tableBody = (
    <div className="eb-roster-load-error" role="alert">
      <EmptyState title="تعذر تحميل طلاب هذا الصف." description={p.loadError} action={p.onRetry ? <button type="button" className="eb-button is-small" onClick={p.onRetry}><IconRefresh size={16} />إعادة المحاولة</button> : undefined} />
    </div>
  );
  else if (p.loading) tableBody = (
    <div className="eb-roster-skeleton" role="status">
      <VisuallyHidden>جارٍ تحميل الطلاب...</VisuallyHidden>
      {Array.from({ length: SKELETON_ROWS }, (_, i) => <div key={i} className="eb-skeleton-row" aria-hidden="true"><span className="eb-skeleton-dot" /><span className="eb-skeleton-bar" /><span className="eb-skeleton-bar is-short" /></div>)}
    </div>
  );
  else if (p.students.length === 0) tableBody = <EmptyState title="لا يوجد طلاب في هذا الصف بعد." description="أضف طالبًا واحدًا أو استورد قائمة كاملة من ملف." action={p.classActive && can("students.student.create") ? <button type="button" className="eb-button is-primary is-small" onClick={p.onAddStudent}><IconPlus size={16} />إضافة طالب</button> : undefined} />;
  else if (p.visibleStudents.length === 0) tableBody = <EmptyState compact title="لا توجد نتائج مطابقة." description="جرّب كلمة بحث أخرى أو غيّر مرشح الحالة." />;

  return (
    <section className="eb-roster-pane" aria-labelledby="eb-roster-title" data-tone={classTone(classroom.classId)}>{/* CS1 — data-tone: the selected class's tone (classTone) */}
      <SectionHeader
        level={2}
        id="eb-roster-title"
        title={classroom.name}
        description={<><span className="student-count-badge">{shown(p.stats.total - p.stats.archived)}</span>{ready ? arabicCountParts(p.stats.total - p.stats.archived, STUDENTS_AFTER_DIGITS).after : " طالب"}{ready && p.stats.archived > 0 ? <> · {p.stats.archived} مؤرشف</> : ""} · <bdi>{classroom.grade || "—"}</bdi>{classroom.schoolYear ? <> · <bdi dir="ltr">{classroom.schoolYear}</bdi></> : ""} · <StatusBadge tone={p.classActive ? "success" : "neutral"}>{p.classActive ? "فعّال" : "مؤرشف"}</StatusBadge></>}
        actions={<>
          {can("students.student.create") && <button type="button" className="eb-button is-primary" onClick={p.onAddStudent} disabled={p.busy || !p.classActive}><IconPlus size={16} />إضافة طالب</button>}
          {can("students.student.import") && <button type="button" className="eb-button" onClick={p.onImport} disabled={p.busy || !p.classActive}><IconUpload size={16} />استيراد</button>}
          <ActionMenu label="المزيد من إجراءات الصف">
            <button type="button" className="eb-menu-item" onClick={p.onRefresh} disabled={p.loading || p.refreshing}><IconRefresh size={16} />تحديث</button>
            <button type="button" className="eb-menu-item" onClick={p.onExportCsv} disabled={!ready}><IconDownload size={16} />تصدير CSV</button>
          </ActionMenu>
        </>}
      />

      {p.credentialBox && <CredentialBox key={p.credentialBox.password} box={p.credentialBox} onCopy={p.onCopyCredentialBox} onHide={p.onHideCredentialBox} />}

      <div className={"student-admin-stats eb-roster-stats" + (statFilters.length > 5 ? " has-six" : "")} role="group" aria-label="ملخص الصف — اختر رقمًا لعرض طلابه" aria-busy={!ready || undefined}>
        {statFilters.map(f => (
          <button key={f.key} type="button" className={"eb-roster-stat tone-" + f.tone + (ready && p.stats[f.key] === 0 ? " is-zero" : "")} aria-pressed={p.statusFilter === f.filter} onClick={() => p.onStatusFilter(p.statusFilter === f.filter ? "all" : f.filter)}>
            <span className="eb-roster-stat-label">{f.label}</span><strong className="eb-roster-stat-value">{shown(p.stats[f.key] ?? 0)}</strong>
          </button>
        ))}
      </div>

      <div className="eb-roster-toolbar">
        <label className="student-search-field eb-search-field">
          <IconSearch size={16} aria-hidden="true" />
          <input value={p.searchText} onChange={e => p.onSearch(e.target.value)} placeholder="ابحث بالاسم، العائلة أو رقم الهوية" aria-label="ابحث بالاسم، العائلة أو رقم الهوية" />
        </label>
        {/* Roster polish R2 — the figures above ARE the status filter (the duplicate «الحالة» list is gone); a chosen filter is
            named here with a way back to everyone. */}
        {activeFilter && <span className="eb-roster-filter-chip" role="status">المعروض: <strong>{activeFilter.label}</strong>
          <button type="button" className="eb-link-button" onClick={() => p.onStatusFilter("all")}><IconClose size={14} aria-hidden="true" />عرض الجميع</button></span>}
        <RevealToggle label="إظهار أرقام الهوية" shown={showIdentity} onToggle={() => setShowIdentity(x => !x)} />
      </div>

      {!p.classActive && <div className="platform-warning" role="status">الصف مؤرشف؛ فعّله قبل إضافة أو استعادة الطلاب.</div>}

      {showNudge && <NeverLoggedNotice count={p.stats.neverLogged} total={p.stats.total - p.stats.archived}
        canSelect={!!p.onSelectNeverLogged && neverLoggedIds.length > 0 && can("students.credential.reset")} picked={neverLoggedPicked}
        onSelect={() => (neverLoggedPicked ? p.onClearSelection() : p.onSelectNeverLogged?.())}
        onHide={() => setNudgeHidden(prev => new Set(prev).add(classroom.classId))} busy={p.busy} />}

      {p.selectedIds.length > 0 && <BulkActionBar count={p.selectedIds.length} busy={p.busy} targetClasses={p.bulk.targetClasses} targetClassId={p.bulk.targetClassId} onTargetChange={p.bulk.onTargetChange} onAction={p.bulk.onAction} onClear={p.onClearSelection} />}

      {p.credentialBatch && <CredentialBatchPanel key={p.credentialBatch.createdAt} batch={p.credentialBatch} onToggle={p.onToggleBatch} onDownload={p.onDownloadBatch} onDiscard={p.onDiscardBatch} onCopy={p.onCopyCredential} onDownloadCsv={p.onDownloadBatchCsv} onPrint={p.onPrintBatch} />}

      {p.bulkErrors.length > 0 && <div className="platform-warning" role="alert"><strong>عمليات لم تكتمل:</strong>{p.bulkErrors.map((x, i) => <div key={x.userId || i}>{x.displayName || x.userId || "السطر " + ((x.index ?? i) + 1)}: {x.error}</div>)}</div>}

      {p.visibleStudents.length > 0 && (
        <div className="students-table-wrap eb-roster-table-wrap"><table className="students-table students-table-pro eb-roster-table" aria-label={"طلاب " + classroom.name}>
          <thead><tr>
            <th scope="col" className="eb-col-select"><label className="eb-check-hit"><input type="checkbox" checked={allVisibleSelected} onChange={p.onToggleSelectVisible} aria-label="تحديد الكل" /></label></th>
            <th scope="col" className="eb-col-name" aria-sort={nameSorted ? (p.sortAsc ? "ascending" : "descending") : undefined}><span className="eb-th-sort-group">{NAME_SORTS.map(n => sortButton(n.key, n.label))}</span></th>
            {SORT_COLUMNS.map(c => sortTh(c.key, c.label))}
            <th scope="col">آخر دخول</th>{hasProgress ? sortTh("assignments", "الواجبات") : <th scope="col">الواجبات</th>}<th scope="col" className="eb-col-actions"><VisuallyHidden>الإجراءات</VisuallyHidden></th>
          </tr></thead>
          <tbody>{p.visibleStudents.map(student => {
            const selected = p.selectedIds.includes(student.userId);
            const firstName = student.firstName || p.splitName(student.displayName).firstName;
            const familyName = student.familyName || p.splitName(student.displayName).familyName || "";
            const identity = student.identityNumber || student.code;
            const lastLogin = relativeTime(student.lastLoginAt);
            return <tr key={student.userId} className={["is-clickable", student.archived ? "student-row-archived" : "", selected ? "is-selected" : ""].filter(Boolean).join(" ")} onClick={e => onRowClick(e, student)}>
            <td className="eb-col-select"><label className="eb-check-hit"><input type="checkbox" checked={selected && !student.shared} disabled={!!student.shared} onChange={() => p.onToggleSelected(student.userId)} aria-label={"تحديد " + student.displayName} /></label></td>
            <td className="eb-col-name" data-label="الاسم"><span className="eb-name-cell"><StudentAvatar token={p.token} studentId={student.userId} name={student.displayName} avatarId={student.avatarId} profilePhoto={student.profilePhoto} /><button type="button" className="eb-name-button" onClick={() => p.onOpenProfile(student)} disabled={p.busy}><VisuallyHidden>تفاصيل </VisuallyHidden><strong>{firstName || student.displayName}</strong>{firstName && familyName && <> <span className="eb-name-family">{familyName}</span></>}</button>{student.likesCount > 0 && <span className="student-likes-badge" title={student.likesCount + " ردّ فعل على إنجازاته"}><IconHeart size={12} aria-hidden="true" /> {student.likesCount}<VisuallyHidden> ردود فعل على إنجازاته</VisuallyHidden></span>}</span></td>
            <td dir="ltr" data-label="رقم الهوية" className="eb-col-identity">{!identity ? "يحتاج تحديث" : showIdentity ? identity : <span title="مخفي — «إظهار أرقام الهوية» يعرضه">{maskIdentity(identity)}<VisuallyHidden> (مخفي)</VisuallyHidden></span>}</td>
            <td data-label="الحالة" className="eb-col-status"><StatusBadge tone={statusTone(student)}>{p.statusLabel(student)}</StatusBadge>{student.shared && <>{" "}<StatusBadge tone="info">من معلم آخر</StatusBadge></>}</td>
            <td data-label="آخر دخول" className="eb-col-login">{lastLogin ? <time dateTime={student.lastLoginAt} title={lastLogin.full}>{lastLogin.label}</time> : <span className="never-login">لم يدخل بعد</span>}</td>
            <td data-label="الواجبات" className="eb-col-tasks">{tasksCell(student)}</td>
            <td className="eb-col-actions"><div className="eb-row-actions">
              {student.shared ? <ActionMenu label={"إجراءات " + student.displayName}>
                <button type="button" className="eb-menu-item" onClick={() => p.onCopyIdentity(student)}><IconCopy size={16} />نسخ رقم الهوية</button>
                {p.onUnenroll && can("students.student.archive") && <><hr className="eb-menu-sep" />
                <button type="button" className="eb-menu-item is-danger" onClick={() => p.onUnenroll?.(student)} disabled={p.busy}><IconTrash size={16} />إزالة من صفي</button></>}
              </ActionMenu> : <ActionMenu label={"إجراءات " + student.displayName}>
                {can("students.student.edit") && <button type="button" className="eb-menu-item" onClick={() => p.onEdit(student)} disabled={p.busy}><IconEdit size={16} />تعديل</button>}
                <button type="button" className="eb-menu-item" onClick={() => p.onCopyIdentity(student)}><IconCopy size={16} />نسخ رقم الهوية</button>
                {!student.archived && can("students.student.edit") && <button type="button" className="eb-menu-item" onClick={() => p.onToggleActive(student)} disabled={p.busy}>{student.active ? "تعطيل الحساب" : "تفعيل الحساب"}</button>}
                {can(student.archived ? "students.student.restore" : "students.student.archive") && <button type="button" className="eb-menu-item" onClick={() => p.onArchive(student)} disabled={p.busy}>{student.archived ? <><IconRestore size={16} />استعادة</> : <><IconArchive size={16} />أرشفة</>}</button>}
                {can("students.student.delete") && <><hr className="eb-menu-sep" />
                <button type="button" className="eb-menu-item is-danger" onClick={() => p.onDelete(student)} disabled={p.busy}><IconTrash size={16} />حذف نهائي</button></>}
              </ActionMenu>}
            </div></td>
          </tr>;
          })}</tbody>
        </table></div>
      )}
      {tableBody}
    </section>
  );
}

// Roster polish R2 — most of a class that never logged in usually means the login cards never reached the students. The notice
// says how many, and selects them so the bulk bar's «كلمات مرور جديدة» then «طباعة بطاقات الدخول» reach exactly them. Selecting
// changes nothing on the server; the new passwords are made only by the bulk action and its own confirmation. The button is a
// toggle with a constant name (aria-pressed: a second press clears the selection), so it stays where it is and focus never
// falls to <body>.
function NeverLoggedNotice({ count, total, canSelect, picked, onSelect, onHide, busy }: {
  count: number; total: number; canSelect: boolean; picked: boolean; onSelect: () => void; onHide: () => void; busy: boolean;
}) {
  const verb = count === 1 ? "لم يدخل" : count === 2 ? "لم يدخلا" : "لم يدخلوا";
  const subject = count === total ? (count === 1 ? "الطالب الوحيد في الصف" : count === 2 ? "طالبا الصف" : "كل طلاب الصف") : arabicCount(count, STUDENTS) + " من " + total;
  return (
    <section className="eb-roster-nudge" aria-label="طلاب لم يدخلوا بعد">
      <span className="eb-roster-nudge-icon" aria-hidden="true"><IconKey size={18} /></span>
      <div className="eb-roster-nudge-text">
        <strong>{subject} {verb} المنصة بعد.</strong>
        <span>{canSelect
          ? (picked ? "حُدِّدوا: اختر «كلمات مرور جديدة» في الإجراءات الجماعية، ثم «طباعة بطاقات الدخول»." : "إن لم تصلهم بطاقات الدخول، حدّدهم ثم اختر «كلمات مرور جديدة» واطبع بطاقاتهم.")
          : "تأكّد من أن بطاقات الدخول وصلتهم."}</span>
      </div>
      <div className="eb-inline-actions">
        {canSelect && <button type="button" className="eb-button is-small is-primary" aria-pressed={picked} onClick={onSelect} disabled={busy}>{picked && <IconCheck size={14} aria-hidden="true" />}تحديد الذين لم يدخلوا</button>}
        <button type="button" className="eb-button is-small is-quiet" onClick={onHide}>إخفاء<VisuallyHidden> التنبيه</VisuallyHidden></button>
      </div>
    </section>
  );
}

// Phase S.3 — the password of a newly created student is masked until «إظهار كلمة المرور»; a new box starts masked again.
function CredentialBox({ box, onCopy, onHide }: { box: NonNullable<RosterPaneProps["credentialBox"]>; onCopy: () => void; onHide: () => void }) {
  const [shown, setShown] = useState(false);
  return (
    <section className="credential-box eb-credential-box" aria-label="بيانات دخول جديدة">
      <h3 className="eb-subheading">بيانات دخول جديدة · {box.name}</h3>
      <div className="credential-values">
        <div><span>رقم الهوية / الدخول</span><strong dir="ltr">{box.identityNumber}</strong></div>
        <div><span>كلمة المرور</span><strong dir="ltr"><PasswordText value={box.password} shown={shown} /></strong></div>
      </div>
      <div className="eb-inline-actions">
        <RevealToggle label="إظهار كلمة المرور" shown={shown} onToggle={() => setShown(x => !x)} />
        <button type="button" className="eb-button is-small" onClick={onCopy}><IconCopy size={14} />نسخ بيانات الدخول</button>
        <button type="button" className="eb-button is-small" onClick={onHide}>إخفاء</button>
      </div>
    </section>
  );
}

// Phase S.3 — the batch's passwords are masked until «إظهار كلمات المرور». The panel unmounts while another class is selected,
// so coming back (or a new batch) always starts masked. «لم تُحفظ بعد» until a download or a print took a copy.
function CredentialBatchPanel({ batch, onToggle, onDownload, onDiscard, onCopy, onDownloadCsv, onPrint }: {
  batch: CredentialBatch; onToggle: () => void; onDownload: () => void; onDiscard: () => void; onCopy: (credential: Credential) => void;
  onDownloadCsv?: () => void; onPrint?: () => void;
}) {
  const [shown, setShown] = useState(false);
  return (
    <section className="credential-box eb-credential-box" aria-label="بيانات الدخول الجديدة">
      <div className="eb-credential-head">
        <div><h3 className="eb-subheading">بيانات الدخول الجديدة</h3><p className="eb-muted">{arabicCount(batch.credentials.length, STUDENTS)} · {batch.savedAt ? "✓ حُفظت نسخة منها (تنزيل أو طباعة)." : "لم تُحفظ بعد: نزّلها أو اطبعها الآن؛ كلمات المرور لا تُعرض لاحقًا كنص واضح."}</p></div>
        <div className="eb-inline-actions">
          <button type="button" className="eb-button is-small" onClick={onToggle} aria-expanded={!batch.collapsed}>{batch.collapsed ? <><IconChevronDown size={14} />إظهار</> : <><IconChevronUp size={14} />طي</>}</button>
          {!batch.collapsed && <RevealToggle label="إظهار كلمات المرور" shown={shown} onToggle={() => setShown(x => !x)} />}
          {onPrint && <button type="button" className="eb-button is-small is-primary" onClick={onPrint}><IconPrint size={14} />طباعة بطاقات الدخول</button>}
          {onDownloadCsv && <button type="button" className="eb-button is-small" onClick={onDownloadCsv}><IconDownload size={14} />تنزيل CSV</button>}
          <button type="button" className="eb-button is-small" onClick={onDownload}><IconDownload size={14} />تنزيل JSON</button>
          <button type="button" className="eb-button is-small" onClick={onDiscard}><IconClose size={14} />إغلاق</button>
        </div>
      </div>
      {!batch.collapsed && (
        <div className="students-table-wrap"><table className="students-table">
          <thead><tr><th scope="col">الاسم</th><th scope="col">العائلة</th><th scope="col">رقم الهوية</th><th scope="col">كلمة المرور</th><th scope="col"><VisuallyHidden>نسخ</VisuallyHidden></th></tr></thead>
          <tbody>{batch.credentials.map((c, i) => <tr key={(c.userId || c.code) + i}><td>{c.firstName}</td><td>{c.familyName}</td><td dir="ltr">{c.identityNumber || c.code}</td><td dir="ltr"><strong><PasswordText value={c.password} shown={shown} /></strong></td>
            <td><button type="button" className="eb-button is-small" onClick={() => onCopy(c)}><IconCopy size={14} />نسخ</button></td></tr>)}</tbody>
        </table></div>
      )}
    </section>
  );
}
