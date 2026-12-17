import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import SectionHeader from "../ui/SectionHeader";
import StatCard from "../ui/StatCard";
import EmptyState from "../ui/EmptyState";
import StatusBadge from "../ui/StatusBadge";
import Dialog from "../ui/Dialog";
import IconButton from "../ui/IconButton";
import { useConfirm } from "../ui/useConfirm";
import { IconPlus, IconUpload, IconBuilder, IconSearch, IconEye, IconEdit, IconTrash, IconRefresh, IconLock } from "../icons";
import { teacherFetchJson } from "../teacherFetch";
import {
  type BankQuestionRow, type BankQuestionInput, type BankFilters, type BankPresentationType, type BankSection,
  EMPTY_FILTERS, PRESENTATION_TYPES, SECTIONS, SECTION_LABELS, TYPE_LABELS, SOURCE_LABELS,
  emptyInput, inputFromRow, validateInput, filterRows, summarize, distinctTopics, correctOptionText, sectionLabel, typeLabel, sourceLabel,
  structureForType, newField, newRequestKey, parseWordBank
} from "./bankQuestionModel";
import "../bank-pro.css";
import "./bank-cards.css";
import { SAVE_LABELS } from "../teacher/saveLabels";
import { useCan } from "../shell/teacherAccessContext";
import { useDevicePref } from "../ui/devicePrefs";   // Tadris+ P8-B2b

/*
 * UX-6c — Exam Bank Management (بنك الامتحانات): the real destination behind the sidebar group.
 *   نظرة عامة        counts derived from the loaded question list + the saved-exam list (no extra request)
 *   بنك الأسئلة      the EDITABLE question bank (GET/POST /api/bank-questions on the existing bank store): client-side
 *                    search/filters over the loaded list, preview, add, edit, delete (destructive confirmation);
 *                    official-bank questions are listed read-only (no edit/delete control is rendered for them)
 *   الامتحانات المحفوظة  the EXISTING /api/saved-exams contract (list, open in the builder, delete) — no second system
 *   المكتبة الرسمية   the bundled read-only exam-library catalog (list, open an editable COPY in the builder)
 * Request behaviour: entering the page issues exactly one bank load and one saved-exam list load; filters, search,
 * tab changes and previews issue nothing; the library catalog loads once on first open of its tab; each mutation is
 * one POST whose authoritative response updates the local list (no refetch). Out-of-order load responses are
 * ignored via a sequence guard; a failed mutation leaves the list exactly as it was.
 */
export type SavedExamListItem = { blobName: string; examId: string; title: string; savedAt: string; questionCount: number; totalMarks: number; kind?: "structured" | "legacy" };
/** Tadris+ P6-F — one «إرسال إلى بنك المنصة» of this teacher (/api/library-submissions). */
export type LibrarySubmission = { submissionId: string; savedExamBlob: string; title: string; questionCount: number; status: "pending" | "published" | "declined" | "withdrawn" | "superseded"; submittedAt: string; decidedAt?: string; reason?: string;
  /** Tadris+ P6-G — the owner published it with their edits */ editedByOwner?: boolean };
/** Tadris+ P6-G — the agreement to the platform's use of a sent exam: the text and its version come from the server. */
export type LibraryConsent = { version: string; text: string };
type LibraryCatalogItem = { libraryItemId: string; title: string; questionCount: number; totalMarks: number; publishable?: boolean; category?: string };
type View = "overview" | "questions" | "exams" | "library";
type Props = {
  token: string;
  onOpenBuilder: () => void;
  onOpenImport: () => void;
  onOpenSavedExam: (item: SavedExamListItem) => Promise<void> | void;
  onCopyLibraryExamToBuilder: (examSnapshot: { questions?: unknown[]; title?: string } | null, title: string) => void;
};

const VIEWS: { key: View; label: string }[] = [
  { key: "overview", label: "نظرة عامة" }, { key: "questions", label: "بنك الأسئلة" }, { key: "exams", label: "الامتحانات المحفوظة" }, { key: "library", label: "المكتبة الرسمية" }
];
const fmtDate = (v: string) => (v ? new Date(v).toLocaleString("ar", { numberingSystem: "latn" }) : "—");
const NO_ROWS: BankQuestionRow[] = [];
// Tadris+ P8-B2b — the remembered filters: known values only (anything else → «الكل»); the search text is never kept.
const parseBankFilters = (v: unknown): BankFilters | null => {
  const o = v && typeof v === "object" ? v as Record<string, unknown> : null;
  if (!o) return null;
  const pick = (k: string, ok: (x: string) => boolean) => (typeof o[k] === "string" && ok(o[k] as string) ? o[k] as string : "");
  return { q: "", section: pick("section", x => (SECTIONS as readonly string[]).includes(x)), type: pick("type", x => (PRESENTATION_TYPES as readonly string[]).includes(x)), difficulty: pick("difficulty", x => ["1", "2", "3", "4", "5"].includes(x)), source: pick("source", x => ["official", "import", "manual"].includes(x)) };
};
const storedBankFilters = ({ section, type, difficulty, source }: BankFilters) => ({ section, type, difficulty, source });
const sameBankFilters = (a: BankFilters, b: BankFilters) => a.section === b.section && a.type === b.type && a.difficulty === b.difficulty && a.source === b.source;

