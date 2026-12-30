import { lazy, Suspense, useCallback, useState, type ReactNode } from "react";
import { IconWarning, IconBook, IconSparkles, IconCheck, IconInfo } from "../../icons";
import AddressText from "./AddressText";
import RichTextRenderer from "./RichTextRenderer";
import { isActivityBlock, isServerJudgedSimulation, type ContentBlock, type ContentPage, type ContentSource, type CalloutKind, type DiagramBlock, type ListBlock, type UnitOpenerBlock, type LibraryTrainingBlock, type ExamItemBlock } from "../content/types";
import type { ExamItemHost, LibraryTrainingHost } from "../training/types";
import type { StudyHost } from "../study/types";
import type { CodeRunAccess } from "../run/runClient";
import { studyActivityIds } from "../study/eligibility";
import CalloutToneIcon from "../themes/CalloutToneIcon";
import { calloutTone, type PageTheme } from "../themes/courseTheme";
import LearningActivityHost from "../activities/LearningActivityHost";
import type { DiagramAfterVerdictProps } from "./DiagramFigure";
import PracticeBlockView from "./PracticeBlockView";
import CodeBlockView from "./CodeBlockView";
import VisualBlockView from "../visuals/VisualBlockView";
import { ACTIVITY_ENRICHMENT_LABEL } from "../activities/labels";
import type { LearningActivityRegistry, LearningActivityEventSink, ActivityCheck } from "../activities/engine";

/** Injection seam for the interactive-activity engine. The reader passes nothing → the PRODUCTION registry (the
 *  enumerated, test-pinned allowlist in `activities/engine.ts` — every renderer is a static import thunk keyed by
 *  kind/key/version and pinned by `engine.test.ts` / `activities.guards.test.ts`) and the no-op
 *  event sink are used; a descriptor without a trusted renderer shows its faithful static fallback and nothing is
 *  persisted. Tests inject a synthetic registry / sink to exercise the live path. */
export type ActivityRenderContext = {
  courseId: string;
  registry?: LearningActivityRegistry;
  emit?: LearningActivityEventSink;
  /** Learning-Practice seam: the HOST decides a training's availability/title/best result and owns "open". Absent
   *  (e.g. a Reader with no session) → a generic label card with no CTA and no network. */
  training?: LibraryTrainingHost;
  /** 791381s Phase 8C-2 — the advanced exam-item seam. Absent → a static card (no network). */
  examItems?: ExamItemHost;
  /** Study-Practice seam: the HOST holds the student's completion state and reports a correct answer to the server,
   *  which alone decides correctness and points. Absent (no session / teacher preview) → practice stays local. */
  study?: StudyHost;
  /** 899371 P8 — «جرّب الكود» transport (absent → C# blocks have no run button). */
  codeRun?: CodeRunAccess;
  /** 899371 P9 — the book's own pages: a title by id (null when not in this Reader) and opening one (an exercise's «راجع في الكتاب»). */
  bookPages?: { title: (pageId: string) => string | null; open: (pageId: string) => void };
  /** The id of the page being rendered (set only for a ready body) — what an exercise reports against. */
  pageId?: string;
  /** B6 — a STUDENT's opaque owner for the book's drafts ("" = none); absent (the teacher's book) = the device-wide ones. */
  bookDraftOwner?: string;
  /** The course's visual skin for this page (null/absent → the established Reader look, unchanged DOM). */
  theme?: PageTheme | null;
  /** BNET4 — the enlargeable drawings of the page, offered again under each answer (absent: none). */
  drawings?: readonly DiagramBlock[];
  /** A practice page's running score: each exercise reports the verdict on screen (absent elsewhere). */
  onVerdict?: (activityId: string, verdict: "right" | "wrong" | null) => void;
};

// The page header is always derived from the MANIFEST, so title/context/position/source render immediately —
// even while the module body is still loading, or when it is not yet converted.
export type ReaderPageHeader = {
  courseId: string;
  pageTitle: string;
  moduleTitle: string;
  lessonTitle: string;
  /** Phase 21E L2-B — the lesson's place inside its module («الدرس 2 من 5»); absent/null → not shown. */
  lesson?: { index: number; total: number } | null;
  position: { index: number; total: number };
  source?: ContentSource;
  /**
   * The course's visual skin (themes/courseTheme.ts): drawn as `data-course-theme` / `data-theme-tone` on the page and an
   * icon per printed box label. Presentation only — no block, word or order changes. Absent → the established look.
   */
  theme?: PageTheme | null;
};

// The body of the current page, resolved from the (lazily loaded) module — or a controlled non-content state.
export type ReaderPageBody =
  | { kind: "loading" }
  | { kind: "error"; onRetry: () => void }
  | { kind: "unavailable" }
  | { kind: "missing" }
  | { kind: "ready"; page: ContentPage };

