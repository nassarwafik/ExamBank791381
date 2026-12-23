import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import SectionHeader from "../ui/SectionHeader";
import StatusBadge from "../ui/StatusBadge";
import { IconBook, IconChevronBack } from "../icons";
import { LEARNING_COURSES, findLearningCourse, type LearningCourse } from "./catalog";
import { hasCourseContent, loadCourseManifest } from "./content/registry";
import { batchFirstPageId, flattenPageRefs } from "./content/navigation";
import type { LearningCourseManifest } from "./content/types";
import { arabicCount, AVAILABLE_BOOKS, LESSONS, SECTIONS } from "./arabicCount";
import CourseIcon from "./courseIcons";
import { createTrainingClient, teacherTrainingHeaders } from "./training/trainingClient";
import { createStudyClient } from "./study/studyClient";
import type { CodeRunAccess } from "./run/runClient";
import { createClassReadingClient, type ClassReadingClient } from "./classReading/classReadingClient";
import { createContentApi, registryContentApi } from "./reader/readerContentApi";
import ClassReadingPanel from "./classReading/ClassReadingPanel";
import "./learning.css";
import "./learning-library-premium.css";
import "./learning-library-cards.css";
import "./learning-course-home.css";
import { lazyWithRetry } from "../lazyWithRetry";
import LibrarySearch from "./search/LibrarySearch";
import { clearLearningRoute, parseLearningRoute, writeLearningRoute, type LearningRoute } from "./learningRoute";
import "./search/learning-library-search.css";
import { useCan } from "../shell/teacherAccessContext";
import { studentIdFromToken } from "../student/exam/answerJournal";
import { deviceDataOwner } from "../student/deviceData";
import { LAB_IMAGE_CAPABILITY, LabImageContext, teacherLabImageReader } from "../studentTools/labImageContext";

// The interactive reader (hosted by the shared Reader-plus-training wrapper) is code-split so it and the content
// layer it pulls never weigh down the library view.
const LearningReaderWithTraining = lazy(lazyWithRetry(() => import("./training/LearningReaderWithTraining"), "learning-reader-with-training"));

type View =
  | { kind: "library" }
  | { kind: "course"; courseId: string }
  // `initialPageId` is the Course-Overview section shortcut (a canonical pageId). Absent → «بدء القراءة»: the
  // Reader opens from its canonical beginning. Each reader open is a fresh mount, so a shortcut is never stale.
  | { kind: "reader"; courseId: string; initialPageId?: string; fromSearch?: boolean };

/**
 * Learning Materials (المواد التعليمية). Local state only (no router): the library of course cards, a course
 * overview (eight high-level sections), and the interactive Reader. Opening the library/overview issues ZERO
 * backend requests; the overview of a readable course loads only the course's code-split MANIFEST chunk (the same one
 * the Reader needs) for the section lesson counts and page ranges — never a module body or the Reader chunk. The Reader
 * performs no backend request for CONTENT (only code-split content imports). With a teacher token the overview also
 * offers «قراءة صفوفي» (Phase L.4), which issues its class requests only once the teacher opens it. With a
 * teacher token the Reader additionally reads the trainings list once (Learning Practice) so the teacher can
 * preview and solve T01–T04 regardless of class publication; without a token it stays fully local.
 */
