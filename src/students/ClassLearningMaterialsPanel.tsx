import { Suspense, lazy, useId, useState } from "react";
import { useCan } from "../shell/teacherAccessContext";   // Tadris+ P8-B1
import SectionHeader from "../ui/SectionHeader";
import EmptyState from "../ui/EmptyState";
import StatusBadge from "../ui/StatusBadge";
import Dialog from "../ui/Dialog";
import { IconPlus } from "../icons";
import { findLearningCourse } from "../learning/catalog";
import CourseIcon from "../learning/courseIcons";
import "../learning/learning-library-cards.css";   // BC4 — the book tones (`.eb-lm-book[data-tone]`) and the cover badge
import "./class-learning-cards.css";
import { classLearningMaterials, classLearningReleaseSummary } from "./classLearningMaterials";
import { SOLUTION_RELEASE_COURSES, classReleasedModuleIds } from "./classSolutionsRelease";
import { classBookTools, bookToolsLine } from "./classBookTools";   // Phase T11
import type { StudentToolsSpecV1 } from "../studentTools/studentToolsSpec";
const BookToolsDialog = lazy(() => import("./BookToolsDialog"));
import type { Classroom, ClassLearningMaterial, LearningCatalogCourse } from "./types";
import { arabicCountParts, ADDED_MATERIALS, HIDDEN_MODULES, PUBLISHED_MODULES, type ArabicCountForms } from "../learning/arabicCount";

/** BC4 — a book's look and number from the static catalog: its tone, topic icon and subject badge, and its number (BK1). */
function bookLook(courseId: string) {
  const book = findLearningCourse(courseId);
  return { tone: book?.tone, icon: book?.icon, badgeIcon: book?.badgeIcon, code: book?.code ?? courseId };
}

/** BC4 — the round topic cover of a book (decorative). */
function BookCover({ courseId, size }: { courseId: string; size: number }) {
  const look = bookLook(courseId);
  return (
    <span className="eb-lm-class-cover" aria-hidden="true">
      <CourseIcon icon={look.icon} size={size} />
      {look.badgeIcon && <span className="eb-lm-cover-badge"><CourseIcon icon={look.badgeIcon} size={Math.round(size / 2)} /></span>}
    </span>
  );
}

/**
 * Class Learning Materials panel (المواد التعليمية لهذا الصف) — the teacher's PROGRESSIVE RELEASE control for the
 * selected class. Presentation only: TeacherPlatform owns the catalog request, every mutation, the confirmations,
 * the authoritative refresh and the stale-selected-class protection. Two concepts, kept visibly distinct:
 *   • course ASSIGNMENT — the class uses book X (a card exists, even with nothing released yet);
 *   • module PUBLICATION — each module is «منشور للطلاب» or «مخفي عن الطلاب» (a checkbox per module).
 * Teachers control VISIBILITY only; the content order is the book's canonical order and never changes. Nothing
 * here is checked by default when a course is added. An archived class is read-only (configuration still shown).
 */
export type ClassLearningMaterialsPanelProps = {
  classroom: Classroom | null;
  classActive: boolean;
  /** The publishable catalog; null while loading / unavailable. */
  catalog: LearningCatalogCourse[] | null;
  catalogError: string;
  busy: boolean;
  onRetryCatalog: () => void;
  onAddCourse: (classroom: Classroom, courseId: string, moduleIds: string[]) => void;
  onToggleModule: (classroom: Classroom, courseId: string, moduleId: string, publish: boolean) => void;
  /** 899371 P13 (D1) — open / close the BOOK solutions and output tracers of one module for the class. */
  onToggleRelease?: (classroom: Classroom, courseId: string, moduleId: string, open: boolean) => void;
  onRemoveCourse: (classroom: Classroom, courseId: string) => void;
  /** Phase T11 — set the student tools of the class's book (null = the book's built-in set). */
  onSetTools?: (classroom: Classroom, courseId: string, spec: StudentToolsSpecV1 | null) => void;
};

