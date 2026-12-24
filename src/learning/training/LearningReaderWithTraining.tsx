import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import LearningReader from "../reader/LearningReader";
import { lazyWithRetry } from "../../lazyWithRetry";
import type { ReaderContentApi } from "../reader/readerContentApi";
import type { ExamItemHost, LibraryTrainingHost, TrainingClient, TrainingListEntry, TrainingStatus } from "./types";
import type { StudyAttemptResponse, StudyClient, StudyHost, StudyModuleState, StudyPageState, StudyPageStatus, StudyResponse } from "../study/types";
import type { SearchScope } from "../content/searchProvider";
import type { SearchHit, SearchProviderFactory } from "../search/searchModel";
import type { AnnotationsClient } from "../annotations/annotationsClient";
import type { CodeRunAccess } from "../run/runClient";

// The runner (and the exam question primitive it pulls) is code-split: reading never pays for practising.
const LearningTrainingRunner = lazy(lazyWithRetry(() => import("./LearningTrainingRunner"), "learning-training-runner"));

type ListState = { kind: "loading" } | { kind: "error" } | { kind: "ready"; byId: Record<string, TrainingListEntry> };
type StudyState = { kind: "loading" } | { kind: "error" } | { kind: "ready"; pages: Record<string, StudyPageState>; modules: Record<string, StudyModuleState> };
type View = { kind: "reader"; pageId?: string; presentation?: boolean } | { kind: "training"; trainingId: string; returnPageId?: string; returnPresentation?: boolean };

/**
 * The ONE Reader-plus-training host used by BOTH the teacher's Learning Materials and the student's portal. It does
 * not fork the Reader: it mounts the SAME LearningReader with an injected `training` seam, remembers the current
 * page (and whether the Reader was in presentation mode), swaps the Reader for the shared LearningTrainingRunner when
 * a training is opened and, on return, remounts the Reader on the SAME page (never page 1) in the same mode. The availability list is read ONCE per mount (and again after a
 * training closes, so best results refresh); a page never issues per-block requests.
 *
 * `client === null` → no session → the Reader renders with no training host (generic cards, zero requests).
 */
