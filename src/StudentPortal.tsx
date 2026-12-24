import { lazy, Suspense, useContext, useEffect, useRef, useState } from "react";
import { useAutoRefresh } from "./ui/useAutoRefresh";
import StudentExamPage from "./StudentExamPage";
import StudentShell from "./shell/StudentShell";
import StudentMobileNav from "./shell/StudentMobileNav";
import { scrollToStudentSection } from "./shell/studentQuickNav";
import SubNav from "./ui/SubNav";
import { studentViews, viewFromHash, viewHash, viewHeading, isStudentViewHash, type StudentView } from "./student/portalViews";
import type { StudentProjectDrill, StudentProjectDrillOutcome, StudentProjectTarget } from "./projects/studentProjectDrill";
import StudentProjectPanel from "./projects/StudentProjectPanel";
import type { ProjectEvaluationBrief } from "./projects/projectEvaluation";
import type { FeedPost, ReactionId } from "./achievements";
import SectionHeader from "./ui/SectionHeader";
import { lazyWithRetry } from "./lazyWithRetry";
import EmptyState from "./ui/EmptyState";
import { usePrefersReducedMotion } from "./ui/usePrefersReducedMotion";
import StudentIdentityCard from "./student/StudentIdentityCard";
import StudentKpiStrip from "./student/StudentKpiStrip";
import "./student/student-portal-v2.css";
import "./student/student-portal-cards.css";   // SP1 — the toned student cards (owner request 2026-12-17)
import NowSection from "./student/NowSection";
import StudentProgressSection from "./student/StudentProgressSection";
import StudentGradebook from "./student/StudentGradebook";
import StudentBagrutPage, { StudentBagrutEntry } from "./student/StudentBagrut";   // BGR6 — «بطاقتي في البجروت»; BGR19 — the «بجروتي+» view
import { useStudentBagrut } from "./student/useStudentBagrut";
import StudentVolunteerPanel, { StudentVolunteerTodayCard } from "./student/StudentVolunteer";   // TV6 — «تطوعي» (owner decision ق15)
import { useStudentVolunteer } from "./student/useStudentVolunteer";
import StudentLessons from "./student/StudentLessons";   // Tadris+ TU1 — «حصصي» (tutoring classes only)
import StudentLearningMaterials, { type StudentLearningCourse } from "./student/StudentLearningMaterials";
import StudentAssignmentCard from "./student/StudentAssignmentCard";
import AchievementFeed from "./student/AchievementFeed";
import AvatarPickerDialog from "./student/AvatarPickerDialog";
import InstallAppCard from "./pwa/InstallAppCard";
import MessagePushCard from "./pwa/MessagePushCard";
import StudentGamesPage from "./games/StudentGamesPage";
import StudentMessagesPage, { type StudentMessagesTab } from "./messages/StudentMessagesPage";
import { fetchNotificationCenter, fetchNotificationCounts, markNotificationEventRead, isMessageNotification, isAssignmentRoute, isProjectNotification, projectNoticeTarget, type NotificationItem, type NotificationCounts } from "./notifications/notificationsClient";
import type { NotificationCounts as BellCounts } from "./notifications/NotificationBell";
import { FILTERS, groupTasks, matchesFilter, medalsFor, nowItems, sortTaskFirst, type PortalFilter } from "./student/portalPresentation";
import { normalizeStrength } from "./student/strengthPresentation";
import { stageVisual } from "./studentStageVisuals";
import { normalizeRecognition } from "./student/recognitionPresentation";
import type { Dashboard, Detail, Summary } from "./student/types";
import StudentTodayHub from "./student/today/StudentTodayHub";
import { selectTodayContinue, type TodayContinue } from "./student/today/todayPriority";
import { loadReaderPosition, saveReaderPosition } from "./student/today/readerPosition";
import { NETWORK_ERROR_TEXT, errorText, safeJson, userFacingMessage } from "./userFacingErrors";
import { SchoolBadgeContext } from "./shell/schoolContext";

// Tadris+ P11-A fix — the student's open classes from the dashboard (home first). Kept so a student in more than one class sees each
// task's class on its card (`multiClass`), and so «حصصي» is read only for a tutoring class (TU1). Only well-formed entries are kept;
// a dashboard without the list (an older API) leaves it undefined: one class, no class line, no lessons request.
function dashboardClasses(raw: unknown): Dashboard["classes"] {
  if (!Array.isArray(raw)) return undefined;
  return raw.filter((c): c is NonNullable<Dashboard["classes"]>[number] => !!c && typeof c === "object" && typeof (c as { classId?: unknown }).classId === "string" && (c as { classId: string }).classId !== "")
    .map(c => ({ classId: c.classId, name: String(c.name || ""), grade: String(c.grade || ""), schoolYear: String(c.schoolYear || ""), shared: c.shared === true, ...(c.tutoring === true ? { tutoring: true as const } : {}) }));
}

type Props = { token: string; displayName: string; onLogout: () => void };

// Class Learning Materials: the student's Reader (the shared LearningReader behind a restricted content API) is
// code-split so opening the portal never loads the Reader or any book body — only «فتح المادة» does.
const StudentReader = lazy(lazyWithRetry(() => import("./student/StudentReader"), "student-reader"));

/**
 * Student Portal (UX-7a — mobile-first, actionable-first). Hierarchy: who am I → what should I do now →
 * how am I progressing → all assignments/results → my projects → achievements. Data and session rules are
 * unchanged: exactly one /api/student-dashboard read (the ONLY session authority: its 401 logs out), one
 * optional achievement-feed read and the optional project panel's own read; a POST happens only for an
 * explicit action (avatar, share toggle, reaction). Everything shown (grading, dashboard state, finalized-only
 * average, medals, personal rank) is derived from the server payload — never from a raw score.
 */