// BNET4 — loaded only for a page with an enlargeable drawing, so the Reader's first load does not grow. A failed load keeps the plain picture and the answer.
const plainFigure = (block: DiagramBlock) => (
  <figure className="learning-reader-figure">
    <img className="learning-reader-image" src={block.src} alt={block.decorative ? "" : block.alt} aria-hidden={block.decorative || undefined} loading="lazy" />
    {block.caption && <figcaption className="learning-reader-caption">{block.caption}</figcaption>}
  </figure>
);
const DiagramFigure = lazy(() => import("./DiagramFigure").catch(() => ({ default: ({ block }: { block: DiagramBlock }) => plainFigure(block) })));
const DiagramAfterVerdict = lazy(() => import("./DiagramFigure").then(m => ({ default: m.DiagramAfterVerdict }), () => ({ default: ({ children, onVerdict }: DiagramAfterVerdictProps) => <>{children(onVerdict)}</> })));

// NET6b — the worksheet of a `practice-table` block, loaded only for a page that has one, so the Reader's first load does not carry it. A failed load
// (offline, or a tab older than the last deployment) says so in the exercise's place; the page and the answers on it stay, and nothing reloads by itself.
const PracticeTableView = lazy(() => import("./PracticeTableView").catch(() => ({ default: () => <p className="learning-reader-status" role="alert">تعذّر تحميل التمرين. أعد تحميل الصفحة.</p> })));

/** BNET4 — the drawings the learner may enlarge (`zoom`), offered again under each answer of the page. */
const drawingsOf = (page: ContentPage) => page.blocks.filter((b): b is DiagramBlock => b.type === "diagram" && b.zoom === true && Boolean(b.src));

/**
 * Renders one interactive learning page: a manifest-derived header (title, lesson context, reader position and a
 * visually-quiet source reference) plus a body. Book content is the dominant surface; teacher-enrichment blocks
 * are wrapped in a clearly-labelled (non-color-only) enrichment surface. Blocks render in EXACT authored order —
 * nothing is regrouped. No answer key reaches the DOM before the student answers (see PracticeBlockView).
 */
export default function LearningPageRenderer({ header, body, activity, training, examItems, study, codeRun, bookPages, bookDraftOwner }: {
  header: ReaderPageHeader;
  body: ReaderPageBody;
  /** Optional activity-engine injection. Omitted in production → the production allowlist registry + no-op sink. */
  activity?: { registry?: LearningActivityRegistry; emit?: LearningActivityEventSink };
  /** Optional Learning-Practice host (availability + open). Omitted → generic training cards, no CTA. */
  training?: LibraryTrainingHost;
  examItems?: ExamItemHost;
  /** Optional Study-Practice host (completion state + report). Omitted → in-page practice stays local, no points UI. */
  study?: StudyHost;
  /** 899371 P8 — «جرّب الكود» transport. */
  codeRun?: CodeRunAccess;
  /** 899371 P9 — title / open of the book's pages (the exercises' «راجع في الكتاب»). Absent → no link. */
  bookPages?: ActivityRenderContext["bookPages"];
  bookDraftOwner?: string;
}) {
  const ctx: ActivityRenderContext = { courseId: header.courseId, registry: activity?.registry, emit: activity?.emit, training, examItems, study, codeRun, bookPages, pageId: body.kind === "ready" ? body.page.id : undefined, drawings: body.kind === "ready" ? drawingsOf(body.page) : undefined, theme: header.theme, bookDraftOwner };
  // Undefined attributes are omitted by React, so an unthemed course renders exactly the markup it always had.
  const themeAttrs = { "data-course-theme": header.theme?.id, "data-theme-tone": header.theme?.tone };

  const added = body.kind === "ready" && body.page.blocks.length > 0 && body.page.blocks.every(b => b.origin === "teacher-enrichment");
  // CS5 (docs/enterprise-cs5-reader-cs-books.md) — `is-calm`: a page of the C# books that holds ONLY added blocks says so once, in its head; its
  // text, code and tables are then drawn on the page itself, not each in a tinted box with the same tag. The tags stay in the document for
  // assistive technology; a page that mixes the book with additions keeps every box. SNET2 — also a `revision` page of the summary booklet (a revision card).

  // Unit-opener pages render an intentionally distinct hero instead of the normal lesson header. The hero owns the
  // focus target (its <h2> carries the reader's title id/class); the source line is kept for traceability.
  if (body.kind === "ready" && body.page.layout === "opener") {
    const opener = body.page.blocks.find((b): b is UnitOpenerBlock => b.type === "unit-opener");
    return (
      <article className="learning-reader-page is-opener" aria-labelledby="learning-reader-page-title" {...themeAttrs}>
        {opener
          ? <UnitOpenerView block={opener} headed />
          : <h2 id="learning-reader-page-title" className="learning-reader-opener-title" tabIndex={-1}>{header.pageTitle}</h2>}
        {header.source && <SourceInfo source={header.source} />}
        {body.page.blocks.filter(b => b.type !== "unit-opener").map(b => <BlockView key={b.id} block={b} ctx={ctx} />)}
      </article>
    );
  }

  return (
    <article className={"learning-reader-page" + (!added ? "" : header.courseId === "791381s" && body.kind === "ready" && body.page.revision ? " is-calm is-revision" : /^899371b?$/.test(header.courseId) ? " is-calm" : "")} aria-labelledby="learning-reader-page-title" {...themeAttrs}>
      <header className="learning-reader-pagehead">
        {/* Phase L.1 — the kicker names the unit (the Reader's toolbar already names the book), the context line the lesson. */}
        <p className="learning-reader-kicker">{header.moduleTitle}</p>
        <h2 id="learning-reader-page-title" className="learning-reader-page-title" tabIndex={-1}>{header.pageTitle}</h2>
        <p className="learning-reader-context">{header.lessonTitle}</p>
        <div className="learning-reader-metarow">
          {header.lesson && <span className="learning-reader-lessonpos">الدرس {header.lesson.index} من {header.lesson.total}</span>}
          <span className="learning-reader-position">صفحة {header.position.index} من {header.position.total}</span>
          {body.kind === "ready" && body.page.layout === "practice"
            ? <span className="learning-reader-frombook is-enrichment"><IconSparkles size={14} aria-hidden="true" />تدريبات تفاعلية</span>
            // EDU-09 — a page of an exam names the exam's kind, also when it holds only the answers to one of its items
            : header.source?.exam
              ? <span className="learning-reader-frombook"><IconBook size={14} aria-hidden="true" />{header.source.exam === "official" ? "من امتحان بجروت رسمي" : "من امتحان تجريبي — ليس بجروت رسميًّا"}</span>
            : added
              // 899371 P6 (plan §19): a page of added blocks only (e.g. a «نحلّ معًا» walkthrough) never claims to be the book
              ? <span className="learning-reader-frombook is-enrichment"><IconSparkles size={14} aria-hidden="true" />إثراء تعليمي</span>
              : <span className="learning-reader-frombook"><IconBook size={14} aria-hidden="true" />من الكتاب</span>}
        </div>
        {header.source && <SourceInfo source={header.source} />}
      </header>
      <div className="learning-reader-pagebody">
        <ReaderBody header={header} body={body} ctx={ctx} />
      </div>
    </article>
  );
}