export default function ExamBankPage({ token, onOpenBuilder, onOpenImport, onOpenSavedExam, onCopyLibraryExamToBuilder }: Props) {
  const [view, setView] = useState<View>("overview");
  // Tadris+ P8-B1b — only the tools the teacher's access allows (presentation only; the server enforces every route). The saved
  // exams are the builder's (GET needs examBuilder.exam.edit): without it they are not read — a teacher who may only view the bank
  // was shown «تعذر تحميل الامتحانات المحفوظة» on arrival — and their section is not offered.
  const can = useCan();
  const may = {
    builder: can(["examBuilder.exam.edit", "examBuilder.exam.create"]), saved: can("examBuilder.exam.edit"), save: can("examBuilder.exam.save"),
    create: can("examBank.question.create"), edit: can("examBank.question.edit"), import: can("examBank.import.use"), library: can("examLibrary.item.view")
  };
  const views = VIEWS.filter(v => (v.key !== "exams" || may.saved) && (v.key !== "library" || may.library));
  const [rows, setRows] = useState<BankQuestionRow[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");
  // Tadris+ P8-B2b (owner decision §19.31) — the question filters (section, type, difficulty, source) are remembered on this device;
  // the free-text search is not. «مسح التصفية» clears them (and the remembered copy).
  const [filters, setFilters] = useDevicePref<BankFilters>("bank.filters", EMPTY_FILTERS, parseBankFilters, sameBankFilters, storedBankFilters);
  const [savedExams, setSavedExams] = useState<SavedExamListItem[] | null>(null);
  const [savedError, setSavedError] = useState("");
  // Tadris+ P6-F — this teacher's submissions to the platform bank (null: not offered — an identity without an account, or unreadable).
  const [submissions, setSubmissions] = useState<LibrarySubmission[] | null>(null);
  const [consent, setConsent] = useState<LibraryConsent | null>(null);   // Tadris+ P6-G
  const [catalog, setCatalog] = useState<LibraryCatalogItem[] | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState("");
  const [preview, setPreview] = useState<BankQuestionRow | null>(null);
  const [editor, setEditor] = useState<{ mode: "create" } | { mode: "edit"; row: BankQuestionRow } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const { confirm, confirmDialog } = useConfirm();
  const loadSeq = useRef(0);
  const questionsHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const filterId = useId();

  // Batch 5 (F1): teacherFetch — an expired session signs the teacher out; never English or parser text.
  const api = useCallback(<T,>(url: string, options: RequestInit = {}): Promise<T> => teacherFetchJson<T>(token, url, options), [token]);

  // One bank load per entry; a stale (out-of-order) response never overwrites a newer one (sequence guard). The
  // mount effect only starts the two requests and applies their results asynchronously; "loading" is derived (no
  // rows yet and no error, or an explicit refresh in flight), so no state is written synchronously in the effect.
  const fetchBank = useCallback(() => api<{ questions: BankQuestionRow[] }>("/api/bank-questions"), [api]);
  const fetchSavedExams = useCallback(() => api<{ exams: SavedExamListItem[] }>("/api/saved-exams"), [api]);
  const fetchSubmissions = useCallback(() => api<{ submissions: LibrarySubmission[]; consent?: LibraryConsent }>("/api/library-submissions"), [api]);
  useEffect(() => {
    const seq = ++loadSeq.current;
    fetchBank()
      .then(r => { if (seq === loadSeq.current) { setRows(r.questions || []); setLoadError(""); } })
      .catch(e => { if (seq === loadSeq.current) setLoadError(e instanceof Error ? e.message : "تعذر تحميل بنك الأسئلة."); });
    if (!may.saved) return;
    fetchSavedExams()
      .then(r => { setSavedExams(r.exams || []); setSavedError(""); })
      .catch(e => { setSavedExams([]); setSavedError(e instanceof Error ? e.message : "تعذر تحميل الامتحانات المحفوظة."); });
  }, [fetchBank, fetchSavedExams, may.saved]);
  // Tadris+ P6-F — the submissions load when the saved exams are opened (entering the page still costs its two loads only).
  const submissionsTried = useRef(false);   // read once per visit (an identity without an account is answered 403: not asked again)
  function loadSubmissions() {
    if (!may.save) return;
    submissionsTried.current = true;
    fetchSubmissions().then(r => { setSubmissions(r.submissions || []); setConsent(r.consent && r.consent.version && r.consent.text ? r.consent : null); }).catch(() => setSubmissions(null));
  }
  async function refreshBank() {                                              // user-initiated: shows the loading state
    const seq = ++loadSeq.current;
    setRefreshing(true); setLoadError("");
    try {
      const r = await fetchBank();
      if (seq === loadSeq.current) setRows(r.questions || []);
    } catch (e) {
      if (seq === loadSeq.current) setLoadError(e instanceof Error ? e.message : "تعذر تحميل بنك الأسئلة.");
    } finally {
      if (seq === loadSeq.current) setRefreshing(false);
    }
  }
  async function loadSavedExams() {                                           // user-initiated refresh of the saved list
    setSavedError("");
    try { const r = await fetchSavedExams(); setSavedExams(r.exams || []); }
    catch (e) { setSavedError(e instanceof Error ? e.message : "تعذر تحميل الامتحانات المحفوظة."); }
    loadSubmissions();
  }
  const loading = (rows === null && !loadError) || refreshing;

  async function openView(next: View) {
    setView(next);
    if (next === "exams" && !submissionsTried.current) loadSubmissions();
    if (next === "library" && catalog === null && !catalogLoading) {
      setCatalogLoading(true); setCatalogError("");
      try { const r = await api<{ catalog: LibraryCatalogItem[] }>("/api/exam-library"); setCatalog(r.catalog || []); }
      catch (e) { setCatalog([]); setCatalogError(e instanceof Error ? e.message : "تعذر تحميل المكتبة الرسمية."); }
      finally { setCatalogLoading(false); }
    }
  }

  const list = rows ?? NO_ROWS;
  const summary = useMemo(() => summarize(list), [list]);
  const visible = useMemo(() => filterRows(list, filters), [list, filters]);
  const topics = useMemo(() => distinctTopics(list), [list]);
  const filtered = filters !== EMPTY_FILTERS && (filters.q || filters.section || filters.type || filters.difficulty || filters.source);

  // create carries the form's requestKey: a retry after a failed save (whose first storage write may already have
  // landed) reconciles on the server instead of storing a second copy of the question.
  async function saveQuestion(input: BankQuestionInput, requestKey: string) {
    if (!editor) return;
    setBusy(true); setActionError(""); setNotice("");
    try {
      if (editor.mode === "create") {
        const r = await api<{ question: BankQuestionRow }>("/api/bank-questions", { method: "POST", body: JSON.stringify({ action: "create", question: input, requestKey }) });
        setRows(prev => prev && prev.some(x => x.id === r.question.id) ? prev.map(x => (x.id === r.question.id ? r.question : x)) : [r.question, ...(prev || [])]);
        setNotice("✓ تمت إضافة السؤال إلى بنك الأسئلة.");
      } else {
        const id = editor.row.id;
        const r = await api<{ question: BankQuestionRow }>("/api/bank-questions", { method: "POST", body: JSON.stringify({ action: "update", id, question: input }) });
        setRows(prev => (prev || []).map(x => (x.id === id ? r.question : x)));
        setNotice("✓ تم حفظ تعديلات السؤال.");
      }
      setEditor(null);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "تعذر حفظ السؤال.");
    } finally { setBusy(false); }
  }
  async function deleteQuestion(row: BankQuestionRow) {
    const ok = await confirm({ title: "حذف سؤال من البنك", message: "سيُحذف هذا السؤال نهائيًا من بنك الأسئلة. الامتحانات المحفوظة تحتفظ بنسختها الخاصة ولن تتأثر.\n\n" + row.text.slice(0, 160), confirmLabel: "حذف نهائي", cancelLabel: "إلغاء", tone: "danger" });
    if (!ok) return;
    setBusy(true); setActionError(""); setNotice("");
    try {
      await api<{ deleted: boolean }>("/api/bank-questions", { method: "POST", body: JSON.stringify({ action: "delete", id: row.id }) });
      setRows(prev => (prev || []).filter(x => x.id !== row.id));
      setNotice("✓ تم حذف السؤال.");
      questionsHeadingRef.current?.focus();                                  // the row's own controls are gone
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "تعذر حذف السؤال.");
    } finally { setBusy(false); }
  }
  // Tadris+ P6-F — «إرسال إلى بنك المنصة»: the server reads and freezes the saved exam; the owner reviews it.
  // Tadris+ P6-G — only after the teacher ticks the agreement to the platform's use of the exam (its text comes from the server).
  async function sendToPlatformBank(item: SavedExamListItem) {
    if (!consent) return;
    const agreement = consent;
    const ok = await confirm({ title: "إرسال إلى بنك المنصة", message: "سيُرسل «" + item.title + "» كما هو محفوظ الآن إلى مالك المنصة للمراجعة. إن نشره يصبح متاحًا للمعلمين الذين يختارهم. تعديلك للامتحان بعد الإرسال لا يغيّر ما أُرسل؛ لإرسال التعديل أرسله من جديد.\n\nإقرار حقوق الاستخدام:\n" + agreement.text,
      acknowledge: { label: "قرأت الإقرار وأوافق عليه" }, confirmLabel: "إرسال", cancelLabel: "إلغاء" });
    if (!ok) return;
    setBusy(true); setActionError(""); setNotice("");
    try {
      const r = await api<{ submission: LibrarySubmission }>("/api/library-submissions", { method: "POST", body: JSON.stringify({ action: "submit", blobName: item.blobName, consentVersion: agreement.version }) });
      setSubmissions(prev => [r.submission, ...(prev || []).map(s => (s.savedExamBlob === item.blobName && s.status === "pending" ? { ...s, status: "superseded" as const } : s))]);
      setNotice("✓ أُرسل «" + item.title + "» إلى مالك المنصة للمراجعة.");
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "تعذر إرسال الامتحان.");
    } finally { setBusy(false); }
  }
  async function withdrawSubmission(s: LibrarySubmission) {
    setBusy(true); setActionError(""); setNotice("");
    try {
      const r = await api<{ submission: LibrarySubmission }>("/api/library-submissions", { method: "POST", body: JSON.stringify({ action: "withdraw", submissionId: s.submissionId }) });
      setSubmissions(prev => (prev || []).map(x => (x.submissionId === s.submissionId ? r.submission : x)));
      setNotice("✓ سُحب الإرسال.");
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "تعذر سحب الإرسال.");
    } finally { setBusy(false); }
  }
  /** The latest submission of one saved exam (the one whose status the row shows), or null. */
  const latestSubmission = (blobName: string) => (submissions || []).filter(s => s.savedExamBlob === blobName).sort((a, b) => String(b.submittedAt).localeCompare(String(a.submittedAt)))[0] || null;

  async function deleteSavedExam(item: SavedExamListItem) {
    const ok = await confirm({ title: "حذف امتحان محفوظ", message: "هل تريد حذف الامتحان المحفوظ «" + item.title + "»؟ لا يمكن التراجع.", confirmLabel: "حذف", cancelLabel: "إلغاء", tone: "danger" });
    if (!ok) return;
    setBusy(true); setActionError(""); setNotice("");
    try {
      await api<{ deleted: boolean }>("/api/saved-exams", { method: "POST", body: JSON.stringify({ action: "delete", blobName: item.blobName }) });
      setSavedExams(prev => (prev || []).filter(x => x.blobName !== item.blobName));
      setNotice("✓ تم حذف الامتحان المحفوظ.");
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "تعذر حذف الامتحان.");
    } finally { setBusy(false); }
  }
  async function openLibraryCopy(item: LibraryCatalogItem) {
    setBusy(true); setActionError("");
    try {
      const r = await api<{ item: { examSnapshot: { questions?: unknown[]; title?: string }; answerKeys?: boolean } }>("/api/exam-library/" + encodeURIComponent(item.libraryItemId));
      // Tadris+ P6-A — an item served WITHOUT its answer keys (no examLibrary.item.viewKeys) is never copied into the builder.
      if (r.item?.answerKeys === false) { setActionError("نسخ امتحان المكتبة إلى الباني يحتاج صلاحية «رؤية مفاتيح الإجابة». تواصل مع إدارة المنصة."); return; }
      onCopyLibraryExamToBuilder(r.item?.examSnapshot || null, item.title);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "تعذر فتح عنصر المكتبة.");
    } finally { setBusy(false); }
  }

  const primaryActions = (
    <div className="eb-bank-actions">
      {may.builder && <button type="button" className="eb-button is-primary" onClick={onOpenBuilder}><IconBuilder size={16} aria-hidden="true" />إنشاء امتحان جديد</button>}
      {may.create && <button type="button" className="eb-button" onClick={() => { setActionError(""); setEditor({ mode: "create" }); }}><IconPlus size={16} aria-hidden="true" />إضافة سؤال</button>}
      {may.import && <button type="button" className="eb-button" onClick={onOpenImport}><IconUpload size={16} aria-hidden="true" />استيراد أسئلة</button>}
    </div>
  );

  return (
    <section className="eb-bank" aria-label="بنك الامتحانات">
      <p className="eb-bank-intro">إدارة أسئلة البنك، الامتحانات المحفوظة والمكتبة الرسمية من مكان واحد. الأسئلة الرسمية للقراءة فقط.</p>
      <div className="eb-segmented" role="group" aria-label="أقسام بنك الامتحانات">
        {views.map(v => <button key={v.key} type="button" aria-pressed={view === v.key} onClick={() => void openView(v.key)}>{v.label}</button>)}
      </div>
      {notice && <p className="eb-muted" role="status">{notice}</p>}
      {actionError && <p className="platform-error" role="alert">{actionError}</p>}

      {view === "overview" && (
        <section className="eb-bank-overview" aria-labelledby="eb-bank-overview-title">
          <SectionHeader level={2} id="eb-bank-overview-title" title="نظرة عامة" description="أرقام مأخوذة من بنك الأسئلة والامتحانات المحفوظة كما هي الآن." actions={primaryActions} />
          {loading && <p className="eb-muted" role="status">جارٍ تحميل بنك الأسئلة...</p>}
          {loadError && <p className="platform-error" role="alert">{loadError} <button type="button" className="eb-button is-small" onClick={() => void refreshBank()}><IconRefresh size={14} aria-hidden="true" />إعادة المحاولة</button></p>}
          {!loading && !loadError && (<>
            <div className="eb-bank-stats">
              <StatCard label="عدد الأسئلة" value={summary.total} primary />
              <StatCard label="قابلة للتعديل" value={summary.editable} hint="مستوردة أو مضافة يدويًا" />
              <StatCard label="أسئلة رسمية" value={summary.official} hint="للقراءة فقط" />
              {may.saved && <StatCard label="الامتحانات المحفوظة" value={savedExams === null ? "…" : savedExams.length} tone="info" />}
              <StatCard label="بانتظار التصنيف" value={summary.pendingClassification} tone={summary.pendingClassification > 0 ? "attention" : "neutral"} />
            </div>
            {summary.total > 0 && (
              <div className="eb-bank-dist">
                <div className="eb-bank-dist-card"><h3>حسب القسم</h3><dl className="eb-bank-dl">{SECTIONS.map(s => <div key={s} style={{ display: "contents" }}><dt>{SECTION_LABELS[s]}</dt><dd>{summary.bySection[s] || 0}</dd></div>)}</dl></div>
                <div className="eb-bank-dist-card"><h3>حسب النوع</h3><dl className="eb-bank-dl">{PRESENTATION_TYPES.map(t => <div key={t} style={{ display: "contents" }}><dt>{TYPE_LABELS[t]}</dt><dd>{summary.byType[t] || 0}</dd></div>)}</dl></div>
                <div className="eb-bank-dist-card"><h3>حسب الصعوبة</h3><dl className="eb-bank-dl">{["1", "2", "3", "4", "5"].map(d => <div key={d} style={{ display: "contents" }}><dt>مستوى {d}</dt><dd>{summary.byDifficulty[d] || 0}</dd></div>)}{summary.byDifficulty["—"] ? <div style={{ display: "contents" }}><dt>غير محدد</dt><dd>{summary.byDifficulty["—"]}</dd></div> : null}</dl></div>
                {summary.byTopic.length > 0 && <div className="eb-bank-dist-card"><h3>أكثر المواضيع</h3><dl className="eb-bank-dl">{summary.byTopic.slice(0, 8).map(t => <div key={t.topic} style={{ display: "contents" }}><dt>{t.topic}</dt><dd>{t.count}</dd></div>)}</dl></div>}
              </div>
            )}
            {summary.total === 0 && <EmptyState compact title="بنك الأسئلة فارغ." description="أضف سؤالًا أو استورد أسئلة من ملف لتبدأ." />}
          </>)}
        </section>
      )}

      {view === "questions" && (
        <section aria-labelledby="eb-bank-questions-title">
          <SectionHeader level={2} id="eb-bank-questions-title" title="بنك الأسئلة" count={rows ? visible.length : undefined} description="بحث وتصفية محليان على القائمة المحمّلة. الأسئلة الرسمية تُعرض للقراءة فقط."
            actions={<>{may.create && <button type="button" className="eb-button is-primary is-small" onClick={() => { setActionError(""); setEditor({ mode: "create" }); }}><IconPlus size={16} aria-hidden="true" />إضافة سؤال</button>}{may.import && <button type="button" className="eb-button is-small" onClick={onOpenImport}><IconUpload size={16} aria-hidden="true" />استيراد</button>}<IconButton label="تحديث" icon={<IconRefresh size={18} />} onClick={() => void refreshBank()} /></>} />
          <h2 ref={questionsHeadingRef} tabIndex={-1} className="eb-visually-hidden">قائمة الأسئلة</h2>
          <div className="eb-bank-toolbar">
            <div className="eb-search-field student-search-field">
              <IconSearch size={16} aria-hidden="true" />
              <input value={filters.q} onChange={e => setFilters(f => ({ ...f, q: e.target.value }))} placeholder="ابحث في نص السؤال أو الموضوع أو المعرّف" aria-label="ابحث في نص السؤال أو الموضوع أو المعرّف" />
            </div>
            <label className="eb-bank-filter" htmlFor={filterId + "-section"}>القسم
              <select id={filterId + "-section"} value={filters.section} onChange={e => setFilters(f => ({ ...f, section: e.target.value }))}><option value="">كل الأقسام</option>{SECTIONS.map(s => <option key={s} value={s}>{SECTION_LABELS[s]}</option>)}</select></label>
            <label className="eb-bank-filter" htmlFor={filterId + "-type"}>النوع
              <select id={filterId + "-type"} value={filters.type} onChange={e => setFilters(f => ({ ...f, type: e.target.value }))}><option value="">كل الأنواع</option>{PRESENTATION_TYPES.map(t => <option key={t} value={t}>{TYPE_LABELS[t]}</option>)}</select></label>
            <label className="eb-bank-filter" htmlFor={filterId + "-difficulty"}>الصعوبة
              <select id={filterId + "-difficulty"} value={filters.difficulty} onChange={e => setFilters(f => ({ ...f, difficulty: e.target.value }))}><option value="">كل المستويات</option>{["1", "2", "3", "4", "5"].map(d => <option key={d} value={d}>مستوى {d}</option>)}</select></label>
            <label className="eb-bank-filter" htmlFor={filterId + "-source"}>المصدر
              <select id={filterId + "-source"} value={filters.source} onChange={e => setFilters(f => ({ ...f, source: e.target.value }))}><option value="">كل المصادر</option>{(["official", "import", "manual"] as const).map(k => <option key={k} value={k}>{SOURCE_LABELS[k]}</option>)}</select></label>
            {filtered ? <button type="button" className="eb-button is-small" onClick={() => setFilters(EMPTY_FILTERS)}>مسح التصفية</button> : null}
          </div>
          {loading && <p className="eb-muted" role="status">جارٍ تحميل بنك الأسئلة...</p>}
          {loadError && <p className="platform-error" role="alert">{loadError} <button type="button" className="eb-button is-small" onClick={() => void refreshBank()}>إعادة المحاولة</button></p>}
          {!loading && !loadError && list.length === 0 && (
            <EmptyState title="لا توجد أسئلة في البنك بعد." description="أضف سؤالًا يدويًا أو استورد أسئلة من ملف." action={may.create ? <button type="button" className="eb-button is-primary is-small" onClick={() => setEditor({ mode: "create" })}><IconPlus size={16} aria-hidden="true" />إضافة سؤال</button> : undefined} />
          )}
          {!loading && !loadError && list.length > 0 && visible.length === 0 && <EmptyState compact title="لا توجد أسئلة مطابقة." description="جرّب كلمة بحث أخرى أو غيّر المرشحات." />}
          {!loading && !loadError && visible.length > 0 && (
            <div className="eb-bank-table-wrap">
              <table className="eb-bank-table">
                <thead><tr><th scope="col">السؤال</th><th scope="col">القسم</th><th scope="col">الموضوع</th><th scope="col">النوع</th><th scope="col">الصعوبة</th><th scope="col">المصدر</th><th scope="col">إجراءات</th></tr></thead>
                <tbody>
                  {visible.map(row => (
                    <tr key={row.id}>
                      <td><span className="eb-bank-text" title={row.text}>{row.text || "—"}</span><span className="eb-bank-id">{row.id}</span></td>
                      <td>{sectionLabel(row.section)}</td>
                      <td>{row.topic || "—"}</td>
                      <td>{typeLabel(row.presentationType)}</td>
                      <td className="eb-bank-num">{row.difficulty === null ? "—" : row.difficulty}</td>
                      <td><StatusBadge tone={row.official ? "neutral" : row.sourceKind === "manual" ? "success" : "info"}>{row.official ? <><IconLock size={12} aria-hidden="true" /> رسمي</> : sourceLabel(row.sourceKind)}</StatusBadge></td>
                      <td><div className="eb-row-actions">
                        <button type="button" className="eb-button is-quiet is-small" onClick={() => setPreview(row)}><IconEye size={14} aria-hidden="true" />معاينة</button>
                        {!row.official && may.edit && <button type="button" className="eb-button is-quiet is-small" onClick={() => { setActionError(""); setEditor({ mode: "edit", row }); }} disabled={busy}><IconEdit size={14} aria-hidden="true" />تعديل</button>}
                        {!row.official && may.edit && <button type="button" className="eb-button is-quiet is-small is-danger" onClick={() => void deleteQuestion(row)} disabled={busy}><IconTrash size={14} aria-hidden="true" />حذف</button>}
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {view === "exams" && (
        <section aria-labelledby="eb-bank-exams-title">
          <SectionHeader level={2} id="eb-bank-exams-title" title="الامتحانات المحفوظة" count={savedExams ? savedExams.length : undefined} description="الامتحانات التي حفظتها من باني الامتحان. الفتح يتابع التعديل في الباني."
            actions={<>{may.builder && <button type="button" className="eb-button is-primary is-small" onClick={onOpenBuilder}><IconBuilder size={16} aria-hidden="true" />إنشاء امتحان جديد</button>}<IconButton label="تحديث" icon={<IconRefresh size={18} />} onClick={() => void loadSavedExams()} /></>} />
          {savedExams === null && <p className="eb-muted" role="status">جارٍ تحميل الامتحانات المحفوظة...</p>}
          {savedError && <p className="platform-error" role="alert">{savedError}</p>}
          {savedExams !== null && savedExams.length === 0 && !savedError && <EmptyState title="لا توجد امتحانات محفوظة بعد." description="أنشئ امتحانًا في الباني واحفظه ليظهر هنا." action={may.builder ? <button type="button" className="eb-button is-primary is-small" onClick={onOpenBuilder}>إنشاء امتحان جديد</button> : undefined} />}
          {savedExams !== null && savedExams.length > 0 && (
            <ul className="eb-bank-exam-list">
              {savedExams.map(item => (
                <li key={item.blobName} className="eb-bank-exam-row" data-kind="saved">
                  <span className="eb-bank-exam-band" aria-hidden="true" />
                  <span className="eb-bank-exam-cover" aria-hidden="true"><IconBuilder size={20} /></span>
                  <div className="eb-bank-exam-main">
                    {/* BK1 (owner request 2026-12-17) — ease of use: the title opens the exam in the builder too (the same handler). */}
                    <h3 className="eb-bank-exam-title"><button type="button" className="eb-bank-exam-open" onClick={() => void onOpenSavedExam(item)} disabled={busy}>{item.title}</button></h3>
                    <p className="eb-bank-exam-meta">{item.questionCount} سؤال · {item.totalMarks} علامة · آخر حفظ: {fmtDate(item.savedAt)}</p>
                    <SubmissionStatus s={submissions ? latestSubmission(item.blobName) : null} />
                  </div>
                  <div className="eb-bank-exam-actions">
                    <button type="button" className="eb-button is-primary is-small" onClick={() => void onOpenSavedExam(item)} disabled={busy}><IconBuilder size={14} aria-hidden="true" />فتح في الباني</button>
                    {submissions && consent && item.kind === "structured" && (latestSubmission(item.blobName)?.status === "pending"
                      ? <button type="button" className="eb-button is-quiet is-small" onClick={() => void withdrawSubmission(latestSubmission(item.blobName) as LibrarySubmission)} disabled={busy}>سحب الإرسال</button>
                      : <button type="button" className="eb-button is-small" onClick={() => void sendToPlatformBank(item)} disabled={busy}><IconUpload size={14} aria-hidden="true" />{latestSubmission(item.blobName)?.status === "published" ? "إرسال نسخة محدَّثة" : "إرسال إلى بنك المنصة"}</button>)}
                    {may.save && <button type="button" className="eb-button is-quiet is-small is-danger" onClick={() => void deleteSavedExam(item)} disabled={busy}><IconTrash size={14} aria-hidden="true" />حذف</button>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {view === "library" && (
        <section aria-labelledby="eb-bank-library-title">
          <SectionHeader level={2} id="eb-bank-library-title" title="المكتبة الرسمية" count={catalog ? catalog.length : undefined} description="امتحانات رسمية مضمّنة مع التطبيق، للقراءة فقط. يمكنك فتح نسخة قابلة للتعديل في الباني." />
          {catalogLoading && <p className="eb-muted" role="status">جارٍ تحميل المكتبة...</p>}
          {catalogError && <p className="platform-error" role="alert">{catalogError}</p>}
          {catalog !== null && !catalogLoading && catalog.length === 0 && !catalogError && <EmptyState compact title="المكتبة الرسمية فارغة." />}
          {catalog !== null && catalog.length > 0 && (
            <ul className="eb-bank-exam-list">
              {catalog.map(item => (
                <li key={item.libraryItemId} className="eb-bank-exam-row" data-kind="library">
                  <span className="eb-bank-exam-band" aria-hidden="true" />
                  <span className="eb-bank-exam-cover" aria-hidden="true"><IconLock size={18} /></span>
                  <div className="eb-bank-exam-main">
                    <h3 className="eb-bank-exam-title">{item.title}</h3>
                    <p className="eb-bank-exam-meta">{item.questionCount} سؤال · {item.totalMarks} علامة</p>
                  </div>
                  <div className="eb-bank-meta"><StatusBadge tone="neutral"><IconLock size={12} aria-hidden="true" /> للقراءة فقط</StatusBadge>{item.publishable === false && <StatusBadge tone="warn">يحتاج مراجعة</StatusBadge>}</div>
                  <div className="eb-bank-exam-actions">
                    {may.builder && <button type="button" className="eb-button is-small" onClick={() => void openLibraryCopy(item)} disabled={busy}><IconBuilder size={14} aria-hidden="true" />فتح نسخة في الباني</button>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <Dialog open={preview !== null} title="معاينة السؤال" onClose={() => setPreview(null)} size="md"
        footer={<>{preview && !preview.official && may.edit && <button type="button" className="eb-button" onClick={() => { const row = preview; setPreview(null); setActionError(""); setEditor({ mode: "edit", row }); }}><IconEdit size={16} aria-hidden="true" />تعديل</button>}<button type="button" className="eb-button is-primary" onClick={() => setPreview(null)}>إغلاق المعاينة</button></>}>
        {preview && (
          <div className="eb-bank-preview">
            <div className="eb-bank-meta">
              <StatusBadge tone="info">{sectionLabel(preview.section)}</StatusBadge>
              <StatusBadge tone="neutral">{typeLabel(preview.presentationType)}</StatusBadge>
              <StatusBadge tone="neutral">صعوبة {preview.difficulty === null ? "—" : preview.difficulty}</StatusBadge>
              <StatusBadge tone={preview.official ? "neutral" : "success"}>{preview.official ? "رسمي — للقراءة فقط" : sourceLabel(preview.sourceKind)}</StatusBadge>
            </div>
            <p className="eb-bank-preview-text">{preview.text}</p>
            {preview.presentationType === "multipleChoice" && preview.options.length > 0 && (
              <ol className="eb-bank-options">{preview.options.map(o => <li key={o.value} className={correctOptionText(preview) === o.text && o.text ? "is-correct" : ""}>{o.text}{correctOptionText(preview) === o.text && o.text ? " (الإجابة الصحيحة)" : ""}</li>)}</ol>
            )}
            {(preview.presentationType === "fillBlank" || preview.presentationType === "wordBank") && (
              <>
                {preview.fields.length > 0
                  ? <ol className="eb-bank-options" aria-label="الفراغات">{preview.fields.map((f, i) => <li key={f.id || i}>{f.label || "الفراغ " + (i + 1)}: <b>{f.correct || (Array.isArray(preview.answer?.values) ? String((preview.answer.values as unknown[])[i] ?? "") : "") || "—"}</b></li>)}</ol>
                  : <p className="eb-bank-hint">لا توجد فراغات محددة — عدّل السؤال لإضافة الفراغات قبل استخدامه في امتحان.</p>}
                {preview.presentationType === "wordBank" && <p className="eb-bank-hint">بنك الكلمات: {preview.wordBank.length ? preview.wordBank.join(" · ") : "—"}</p>}
              </>
            )}
            {preview.presentationType === "open" && (
              <p className="eb-bank-hint">{Array.isArray(preview.answer?.values) && (preview.answer.values as unknown[]).length > 0 ? "الإجابات المقبولة: " + (preview.answer.values as unknown[]).map(String).join(" · ") : "التصحيح يدوي (لا توجد إجابة نموذجية)."}</p>
            )}
            <p className="eb-bank-hint">الموضوع: {preview.topic || "—"} · المعرّف: <span dir="ltr">{preview.id}</span>{preview.hasImage ? " · يحتوي صورة" : ""}</p>
          </div>
        )}
      </Dialog>

      {editor && <QuestionEditorDialog key={editor.mode === "edit" ? editor.row.id : "create"} mode={editor.mode} initial={editor.mode === "edit" ? inputFromRow(editor.row) : emptyInput()} topics={topics} busy={busy} serverError={actionError} onClose={() => { setEditor(null); setActionError(""); }} onSave={saveQuestion} />}
      {confirmDialog}
    </section>
  );
}

function QuestionEditorDialog({ mode, initial, topics, busy, serverError, onClose, onSave }: { mode: "create" | "edit"; initial: BankQuestionInput; topics: string[]; busy: boolean; serverError: string; onClose: () => void; onSave: (input: BankQuestionInput, requestKey: string) => Promise<void> }) {
  const [input, setInput] = useState<BankQuestionInput>(initial);
  const [errors, setErrors] = useState<string[]>([]);
  const [valuesText, setValuesText] = useState((initial.answer.values || []).join("\n"));
  const [wordBankText, setWordBankText] = useState(initial.wordBank.join("\n"));
  const [requestKey] = useState(newRequestKey);                                     // one key per form: retries reconcile, never duplicate
  const formId = "eb-bank-question-form";
  const textRef = useRef<HTMLTextAreaElement | null>(null);
  const listId = useId();
  const set = (patch: Partial<BankQuestionInput>) => setInput(prev => ({ ...prev, ...patch }));
  // Switching type rebuilds the structure the new type owns (options / blanks / word bank / accepted answers); the
  // incompatible structure of the previous type is dropped, never merged into the payload.
  function changeType(presentationType: BankPresentationType) { setInput(prev => structureForType(prev, presentationType)); }
  function assemble(): BankQuestionInput {
    const t = input.presentationType;
    if (t === "multipleChoice") return { ...input, fields: [], wordBank: [], answer: { correctOptionValue: input.answer.correctOptionValue || "" } };
    if (t === "fillBlank") return { ...input, options: [], wordBank: [], answer: {} };
    if (t === "wordBank") return { ...input, options: [], wordBank: parseWordBank(wordBankText), answer: {} };
    return { ...input, options: [], fields: [], wordBank: [], answer: { values: valuesText.split("\n").map(v => v.trim()).filter(Boolean) } };
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    const next = assemble();
    const found = validateInput(next);
    setErrors(found);
    if (found.length) return;
    void onSave(next, requestKey);
  }
  const blanks = input.presentationType === "fillBlank" || input.presentationType === "wordBank";
  const patchField = (i: number, patch: Partial<{ label: string; correct: string }>) => set({ fields: input.fields.map((f, k) => (k === i ? { ...f, ...patch } : f)) });
  const errorId = formId + "-errors";
  return (
    <Dialog open title={mode === "create" ? "إضافة سؤال إلى البنك" : "تعديل السؤال"} onClose={onClose} size="lg" initialFocusRef={textRef} describedBy={errors.length ? errorId : undefined}
      footer={<><button type="button" className="eb-button" onClick={onClose} disabled={busy}>إلغاء</button><button type="submit" form={formId} className="eb-button is-primary" disabled={busy}>{busy ? SAVE_LABELS.saving : mode === "create" ? "إضافة السؤال" : SAVE_LABELS.saveChanges}</button></>}>
      <form id={formId} className="eb-bank-form" onSubmit={submit} noValidate>
        {(errors.length > 0 || serverError) && (
          <ul id={errorId} className="eb-bank-form-errors" role="alert">{serverError && <li>{serverError}</li>}{errors.map(e => <li key={e}>{e}</li>)}</ul>
        )}
        <label>نص السؤال
          <textarea ref={textRef} value={input.text} onChange={e => set({ text: e.target.value })} aria-invalid={errors.includes("نص السؤال مطلوب.") ? true : undefined} />
        </label>
        <div className="eb-bank-form-grid">
          <label>القسم
            <select value={input.section} onChange={e => set({ section: e.target.value as BankSection })}>{SECTIONS.map(s => <option key={s} value={s}>{SECTION_LABELS[s]}</option>)}</select></label>
          <label>الموضوع
            <input value={input.topic} onChange={e => set({ topic: e.target.value })} list={listId} dir="auto" aria-invalid={errors.includes("الموضوع مطلوب.") ? true : undefined} />
            <datalist id={listId}>{topics.map(t => <option key={t} value={t} />)}</datalist></label>
          <label>الصعوبة (1–5)
            <select value={String(input.difficulty)} onChange={e => set({ difficulty: Number(e.target.value) })}>{[1, 2, 3, 4, 5].map(d => <option key={d} value={d}>{d}</option>)}</select></label>
          <label>نوع السؤال
            <select value={input.presentationType} onChange={e => changeType(e.target.value as BankPresentationType)}>{PRESENTATION_TYPES.map(t => <option key={t} value={t}>{TYPE_LABELS[t]}</option>)}</select></label>
        </div>
        {input.presentationType === "multipleChoice" ? (
          <fieldset className="eb-bank-form" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="eb-bank-hint">الخيارات — اختر الإجابة الصحيحة</legend>
            {input.options.map((o, i) => (
              <div key={o.value} className="eb-bank-option-row">
                <input type="radio" name="eb-bank-correct" aria-label={"الخيار " + (i + 1) + " هو الإجابة الصحيحة"} checked={input.answer.correctOptionValue === o.value} onChange={() => set({ answer: { correctOptionValue: o.value } })} />
                <input value={o.text} aria-label={"نص الخيار " + (i + 1)} onChange={e => set({ options: input.options.map((x, k) => (k === i ? { ...x, text: e.target.value } : x)) })} />
                <IconButton label={"حذف الخيار " + (i + 1)} icon={<IconTrash size={16} />} disabled={input.options.length <= 2} onClick={() => { const options = input.options.filter((_, k) => k !== i); set({ options, answer: { correctOptionValue: options.some(x => x.value === input.answer.correctOptionValue) ? input.answer.correctOptionValue : "" } }); }} />
              </div>
            ))}
            <div><button type="button" className="eb-button is-small" disabled={input.options.length >= 12} onClick={() => set({ options: [...input.options, { value: nextOptionValue(input.options), text: "" }] })}><IconPlus size={14} aria-hidden="true" />إضافة خيار</button></div>
          </fieldset>
        ) : blanks ? (
          <fieldset className="eb-bank-form" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="eb-bank-hint">{input.presentationType === "wordBank" ? "الفراغات — لكل فراغ عنوان وإجابة صحيحة يختارها الطالب من بنك الكلمات" : "الفراغات — لكل فراغ عنوان وإجابة صحيحة يكتبها الطالب"}</legend>
            {input.fields.map((f, i) => (
              <div key={f.id} className="eb-bank-field-row">
                <input value={f.label} aria-label={"عنوان الفراغ " + (i + 1)} placeholder={"الفراغ " + (i + 1)} onChange={e => patchField(i, { label: e.target.value })} dir="auto" />
                <input value={f.correct} aria-label={"الإجابة الصحيحة للفراغ " + (i + 1)} placeholder="الإجابة الصحيحة" onChange={e => patchField(i, { correct: e.target.value })} dir="auto" aria-invalid={errors.includes("الفراغ " + (i + 1) + " بلا إجابة صحيحة.") ? true : undefined} />
                <IconButton label={"حذف الفراغ " + (i + 1)} icon={<IconTrash size={16} />} disabled={input.fields.length <= 1} onClick={() => set({ fields: input.fields.filter((_, k) => k !== i) })} />
              </div>
            ))}
            <div><button type="button" className="eb-button is-small" disabled={input.fields.length >= 20} onClick={() => set({ fields: [...input.fields, newField()] })}><IconPlus size={14} aria-hidden="true" />إضافة فراغ</button></div>
            {input.presentationType === "wordBank" && (
              <label>بنك الكلمات (كلمة في كل سطر — يجب أن يحتوي الإجابة الصحيحة لكل فراغ مع كلمات مشتِّتة)
                <textarea value={wordBankText} onChange={e => setWordBankText(e.target.value)} dir="auto" aria-invalid={errors.some(x => x.includes("بنك الكلمات")) ? true : undefined} />
              </label>
            )}
          </fieldset>
        ) : (
          <label>الإجابات المقبولة (سطر لكل إجابة، اتركها فارغة للتصحيح اليدوي)
            <textarea value={valuesText} onChange={e => setValuesText(e.target.value)} dir="auto" />
          </label>
        )}
      </form>
    </Dialog>
  );
}
function nextOptionValue(options: { value: string }[]): string {
  const letters = "abcdefghijkl";
  for (const l of letters) if (!options.some(o => o.value === l)) return l;
  return "o" + (options.length + 1);
}

// Tadris+ P6-F — the state of an exam's latest «إرسال إلى بنك المنصة», in words (a withdrawn or superseded one says nothing).
function SubmissionStatus({ s }: { s: LibrarySubmission | null }) {
  if (!s) return null;
  if (s.status === "pending") return <p className="eb-bank-exam-meta"><StatusBadge tone="info">قيد مراجعة المالك</StatusBadge></p>;
  if (s.status === "published") return <p className="eb-bank-exam-meta"><StatusBadge tone="success">{s.editedByOwner ? "نُشر في بنك المنصة بتعديلات من المالك" : "نُشر في بنك المنصة"}</StatusBadge></p>;
  if (s.status === "declined") return <p className="eb-bank-exam-meta"><StatusBadge tone="danger">رُفض</StatusBadge> <span>{s.reason ? "السبب: " + s.reason : ""}</span></p>;
  return null;
}