export default function LearningMaterialsPage({ token }: { token?: string } = {}) {
  // Phase L.2 — the view lives in the URL fragment (learningRoute.ts): every view change is a history entry, Back / Forward
  // replay them, a page turn inside the Reader replaces the current entry, and a reload or a shared link opens the same
  // place. The fragment is removed when the teacher leaves Learning Materials.
  const [view, setViewState] = useState<View>(() => viewFromRoute(readRoute()));
  const setView = useCallback((next: View) => {
    setViewState(next);
    writeLearningRoute(routeFromView(next), "push");
  }, []);
  useEffect(() => {
    const onPop = () => setViewState(viewFromRoute(readRoute()));
    window.addEventListener("popstate", onPop);
    writeLearningRoute(routeFromView(viewFromRoute(readRoute())), "replace");     // normalise a malformed / unknown link
    return () => { window.removeEventListener("popstate", onPop); clearLearningRoute(); };
  }, []);
  const onReaderPage = useCallback((courseId: string, pageId: string) => writeLearningRoute({ kind: "reader", courseId, pageId }, "replace"), []);
  const course = view.kind === "library" ? undefined : findLearningCourse(view.courseId);
  const client = useMemo(() => (token ? createTrainingClient(teacherTrainingHeaders(token)) : null), [token]);
  // Phase L.3 — the teacher preview reads the book exactly as a student does: in-page exercises are judged by the SAME
  // server study authority (a teacher's answers are judged and never stored), so the page shows the student's study line.
  const study = useMemo(() => (token ? createStudyClient(teacherTrainingHeaders(token)) : null), [token]);
  // 899371 P8 — «جرّب الكود» in the teacher preview (a run is never stored). B4 — the teacher's own «✓ حُلَّ» marks on this device are
  // kept under the teacher's opaque owner (deviceData.ts; "teacher:" + the account id, which no student id can equal: a student id
  // never holds ":"); an unreadable token keeps none.
  const codeRun = useMemo<CodeRunAccess | null>(() => {
    if (!token) return null;
    const sub = studentIdFromToken(token);
    return { headers: teacherTrainingHeaders(token), ...(sub ? { learner: deviceDataOwner("teacher:" + sub) } : {}) };
  }, [token]);
  // Phase L.4 — the book page's «قراءة صفوفي» panel (teacher only; it issues no request until the teacher opens it).
  const classReading = useMemo(() => (token ? createClassReadingClient(teacherTrainingHeaders(token)) : null), [token]);
  // Phase L.6a — the Reader's module bodies come from the API with the teacher's session (any module of the book).
  const contentApi = useMemo(() => (token ? createContentApi(teacherTrainingHeaders(token)) : registryContentApi), [token]);
  // Phase 21E L3-B — whole-course search ("all") is a TEACHER capability: this page is mounted only inside the
  // authenticated teacher app, and it is enabled only with the teacher session token present. The student portal never
  // reaches this page; its Reader searches exactly its released modules.
  const teacherSearch = Boolean(token);
  // AUTO-I1 (docs/enterprise-automata-image-i1.md) — «آلة من صورة» in the book's automata lab: offered from THIS page only (the
  // teacher's), with the teacher's session, when the teacher's access shows the paid capability. Presentation only: the server asks
  // the session and the capability for every picture. The student portal's reader and an exam never provide a reader of pictures.
  const mayReadPictures = useCan()(LAB_IMAGE_CAPABILITY);
  const labImage = useMemo(() => (token && mayReadPictures ? teacherLabImageReader(teacherTrainingHeaders(token)) : null), [token, mayReadPictures]);
  // Tadris+ P5-A2 — with a teacher session the library offers only the courses the SERVER says this teacher may use now
  // (/api/learning-materials-catalog: published in the owner's catalog and within the teacher's entitlement). Presentation only:
  // every content route refuses on its own. No answer (or a failure) → the list as before; the server still decides.
  // Read once, and only while the library itself is shown (the course page and the Reader make no extra request).
  const [allowedCourses, setAllowedCourses] = useState<Set<string> | null>(null);
  const onLibrary = view.kind === "library";
  useEffect(() => {
    if (!token || !onLibrary || allowedCourses) return;
    let live = true;
    void fetch("/api/learning-materials-catalog", { headers: teacherTrainingHeaders(token), cache: "no-store" })
      .then(async r => {
        if (!live || !r.ok) return;
        const j = (await r.json().catch(() => null)) as { ok?: boolean; courses?: { courseId?: unknown }[] } | null;
        if (live && j && j.ok === true && Array.isArray(j.courses)) setAllowedCourses(new Set(j.courses.map(c => String(c.courseId))));
      })
      .catch(() => { /* the list stays as it is; the server still refuses what is not allowed */ });
    return () => { live = false; };
  }, [token, onLibrary, allowedCourses]);
  // Library search + filters survive opening a result in the Reader and coming back («العودة إلى نتائج البحث»).
  const [searchActive, setSearchActive] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [subject, setSubject] = useState("");
  const [grade, setGrade] = useState("");

  // Open the Reader at a Course-Overview section's first canonical page. The section→pageId mapping lives in the
  // manifest (batches + reading order), which is the SAME code-split chunk the Reader is about to load — so this
  // triggers no extra eager bundle. A batch with no page is shown as «قريبًا» by the overview and is not openable; a
  // failed manifest load opens the book's canonical beginning, and the Reader then surfaces any genuine load error itself.
  const openSection = useCallback(async (courseId: string, batchId: string) => {
    try {
      const manifest = await loadCourseManifest(courseId);
      setView({ kind: "reader", courseId, initialPageId: batchFirstPageId(manifest, batchId) ?? undefined });
    } catch {
      setView({ kind: "reader", courseId });
    }
  }, [setView]);

  if (course && view.kind === "reader") {
    const initialPageId = view.initialPageId;
    return (
      // `.eb-lm-reader` is the Learning-Materials-only desktop inset root (learning.css); the Reader itself is shared
      // with the student portal and stays untouched. `embedded`: the teacher shell already owns the page's <main>, so
      // the Reader's content column renders as a <div> (no nested <main>).
      <div className="eb-lm-reader">
        <Suspense fallback={<p className="eb-muted" role="status">جارٍ فتح القارئ التفاعلي...</p>}>
          <LabImageContext.Provider value={labImage}>
          <LearningReaderWithTraining
            courseId={course.id}
            api={contentApi}
            initialPageId={initialPageId}
            onExit={() => setView(view.fromSearch ? { kind: "library" } : { kind: "course", courseId: course.id })}
            exitLabel={view.fromSearch ? "العودة إلى نتائج البحث" : "العودة إلى نظرة الكتاب"}
            client={client}
            study={study}
            codeRun={codeRun}
            actor="teacher"
            onPageChange={pageId => onReaderPage(course.id, pageId)}
            embedded
            searchScope={teacherSearch ? "all" : undefined}
          />
          </LabImageContext.Provider>
        </Suspense>
      </div>
    );
  }

  if (course) {
    return (
      <CourseOverview
        key={course.id}
        course={course}
        canRead={hasCourseContent(course.id)}
        onBack={() => setView({ kind: "library" })}
        onStartReading={() => setView({ kind: "reader", courseId: course.id })}
        onOpenSection={batchId => { void openSection(course.id, batchId); }}
        classReading={classReading}
      />
    );
  }

  const subjects = [...new Set(LEARNING_COURSES.map(c => c.subject))];
  const grades = [...new Set(LEARNING_COURSES.flatMap(courseGrades))];
  const matchesFilters = (c: LearningCourse) => (!subject || c.subject === subject) && (!grade || courseGrades(c).includes(grade));
  const availableCourses = LEARNING_COURSES.filter(c => c.status === "available").filter(c => !allowedCourses || allowedCourses.has(c.id)).filter(matchesFilters);
  const upcomingCourses = LEARNING_COURSES.filter(c => c.status === "coming-soon").filter(matchesFilters);
  const searchableCourses = availableCourses.filter(c => hasCourseContent(c.id));
  return (
    <section className="eb-lm eb-lm-premium-library" aria-labelledby="eb-lm-title">
      <div className="eb-lm-library-hero">
        <p className="eb-lm-library-eyebrow">مكتبة التعلّم التفاعلي</p>
        <SectionHeader
          level={2}
          id="eb-lm-title"
          title="المواد التعليمية"
          description="كتب ومواد تعليمية تفاعلية تساعد الطلاب على الفهم والتدريب خطوة بخطوة."
        />
        <p className="eb-lm-library-count">{arabicCount(availableCourses.length, AVAILABLE_BOOKS)}</p>
      </div>
      <div className="eb-lm-filters" role="group" aria-label="تصفية المكتبة">
        <label className="eb-lm-filter">
          <span className="eb-lm-filter-label">المادة</span>
          <select className="eb-lm-filter-select" value={subject} onChange={e => setSubject(e.target.value)}>
            <option value="">كل المواد</option>
            {subjects.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <label className="eb-lm-filter">
          <span className="eb-lm-filter-label">الصف</span>
          <select className="eb-lm-filter-select" value={grade} onChange={e => setGrade(e.target.value)}>
            <option value="">كل الصفوف</option>
            {grades.map(g => <option key={g} value={g}>{g}</option>)}
          </select>
        </label>
      </div>
      {teacherSearch && (
        <LibrarySearch
          courses={searchableCourses}
          active={searchActive}
          onActivate={() => setSearchActive(true)}
          query={searchQuery}
          onQueryChange={setSearchQuery}
          onOpen={hit => setView({ kind: "reader", courseId: hit.courseId, initialPageId: hit.pageId, fromSearch: true })}
        />
      )}
      {availableCourses.length === 0 && upcomingCourses.length === 0 && (
        <p className="eb-muted eb-lm-filter-empty" role="status">لا توجد كتب تطابق التصفية المختارة.</p>
      )}
      <ul className="eb-lm-grid" aria-label="الكتب والمواد التعليمية المتاحة">
        {availableCourses.map(c => (
          <li key={c.id}>
            <CourseCard course={c} onOpen={() => setView({ kind: "course", courseId: c.id })} />
          </li>
        ))}
      </ul>
      {upcomingCourses.length > 0 && (
        <section className="eb-lm-upcoming" aria-labelledby="eb-lm-upcoming-title">
          <h3 id="eb-lm-upcoming-title">قريبًا في المكتبة</h3>
          <ul className="eb-lm-grid">
            {upcomingCourses.map(c => (
              <li key={c.id}><CourseCard course={c} onOpen={() => {}} /></li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}

function readRoute(): LearningRoute | null {
  try { return typeof location !== "undefined" ? parseLearningRoute(location.hash) : null; } catch { return null; }
}

/** A route → the page's view. An unknown book is the library; the reader needs a book with content. */
function viewFromRoute(route: LearningRoute | null): View {
  if (!route || route.kind === "library") return { kind: "library" };
  const course = findLearningCourse(route.courseId);
  if (!course || course.status !== "available") return { kind: "library" };
  if (route.kind === "course" || !hasCourseContent(course.id)) return { kind: "course", courseId: course.id };
  return { kind: "reader", courseId: course.id, initialPageId: route.pageId };
}

function routeFromView(view: View): LearningRoute {
  if (view.kind === "library") return { kind: "library" };
  if (view.kind === "course") return { kind: "course", courseId: view.courseId };
  return { kind: "reader", courseId: view.courseId, pageId: view.initialPageId };
}

/** A course's grade labels from the catalog's free-text field («الصف العاشر / الحادي عشر» → two grades). */
function courseGrades(course: LearningCourse): string[] {
  const parts = course.grades.split("/").map(g => g.trim()).filter(Boolean);
  const prefix = parts.find(g => g.startsWith("الصف ")) ? "الصف " : "";
  return parts.map(g => (prefix && !g.startsWith(prefix) ? prefix + g : g));
}

/** One product entry in the library grid. BC1: a toned card whose round cover shows the book's topic (catalog `icon`, `tone`). */
function CourseCard({ course, onOpen }: { course: LearningCourse; onOpen: () => void }) {
  const available = course.status === "available";
  const headingId = "eb-lm-card-" + course.id;
  return (
    <article className="eb-lm-card eb-lm-book" data-tone={course.tone} aria-labelledby={headingId}>
      <div className="eb-lm-book-band" aria-hidden="true" />
      <div className="eb-lm-book-id">
        <div className="eb-lm-cover" aria-hidden="true">
          <CourseIcon icon={course.icon} size={36} />
          {course.badgeIcon && <span className="eb-lm-cover-badge"><CourseIcon icon={course.badgeIcon} size={14} /></span>}
        </div>
        <StatusBadge tone={available ? "success" : "neutral"} className="eb-lm-book-status">{available ? "متاح" : "قريبًا"}</StatusBadge>
      </div>
      <div className="eb-lm-card-body">
        <p className="eb-lm-card-eyebrow">كتاب {course.code ?? course.id}</p>
        <h3 id={headingId} className="eb-lm-card-title">{course.title}</h3>
        <p className="eb-lm-card-desc">{course.description}</p>
        <dl className="eb-lm-meta">
          <div><dt>المادة</dt><dd>{course.subject}</dd></div>
          <div><dt>الصفوف</dt><dd>{course.grades}</dd></div>
          {course.author && <div><dt>المؤلّف</dt><dd>{course.author}</dd></div>}
          <div><dt>العام الدراسي</dt><dd>{course.year}</dd></div>
        </dl>
        <div className="eb-lm-card-foot">
          <span className="eb-lm-book-sections">{arabicCount(course.overviewBatches.length, SECTIONS)}</span>
          <button type="button" className="eb-button is-primary eb-lm-cta" onClick={onOpen} disabled={!available}>
            فتح الكتاب
            <IconChevronBack size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}

/** Course overview: identity + a short intro + the eight high-level content sections, and the reader entry point. */
function CourseOverview({ course, canRead, onBack, onStartReading, onOpenSection, classReading = null }: { course: LearningCourse; canRead: boolean; onBack: () => void; onStartReading: () => void; onOpenSection: (batchId: string) => void; classReading?: ClassReadingClient | null }) {
  const [manifest, setManifest] = useState<LearningCourseManifest | null>(null);
  // Phase L.0 — the section details come from the manifest chunk; its load is visible (a status line) and a failure is
  // an alert with a retry instead of a silently detail-less list. The rows stay usable meanwhile: a section opened
  // before the manifest arrives (or after it failed) falls back to the Reader's canonical beginning, as before.
  const [manifestState, setManifestState] = useState<"loading" | "ready" | "error">(canRead ? "loading" : "ready");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!canRead) return;
    let active = true;
    loadCourseManifest(course.id).then(result => {
      if (active) { setManifest(result); setManifestState("ready"); }
    }).catch(() => { if (active) { setManifest(null); setManifestState("error"); } });
    return () => { active = false; };
  }, [course.id, canRead, attempt]);
  const sectionStats = useMemo(() => {
    if (!manifest) return new Map<string, { lessons: number; first: number; last: number } | null>();
    const flat = flattenPageRefs(manifest);
    return new Map((manifest.batches ?? []).map(batch => {
      const ids = new Set(batch.moduleIds);
      const pages = flat.filter(entry => ids.has(entry.module.id));
      const lessons = new Set(pages.map(entry => entry.lesson.id)).size;
      return [batch.id, pages.length ? { lessons, first: pages[0].index + 1, last: pages[pages.length - 1].index + 1 } : null] as const;
    }));
  }, [manifest]);
  // The details stay visible text inside the button; aria-describedby makes a screen reader announce them after the
  // short «فتح قسم …» name, which the aria-label would otherwise replace them with.
  const detailsIdPrefix = "eb-lm-batch-details-" + course.id + "-";
  // A section whose modules carry no pages yet (المقدمة today) is shown as «قريبًا» once the manifest PROVES it empty —
  // it never opens the Reader at another section's page. Until the manifest has loaded every row stays a live control.
  const isComingSoon = (batchId: string) => manifestState === "ready" && manifest !== null && sectionStats.get(batchId) === null;
  return (
    <section className="eb-lm eb-lm-overview" aria-labelledby="eb-lm-course-title">
      <button type="button" className="eb-button is-quiet is-small eb-lm-back" onClick={onBack}>
        <IconChevronBack size={18} className="eb-flip-rtl" />
        العودة إلى المواد التعليمية
      </button>
      {/* BC3 — the book's identity as a toned hero in the library card's design: its tone, its round topic cover (catalog
          `tone` / `icon` / `badgeIcon`), the number of sections, the title and «بدء القراءة», and the details as tiles. */}
      <div className="eb-lm-book eb-lm-home-hero" data-tone={course.tone}>
        <div className="eb-lm-book-band" aria-hidden="true" />
        <div className="eb-lm-home-id">
          <div className="eb-lm-cover" aria-hidden="true">
            <CourseIcon icon={course.icon} size={52} />
            {course.badgeIcon && <span className="eb-lm-cover-badge"><CourseIcon icon={course.badgeIcon} size={18} /></span>}
          </div>
          <p className="eb-lm-card-eyebrow">{arabicCount(course.overviewBatches.length, SECTIONS)}</p>
        </div>
        <div className="eb-lm-home-body">
          <SectionHeader
            level={2}
            id="eb-lm-course-title"
            title={course.productTitle}
            description={course.description}
            actions={canRead ? (
              <button type="button" className="eb-button is-primary eb-lm-read" onClick={onStartReading}>
                <IconBook size={18} aria-hidden="true" />بدء القراءة
              </button>
            ) : undefined}
          />
          <dl className="eb-lm-meta eb-lm-meta-wide">
            <div><dt>المادة</dt><dd>{course.subject}</dd></div>
            <div><dt>الصفوف</dt><dd>{course.grades}</dd></div>
            {course.author && <div><dt>المؤلّف</dt><dd>{course.author}</dd></div>}
            <div><dt>العام الدراسي</dt><dd>{course.year}</dd></div>
          </dl>
        </div>
      </div>
      <div className="eb-lm-batches eb-lm-book" data-tone={course.tone}>
        {/* When the book is readable the sections are a live index: each row is one control that opens the Reader at
            that section's first canonical page. When it is not (a future, unconverted course) the legacy static
            "قريبًا" list is kept unchanged. */}
        <SectionHeader
          level={3}
          title="محتوى الكتاب"
          description={canRead ? "اختر قسمًا للانتقال مباشرة إلى محتواه في القارئ التفاعلي." : "ستُتاح هذه الأقسام تفاعليًا في القارئ تدريجيًا."}
          count={course.overviewBatches.length}
        />
        {manifestState === "loading" && <p className="eb-muted eb-lm-batches-status" role="status">جارٍ تحميل تفاصيل الأقسام…</p>}
        {manifestState === "error" && (
          <div className="eb-lm-batches-error" role="alert">
            <span>تعذّر تحميل تفاصيل أقسام الكتاب. ما زال بإمكانك فتح القارئ.</span>
            <button type="button" className="eb-button is-small" onClick={() => { setManifestState("loading"); setAttempt(n => n + 1); }}>إعادة المحاولة</button>
          </div>
        )}
        <ul className="eb-lm-batch-list" aria-label="أقسام محتوى الكتاب">
          {course.overviewBatches.map((b, i) => (
            <li key={b.id} className={canRead && !isComingSoon(b.id) ? "eb-lm-batch eb-lm-batch--interactive" : "eb-lm-batch"}>
              {canRead && !isComingSoon(b.id) ? (
                <button
                  type="button"
                  className="eb-lm-batch-open"
                  onClick={() => onOpenSection(b.id)}
                  aria-label={"فتح قسم " + b.label}
                  aria-describedby={sectionStats.get(b.id) ? detailsIdPrefix + b.id : undefined}
                >
                  <span className="eb-lm-batch-index" aria-hidden="true">{i + 1}</span>
                  <span className="eb-lm-batch-label">{b.label}{sectionStats.get(b.id) && <small id={detailsIdPrefix + b.id} className="eb-lm-batch-details">{arabicCount(sectionStats.get(b.id)!.lessons, LESSONS)} · الصفحات {sectionStats.get(b.id)!.first}–{sectionStats.get(b.id)!.last}</small>}</span>
                  <span className="eb-lm-batch-action">
                    فتح القسم
                    <IconChevronBack size={16} aria-hidden="true" />
                  </span>
                </button>
              ) : (
                <>
                  <span className="eb-lm-batch-index" aria-hidden="true">{i + 1}</span>
                  <span className="eb-lm-batch-label">{b.label}</span>
                  <StatusBadge tone="neutral" className="eb-lm-batch-status">قريبًا</StatusBadge>
                </>
              )}
            </li>
          ))}
        </ul>
      </div>
      {canRead && classReading && <ClassReadingPanel courseId={course.id} client={classReading} />}
    </section>
  );
}