/** Phase L.1 — the source reference (PDF pages, printed page) is traceability, not reading: it stays one click away under
 *  a quiet «مصدر الصفحة» disclosure instead of a line of internal numbers in every page head. */
function SourceInfo({ source }: { source: ContentSource }) {
  return (
    <details className="learning-reader-sourceinfo">
      <summary><IconInfo size={14} aria-hidden="true" />مصدر الصفحة</summary>
      <SourceLine source={source} />
    </details>
  );
}

function SourceLine({ source }: { source: ContentSource }) {
  const range = source.pdfPageEnd && source.pdfPageEnd !== source.pdfPageStart
    ? `الصفحات ${source.pdfPageStart}–${source.pdfPageEnd}`
    : `صفحة PDF ${source.pdfPageStart}`;
  return (
    <p className="learning-reader-source">
      <span>{source.exam ? <>المصدر: {source.sourceNote} · {range} في ملف الامتحان</> : <>المصدر: كتاب {source.sourceId} · {range}</>}</span>
      {source.printedPage !== undefined && <span className="learning-reader-printed">صفحة الكتاب المطبوعة: {source.printedPage}</span>}
    </p>
  );
}

function ReaderBody({ header, body, ctx }: { header: ReaderPageHeader; body: ReaderPageBody; ctx: ActivityRenderContext }) {
  switch (body.kind) {
    case "loading":
      return <p className="learning-reader-status" role="status">جارٍ تحميل الصفحة...</p>;
    case "error":
      return (
        <div className="learning-reader-state is-error" role="alert">
          <IconWarning size={22} aria-hidden="true" />
          <p className="learning-reader-state-title">تعذّر تحميل هذه الصفحة</p>
          <p className="learning-reader-state-text">حدث خطأ أثناء تحميل محتوى الصفحة. يمكنك المحاولة مرة أخرى.</p>
          <button type="button" className="eb-button is-primary" onClick={body.onRetry}>إعادة المحاولة</button>
        </div>
      );
    case "missing":
      return (
        <div className="learning-reader-state" role="status">
          <p className="learning-reader-state-title">هذه الصفحة غير متوفرة حاليًا</p>
          <p className="learning-reader-state-text">لم يتم العثور على محتوى هذه الصفحة ضمن الوحدة. سيتم توفيرها لاحقًا.</p>
        </div>
      );
    case "unavailable":
      return (
        <div className="learning-reader-state" role="status">
          <p className="learning-reader-state-title">المحتوى التفاعلي لهذه الصفحة قيد الإعداد</p>
          <p className="learning-reader-state-text">
            يجري تحويل هذه المادة من الكتاب إلى صفحة تعليمية تفاعلية مع الحفاظ على محتواها الأصلي.
          </p>
          <dl className="learning-reader-state-meta">
            <div><dt>الصفحة</dt><dd>{header.pageTitle}</dd></div>
            <div><dt>الوحدة</dt><dd>{header.moduleTitle}</dd></div>
            <div><dt>الدرس</dt><dd>{header.lessonTitle}</dd></div>
          </dl>
        </div>
      );
    case "ready":
      if (body.page.layout === "practice") return <UnitPracticeBody key={body.page.id} page={body.page} ctx={ctx} />;
      return (
        <div className="learning-reader-blocks">
          {ctx.study && <StudyPageBar page={body.page} host={ctx.study} />}
          {body.page.blocks.map(block => <BlockView key={block.id} block={block} ctx={ctx} />)}
        </div>
      );
  }
}