export default function StudentPortal({ token, displayName, onLogout }: Props) {
  // Tadris+ P4-C — the school of the student's teacher (owner decision §19.8), provided by App; null = nothing shown.
  const school = useContext(SchoolBadgeContext);
  const [data, setData] = useState<Dashboard | null>(null), [loading, setLoading] = useState(true), [error, setError] = useState(""), [detail, setDetail] = useState<Detail | null>(null), [busy, setBusy] = useState(false);
  const reducedMotion = usePrefersReducedMotion();
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false), [avatarSaving, setAvatarSaving] = useState(false);
  const [feed, setFeed] = useState<FeedPost[]>([]), [feedError, setFeedError] = useState(""), [shareSaving, setShareSaving] = useState(false);
  const [filter, setFilter] = useState<PortalFilter>("all");
  // The learning course currently open in the Reader (its published module ids as re-validated at open time).
  const [readerCourse, setReaderCourse] = useState<StudentLearningCourse | null>(null);
  // Phase 9A — «أكمل من حيث توقفت»: the page the Reader opens on (only when the hub continues a reading position;
  // every other open starts the book as before), and the released courses the materials panel reported (its one read).
  const [readerInitialPageId, setReaderInitialPageId] = useState<string | undefined>(undefined);
  // Phase L.2 — a unit chosen in «موادي التعليمية»: the Reader opens at that unit (no page id → its first page).
  const [readerInitialModuleId, setReaderInitialModuleId] = useState<string | undefined>(undefined);
  const [courses, setCourses] = useState<StudentLearningCourse[] | null>(null);
  // UX-S2 (docs/enterprise-ux-student-s2.md) — the portal's five views, each with its #/s/<view> link. Every section stays mounted
  // (the hidden views keep their state and their own reads exactly as before); only the chosen view is shown. «المشاريع» is
  // offered once the project panel's own read says the student has a project (null = not answered yet).
  const [projectsAvailable, setProjectsAvailable] = useState<boolean | null>(null);
  const [view, setView] = useState<StudentView>(() => (typeof window === "undefined" ? "today" : viewFromHash(window.location.hash, true, true, true)));
  // Phase 9B — the projects' evaluation brief for the Today Hub chip (from the project panel's own single read).
  const [projectEvaluation, setProjectEvaluation] = useState<ProjectEvaluationBrief[] | null>(null);
  // Phase 12D — the one-shot «open this exact project» intent for the project panel (identifiers only; the panel owns
  // the project data). Every request takes a new sequence number, so the newest wins and the same project can be asked
  // for again; it is cleared once the panel reports it, on a new session and whenever the main view is left.
  const [projectDrill, setProjectDrill] = useState<StudentProjectDrill | null>(null);
  const projectDrillSeq = useRef(0);
  // The dedicated Educational Games destination (a full-view swap, like the Reader/exam) — opened from the shell.
  const [gamesOpen, setGamesOpen] = useState(false);
  // BGR6 — «بطاقتي في البجروت»: the student's own Bagrut card (apart from «علاماتي»). Read once when the portal opens; a student of
  // no Bagrut cohort has no card, so neither the entry nor the view exists for them.
  // BGR19 (owner decision 2026-12-09) — the card is the highlighted view «بجروتي+», right after «التقدم» (no longer a page over the portal).
  const bagrut = useStudentBagrut(token);
  // TV6 — «تطوعي» (owner decision ق15, docs/enterprise-volunteer-tv-plan.md §5.11): a sixth view after «المشاريع», offered only when
  // the server says the student's home class is in a volunteer center (GET /api/student-volunteer). Read once when the portal opens.
  const volunteer = useStudentVolunteer(token);
  // Phase 5C — the dedicated «الرسائل» destination (same full-view swap); it owns its own small polling lifecycle.
  const [messagesOpen, setMessagesOpen] = useState(false);
  // Phase 5D — unread messages badge (AUXILIARY: its failure, including a 401, never logs out — the dashboard stays the
  // only session authority; a failure keeps the last-good badge). Rides the portal's silent refresh cycle.
  const [messagesUnread, setMessagesUnread] = useState<{ total: number; capped: boolean }>({ total: 0, capped: false });
  // Tadris+ P7-B1 — whether the student's teacher offers messaging (the server's `services`, with every unified count snapshot;
  // until the first snapshot — or from an older API — the service is offered, as before).
  const [messagesService, setMessagesService] = useState(true);
  // Tadris+ P7-B2 — the games open to the student's teacher (`services.games`; null until known → every game, as before).
  const [openGames, setOpenGames] = useState<string[] | null>(null);
  // Phase 6C — the tab the Messages view opens on («الرسائل» → direct; a notification → its own stream).
  const [messagesTab, setMessagesTab] = useState<StudentMessagesTab>("direct");
  // Phase 6C/6D — the notification center's preview data (AUXILIARY like the badges: a failure keeps the last-good items
  // and never logs out). `items: null` = not loaded yet / invalidated.
  const [notif, setNotif] = useState<{ items: NotificationItem[] | null; loading: boolean; error: string }>({ items: null, loading: false, error: "" });
  const [notifOpen, setNotifOpen] = useState(false);
  // Phase 6D — TWO counts, both server snapshots: `messagesUnread` («الرسائل», message-only — Phase 5D) above, and the bell's
  // UNIFIED counts («الإشعارات» = messages + non-message events) here. The bell count is only ever set from a unified server
  // snapshot (/api/student-notifications) — never from the Messages page's message-only counts, never by arithmetic.
  const [bellCounts, setBellCounts] = useState<BellCounts | null>(null);
  // A small, non-fatal message after a notification could not be routed (e.g. «لم تعد هذه المادة متاحة»).
  const [notice, setNotice] = useState("");
  const [highlightPostId, setHighlightPostId] = useState("");
  // ONE ordering for every unread snapshot — the badge poll, the notification read (items + count from one server
  // snapshot) and the Messages page's counts: each takes the next sequence number when it STARTS, and a snapshot is
  // applied only if nothing that started later has already been applied. So a slow/stale response can never resurrect
  // an older count, and a preview becomes current ONLY together with its own count: once a newer snapshot applied,
  // an older preview (count AND items) is dropped. A newer count-only snapshot also drops the cached preview items,
  // which it has made stale (the next open loads fresh ones; they are never shown as current meanwhile).
  // `notifSeq` additionally invalidates in-flight previews (return from Messages, session change); `alive` drops
  // everything after unmount (logout).
  const unreadSeq = useRef(0), unreadApplied = useRef(0), notifSeq = useRef(0), alive = useRef(true), notifOpenRef = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { notifOpenRef.current = notifOpen; }, [notifOpen]);
  const headers = { "x-student-token": token, Authorization: "Bearer " + token };
  const strengthDirtyRef = useRef(false);

  // `silent` = a background auto-refresh (interval / focus / visibility). A silent refresh must NOT flip the portal
  // back to the blocking "جارٍ تحميل حسابك..." spinner (which hides all content) and must NOT wipe the currently
  // shown dashboard on a transient failure — it silently swaps in fresh data on success, preserves the last-good
  // data on failure, and clears any stale error banner once a refresh succeeds. The initial/manual load (silent
  // omitted → false) keeps its exact previous behaviour. The 401 → onLogout session authority is preserved in BOTH
  // modes: /api/student-dashboard is still the only session authority, so a revoked session logs out even in the
  // background (never a silent zombie session).
  // Phase 11B — every load takes a sequence number when it STARTS; a response is applied only if no later-started load
  // has already applied one (the initial/manual load and the Reader-return reload run beside the auto-refresh, whose
  // single-flight guard only covers its own triggers). A 401 is honoured whatever its order: session authority first.
  const dashSeq = useRef(0), dashApplied = useRef(0);
  async function load({ silent = false }: { silent?: boolean } = {}) {
    const seq = ++dashSeq.current;
    if (!silent) { setLoading(true); setError(""); }
    try {
      const r = await fetch("/api/student-dashboard", { headers }), j = ((await safeJson<any>(r)) || {}) as any;   // Batch 5 (F2): a non-JSON body never hides the status
      if (r.status === 401) { onLogout(); return; }
      if (seq < dashApplied.current) return;                                         // an older response: a newer one is shown
      if (!r.ok || !j.student || !j.stats) throw new Error(userFacingMessage(j.error, r.status, "تعذر تحميل صفحة الطالب."));
      dashApplied.current = seq;
      setData({ student: j.student, classroom: j.classroom || null, assignments: j.assignments || [], stats: j.stats, strength: normalizeStrength(j.strength), recognition: normalizeRecognition(j.recognition), study: j.study && typeof j.study === "object" ? { lastActivity: j.study.lastActivity || null } : undefined, classes: dashboardClasses(j.classes) });
      if (silent) setError("");   // a successful background refresh clears any stale error banner
    } catch (e) { if (!silent && seq >= dashApplied.current) setError(errorText(e, NETWORK_ERROR_TEXT)); }   // silent failure: keep last-good data, no flicker; a superseded load's failure is not reported over newer data
    finally { if (!silent) setLoading(false); }
  }
  // OPTIONAL/auxiliary panel. Its failure — including a 401 — must NEVER end the authenticated session:
  // only the PRIMARY /api/student-dashboard request (load()) is the session authority and may call
  // onLogout. Any failure here degrades this panel locally (no feed) and leaves the portal intact. This
  // mirrors StudentProjectPanel (fix a3761c8) so a secondary widget can't bounce a valid student to login.
  async function loadFeed({ silent = false }: { silent?: boolean } = {}) {
    try {
      const r = await fetch("/api/achievement-feed", { headers });
      // On a background (silent) refresh, a transient failure must NOT clear the currently shown feed — leave the
      // last-good posts in place (no flicker) and try again next cycle. The initial/manual load is unchanged.
      if (!r.ok) { if (!silent) { setFeed([]); setFeedError(r.status === 401 ? "" : "تعذر تحميل إنجازات الصف."); } console.warn("[student-portal] achievement feed unavailable (" + r.status + ")"); return; }
      const j = await r.json() as any;
      if (!j.ok) { if (!silent) setFeed([]); return; }
      setFeed(j.posts || []); setFeedError("");
    } catch { if (!silent) setFeed([]); console.warn("[student-portal] achievement feed request failed"); }
  }
  /**
   * Apply the unread snapshot of request `seq` — only when no later-started snapshot was applied already. Returns
   * whether it applied. A count-only snapshot (`withItems` false) makes the cached preview items stale → they are
   * dropped (an in-flight newer preview still applies when it lands; loading state is left to it).
   */
  // `unified` = the server's unified counts of the SAME snapshot (absent for the Messages page's message-only counts: the
  // «الرسائل» badge updates at once, the bell keeps its last server total until the next unified snapshot — never a guess).
  function applyUnread(seq: number, u: { total: number; capped: boolean }, withItems = false, unified: NotificationCounts | null = null): boolean {
    if (!alive.current || seq <= unreadApplied.current) return false;
    unreadApplied.current = seq;
    setMessagesUnread(u);
    if (unified) setBellCounts({ bell: unified.bell, events: unified.events, messages: u });
    if (unified && unified.services) { setMessagesService(unified.services.messages); if (unified.services.games) setOpenGames(unified.services.games); }
    else setBellCounts(prev => (prev ? { ...prev, messages: u } : prev));
    if (!withItems) setNotif(prev => (prev.items === null && !prev.error ? prev : { ...prev, items: null, error: "" }));
    return true;
  }
  const messageCount = (c: NotificationCounts) => ({ total: c.messages.totalUnread, capped: c.messages.totalCapped });
  // Phase 6D — ONE lightweight unified count read (both badges from one server snapshot). A failure — including a 401 —
  // keeps the last-good badges and never logs out.
  async function loadMessagesUnread() {
    const seq = ++unreadSeq.current;
    try {
      const c = await fetchNotificationCounts(token);
      applyUnread(seq, messageCount(c), false, c);
    } catch { /* keep the last-good badges */ }
  }
  // Phase 6C/6D — the notification center's read: recent unified items + the SAME server counts (one request).
  // READ-ONLY (never marks anything read). A failure — including a 401 — keeps the last-good items and shows a small
  // error in the panel; the dashboard stays the only session authority.
  async function loadNotifications() {
    const seq = ++unreadSeq.current, mine = ++notifSeq.current;
    setNotif(prev => ({ ...prev, loading: true }));
    try {
      const n = await fetchNotificationCenter(token);
      if (!alive.current || mine !== notifSeq.current) return;           // a newer read (or an invalidation) owns the panel
      if (!applyUnread(seq, messageCount(n.counts), true, n.counts)) {
        // A newer authoritative snapshot applied after this read started: its items are stale and never become current.
        setNotif(prev => ({ ...prev, loading: false }));
        if (notifOpenRef.current) void loadNotifications();               // an open panel reloads (bounded: needs a newer writer)
        return;
      }
      setNotif({ items: n.items, loading: false, error: "" });
    } catch {
      if (!alive.current || mine !== notifSeq.current) return;
      setNotif(prev => ({ ...prev, loading: false, error: "تعذر تحديث الإشعارات حاليًا." }));
    }
  }
  /** The preview no longer matches the server's read state (the student read messages): drop it and any in-flight read. */
  function invalidateNotifications() {
    notifSeq.current += 1;
    setNotif({ items: null, loading: false, error: "" });
  }
  /**
   * Phase 6D — acknowledge ONE non-message event server-side (never a message: those are acknowledged by the Messages
   * page). The response carries FRESH server counts (never `total - 1`), applied under the same ordering as every other
   * snapshot. A failure keeps the last-good badges (the event simply stays unread).
   */
  async function acknowledgeEvent(id: string) {
    const seq = ++unreadSeq.current;
    try {
      const c = await markNotificationEventRead(token, id);
      applyUnread(seq, messageCount(c), false, c);
    } catch { /* keep the last-good badges */ }
  }
  /** Route an assignment-related notification through the dashboard's server-validated assignment list. */
  function routeAssignment(assignmentId: string) {
    const summary = data?.assignments.find(a => a.assignmentId === assignmentId);
    if (!summary) { setNotice("هذا الواجب لم يعد متاحًا."); return; }
    if (summary.availability === "scheduled") {
      setNotice("لم يُفتح هذا الواجب بعد. سيظهر في «المهام والواجبات» عند موعد فتحه.");
      setFilter("all");
      goView("tasks", null);                                                          // UX-S2: the card lives in «الواجبات»
      window.setTimeout(() => { const el = document.getElementById("eb-sp-task-" + assignmentId); el?.scrollIntoView?.({ block: "center", behavior: reducedMotion ? "auto" : "smooth" }); el?.focus?.(); }, 0);
      return;
    }
    void open(summary);                                                  // /api/student-assignment stays the authority
  }
  /** Re-validate a learning-material notification against the CURRENT entitlement before opening the Reader.
   *  Phase 9A: with `pageId` (the Today Hub's continuation) the Reader opens on that page; otherwise as before. */
  async function routeMaterial(courseId: string, moduleId: string, pageId?: string, atModule = false) {
    // BGR58: asked for far down the page — the refusal is said at its top, so the student is taken there
    const refuse = (text: string) => { setNotice(text); if (atModule) window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" }); };
    try {
      const r = await fetch("/api/student-learning-materials", { headers });
      const j = await r.json().catch(() => ({})) as { ok?: boolean; materials?: StudentLearningCourse[] };
      if (!r.ok || !j.ok) { refuse("تعذر فتح المادة التعليمية حاليًا."); return; }      // incl. 401 → never a logout here
      const course = (j.materials || []).find(c => c.courseId === courseId && c.modules.some(m => m.moduleId === moduleId));
      if (!course) { refuse("لم تعد هذه المادة متاحة."); return; }
      setCourses(j.materials || []);
      setReaderInitialPageId(pageId || undefined);
      setReaderInitialModuleId(atModule ? moduleId : undefined);                       // BGR58: the unit the teacher chose
      setReaderCourse(course);
      window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
    } catch { refuse("تعذر فتح المادة التعليمية حاليًا."); }
  }
  /** Phase 9A — the hero's ONE action hands the chosen continuation to the portal's EXISTING flows (nothing new). */
  function continueToday(item: TodayContinue) {
    setNotice("");
    if (item.assignmentId) { routeAssignment(item.assignmentId); return; }              // live attempt / assignment → the exam page
    if ((item.type === "reader" || item.type === "study") && item.courseId && item.moduleId) { void routeMaterial(item.courseId, item.moduleId, item.pageId); return; }
    if (item.type === "project") {
      if (item.projectCode) routeProject(item.projectCode);                             // Phase 12D: the exact project
      else goView("projects");                                                          // no code: the projects view
    }
  }
  /** Phase 12D — ask the (already mounted) project panel to open `projectCode` from its OWN response. No read here. */
  function routeProject(projectCode: string, target?: StudentProjectTarget) {
    goView("projects", null);                                                         // UX-S2: the view first; the drill places focus
    setProjectDrill({ seq: ++projectDrillSeq.current, projectCode, ...(target ? { target } : {}) });
  }
  /** The panel resolved drill `seq`. Only the newest request acts (an older report is ignored). */
  function projectDrillConsumed(seq: number, outcome: StudentProjectDrillOutcome) {
    if (seq !== projectDrillSeq.current) return;
    setProjectDrill(prev => (prev && prev.seq === seq ? null : prev));
    if (outcome !== "opened") setNotice(outcome === "failed" ? "تعذر فتح المشروع حاليًا. حاول مرة أخرى لاحقًا." : "هذا المشروع لم يعد متاحًا.");
    scrollToStudentSection("eb-sp-projects-title", reducedMotion);                      // the opened detail / the list (no-op if absent)
  }
  /**
   * UX-S2 — open a view: the link becomes #/s/<view> (a history entry, so the back button returns), the page goes to its top and
   * focus moves to the view's heading. With `target` the student lands on that element of the view instead (former scroll
   * actions: a KPI, a notification…); `null` = the caller places focus itself (the project drill).
   */
  function goView(next: StudentView, target?: string | null) {
    setView(next);
    if (next === "bagrut") bagrut.reload();                                          // BGR19: opening «بجروتي+» reads the card afresh
    if (typeof window !== "undefined" && window.location.hash !== viewHash(next)) window.history.pushState(window.history.state, "", viewHash(next));
    if (target === null) return;
    window.setTimeout(() => {
      if (target) { scrollToSection(target); return; }
      window.scrollTo({ top: 0, behavior: "auto" });
      const h = document.getElementById(viewHeading(next));
      if (h) { if (!h.hasAttribute("tabindex")) h.setAttribute("tabindex", "-1"); h.focus?.({ preventScroll: true }); }
    }, 0);
  }
  function scrollToSection(id: string) {
    window.setTimeout(() => { const el = document.getElementById(id); el?.scrollIntoView?.({ block: "start", behavior: reducedMotion ? "auto" : "smooth" }); el?.focus?.(); }, 0);
  }
  /** Bring the student to their achievement and focus the post the teacher recognized (no second achievement model). */
  function routeRecognition(postId: string) {
    setHighlightPostId(postId);
    goView("progress", null);                                                         // UX-S2: the achievements live in «التقدم»
    window.setTimeout(() => {
      const post = document.getElementById("eb-sp-post-" + postId);
      const target = post || document.getElementById("eb-sp-feed-title");
      target?.scrollIntoView?.({ block: "center", behavior: reducedMotion ? "auto" : "smooth" });
      post?.focus?.();
    }, 0);
  }
  /** A bell selection: messages → the Messages page (it acknowledges); an event → acknowledged here, then routed. */
  function selectNotification(item: NotificationItem) {
    setNotice("");
    if (isMessageNotification(item)) { openMessages(item.type === "announcement" ? "announcements" : "direct"); return; }
    setNotifOpen(false);
    if (item.unread) void acknowledgeEvent(item.id);
    if (item.type === "learning_module_published") { void routeMaterial(item.courseId, item.moduleId); return; }
    if (item.type === "bagrut_material") { goView("bagrut", "eb-sbg-exams"); return; }   // BGR58: beside the exam, in the card
    if (item.type === "teacher_reaction" || item.type === "teacher_note") { routeRecognition(item.postId); return; }
    if (isProjectNotification(item)) { routeProject(item.projectCode, projectNoticeTarget(item)); return; }   // Phase PN1
    if (item.type === "lesson_reminder" || item.type === "lesson_changed") { goView("tasks", null); return; }   // TU11: a change, too   // Tadris+ TU7 — «حصصي» lives in «الواجبات»
    if (isAssignmentRoute(item)) routeAssignment(item.assignmentId);
  }
  // UX-S2 — the back / forward buttons (and a pasted link) move between views; another surface's hash is not ours.
  useEffect(() => {
    function onPop() {
      if (!isStudentViewHash(window.location.hash) && window.location.hash) return;
      const next = viewFromHash(window.location.hash, true, true, true);
      setView(next);
      window.setTimeout(() => {
        window.scrollTo({ top: 0, behavior: "auto" });
        const h = document.getElementById(viewHeading(next));
        if (h) { if (!h.hasAttribute("tabindex")) h.setAttribute("tabindex", "-1"); h.focus?.({ preventScroll: true }); }
      }, 0);
    }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  // A new session (token) starts clean: every in-flight count/preview of the previous one is dropped.
  useEffect(() => {
    unreadApplied.current = unreadSeq.current;
    notifSeq.current += 1;
    setMessagesUnread({ total: 0, capped: false });
    setBellCounts(null);
    setNotice("");
    setNotif({ items: null, loading: false, error: "" });
    setCourses(null); setReaderInitialPageId(undefined);                                  // Phase 9A: no hub state crosses sessions
    setProjectDrill(null);                                                                // Phase 12D: no drill crosses sessions
    void load(); void loadFeed(); void loadMessagesUnread();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);
  // Phase 1 auto-refresh: while the student sits on the MAIN portal, silently re-pull the dashboard (the single
  // source of teacher-controlled state) every 15s, and immediately on window focus / return to a visible tab, so
  // teacher-side changes appear without logout/login and without a full reload. DISABLED inside any sub-view that
  // owns its own state (the Reader `readerCourse`, an open exam/detail `detail`) or the avatar modal
  // (`avatarPickerOpen`), so a background swap never disturbs them; on returning to the main view it re-enables.
  // The lightweight, session-neutral achievement feed rides the same cycle (its 401 is already swallowed).
  const autoRefreshEnabled = !readerCourse && !detail && !avatarPickerOpen && !gamesOpen && !messagesOpen;
  // Same cadence for the bell: while its panel is open the notification read (items + the same counts) replaces the
  // badge-only read — never both, and nothing extra while it is closed.
  useAutoRefresh(() => { void loadFeed({ silent: true }); void (notifOpen ? loadNotifications() : loadMessagesUnread()); return load({ silent: true }); }, { intervalMs: 15000, enabled: autoRefreshEnabled });

  /** Open the dedicated Messages view on `tab` (the ordinary «الرسائل» entry → the default direct conversation). */
  function openMessages(tab: StudentMessagesTab) {
    setNotifOpen(false);
    setMessagesTab(tab);
    setMessagesOpen(true);
    window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
  }

  async function pickAvatar(avatarId: string) {
    if (avatarSaving) return;
    setAvatarSaving(true);
    try {
      const r = await fetch("/api/student-profile", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify({ action: "setAvatar", avatarId }) }), j = ((await safeJson<any>(r)) || {}) as any;   // Batch 5 (F2): a non-JSON body never hides the status
      if (r.status === 401) { onLogout(); return; }
      if (!r.ok || !j.ok) throw new Error(userFacingMessage(j.error, r.status, "تعذر تحديث الأيقونة."));
      setData(prev => prev ? { ...prev, student: { ...prev.student, avatarId: j.avatarId } } : prev);
      setAvatarPickerOpen(false);
    } catch (e) { setError(errorText(e, "تعذر تحديث الأيقونة.")); }
    finally { setAvatarSaving(false); }
  }
  async function toggleShareAchievements() {
    if (shareSaving || !data) return;
    const next = !(data.student.shareAchievements !== false);
    setShareSaving(true);
    try {
      const r = await fetch("/api/student-profile", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify({ action: "setShareAchievements", share: next }) }), j = ((await safeJson<any>(r)) || {}) as any;   // Batch 5 (F2): a non-JSON body never hides the status
      if (r.status === 401) { onLogout(); return; }
      if (!r.ok || !j.ok) throw new Error(userFacingMessage(j.error, r.status, "تعذر تحديث الإعداد."));
      setData(prev => prev ? { ...prev, student: { ...prev.student, shareAchievements: j.shareAchievements } } : prev);
    } catch (e) { setError(errorText(e, "تعذر تحديث الإعداد.")); }
    finally { setShareSaving(false); }
  }
  // Reacting hits the SAME optional achievement-feed endpoint, so a 401 here also degrades locally
  // (feature unavailable) and never logs the student out — the primary dashboard governs the session.
  async function react(postId: string, reaction: ReactionId) {
    try {
      const r = await fetch("/api/achievement-feed", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify({ action: "react", postId, reaction }) }), j = ((await safeJson<any>(r)) || {}) as any;   // Batch 5 (F2): a non-JSON body never hides the status
      if (r.status === 401) { setFeedError(""); return; }
      if (!r.ok || !j.ok) throw new Error(userFacingMessage(j.error, r.status, "تعذر إرسال ردّ الفعل."));
      setFeed(prev => prev.map(p => p.postId === postId ? { ...p, reactionCounts: j.reactionCounts, myReaction: j.myReaction } : p));
    } catch (e) { setFeedError(errorText(e, "تعذر إرسال ردّ الفعل.")); }
  }
  async function open(item: Summary) {
    if (item.availability === "scheduled") return;
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/student-assignment/" + encodeURIComponent(item.assignmentId), { headers }), j = ((await safeJson<any>(r)) || {}) as any;   // Batch 5 (F2): a non-JSON body never hides the status
      if (r.status === 401) { onLogout(); return; }
      if (!r.ok || !j.assignment) throw new Error(userFacingMessage(j.error, r.status, "تعذر فتح الواجب."));
      setDetail(j.assignment);
      window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" }); // UX-8b — reduced-motion aware
    } catch (e) { setError(errorText(e, "تعذر فتح الواجب.")); }
    finally { setBusy(false); }
  }

  // Full-screen Reader over the portal (same swap pattern as the exam page); back returns to the portal.
  // Phase 12D — leaving the main view (Reader / exam / Messages / Games) drops any unconsumed project drill: it never
  // replays when the student comes back (the panel remounts with a fresh read).
  if (projectDrill && ((readerCourse && data) || (detail && data) || messagesOpen || gamesOpen)) setProjectDrill(null);
  if (readerCourse && data) {
    return (
      <Suspense fallback={<p className="eb-muted eb-sp-status" role="status">جارٍ فتح المادة التعليمية...</p>}>
        <StudentReader
          courseId={readerCourse.courseId}
          bookTools={readerCourse.studentTools}
          bookColumns={readerCourse.traceColumns}
          allowedModuleIds={readerCourse.modules.map(m => m.moduleId)}
          token={token}
          initialPageId={readerInitialPageId}
          initialModuleId={readerInitialModuleId}
          studentId={data.student.userId}
          onPageChange={pageId => saveReaderPosition(data.student.userId, { courseId: readerCourse.courseId, pageId })}
          onTrainingSubmitted={() => { strengthDirtyRef.current = true; }}
          onStudyPointsEarned={() => { strengthDirtyRef.current = true; }}
          onExit={() => {
            setReaderCourse(null); setReaderInitialPageId(undefined); setReaderInitialModuleId(undefined);
            window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
            // A graded training (T/F — the SAME bucket as the Training Library) or a study point inside the Reader changes
            // the server's Strength → ONE silent authoritative dashboard reload on return (never per page, never a full
            // page refresh, never while the Reader is open); the stage shown is the server's new stage.
            if (strengthDirtyRef.current) { strengthDirtyRef.current = false; void load({ silent: true }); }
          }}
        />
      </Suspense>
    );
  }
  if (detail && data) return <StudentExamPage token={token} assignment={detail} studentName={data.student.displayName || displayName} className={data.classroom ? data.classroom.name + (data.classroom.grade ? " · " + data.classroom.grade : "") : ""} onLogout={onLogout} onBack={() => { setDetail(null); void load(); }} />;
  // Dedicated Educational Games destination (full-view swap, same pattern as the Reader/exam); back returns to the portal.
  // Dedicated Messages destination (Phase 5C): a messaging failure degrades inside that view; this portal's
  // /api/student-dashboard refresh stays the only session authority when the student comes back.
  // Phase 6C — the Messages view's counts (its own polls and mark responses) are fresher than anything the portal
  // started before: they take a new sequence number, so an older in-flight portal read can never overwrite them.
  if (messagesOpen) return <StudentMessagesPage token={token} initialTab={messagesTab}
    onOpenProject={link => { setMessagesOpen(false); invalidateNotifications(); void loadMessagesUnread(); routeProject(link.projectCode, link.target === "form" ? "form" : "project"); }} onUnreadChange={u => applyUnread(++unreadSeq.current, { total: u.totalUnread, capped: u.totalCapped })} onBack={() => { setMessagesOpen(false); invalidateNotifications(); void loadMessagesUnread(); window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" }); }} />;
  if (gamesOpen) return <StudentGamesPage token={token} openGames={openGames ?? undefined} onBack={() => { setGamesOpen(false); window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" }); }} />;

  const stats = data?.stats;
  const medals = data ? medalsFor(data.assignments) : [];
  // Unified Strength: the 25-stage path (stage number, within-stage points, percent, next stage) is the SERVER's value
  // in `dashboard.strength` (exams + practice + study + projects), only shaped/labelled here — the client never
  // derives a stage from a total. No payload → the progress section shows an explicit "unavailable" state.
  const strength = data?.strength ?? null;
  const stageGroup = strength ? stageVisual(strength.stageNumber).group.id : null;
  const averageFinalized = stats && stats.averageFinalized !== null && stats.averageFinalized !== undefined ? Number(stats.averageFinalized) : null;
  const ordered = data ? sortTaskFirst(data.assignments) : [];
  const visible = ordered.filter(item => matchesFilter(item, filter));
  // Tadris+ P11-A — a student in more than one class (two teachers): every task card names its class.
  const multiClass = (data?.classes?.length || 0) > 1;
  const now_ = data ? nowItems(data.assignments) : { actionable: [], upcoming: [] };
  const now = Date.now();
  // Phase 9A — the ONE continuation for the hero (pure, deterministic; see todayPriority.ts). The Reader marker is read
  // for THIS student's server-issued userId only, so another student's page on the same device is never offered.
  const todayContinue = data ? selectTodayContinue({ assignments: data.assignments, now, readerPosition: loadReaderPosition(data.student.userId), studyLastActivity: data.study?.lastActivity ?? null, courses, projects: strength?.projects ?? [] }) : null;
  const latestFinal = data ? data.assignments.filter(a => a.latestResult && a.latestResult.resultsVisible !== false && (a.gradingStatus || a.latestResult.gradingStatus) === "final").sort((a, b) => Date.parse(b.latestResult!.submittedAt) - Date.parse(a.latestResult!.submittedAt))[0] : undefined;
  const todayProgress = { stageNumber: strength ? strength.stageNumber : null, stageCount: strength ? strength.stageCount : 25, medals: data?.recognition ? data.recognition.medals.total : medals.length, finalized: stats ? Number(stats.finalized || 0) : 0, latest: latestFinal && latestFinal.latestResult ? { title: latestFinal.title, percentage: Number(latestFinal.latestResult.percentage) } : null };

  // Phase 12C — the phone quick navigation belongs to the ORDINARY main portal only: it exists once the sections it
  // points at are rendered, and never on the exam / Reader / Messages / Games views (they return above, without it).
  // It stays mounted but hidden under the avatar picker (a screen-takeover dialog), keeping its active item.
  // UX-S2 — the view shown: «المشاريع» without a project (the panel's read said so) falls back to «اليوم».
  // TV6 — «تطوعي» without a center (the server's answer) falls back to «اليوم» too; until the answer, nothing is shown in its place.
  const hasVolunteer = Boolean(volunteer.data);
  // BGR19 — «بجروتي+» exists only with a card: once the session's read says there is none (or the homeroom was removed since), the
  // view falls back to «اليوم»; until the first answer, nothing is shown in its place.
  const hasBagrut = Boolean(bagrut.card);
  const shown: StudentView = (view === "projects" && projectsAvailable === false) || (view === "volunteer" && volunteer.available === false) || (view === "bagrut" && bagrut.ready && !bagrut.card) ? "today" : view;
  const unavailableViews: StudentView[] = projectsAvailable ? [] : ["projects"];
  const quickNav = !loading && data && stats ? <StudentMobileNav active={shown} onSelect={v => goView(v)} unavailable={unavailableViews} hidden={avatarPickerOpen} volunteer={hasVolunteer} bagrut={hasBagrut} /> : undefined;
  const viewProps = (v: StudentView) => ({ className: "eb-sp-view is-" + v, "data-view": v, hidden: shown !== v });

  return (
    <StudentShell quickNav={quickNav} school={school} sessionToken={token} studentName={data?.student.displayName || displayName} className={data?.classroom?.name || ""} onLogout={onLogout} onOpenGames={openGames && openGames.length === 0 ? undefined : () => { setGamesOpen(true); window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" }); }} onOpenMessages={messagesService ? () => openMessages("direct") : undefined} messagesUnread={messagesService ? messagesUnread : undefined} notifications={{
      items: notif.items, counts: bellCounts, loading: notif.loading, error: notif.error,
      onOpenChange: next => { setNotifOpen(next); if (next) void loadNotifications(); },
      onSelect: selectNotification,
      onOpenMessages: messagesService ? () => openMessages("direct") : undefined,
      onRetry: () => void loadNotifications()
    }}>
      <div className="eb-sp eb-sp-v2">
        {/* Phase 21E V2 — the first load shows the page's shape (decorative skeleton) under the same status line. */}
        {loading && !data && (
          <div className="eb-sp-skeleton" aria-hidden="true">
            <span className="eb-sp-skel is-hero" /><span className="eb-sp-skel is-kpi" /><span className="eb-sp-skel is-kpi" /><span className="eb-sp-skel is-kpi" /><span className="eb-sp-skel is-kpi" />
            <span className="eb-sp-skel is-panel" /><span className="eb-sp-skel is-panel" />
          </div>
        )}
        {loading && <p className="eb-muted eb-sp-status" role="status">جارٍ تحميل حسابك...</p>}
        {busy && <p className="eb-muted eb-sp-status" role="status">جارٍ فتح الواجب...</p>}
        {error && <div className="platform-error" role="alert">{error}</div>}
        {/* Phase 21E V2 — the dashboard itself failed (no data to show): offer one explicit retry of the same read. */}
        {error && !loading && !data && (
          <div className="eb-sp-retry">
            <button type="button" className="eb-button is-primary" onClick={() => void load()}>إعادة المحاولة</button>
          </div>
        )}
        {notice && <div className="platform-notice eb-sp-notice" role="status">{notice}<button type="button" className="eb-notif-retry" onClick={() => setNotice("")}>إغلاق</button></div>}
        {!loading && data && stats && (
          <>
            {/* UX-S2 — the views (≥ 768px: this bar; phones: the bottom bar). Every view stays mounted; the hidden ones are inert. */}
            <SubNav label="أقسام بوابة الطالب" className="eb-sp-viewnav" currentId={shown} onSelect={id => goView(id as StudentView)}
              groups={[{ items: studentViews(hasVolunteer, hasBagrut).filter(v => v.key !== "projects" || projectsAvailable).map(v => ({ id: v.key, label: v.label, ...(v.key === "bagrut" ? { emphasis: true } : {}), ...(v.key === "tasks" && now_.actionable.length ? { count: now_.actionable.length, countLabel: "تحتاج إجراءً" } : {}) })) }]} />
            <AvatarPickerDialog open={avatarPickerOpen} current={data.student.avatarId} saving={avatarSaving} photoManaged={!!data.student.profilePhoto} onPick={pickAvatar} onClose={() => setAvatarPickerOpen(false)} />
            <div {...viewProps("today")}>
              <StudentIdentityCard student={data.student} classroom={data.classroom} displayName={displayName} stageGroup={stageGroup} token={token} onChangeAvatar={() => setAvatarPickerOpen(true)} />
              <StudentKpiStrip
                kpis={{ actionable: now_.actionable.length, inProgress: Number(stats.inProgress || 0), pendingReview: Number(stats.pendingReview || 0), averageFinalized, stageNumber: strength ? strength.stageNumber : null, stageCount: strength ? strength.stageCount : 25 }}
                onOpenNow={() => goView("today", "eb-sp-now-title")} onOpenTasks={() => goView("tasks")} onOpenProgress={() => goView("progress")}
              />
              <StudentTodayHub continueItem={todayContinue} busy={busy} onContinue={continueToday} messagesUnread={messagesUnread} onOpenMessages={messagesService ? () => openMessages("direct") : undefined} progress={todayProgress} onOpenProgress={() => goView("progress")} onOpenTasks={() => goView("tasks")}
                projectEvaluation={projectEvaluation} onOpenProjects={() => goView("projects")} />
              <StudentVolunteerTodayCard data={volunteer.data} onOpen={() => goView("volunteer")} />
              <NowSection actionable={now_.actionable} upcoming={now_.upcoming} busy={busy} onOpen={open} />
              <InstallAppCard />
              <MessagePushCard token={token} />
            </div>
            <div {...viewProps("learning")}>
              <StudentLearningMaterials token={token} onCoursesChange={setCourses} onOpen={(course, moduleId) => { setReaderInitialPageId(undefined); setReaderInitialModuleId(moduleId); setReaderCourse(course); window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" }); }} />
            </div>
            <div {...viewProps("tasks")}>
              {data.classes?.some(c => c.tutoring) && <StudentLessons token={token} onOpenAssignment={id => { const item = data.assignments.find(a => a.assignmentId === id); if (item) void open(item); }} />}
              <section className="eb-sp-panel eb-sp-tasks-panel" aria-labelledby="eb-sp-tasks-title">
                <SectionHeader level={2} id="eb-sp-tasks-title" title="المهام والواجبات" count={visible.length} description="كل واجباتك ونتائجك؛ ما يحتاج إجراءً يظهر أولًا." />
                <div className="eb-sp-filters" role="group" aria-label="تصفية المهام">
                  {FILTERS.map(f => <button key={f.key} type="button" className="eb-chip-button" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>{f.label}</button>)}
                </div>
                <div className="student-assignment-list">
                  {/* UX-S3 (docs/enterprise-ux-student-s3.md §2.1): «الكل» in groups with headings; any other filter is one group already. */}
                  {visible.length > 0 && filter === "all" && (
                    <div className="eb-sp-task-groups">
                      {groupTasks(visible).map(g => (
                        <div key={g.key} className={"eb-sp-task-group is-" + g.key} role="group" aria-labelledby={"eb-sp-task-group-" + g.key}>
                          <h3 id={"eb-sp-task-group-" + g.key} className="eb-sp-task-group-title">{g.label}<span className="eb-sp-task-group-count">{g.items.length}</span></h3>
                          <ul className="eb-sp-tasks">
                            {g.items.map(item => <li key={item.assignmentId} id={"eb-sp-task-" + item.assignmentId} tabIndex={-1}><StudentAssignmentCard item={item} busy={busy} onOpen={open} now={now} showClass={multiClass} /></li>)}
                          </ul>
                        </div>
                      ))}
                    </div>
                  )}
                  {visible.length > 0 && filter !== "all" && (
                    <ul className="eb-sp-tasks">
                      {visible.map(item => <li key={item.assignmentId} id={"eb-sp-task-" + item.assignmentId} tabIndex={-1}><StudentAssignmentCard item={item} busy={busy} onOpen={open} now={now} showClass={multiClass} /></li>)}
                    </ul>
                  )}
                  {!data.assignments.length && <EmptyState title="لا توجد مهام منشورة الآن" description="عندما يرسل المعلم واجبًا إلى صفك سيظهر هنا تلقائيًا." />}
                  {!!data.assignments.length && !visible.length && <EmptyState compact title="لا توجد مهام في هذا التصنيف" description="جرّب تصنيفًا آخر." />}
                </div>
              </section>
            </div>
            <div {...viewProps("progress")}>
              <StudentProgressSection medals={medals} strength={strength} recognition={data?.recognition ?? null} averageFinalized={averageFinalized}
                nextStep={{ actionable: now_.actionable.length, onOpenTasks: () => goView("tasks"), onOpenLearning: () => goView("learning") }} />
              <StudentGradebook token={token} />
              <StudentBagrutEntry card={bagrut.card} onOpen={() => goView("bagrut")} />
              <AchievementFeed highlightPostId={highlightPostId} posts={feed} error={feedError} shareOn={data.student.shareAchievements !== false} shareSaving={shareSaving} now={now} onToggleShare={toggleShareAchievements} onReact={(postId, reaction) => void react(postId, reaction)} />
            </div>
            {hasBagrut && bagrut.card && (
              <div {...viewProps("bagrut")}>
                <StudentBagrutPage card={bagrut.card} stale={bagrut.stale} token={token} onOpenMaterial={(courseId, moduleId) => { setNotice(""); void routeMaterial(courseId, moduleId, undefined, true); }} embedded />
              </div>
            )}
            <div {...viewProps("projects")}>
              <StudentProjectPanel token={token} contributions={strength?.projects ?? []} onEvaluationChange={setProjectEvaluation} drill={projectDrill} onDrillConsumed={projectDrillConsumed} onAvailableChange={setProjectsAvailable} />
            </div>
            {hasVolunteer && (
              <div {...viewProps("volunteer")}>
                <StudentVolunteerPanel state={volunteer} />
              </div>
            )}
          </>
        )}
      </div>
    </StudentShell>
  );
}