export default function ClassLearningMaterialsPanel(p: ClassLearningMaterialsPanelProps) {
  // The add dialog is open FOR one class id: a class switch closes it by derivation (never adds to a class the
  // teacher has left), with no effect-driven reset.
  const [addOpenFor, setAddOpenFor] = useState("");
  const classroom = p.classroom;
  const addOpen = Boolean(classroom) && addOpenFor === classroom!.classId;
  const setAddOpen = (open: boolean) => setAddOpenFor(open && classroom ? classroom.classId : "");
  const materials = classLearningMaterials(classroom);
  const attachedIds = new Set(materials.map(m => m.courseId));
  const addable = (p.catalog || []).filter(c => !attachedIds.has(c.courseId));
  const can = useCan();   // Tadris+ P8-B1 — releasing modules / removing a course follow the teacher's access
  const editable = Boolean(classroom) && p.classActive && can("learning.module.release");
  // Derived from the same class release state and catalog used by the existing controls.
  // Never infer publication from a catalog default or an unassigned module.
  const summary = classLearningReleaseSummary(materials, p.catalog);

  // The add affordance exists only while there is something left to add (catalog loaded, a course not yet attached).
  const addButton = classroom && p.classActive && p.catalog && addable.length > 0 && can("learning.module.release") ? (
    <button type="button" className="eb-button is-primary is-small" onClick={() => setAddOpen(true)} disabled={p.busy}>
      <IconPlus size={16} aria-hidden="true" />إضافة مادة تعليمية
    </button>
  ) : null;

  return (
    <section className="eb-lm-class-panel" aria-labelledby="eb-lm-class-title">
      <SectionHeader
        level={2}
        id="eb-lm-class-title"
        title="المواد التعليمية لهذا الصف"
        description={classroom ? "اختر الفصول التي يراها طلاب «" + classroom.name + "» الآن. النشر تدريجي: يمكنك نشر فصل أو إخفاؤه في أي وقت دون حذف المحتوى." : undefined}
        actions={materials.length > 0 ? addButton : undefined}
      />
      {classroom && materials.length > 0 && (
        <div className="eb-lm-class-overview" aria-label="ملخص المواد التعليمية للصف">
          <p><CountPhrase n={materials.length} forms={ADDED_MATERIALS} /></p>
          {summary ? (
            <>
              <p><CountPhrase n={summary.publishedModules} forms={PUBLISHED_MODULES} /></p>
              <p><CountPhrase n={summary.hiddenModules} forms={HIDDEN_MODULES} /></p>
            </>
          ) : <p role="status">إحصاءات الوحدات متاحة بعد تحميل جميع مواد الصف.</p>}
          {!p.classActive && <p>الصف مؤرشف — عرض فقط</p>}
        </div>
      )}
      {!classroom && <EmptyState title="اختر صفًا لعرض مواده التعليمية" description="اختر صفًا من القائمة لإضافة كتاب والتحكم في الفصول المنشورة لطلابه." />}
      {classroom && !p.classActive && <p className="eb-muted eb-lm-class-readonly">للعرض فقط: هذا الصف في الأرشيف، ولا يمكن نشر الفصول أو إخفاؤها أو إزالة المواد حتى يُعاد تفعيله.</p>}
      {classroom && p.catalogError && !p.catalog && (
        <div className="platform-error" role="alert">
          {p.catalogError}
          <button type="button" className="eb-button is-quiet is-small" onClick={p.onRetryCatalog}>إعادة المحاولة</button>
        </div>
      )}
      {classroom && materials.length === 0 && (
        <EmptyState
          title="لا توجد مواد تعليمية مضافة لهذا الصف."
          description={p.classActive ? "أضف كتابًا ثم انشر فصوله للطلاب خطوة بخطوة." : undefined}
          action={materials.length === 0 ? addButton : undefined}
        />
      )}
      {classroom && materials.length > 0 && (
        <ul className="eb-lm-class-list" aria-label="المواد التعليمية المضافة">
          {materials.map(entry => <CourseCard key={entry.courseId} classroom={classroom} entry={entry} course={(p.catalog || []).find(c => c.courseId === entry.courseId) || null} editable={editable} busy={p.busy} onToggleModule={p.onToggleModule} onToggleRelease={p.onToggleRelease} onRemoveCourse={p.onRemoveCourse}  onSetTools={p.onSetTools}/>)}
        </ul>
      )}
      {classroom && (
        <AddCourseDialog
          key={addOpen ? "open-" + classroom.classId : "closed"}   // fresh selection state on every open
          open={addOpen}
          classroom={classroom}
          courses={addable}
          busy={p.busy}
          onClose={() => setAddOpen(false)}
          onAdd={(courseId, moduleIds) => { setAddOpen(false); p.onAddCourse(classroom, courseId, moduleIds); }}
        />
      )}
    </section>
  );
}