/**
 * «تدريبات الوحدة» — an end-of-unit exercise page (layout "practice", 791381s Phase 2). The exercises render exactly as on any
 * page (reveal mode, server check, study points); this body only adds a short how-to line, a running score of the `practice`
 * questions — «أجبت عن a من n · الصحيحة: r» — and, once every question is answered, «نتيجتك: r من n» with «أعد كل الأسئلة»,
 * which remounts the questions empty. The score is this screen's state only: nothing is stored or sent from here (each
 * exercise talks to the study host itself, and the server decides any point).
 */
const HINTED_INTRO = "أجب عن كل سؤال: إذا أخطأت يظهر لك تلميح، وبعد الإجابة الصحيحة يظهر الشرح.";
function UnitPracticeBody({ page, ctx }: { page: ContentPage; ctx: ActivityRenderContext }) {
  const questionIds = page.blocks.filter(b => b.type === "practice").map(b => b.id);
  // Phase 8A: the Exam Library trainings of the unit (metadata-only cards) sit in their own section after the score — they
  // are whole exams with their own 40-point bucket, never part of the page's running score nor reset by «أعد كل الأسئلة».
  const trainings = page.blocks.filter(b => b.type === "library-training");
  const exercises = page.blocks.filter(b => b.type !== "library-training");
  const libraryHeadingId = "learning-unit-practice-library-" + page.id;
  // CS5 — exercises with hints (not reveal mode) keep the answer hidden after a wrong one: the how-to line says what really happens
  const hinted = !page.blocks.some(b => b.type === "practice" && b.reveal);
  const [round, setRound] = useState(0);
  const [verdicts, setVerdicts] = useState<Record<string, "right" | "wrong">>({});
  const onVerdict = useCallback((id: string, verdict: "right" | "wrong" | null) => {
    setVerdicts(v => {
      if ((v[id] ?? null) === verdict) return v;
      const next = { ...v };
      if (verdict) next[id] = verdict; else delete next[id];
      return next;
    });
  }, [setVerdicts]);
  const total = questionIds.length;
  const answered = questionIds.filter(id => verdicts[id]).length;
  const right = questionIds.filter(id => verdicts[id] === "right").length;
  const done = total > 0 && answered === total;
  const restart = () => { setVerdicts({}); setRound(r => r + 1); };
  const pageCtx = { ...ctx, onVerdict };
  return (
    <div className="learning-reader-blocks learning-unit-practice">
      <p className="learning-unit-practice-intro">{hinted ? HINTED_INTRO : "اختر إجابة كل سؤال: تظهر الإجابة الصحيحة بالأخضر، وإجابتك الخاطئة بالأحمر، ومعها شرح قصير."}</p>
      {ctx.study && <StudyPageBar page={page} host={ctx.study} />}
      <div key={round} className="learning-unit-practice-items">
        {exercises.map(block => <BlockView key={block.id} block={block} ctx={pageCtx} />)}
      </div>
      <div className={"learning-unit-practice-score" + (done ? " is-done" : "")} role="status" aria-live="polite">
        {done
          ? <p className="learning-unit-practice-result">نتيجتك: <span dir="ltr">{right} / {total}</span> {right === total ? "— ممتاز! كل إجاباتك صحيحة." : "— راجع الشرح تحت كل سؤال ثم أعد المحاولة."}</p>
          : <p className="learning-unit-practice-progress">أجبت عن <span dir="ltr">{answered}</span> من <span dir="ltr">{total}</span> · الصحيحة: <span dir="ltr">{right}</span></p>}
        {(done || answered > 0) && <button type="button" className="eb-button is-small" onClick={restart}>أعد كل الأسئلة</button>}
      </div>
      {trainings.length > 0 && (
        <section className="learning-unit-practice-library" aria-labelledby={libraryHeadingId}>
          <h3 id={libraryHeadingId} className="learning-unit-practice-library-title">تدريبات من مكتبة الامتحانات</h3>
          <p className="learning-unit-practice-library-note">امتحان تدريبي كامل من بنك أسئلة المنصة، يصحّحه الخادم وتُحسب أفضل نتيجة فيه من نقاط قوتك. يُفتح عند نشر الوحدة المرتبطة به.</p>
          {trainings.map(block => <BlockView key={block.id} block={block} ctx={ctx} />)}
        </section>
      )}
    </div>
  );
}

/**
 * The quiet study line of a page that carries eligible exercises: «تمارين الدراسة في هذه الصفحة: c / n» (the page's
 * uniquely completed eligible exercises out of its eligible ones) + the module's Strength «نقاط القوة من هذه الوحدة:
 * p / 20» when the host knows it. Only what the SERVER reported is shown; a page without an eligible exercise shows
 * nothing. Library-training blocks are NOT study exercises (they have their own 40-point bucket) and never count here.
 * Never an animation, never a modal.
 */