export default function LearningReaderWithTraining({ courseId, bookTools, bookColumns, api, onExit, exitLabel, client, actor, onTrainingSubmitted, study = null, codeRun = null, onStudyPointsEarned, initialPageId, initialModuleId, onPageChange: onPageChangeProp, embedded = false, visitedScope, searchScope, onSearchOpen, searchProviderFactory, annotations = null, formAttachToken, networkLabDraftKey, bookDraftOwner }: {
  courseId: string;
  /** DG21 — the STUDENT's session for the book's diagram editor «أرفق بالاستمارة» (passed to the reader's tool bar). */
  formAttachToken?: string;
  /** Phase T11 — the class's chosen book tools (passed to the reader's tool bar); absent ⇒ the book's built-in set. */
  bookTools?: unknown;
  /** V27c — the trace columns the class's teacher kept with the book's C# examples (a student's reader). */
  bookColumns?: unknown;
  api?: ReaderContentApi;
  onExit: () => void;
  exitLabel: string;
  client: TrainingClient | null;
  actor: "student" | "teacher";
  /** Fired after a graded submission was accepted by the server (hosts use it to refresh Strength on exit). */
  onTrainingSubmitted?: () => void;
  /** Study-Practice transport (student sessions). `null` → in-page practice stays local, no study UI, no request. */
  study?: StudyClient | null;
  /** 899371 P8 — «جرّب الكود» transport. `null` → C# blocks show no run button and no request is made. */
  codeRun?: CodeRunAccess | null;
  /** Fired when the server awarded study points (hosts use it to refresh Strength on exit). */
  onStudyPointsEarned?: () => void;
  /** The page the Reader should open on FIRST mount (e.g. a Course-Overview section shortcut). Forwarded verbatim
   *  to the wrapped LearningReader's `initialPageId` — read once, validated there against the manifest with the
   *  Reader's existing controlled fallback. A remount with no value opens the book from its canonical beginning
   *  (so «بدء القراءة» never inherits a section shortcut). Never re-read after mount. */
  initialPageId?: string;
  /** Phase L.2 — open at this module's first page when no page is given (a student's unit link). Forwarded verbatim;
   *  a remount after a training carries its page id, which wins. */
  initialModuleId?: string;
  /** Phase 9A — the Reader's own page-change signal, forwarded to the host (the student portal remembers the page for
   *  «أكمل من حيث توقفت»). Read through a ref: a new callback identity never re-arms anything in the Reader. */
  onPageChange?: (pageId: string) => void;
  /** SEMANTICS only, forwarded verbatim to LearningReader: the host already owns the page's <main> (the teacher app
   *  shell), so the Reader's content column renders as a <div>. Default false (the student's full-screen Reader). */
  embedded?: boolean;
  /** Phase 21E L2-B — the authenticated student's scope for the device-local "visited" marks, forwarded to the Reader
   *  for STUDENT sessions only (a teacher preview never shows marks). Absent → no marks. */
  visitedScope?: string;
  /** Phase 21E L3-B — the in-book search release set, forwarded to the Reader. A STUDENT session never searches "all":
   *  that value is refused here (the Reader then shows no search), so only a teacher host can search a whole course. */
  searchScope?: SearchScope["allowedModuleIds"];
  /** Phase 21E L3-B — open-time entitlement re-check for a search result, forwarded to the Reader. */
  onSearchOpen?: (hit: SearchHit) => Promise<boolean> | boolean;
  /** Phase L.5 — the student's private annotations, forwarded to the Reader for STUDENT sessions only (a teacher preview
   *  never gets one, whatever a host passes). */
  annotations?: AnnotationsClient | null;
  /** L3-7 — the search provider, forwarded to the Reader. */
  searchProviderFactory?: SearchProviderFactory;
  /** B5 — the student's own name for the book's network-lab draft, forwarded for STUDENT sessions only: a student session without one
   *  keeps and reads none (never the device-wide draft); a teacher preview keeps the device-wide one, whatever a host passes. */
  networkLabDraftKey?: string;
  /** B6 — the student's opaque owner for the book's drafts (the diagram editor, «ابنِ الشبكة»), forwarded for STUDENT sessions only on
   *  the same rule: a student session without one keeps and reads none; a teacher preview keeps the device-wide ones. */
  bookDraftOwner?: string;
}) {
  const [view, setView] = useState<View>({ kind: "reader", pageId: initialPageId });
  const [list, setList] = useState<ListState>({ kind: "loading" });
  const [listNonce, setListNonce] = useState(0);
  const [studyState, setStudyState] = useState<StudyState>({ kind: "loading" });
  const [studyNonce, setStudyNonce] = useState(0);
  const pageRef = useRef<string | undefined>(undefined);
  const presentationRef = useRef(false);            // the Reader's presentation mode, remembered across a training

  // The list is set from the async callbacks only (the initial state is "loading"; a refresh resets it from the
  // handler that requests it), so nothing is set synchronously inside the effect.
  useEffect(() => {
    if (!client) return;
    let alive = true;
    client.list()
      .then(r => {
        if (!alive) return;
        const byId: Record<string, TrainingListEntry> = {};
        for (const t of r.trainings || []) byId[t.trainingId] = t;
        setList({ kind: "ready", byId });
      })
      .catch(() => { if (alive) setList({ kind: "error" }); });
    return () => { alive = false; };
  }, [client, listNonce]);

  // The study state is read ONCE per mount (a swap to the runner and back never re-reads it); each accepted
  // attempt updates it from the server's own response, so the page bar and the cards never guess.
  useEffect(() => {
    if (!study) return;
    let alive = true;
    study.state(courseId)
      .then(r => { if (alive) setStudyState({ kind: "ready", pages: r.pages || {}, modules: r.modules || {} }); })
      .catch(() => { if (alive) setStudyState({ kind: "error" }); });
    return () => { alive = false; };
  }, [study, courseId, studyNonce]);
  const onStudyPointsEarnedRef = useRef(onStudyPointsEarned);
  useEffect(() => { onStudyPointsEarnedRef.current = onStudyPointsEarned; }, [onStudyPointsEarned]);
  const studyHost = useMemo<StudyHost | undefined>(() => {
    if (!study) return undefined;
    return {
      pageStatus(pageId: string): StudyPageStatus {
        if (studyState.kind === "loading") return { kind: "loading" };
        if (studyState.kind === "error") return { kind: "error" };
        const page = studyState.pages[pageId];
        const moduleId = page?.moduleId;
        return { kind: "ready", completed: new Set(page?.completed ?? []), eligible: page?.eligible ?? 0, module: moduleId ? (studyState.modules[moduleId] ?? null) : null };
      },
      async report(pageId: string, activityId: string, response: StudyResponse): Promise<StudyAttemptResponse> {
        const r = await study.attempt(courseId, pageId, activityId, response);
        if (r.correct && r.actor === "student" && r.study !== false) {
          // MONOTONIC within the mounted session: two right answers can be in flight at once and their responses can
          // arrive out of order; the client keeps the union of completed ids and the max of the module values it has
          // seen, so an older snapshot can never roll a module back (the server storage is right either way).
          setStudyState(prev => {
            if (prev.kind !== "ready") return prev;
            const old = prev.pages[pageId];
            const completed = [...new Set([...(old?.completed ?? []), ...r.page.completed])].sort();
            const page: StudyPageState = { moduleId: r.page.moduleId, completed, eligible: Math.max(old?.eligible ?? 0, r.page.eligible) };
            const oldModule = prev.modules[r.page.moduleId];
            const module: StudyModuleState = { completed: Math.max(oldModule?.completed ?? 0, r.module.completed), eligible: r.module.eligible, points: Math.max(oldModule?.points ?? 0, r.module.points), max: r.module.max };
            return { kind: "ready", pages: { ...prev.pages, [pageId]: page }, modules: { ...prev.modules, [r.page.moduleId]: module } };
          });
          if (studyState.kind === "error") setStudyNonce(n => n + 1);
          if (r.gained > 0) onStudyPointsEarnedRef.current?.();
        }
        return r;
      },
    };
  }, [study, courseId, studyState]);

  const onPageChangePropRef = useRef(onPageChangeProp);
  useEffect(() => { onPageChangePropRef.current = onPageChangeProp; }, [onPageChangeProp]);
  const onPageChange = useCallback((pageId: string) => { pageRef.current = pageId; onPageChangePropRef.current?.(pageId); }, []);
  const onPresentationChange = useCallback((on: boolean) => { presentationRef.current = on; }, []);
  const refreshList = useCallback(() => { setList({ kind: "loading" }); setListNonce(n => n + 1); }, []);

  const host = useMemo<LibraryTrainingHost | undefined>(() => {
    if (!client) return undefined;
    return {
      status(trainingId: string): TrainingStatus {
        if (list.kind === "loading") return { kind: "loading" };
        if (list.kind === "error") return { kind: "error" };
        const t = list.byId[trainingId];
        if (!t || !t.available || !t.title) return { kind: "unavailable" };
        return { kind: "available", title: t.title, best: t.best ?? null };
      },
      // The current page is captured HERE (an event), so the return remounts the Reader on the same page.
      onOpen(trainingId: string) { setView({ kind: "training", trainingId, returnPageId: pageRef.current, returnPresentation: presentationRef.current }); },
      onRetry: refreshList,
    };
  }, [client, list, refreshList]);

  // 791381s Phase 8C-2 — the advanced exam items of THIS course, over the same client (auth headers) as the trainings.
  const examItems = useMemo<ExamItemHost | undefined>(() => {
    const items = client?.examItems;
    if (!items) return undefined;
    return {
      load: itemId => items.load(courseId, itemId),
      // Phase 8D — a completion recorded by the server refreshes the page's study state (its bar and module points).
      check: async (itemId, answers) => {
        const r = await items.check(courseId, itemId, answers);
        if (r.study?.persisted) { setStudyNonce(n => n + 1); if (r.study.gained > 0) onStudyPointsEarnedRef.current?.(); }
        return r;
      },
    };
  }, [client, courseId]);

  // The runner's client wraps the host's so a successful submission is observable (Strength refresh on exit).
  const runnerClient = useMemo<TrainingClient | null>(() => {
    if (!client) return null;
    return {
      list: () => client.list(),
      load: id => client.load(id),
      submit: async (id, answers) => { const r = await client.submit(id, answers); onTrainingSubmitted?.(); return r; },
    };
  }, [client, onTrainingSubmitted]);

  if (view.kind === "training" && runnerClient) {
    return (
      <Suspense fallback={<p className="eb-muted" role="status">جارٍ فتح التدريب...</p>}>
        <LearningTrainingRunner
          trainingId={view.trainingId}
          actor={actor}
          client={runnerClient}
          exitLabel="العودة إلى الصفحة"
          onExit={() => { setView({ kind: "reader", pageId: view.returnPageId, presentation: view.returnPresentation }); refreshList(); }}
        />
      </Suspense>
    );
  }

  return (
    <LearningReader
      courseId={courseId}
      bookTools={bookTools}
      bookColumns={bookColumns}
      api={api}
      onExit={onExit}
      exitLabel={exitLabel}
      training={host}
      examItems={examItems}
      study={studyHost}
      codeRun={codeRun ?? undefined}
      visualRun={actor === "teacher"}
      formAttachToken={formAttachToken}
      initialPageId={view.kind === "reader" ? view.pageId : undefined}
      initialModuleId={initialModuleId}
      onPageChange={onPageChange}
      initialPresentation={view.kind === "reader" ? view.presentation : undefined}
      onPresentationChange={onPresentationChange}
      embedded={embedded}
      visitedScope={actor === "student" ? visitedScope : undefined}
      searchScope={actor === "student" && searchScope === "all" ? undefined : searchScope}
      onSearchOpen={onSearchOpen}
      searchProviderFactory={searchProviderFactory}
      annotations={actor === "student" ? annotations : null}
      networkLabDraftKey={actor === "student" ? networkLabDraftKey ?? "" : undefined}
      bookDraftOwner={actor === "student" ? bookDraftOwner ?? "" : undefined}
    />
  );
}