function CourseCard({ classroom, entry, course, editable, busy, onToggleModule, onToggleRelease, onRemoveCourse, onSetTools }: {
  classroom: Classroom; entry: ClassLearningMaterial; course: LearningCatalogCourse | null; editable: boolean; busy: boolean;
  onToggleModule: ClassLearningMaterialsPanelProps["onToggleModule"]; onToggleRelease?: ClassLearningMaterialsPanelProps["onToggleRelease"]; onRemoveCourse: ClassLearningMaterialsPanelProps["onRemoveCourse"];
  onSetTools?: ClassLearningMaterialsPanelProps["onSetTools"];
}) {
  const can = useCan();
  // Phase T11 — the book's student tools for this class: the teacher's choice, else the book's built-in set.
  const chosenTools = classBookTools(classroom, entry.courseId);
  const toolsLine = bookToolsLine(chosenTools, entry.courseId);
  const [toolsOpen, setToolsOpen] = useState(false);
  const headingId = "eb-lm-class-course-" + entry.courseId;
  const modules = course ? course.modules.slice().sort((a, b) => a.order - b.order) : [];
  const visible = new Set(entry.visibleModuleIds);
  const published = modules.filter(m => visible.has(m.moduleId)).length;
  // 899371 P13 (D1): the book's solutions and output tracers stay closed until the teacher opens them, per module
  const releases = SOLUTION_RELEASE_COURSES.includes(entry.courseId) && Boolean(onToggleRelease);
  const released = new Set(classReleasedModuleIds(classroom, entry.courseId));
  return (
    <li className="eb-lm-class-card">
      <article className="eb-lm-book" data-tone={bookLook(entry.courseId).tone} aria-labelledby={headingId}>
        <div className="eb-lm-class-card-head">
          <BookCover courseId={entry.courseId} size={28} />
          <div className="eb-lm-class-card-text">
            <h3 id={headingId} className="eb-lm-class-card-title">{course ? course.title : "مادة تعليمية"}</h3>
            <p className="eb-lm-class-card-meta">كتاب {bookLook(entry.courseId).code}{course?.subject ? " · " + course.subject : ""}</p>
          </div>
          <StatusBadge tone={published > 0 ? "success" : "neutral"}>{published > 0 ? "يرى الطلاب " + published + " من " + modules.length : "لا شيء منشور بعد"}</StatusBadge>
        </div>
        {!course && <p className="eb-muted">تعذر تحميل قائمة الفصول لهذه المادة.</p>}
        {course && releases && (
          <p className="eb-muted eb-lm-class-release-hint">حلول أسئلة الكتاب ومحاكي ناتجها مقفلة عن الطلاب حتى تفتحها لكل فصل منشور. التدريبات الذاتية و«نحلّ معًا» متاحة دائمًا.</p>
        )}
        {course && (
          <ul className="eb-lm-class-modules" aria-label={"فصول " + course.title}>
            {modules.map(m => {
              const on = visible.has(m.moduleId);
              const inputId = "eb-lm-mod-" + classroom.classId + "-" + m.moduleId;
              return (
                <li key={m.moduleId} className={"eb-lm-class-module" + (on ? " is-on" : "")}>
                  <label htmlFor={inputId} className="eb-lm-class-module-label">
                    <input id={inputId} type="checkbox" checked={on} disabled={!editable || busy} onChange={e => onToggleModule(classroom, entry.courseId, m.moduleId, e.target.checked)} />
                    <span className="eb-lm-class-module-order" aria-hidden="true">{m.order}</span>
                    <span className="eb-lm-class-module-title">{m.title}</span>
                  </label>
                  <StatusBadge tone={on ? "success" : "neutral"}>{on ? "منشور للطلاب" : "مخفي عن الطلاب"}</StatusBadge>
                  {releases && (
                    <label htmlFor={inputId + "-release"} className="eb-lm-class-module-release">
                      <input id={inputId + "-release"} type="checkbox" checked={released.has(m.moduleId)} disabled={!editable || busy || !on}
                        aria-describedby={on ? undefined : inputId + "-release-why"}
                        onChange={e => onToggleRelease!(classroom, entry.courseId, m.moduleId, e.target.checked)} />
                      <span>حلول الكتاب مفتوحة</span>
                      {!on && <span id={inputId + "-release-why"} className="eb-visually-hidden">انشر الفصل أولًا</span>}
                    </label>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <div className="eb-lm-class-tools" data-testid={"book-tools-" + entry.courseId}>
          <p className="eb-muted"><strong>أدوات الطالب في الكتاب{toolsLine.source === "builtIn" ? " (أدوات الكتاب)" : toolsLine.source === "chosen" ? " (اختيارك)" : ""}:</strong> {toolsLine.text}</p>
          {editable && onSetTools && <button type="button" className="eb-button is-quiet is-small" disabled={busy} onClick={() => setToolsOpen(true)}>تعديل الأدوات</button>}
        </div>
        {toolsOpen && onSetTools && (
          <Suspense fallback={null}>
            <BookToolsDialog open courseId={entry.courseId} courseTitle={course ? course.title : "الكتاب"} className={classroom.name} chosen={chosenTools} busy={busy}
              onClose={() => setToolsOpen(false)} onSave={spec => { setToolsOpen(false); onSetTools(classroom, entry.courseId, spec); }} />
          </Suspense>
        )}
        {editable && (
          <div className="eb-lm-class-card-foot">
            {can("learning.course.assign") && <button type="button" className="eb-button is-quiet is-small" disabled={busy} onClick={() => onRemoveCourse(classroom, entry.courseId)}>إزالة المادة من الصف</button>}
          </div>
        )}
      </article>
    </li>
  );
}

/** Add a course to the class: pick ONE catalog course, then the initial modules (NONE pre-checked; [] is valid). */
function AddCourseDialog({ open, classroom, courses, busy, onClose, onAdd }: {
  open: boolean; classroom: Classroom; courses: LearningCatalogCourse[]; busy: boolean; onClose: () => void; onAdd: (courseId: string, moduleIds: string[]) => void;
}) {
  const [courseId, setCourseId] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const groupId = useId();
  const course = courses.find(c => c.courseId === courseId) || null;
  const modules = course ? course.modules.slice().sort((a, b) => a.order - b.order) : [];
  const toggle = (id: string, on: boolean) => setPicked(prev => on ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter(x => x !== id));
  return (
    <Dialog
      open={open}
      title={"إضافة مادة تعليمية للصف «" + classroom.name + "»"}
      onClose={onClose}
      size="md"
      className="eb-lm-add-dialog"
      footer={<>
        <button type="button" className="eb-button" onClick={onClose}>إلغاء</button>
        <button type="button" className="eb-button is-primary" disabled={!course || busy} onClick={() => course && onAdd(course.courseId, picked)}>إضافة</button>
      </>}
    >
      {courses.length === 0 && <EmptyState compact title="لا توجد مواد تعليمية أخرى متاحة للإضافة" />}
      {courses.length > 0 && (
        <fieldset className="eb-lm-add-courses">
          <legend className="eb-lm-add-legend">المادة التعليمية</legend>
          {courses.map(c => {
            const id = groupId + "-course-" + c.courseId;
            return (
              <label key={c.courseId} htmlFor={id} className={"eb-lm-add-course eb-lm-book" + (c.courseId === courseId ? " is-on" : "")} data-tone={bookLook(c.courseId).tone}>
                <input id={id} type="radio" name={groupId + "-course"} value={c.courseId} checked={c.courseId === courseId} onChange={() => { setCourseId(c.courseId); setPicked([]); }} />
                <BookCover courseId={c.courseId} size={22} />
                <span className="eb-lm-add-course-text"><strong>{c.title}</strong><span className="eb-muted">كتاب {bookLook(c.courseId).code} · {c.subject}</span></span>
              </label>
            );
          })}
        </fieldset>
      )}
      {course && (
        <fieldset className="eb-lm-add-modules">
          <legend className="eb-lm-add-legend">الفصول المنشورة للطلاب الآن <span className="eb-muted">(اختياري — يمكنك النشر لاحقًا)</span></legend>
          {modules.map(m => {
            const id = groupId + "-mod-" + m.moduleId;
            const on = picked.includes(m.moduleId);
            return (
              <label key={m.moduleId} htmlFor={id} className={"eb-lm-class-module-label eb-lm-add-module" + (on ? " is-on" : "")}>
                <input id={id} type="checkbox" checked={on} onChange={e => toggle(m.moduleId, e.target.checked)} />
                <span className="eb-lm-class-module-order" aria-hidden="true">{m.order}</span>
                <span className="eb-lm-class-module-title">{m.title}</span>
              </label>
            );
          })}
          <p className="eb-muted eb-lm-add-hint">{picked.length === 0 ? "لن يرى الطلاب شيئًا حتى تنشر فصلًا." : "سيرى الطلاب " + picked.length + " من " + modules.length + " فصول."}</p>
        </fieldset>
      )}
    </Dialog>
  );
}

/** Phase L.0 — a count in grammatically agreed Arabic («وحدتان منشورتان», «12 وحدةً …»), its digits emphasised. */
function CountPhrase({ n, forms }: { n: number; forms: ArabicCountForms }) {
  const { before, number, after } = arabicCountParts(n, forms);
  return <>{before}{number !== null && <strong>{number}</strong>}{after}</>;
}