function StudyPageBar({ page, host }: { page: ContentPage; host: StudyHost }) {
  const eligibleHere = studyActivityIds(page);                    // authored and served bodies alike (L.6b)
  if (eligibleHere.length === 0) return null;
  const status = host.pageStatus(page.id);
  if (status.kind === "loading") return <p className="learning-reader-study is-loading" role="status">جارٍ تحميل نقاط الدراسة...</p>;
  if (status.kind === "error") return <p className="learning-reader-study is-error" role="status">تعذّر تحميل نقاط الدراسة لهذه الصفحة.</p>;
  const eligible = status.eligible || eligibleHere.length;
  const done = eligibleHere.filter(id => status.completed.has(id)).length;
  const full = done >= eligible;
  return (
    <p className={"learning-reader-study" + (full ? " is-full" : "")} role="status">
      <span className="learning-reader-study-page">
        {full ? "أكملت تمارين الدراسة في هذه الصفحة: " : "تمارين الدراسة في هذه الصفحة: "}
        <span dir="ltr">{done} / {eligible}</span>
      </span>
      {status.module && (
        <span className="learning-reader-study-module">نقاط القوة من هذه الوحدة: <span dir="ltr">{status.module.points} / {status.module.max}</span></span>
      )}
    </p>
  );
}

// ── provenance wrapper ──────────────────────────────────────────────────────────────────────────────────────
/**
 * A teacher-enrichment block that already renders its OWN complete framed surface (a bordered card / figure) does not
 * also need the heavy tinted enrichment box around it — that only produces nested surfaces and stacked blue boxes.
 * These "self-framed" blocks keep the small textual enrichment tag (the non-color-only provenance marker) but drop the
 * outer container (see `.is-selfframed` in reader.css): visual (`.eb-visual-figure`), the interactive activities
 * (`.learning-activity` card), the practice-table (its bordered worksheet) and inline practice (its bordered option
 * controls). Text-like enrichment (clarification, example, an enrichment text/list) keeps the light tinted container so
 * it stays visibly separate from ordinary book prose.
 */
function isSelfFramedEnrichment(block: ContentBlock): boolean {
  return block.type === "visual" || block.type === "practice" || block.type === "practice-table" || isActivityBlock(block);
}
function BlockView({ block, ctx }: { block: ContentBlock; ctx: ActivityRenderContext }) {
  if (block.origin !== "teacher-enrichment") {
    return <div className="learning-reader-block is-book">{renderBlock(block, ctx)}</div>;
  }
  const label = enrichmentLabel(block);
  const selfFramed = isSelfFramedEnrichment(block);
  return (
    <section className={"learning-reader-block is-enrichment" + (selfFramed ? " is-selfframed" : "") + " kind-" + block.type} aria-label={label}>
      <p className="learning-reader-enrichment-tag"><IconSparkles size={13} aria-hidden="true" />{label}</p>
      {renderBlock(block, ctx)}
    </section>
  );
}

function enrichmentLabel(block: ContentBlock): string {
  if (block.type === "callout" && block.kind === "clarification") return "توضيح المعلم";
  if (block.type === "practice") return "جرّب بنفسك";
  if (isActivityBlock(block)) return ACTIVITY_ENRICHMENT_LABEL[block.type];
  if (block.type === "example") return "مثال إضافي";
  if (block.type === "visual") return "رسم توضيحي";
  return "إثراء تعليمي";
}

// ── block bodies ────────────────────────────────────────────────────────────────────────────────────────────
const CALLOUT_LABELS: Record<CalloutKind, string> = {
  remember: "تذكّر", important: "مهم", warning: "تنبيه", tip: "نصيحة", summary: "الخلاصة", clarification: "توضيح المعلم",
};

/** Generic labelled/feature list. `cards` → a responsive grid (collapses on mobile); `checklist` → checked rows;
 *  `plain` → a simple list. Semantic <ul>/<li>; term is a real <strong>; text is safe spans, never raw HTML. */
function ListView({ block, bookPages }: { block: ListBlock; bookPages?: ActivityRenderContext["bookPages"] }) {
  const variant = block.variant ?? "cards";
  // An "ordered" list is a real <ol> (numbered procedure); every other variant is a semantic <ul>.
  const ListTag = variant === "ordered" ? "ol" : "ul";
  return (
    <div className={"learning-reader-list variant-" + variant}>
      {block.title && <p className="learning-reader-list-title">{block.title}</p>}
      <ListTag className="learning-reader-list-items">
        {block.items.map(it => (
          <li key={it.id} className="learning-reader-list-item">
            {variant === "checklist" && <IconCheck size={16} className="learning-reader-list-check" aria-hidden="true" />}
            <div className="learning-reader-list-itembody">
              {it.term && <span className="learning-reader-list-term">{it.term}</span>}
              <span className="learning-reader-list-text" dir={block.dir}><RichTextRenderer spans={it.text} /></span>
              {it.note && <span className="learning-reader-list-note">{it.note}</span>}
              {it.pageId && bookPages?.title(it.pageId) && <button type="button" className="learning-reader-practice-reviewlink" aria-label={"افتح الصفحة: " + bookPages.title(it.pageId)} onClick={() => bookPages.open(it.pageId!)}>افتح الصفحة</button>}
            </div>
          </li>
        ))}
      </ListTag>
    </div>
  );
}

/** Generic unit-opener hero content (unit label + number + title + subtitle + goal). Course-agnostic. The title
 *  carries the reader's focus id/class so post-navigation focus lands here on opener pages too. */
function UnitOpenerView({ block, headed = false }: { block: UnitOpenerBlock; headed?: boolean }) {
  const titleProps = headed ? { id: "learning-reader-page-title", className: "learning-reader-opener-title", tabIndex: -1 as const } : { className: "learning-reader-opener-title" };
  return (
    <div className="learning-reader-opener">
      {block.unitNumber && <span className="learning-reader-opener-number" aria-hidden="true">{block.unitNumber}</span>}
      <div className="learning-reader-opener-body">
        {block.unitLabel && <p className="learning-reader-opener-label">{block.unitLabel}</p>}
        <h2 {...titleProps}>{block.title}</h2>
        {block.subtitle && <p className="learning-reader-opener-subtitle">{block.subtitle}</p>}
        {block.goal && <p className="learning-reader-opener-goal">{block.goal}</p>}
      </div>
    </div>
  );
}

function renderBlock(block: ContentBlock, ctx: ActivityRenderContext): ReactNode {
  switch (block.type) {
    case "text":
      return <p className="learning-reader-text" dir={block.dir}><RichTextRenderer spans={block.spans} /></p>;
    case "heading": {
      const Tag = (`h${Math.min(block.level + 1, 6)}`) as "h3" | "h4" | "h5";
      // Phase 12A — the authored level is also a CLASS so each level carries its own size / colour / accent in reader.css
      // (level 2 = a section heading, 3 = a sub-heading, 4 = a minor heading); the heading tag itself is unchanged.
      return <Tag className={"learning-reader-heading is-level-" + block.level} dir={block.dir}>{block.text}</Tag>;
    }
    case "image":
      return (
        <figure className="learning-reader-figure">
          <img className="learning-reader-image" src={block.src} alt={block.decorative ? "" : block.alt} aria-hidden={block.decorative || undefined} loading="lazy" />
          {block.caption && <figcaption className="learning-reader-caption">{block.caption}</figcaption>}
        </figure>
      );
    case "callout":
      // A clarification is always teacher-enrichment, so it is already inside the enrichment wrapper, which supplies
      // the light tinted container AND the «توضيح المعلم» tag. Rendering its own bordered callout box + a matching
      // label here only nests a second surface and repeats the label — emit just the body (surface economy).
      if (block.kind === "clarification") {
        return <p className="learning-reader-callout-body" dir={block.dir}><RichTextRenderer spans={block.spans} /></p>;
      }
      if (ctx.theme) {
        // Themed course: the printed label keeps its exact text; the box gains its family's colour and a decorative icon.
        const tone = calloutTone(block.title, block.kind);
        return (
          <div className={"learning-reader-callout kind-" + block.kind} data-callout-tone={tone}>
            <p className="learning-reader-callout-label"><CalloutToneIcon tone={tone} />{block.title || CALLOUT_LABELS[block.kind]}</p>
            <p className="learning-reader-callout-body" dir={block.dir}><RichTextRenderer spans={block.spans} /></p>
          </div>
        );
      }
      return (
        <div className={"learning-reader-callout kind-" + block.kind}>
          <p className="learning-reader-callout-label">{block.title || CALLOUT_LABELS[block.kind]}</p>
          <p className="learning-reader-callout-body" dir={block.dir}><RichTextRenderer spans={block.spans} /></p>
        </div>
      );
    case "example":
      return <ExampleView block={block} />;
    case "table":
      return (
        // 899371 P8 (plan §21.4): a table wider than a phone scrolls inside this wrapper, so the keyboard must reach it (axe
        // scrollable-region-focusable): focusable and named by its caption, like the C# code panel.
        <div className="learning-reader-tablewrap" tabIndex={0} role="region" aria-label={block.caption || "جدول"}>
          <table className="learning-reader-table" dir={block.dir}>
            {block.caption && <caption>{block.caption}</caption>}
            <thead><tr>{block.headers.map((h, i) => <th key={i} scope="col">{h}</th>)}</tr></thead>
            {/* Optional per-COLUMN direction (generic): LTR technical cells inside an RTL table keep their digit order. */}
            <tbody>{block.rows.map((row, r) => <tr key={r}>{row.map((cell, c) => <td key={c} dir={block.columnDirs?.[c]}><AddressText text={cell} /></td>)}</tr>)}</tbody>
          </table>
        </div>
      );
    case "code":
      return <CodeBlockView block={block} run={ctx.codeRun && ctx.pageId ? { access: ctx.codeRun, courseId: ctx.courseId, pageId: ctx.pageId } : undefined} pageId={ctx.pageId} />;
    case "diagram":
      return block.src
        ? (block.zoom ? <Suspense fallback={plainFigure(block)}><DiagramFigure block={block} /></Suspense> : plainFigure(block))
        : (
          <div className="learning-reader-diagram-missing" role="img" aria-label={block.alt}>
            <IconWarning size={18} aria-hidden="true" />
            <span>الرسم التوضيحي قيد الإعداد</span>
          </div>
        );
    case "list":
      return <ListView block={block} bookPages={ctx.bookPages} />;
    case "unit-opener":
      return <UnitOpenerView block={block} />;
    case "practice": {
      const answer = (onVerdict: ActivityRenderContext["onVerdict"]) => <PracticeBlockView question={block.question} activityId={block.id} pageId={ctx.pageId} study={ctx.study} serverCheck={block.serverCheck === true} studyEligible={block.studyEligible !== false} reveal={block.reveal === true} onVerdict={onVerdict} />;
      const view = (onVerdict: ActivityRenderContext["onVerdict"]) => block.reveal && ctx.drawings?.length ? <Suspense fallback={<p className="learning-reader-status" role="status">جارٍ تحميل السؤال…</p>}><DiagramAfterVerdict blocks={ctx.drawings} onVerdict={onVerdict}>{answer}</DiagramAfterVerdict></Suspense> : answer(onVerdict);
      // 899371 P9 (plan §22): «راجع في الكتاب» — the lesson page this exercise practises, when that page is in this Reader's book.
      const target = block.reviewPageId && ctx.bookPages ? ctx.bookPages.title(block.reviewPageId) : null;
      if (!target) return view(ctx.onVerdict);
      const open = ctx.bookPages!.open, to = block.reviewPageId!;
      const link = <p className="learning-reader-practice-review"><button type="button" className="learning-reader-practice-reviewlink" onClick={() => open(to)}>راجع في الكتاب: {target}</button></p>;
      return block.reviewAfter ? <AfterVerdict onVerdict={ctx.onVerdict} after={link}>{view}</AfterVerdict> : <>{view(ctx.onVerdict)}{link}</>;
    }
    case "practice-table":
      return <Suspense fallback={<p className="learning-reader-status" role="status">جارٍ تحميل التمرين…</p>}><PracticeTableView block={block} pageId={ctx.pageId} study={ctx.study} /></Suspense>;
    case "visual":
      return <VisualBlockView block={block} />;
    case "library-training":
      return <LibraryTrainingView block={block} host={ctx.training} />;
    case "exam-item":
      return <ExamItemCard block={block} host={ctx.examItems} />;
    // Interactive activities are DELEGATED to the engine shell (never rendered inline here): it resolves the
    // trusted registry (an exact allowlist; unmatched descriptors → faithful static fallback), isolates a live renderer, and owns
    // fullscreen/reduced-motion. This keeps the renderer lean and the security boundary in one place.
    case "simulation":
    case "animation":
    case "guided":
    case "interactive-diagram":
      return <LearningActivityHost block={block} courseId={ctx.courseId} registry={ctx.registry} emit={ctx.emit} check={labCheckOf(block, ctx)} pageId={ctx.pageId} bookDraftOwner={ctx.bookDraftOwner} />;
  }
}

/**
 * 791381s Phase 8B — the server-check seam of a NETWORK LAB (and, AUTO-A3, of a «صمّم الآلة» exercise): only for a SERVED block
 * (`serverCheck`: its key stayed on the
 * server) inside a study host with a page id. The answer goes through the study host (POST /api/learning-study/…/attempt);
 * the activity receives the verdict only. Anything else → undefined (the lab is explore-only, never judged in the browser).
 */
function labCheckOf(block: ContentBlock, ctx: ActivityRenderContext): ActivityCheck | undefined {
  if (!isServerJudgedSimulation(block) || block.serverCheck !== true || !ctx.study || !ctx.pageId) return undefined;
  const { study, pageId } = ctx;
  return async response => {
    const r = await study.report(pageId, block.id, response);
    return { correct: r.correct, ...(r.waitForQuestions ? { waitForQuestions: true, ...(typeof r.openQuestions === "number" ? { openQuestions: r.openQuestions } : {}) } : {}), parts: r.parts, feedback: r.feedback, study: r.study, persisted: r.persisted, alreadyCompleted: r.alreadyCompleted, issue: r.issue, counterexample: r.counterexample, nohalt: r.nohalt, agreesUpTo: r.agreesUpTo, reveal: r.reveal, revealedBefore: r.revealedBefore };
  };
}

function ExampleView({ block }: { block: Extract<ContentBlock, { type: "example" }> }) {
  const solved = (block.mode ?? "solved") === "solved";
  return (
    <div className="learning-reader-example">
      <p className="learning-reader-example-kicker">{solved ? "مثال محلول" : "مثال للحل"}</p>
      {block.title && <p className="learning-reader-example-title">{block.title}</p>}
      {block.prompt && <p className="learning-reader-example-prompt"><span className="learning-reader-example-tag">المطلوب</span><AddressText text={block.prompt} /></p>}
      {block.steps.length > 0 && (
        <ol className="learning-reader-example-steps">
          {block.steps.map((s, i) => (
            <li key={i}><span className="learning-reader-step-text">{s.text}</span>{s.note && <span className="learning-reader-step-note">{s.note}</span>}</li>
          ))}
        </ol>
      )}
      {solved && block.result !== undefined && (
        <p className="learning-reader-example-result"><span className="learning-reader-example-tag">النتيجة</span>{
          // A technical value (`192.168.1.0/24`, `[3,5]`) is left-to-right monospace; a result that holds Arabic letters is a
          // sentence, drawn as the page's ordinary right-to-left text (left-to-right it would start from the wrong side).
          /[\u0600-\u06FF]/.test(block.result) ? <span>{block.result}</span> : <span dir="ltr" className="learning-reader-mono"><AddressText text={block.result} /></span>
        }</p>
      )}
      {solved && block.explanation && <p className="learning-reader-example-explain">{block.explanation}</p>}
    </div>
  );
}

/**
 * 791381s Phase 8C-2 — an `exam-item` block: an ADVANCED question of the platform (multipleSelect, numeric, matrix, diagrams…)
 * from the API's private store. The card shows the label; «حلّ السؤال» mounts the LAZY item view (its own chunk: the student
 * exam's question card + the official grader's verdict through the host). Without a host the card stays static (no network).
 */
const ExamItemView = lazy(() => import("../examItem/ExamItemView"));
function ExamItemCard({ block, host }: { block: ExamItemBlock; host?: ExamItemHost }) {
  const [open, setOpen] = useState(false);
  const headingId = "learning-reader-examitem-" + block.id;
  return (
    <section className={"learning-reader-examitem" + (open ? " is-open" : "")} aria-labelledby={headingId}>
      <p className="learning-reader-examitem-head">
        <span className="learning-reader-examitem-kicker">سؤال متقدّم</span>
        <span id={headingId} className="learning-reader-examitem-label">{block.label}</span>
      </p>
      {!host && <p className="learning-reader-training-note">يُحلّ هذا السؤال تفاعليًا من داخل المنصة.</p>}
      {host && !open && (
        <button type="button" className="eb-button is-primary learning-reader-training-cta" onClick={() => setOpen(true)} aria-describedby={headingId}>
          <IconSparkles size={16} aria-hidden="true" />حلّ السؤال
        </button>
      )}
      {host && open && (
        <Suspense fallback={<p className="learning-reader-training-note" role="status">جارٍ تحميل السؤال…</p>}>
          <ExamItemView itemId={block.itemId} host={host} />
        </Suspense>
      )}
    </section>
  );
}

/**
 * A `library-training` block: the book's printed training label plus whatever the HOST allows to be shown. The
 * content never carries a title, questions or answers; the host's status is the ONLY source of the title/best
 * result, so a training whose module is hidden from a class shows the printed label and the availability note only.
 * Never hardcodes training ids — any course can point at any registered training.
 */
function LibraryTrainingView({ block, host }: { block: LibraryTrainingBlock; host?: LibraryTrainingHost }) {
  const status = host ? host.status(block.trainingId) : null;
  const headingId = "learning-reader-training-" + block.id;
  const available = status?.kind === "available" ? status : null;
  const best = available?.best ?? null;
  const solved = !!best && best.attempts > 0;
  return (
    <section className={"learning-reader-training " + (available ? "is-available" : "is-pending")} aria-labelledby={headingId}>
      <p className="learning-reader-training-head">
        <span className="learning-reader-training-code" dir="ltr">{block.trainingId}</span>
        <span id={headingId} className="learning-reader-training-label">{block.label}</span>
      </p>
      {!host && <p className="learning-reader-training-note">يُحلّ هذا التدريب تفاعليًا من داخل المنصة.</p>}
      {status?.kind === "loading" && <p className="learning-reader-training-note" role="status">جارٍ التحقق من إتاحة التدريب...</p>}
      {status?.kind === "error" && (
        <p className="learning-reader-training-note" role="status">
          تعذّر التحقق من إتاحة التدريب.
          {host?.onRetry && <button type="button" className="eb-button is-quiet is-small" onClick={() => host.onRetry?.()}>إعادة المحاولة</button>}
        </p>
      )}
      {status?.kind === "unavailable" && (
        <>
          <p className="learning-reader-training-note">سيصبح متاحًا عند نشر الجزء المرتبط به.</p>
          <button type="button" className="eb-button learning-reader-training-cta" disabled aria-describedby={headingId}>ابدأ التدريب</button>
        </>
      )}
      {available && (
        <>
          <p className="learning-reader-training-title">{available.title}</p>
          {best
            ? <p className="learning-reader-training-best">أفضل نتيجة: <span dir="ltr">{best.bestPercentage}%</span>{best.maxPoints > 0 && <> · نقاط القوة: <span dir="ltr">{best.bestPoints} / {best.maxPoints}</span></>}</p>
            : <p className="learning-reader-training-note">لم تحلّ هذا التدريب بعد.</p>}
          <button type="button" className="eb-button is-primary learning-reader-training-cta" onClick={() => host?.onOpen(block.trainingId)} aria-describedby={headingId}>
            <IconSparkles size={16} aria-hidden="true" />{solved ? "أعد التدريب" : "ابدأ التدريب"}
          </button>
        </>
      )}
    </section>
  );
}

/** BNET5 — what may tell an exercise's answer (`after`) waits for its verdict, and goes away when the learner starts again. */
function AfterVerdict({ onVerdict, after, children }: { onVerdict: ActivityRenderContext["onVerdict"]; after: ReactNode; children: (onVerdict: ActivityRenderContext["onVerdict"]) => ReactNode }) {
  const [judged, setJudged] = useState(false);
  const report = useCallback((id: string, verdict: "right" | "wrong" | null) => { setJudged(verdict !== null); onVerdict?.(id, verdict); }, [onVerdict]);
  return <>{children(report)}{judged && after}</>;
}
