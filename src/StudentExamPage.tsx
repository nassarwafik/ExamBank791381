
import {useEffect,useMemo,useRef,useState,useCallback,Suspense,lazy,type ReactNode} from "react";
import {assignmentTypeLabel} from "./assignments/assignmentType";
import {RevisionBanner,RevisionQuestionNote} from "./student/exam/RevisionNotes";
import {isLockedInRevision,type RevisionView} from "./student/exam/revisionView";   // Tadris+ TU3 — a task returned for revision
import ToolDockBoundary from "./studentTools/ToolDockBoundary";
import {IconCheck,IconMenu} from "./icons";
import {useConfirm} from "./ui/useConfirm";
import {usePrefersReducedMotion} from "./ui/usePrefersReducedMotion";
import ProgressBar from "./ui/ProgressBar";
import SaveStatus from "./student/exam/SaveStatus";
import ExamTopBar from "./student/exam/ExamTopBar";
import ExamDetailsDisclosure from "./student/exam/ExamDetailsDisclosure";
import {formatDateLatn,formatDateTimeLatn} from "./student/exam/format";
import StudentQuestionCard,{qid,answered} from "./StudentQuestionCard";
import type {Question,Answer} from "./StudentQuestionCard";
import type {ExamSection} from "./examStructure";
import {normalizeExamTheme} from "./examTheme";
import type {FieldValue} from "./StudentQuestionCard";
import {normalizeExamStructure,calculateSectionProgress,selectGradedUnits} from "./examStructure";
import {StructuredSectionQuestion} from "./StructuredExamSection";
// Phase 19G — the scenario block (shared sources) of a page whose question belongs to a scenario: lazy, rendered beside the question on wide screens.
const ScenarioView=recoverableLazy("ScenarioView",()=>import("./scenario/ScenarioView"));
// Phase T2 — the student tool bar (calculator, IPv4 calculator …): its own lazy chunk, loaded only for an exam whose teacher allowed tools.
// A plain lazy (never a reload, never the question recovery card): ToolDockBoundary contains a failed chunk so the exam is untouched.
const StudentToolDock=lazy(()=>import("./studentTools/StudentToolDock"));
import {buildQuestionPages,clampPageIndex,countAnsweredPages} from "./student/exam/questionPager";
import ExamBottomNavigation from "./student/exam/ExamBottomNavigation";
import QuestionNavigatorDialog from "./student/exam/QuestionNavigatorDialog";
import ExamSectionContext from "./student/exam/ExamSectionContext";
import ExamReviewScreen from "./student/exam/ExamReviewScreen";
import StructuredExamCover from "./StructuredExamCover";
import ExamGeneralInstructions from "./ExamGeneralInstructions";
import {StudentAttemptContext,type StudentAttemptApi} from "./questionTypes/studentAttemptContext";
import {normalizeCoverPage,examMarksDistribution,type ExamCoverPage,type MarksDistribution} from "./examCover";
import {projectStudentToolsForStudent} from "./studentTools/studentToolsSpec";
import {studentToolsSummary} from "./studentTools/studentToolsCatalog";
import {countdownTone} from "./examTimer";
import {isUnexpectedStatus,trackingSuffix} from "./lib/requestTrace";
import {deriveSaveState,shouldWarnBeforeUnload} from "./studentSaveState";
import {scoreLabel,gradingClass,resolveGradingStatus,type GradingStatus} from "./gradingStatus";
import {codingGradingStatusOf,shouldPollCodingGrading,scoreWithheld,withheldScoreLabel,resultsNotReleased,resultsNotReleasedLabel,PENDING_SCORE_DASH} from "./codingGradingStatus";
import {useCodingGradingPoll,type PollOutcome} from "./useCodingGradingPoll";
import CodingGradingStatusPanel from "./student/CodingGradingStatusPanel";
import {normalizeAttemptPolicy,formatRemaining} from "./assignments/attemptPolicy";
import {rememberStrictExit,pendingStrictExit,clearStrictExit,sessionStillHolds,pruneDeviceCopies} from "./student/exam/strictExitMarker";
// Phase 20D.1 — the enterprise presentation engine (opt-in by a delivered `presentation` object; absent ⇒ the legacy themed page, unchanged).
import PresentationRoot,{SectionPresentationScope} from "./presentation/PresentationRoot";
import SolutionReplayList,{type SolutionReplayItem} from "./SolutionReplayList";   // Phase SIM-2 — «شاهد الحل يتحرك»
import SectionShellHeader from "./presentation/SectionShellHeader";
import {sectionShellOf,sectionMarksLabel} from "./presentation/presentationRuntime";
// Phase 21E.3 — per-question fault isolation, focus after major transitions, one calm polite announcer (timer thresholds + save).
import {recoverableLazy} from "./recoverableLazy";
import QuestionErrorBoundary from "./student/exam/QuestionErrorBoundary";
import {QuestionRecoveryContext,RECOVERY_LINE_ATTRIBUTE,type QuestionRecovery} from "./student/exam/questionRecovery";
import {timerAnnouncement,timerNoticeKey,readTimerNotices,writeTimerNotices,saveAnnouncement} from "./student/exam/examAnnouncements";
import {createExamAnnouncer} from "./student/exam/examAnnouncer";
import {installKeyboardReveal,revealDelta} from "./student/exam/keyboardReveal";
import {mergeStaleDraft} from "./student/exam/draftMerge";
import {saveRetryDelay,exhaustedSaveGap,actionSaveRetryDelay,leadRemaining,retryTooLate} from "./student/exam/saveRetry";   // B2 — automatic retry of a failed save
import {startRetryDelay,isTransientStartFailure,startFailureKind,startRetryText,startGiveUpText,type StartFailureKind} from "./student/exam/startRetry";   // EX-17 — automatic retry of a start at the bell
import ResultBreakdown,{type QuestionBreakdown} from "./student/exam/ResultBreakdown";
import {LateWindowNotice,LateResultNote,type LateWindow} from "./student/exam/LateNotice";   // D5 (item 10)
import {studentIdFromToken,readJournal,writeJournal,clearJournal,type AnswerJournal} from "./student/exam/answerJournal";
// Phase 21E.3 — assessment integrity: the record of questions whose renderer could not recover (see student/exam/renderFailures.ts).
// Phase T8 — the attempt's count of tool openings rides with every save / pause / submit (the teacher's information only).
import {bumpToolUsage,serverToolUsage,maxToolUsage,toolUsageRequestField,type ToolUsageCounts} from "./studentTools/toolUsage";
import {EMPTY_RENDER_FAILURES,reduceRenderFailure,failedQuestionIds,renderFailureReport,unavailablePages,renderFailureSubmitWarning,type RenderFailureState,type RenderFailureEvent,type RenderFailureReport} from "./student/exam/renderFailures";
import type {SaveStateKind} from "./studentSaveState";
import {NETWORK_ERROR_TEXT,UNEXPECTED_RESPONSE_TEXT,safeJson,userFacingMessage} from "./userFacingErrors";

type ExamBody={presentation?:unknown;title?:string;metadata?:{school?:string;subject?:string;grade?:string;className?:string;generalInstructions?:string};presentationTheme?:string;coverPage?:ExamCoverPage;questions?:Question[];sections?:ExamSection[];studentTools?:unknown};
type Assignment={assignmentId:string;title:string;assignmentType?:string;instructions:string;openAt:string;dueAt:string;effectiveDueAt?:string;maxAttempts:number;questionCount:number;totalMarks:number;durationMinutes?:number;requiresStart?:boolean;timed?:boolean;attemptPolicy?:string;marksDistribution?:MarksDistribution;exam:ExamBody;labMode?:boolean};
type Answers=Record<string,Answer>;
type Result={resultsVisible?:boolean;resultsVisibility?:string;resultsVisibleAt?:string;autoGradingPending?:boolean;autoGradingStatus?:string;technicalHolds?:number;attemptNumber:number;submittedAt:string;score:number;totalMarks:number;percentage:number;manualReviewMarks:number;finalized:boolean;gradingStatus?:GradingStatus;teacherFeedback?:string;timedOut?:boolean;startedAt?:string;endedAt?:string;endReason?:string;questionGrades?:Array<{questionId:string;score:number;maxMarks:number;correct:boolean;manualReview:boolean}>;questionBreakdown?:QuestionBreakdown;late?:unknown;rawScore?:number;latePenalty?:number};
// Grading status is server-authoritative (result.gradingStatus). For an older cached result the SHARED
// resolver derives it from manualReviewMarks/finalized — never from score/percentage. No local copy.
const resultGradingStatus=(r:Result):GradingStatus=>resolveGradingStatus(r);
// Phase 7A (model 3): attemptEpoch advances on pause/resume; a paused attempt carries its stopped budget.
type ActiveAttempt={attemptNumber:number;startedAt:string;endsAt:string;status?:string;lastSavedAt?:string;attemptEpoch?:number;pausedAt?:string;pausedRemainingMs?:number|null;pauseCount?:number};
type State={solutionReplays?:SolutionReplayItem[];revision?:RevisionView;draftToolUsage?:Record<string,number>;attemptsUsed:number;allowedAttempts:number;canAttempt:boolean;dueClosed:boolean;lateWindow?:LateWindow;draftAnswers:Answers;draftSavedAt:string;draftRevision?:number;latestResult:Result|null;attempts:Array<Result>;durationMinutes?:number;timed?:boolean;attemptModelVersion?:number;attemptPolicy?:string;effectiveDueAt?:string;requiresStart?:boolean;attemptStatus?:string;serverNow?:string;activeAttempt?:ActiveAttempt|null;effectiveAttemptEndsAt?:string;attemptExpired?:boolean;canStartAttempt?:boolean;canWrite?:boolean};
type Props={token:string;assignment:Assignment;studentName:string;className:string;onBack:()=>void;onLogout:()=>void};
// Roadmap #10/#11 — a stable identity for the attempt a local dirty snapshot was produced under, so a
// reconnect/late write can never land on a DIFFERENT (newer) attempt.
// Phase 7A: a model-3 attempt also carries its EPOCH (pause/resume boundary). A snapshot produced before a pause is a
// DIFFERENT context from the resumed attempt even though number and startedAt are equal.
type AttemptCtx={attemptNumber:number;startedAt:string;attemptEpoch?:number}|null;
// Review Fix 3 — the strict exit flows running on this device (a page left inside the app may still be finishing one).
const runningStrictExits=new Map<string,Promise<void>>();
const attemptId=(st:State|null):AttemptCtx=>st&&st.activeAttempt?{attemptNumber:Number(st.activeAttempt.attemptNumber),startedAt:String(st.activeAttempt.startedAt||""),...(typeof st.activeAttempt.attemptEpoch==="number"?{attemptEpoch:st.activeAttempt.attemptEpoch}:{})}:null;
const sameAttempt=(a:AttemptCtx,b:AttemptCtx):boolean=>!!a&&!!b&&a.attemptNumber===b.attemptNumber&&a.startedAt===b.startedAt&&a.attemptEpoch===b.attemptEpoch;
// The identity a write/lifecycle request asserts (the server re-checks every field against the live attempt).
const identityOf=(ctx:AttemptCtx)=>ctx?{expectedAttemptNumber:ctx.attemptNumber,expectedStartedAt:ctx.startedAt,...(typeof ctx.attemptEpoch==="number"?{expectedAttemptEpoch:ctx.attemptEpoch}:{})}:{};


class ApiError extends Error{
 status:number;
 requestId:string;
 code:string;
 constructor(status:number,message:string,requestId="",code=""){super(message);this.status=status;this.requestId=requestId;this.code=code}
}
// B1 review fix — the bounded backoff of the reconnect check (three retries, as the write path's [1000,2000,4000]).
const RECOVER_RETRY_MS=[1000,2000,4000] as const;
// QA-8 — the server refused a whole-draft write composed from an older draft (another device / tab saved since).
const isDraftStale=(e:unknown)=>e instanceof ApiError&&e.status===409&&e.code==="DRAFT_STALE";
const DRAFT_MERGED_TEXT="حُفظت إجابات لهذه المحاولة من جهاز أو نافذة أخرى، ودُمجت مع إجاباتك هنا. راجع إجاباتك ثم أعد المحاولة.";
const JOURNAL_RESTORED_TEXT="أعدنا إجابات محفوظة على هذا الجهاز لم تكن قد وصلت إلى الخادم بسبب انقطاع الاتصال، ونحفظها الآن. راجع إجاباتك قبل التسليم.";
// Roadmap #9: keep the Arabic message; append a subtle "(رمز التتبع: …)" ONLY for an unexpected server error
// (5xx / network) that carries a correlation id — never for an expected 401/409 etc.
function errText(e:unknown,fallback:string):string{
 const base=e instanceof Error?e.message:fallback;
 if(e instanceof ApiError&&isUnexpectedStatus(e.status)&&e.requestId)return base+trackingSuffix(e.requestId);
 return base;
}

// UX-7b-1: dates/times shown to students use Western digits (formatDateTimeLatn / formatDateLatn).
const durationLabel=(m:number|undefined)=>m&&m>0?m+" دقيقة":"بدون مؤقت";

export default function StudentExamPage({token,assignment,studentName,className,onBack,onLogout}:Props){
 const theme=normalizeExamTheme(assignment.exam.presentationTheme);
 const [exam,setExam]=useState<ExamBody>(assignment.exam);
 const qs=exam.questions||[];
 const [answers,setAnswers]=useState<Answers>({}),[state,setState]=useState<State|null>(null),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[writeRetrying,setRetrying]=useState(false),[checkRetrying,setCheckRetrying]=useState(false),[,setSaveFailed]=useState(false),[,setDirty]=useState(false),[submitBusy,setSubmitBusy]=useState(false),[error,setError]=useState(""),[result,setResult]=useState<Result|null>(null),[started,setStarted]=useState(true),[coverStarted,setCoverStarted]=useState(false);
 // UX-7b-2 — LOCAL presentation state only (never derived from network state): the displayed question, the
 // answer/review view and the navigator dialog. Navigation is immediate and never waits for or triggers a save.
 const [pageIndex,setPageIndex]=useState(0),[view,setView]=useState<"answer"|"review">("answer"),[navOpen,setNavOpen]=useState(false);
 // Focus contract: set ONLY by an intentional navigation (Next / Previous / navigator jump / review enter-leave); the
 // effect below moves focus to the new heading once, after render. Autosave, timer ticks and resyncs never set it.
 const pendingFocusRef=useRef<"question"|"review"|null>(null),questionHeadingRef=useRef<HTMLHeadingElement|null>(null),reviewHeadingRef=useRef<HTMLHeadingElement|null>(null),resultHeadingRef=useRef<HTMLHeadingElement|null>(null);
 // Phase 21E.3 — assessment integrity: which questions could not be displayed (their recovery card did not recover). Presentation
 // state beside the answers, never inside them: the review screen / navigator show «تعذّر عرضه», the submit confirmation warns, and
 // the report (question id + fixed code) travels with every save / pause / submit for the SERVER to verify and hold for the teacher.
 const [renderFailures,setRenderFailures]=useState<RenderFailureState>(EMPTY_RENDER_FAILURES);
 const reportRenderFailure=useCallback((e:RenderFailureEvent)=>setRenderFailures(s=>reduceRenderFailure(s,e)),[]);
 const failureReport=useMemo(()=>renderFailureReport(renderFailures),[renderFailures]);
 const failureReportRef=useRef<RenderFailureReport[]>(failureReport);
 useEffect(()=>{failureReportRef.current=failureReport},[failureReport]);
 // The field is ADDITIVE and sent only while there is something to report — or once more, empty, to clear a record the server holds —
 // so a request of an exam without any failure is byte-for-byte the historical body.
 const failureSentRef=useRef(false);
 const failureField=useCallback(():{renderFailures?:RenderFailureReport[]}=>{const r=failureReportRef.current;if(!r.length&&!failureSentRef.current)return {};failureSentRef.current=r.length>0;return {renderFailures:r}},[]);
 const failedIds=useMemo(()=>failedQuestionIds(renderFailures),[renderFailures]);
 // Phase T8 — openings per tool for THIS attempt (attemptNumber + startedAt). The server's counts seed it (a reload or a second device
 // resumes, never restarts); a new attempt starts empty. A legacy untimed draft gets its identity on the first save, so the move from
 // "no identity yet" to the first identity keeps the counts.
 const toolUsageRef=useRef<{key:string;counts:ToolUsageCounts}>({key:"",counts:{}});
 useEffect(()=>{const a=state&&state.activeAttempt,k=a?String(a.attemptNumber)+"|"+String(a.startedAt||""):"",srv=serverToolUsage(state&&state.draftToolUsage),cur=toolUsageRef.current;toolUsageRef.current=k===cur.key||cur.key===""?{key:k,counts:maxToolUsage(cur.counts,srv)}:{key:k,counts:srv}},[state]);
 const onToolOpen=useCallback((id:string)=>{const cur=toolUsageRef.current;toolUsageRef.current={key:cur.key,counts:bumpToolUsage(cur.counts,id)}},[]);
 const usageField=useCallback(()=>toolUsageRequestField(toolUsageRef.current.counts),[]);
 const failureSyncRef=useRef("");   // the report the server CONFIRMED last (set only by a successful save — Review Fix 4, P1); "" = none
 const reportKey=(r:RenderFailureReport[])=>r.map(f=>f.questionId+":"+f.code).join("|");
 // A new exam body (a started / resumed attempt) or a next legacy attempt renders every question afresh: the record starts empty
 // (a card that fails again reports again) and the server bookkeeping of the report restarts with it.
 const resetRenderFailures=useCallback(()=>{setRenderFailures(EMPTY_RENDER_FAILURES);failureSyncRef.current="";failureSentRef.current=false},[]);
 // Phase 21E.3 — the ONE polite announcer of the running exam (timer thresholds, save problems / recovery, recovery cards),
 // outside React (student/exam/examAnnouncer.ts): it settles before its first message, keeps each message at least a short gap
 // before the next, clears it later, and reports a message dropped when the questions screen closes before it was written.
 const [examAnnouncer]=useState(()=>createExamAnnouncer());
 const attachAnnouncer=useCallback((el:HTMLParagraphElement|null)=>examAnnouncer.attach(el),[examAnnouncer]);
 const announce=useCallback((text:string,onDelivered?:()=>void,onDropped?:()=>void)=>examAnnouncer.announce(text,onDelivered,onDropped),[examAnnouncer]);
 // Back to the first question in answer mode — ONLY when a genuinely different attempt/generation is adopted or a new
 // attempt starts. A same-attempt resync (timer/state refresh, clean draft adoption) never moves the student.
 const resetPager=useCallback(()=>{setPageIndex(0);setView("answer");setNavOpen(false)},[]);
 // EX-17 — while the start of an attempt waits for its automatic retry: null, else whether the last failure was a server answer (5xx).
 const [startRetry,setStartRetry]=useState<null|{kind:StartFailureKind;allBusy:boolean}>(null);
 const [starting,setStarting]=useState(false),[expired,setExpired]=useState(false),[remainingMs,setRemainingMs]=useState<number|null>(null);
 // Phase 7A — pausable «حفظ مؤقت والخروج» in flight; strict attempt ended because the student left the page.
 const [pausing,setPausing]=useState(false),[strictEnded,setStrictEnded]=useState(false),[leaving,setLeaving]=useState(false);   // leaving: a strict exit is saving, then ending the attempt
 const exitSentRef=useRef(false),strictArmedRef=useRef(false);
 // UX-7b-1 — shared confirmation (replaces window.confirm with identical texts/gating) and reduced-motion aware scrolling.
 const {confirm,confirmDialog}=useConfirm();
 const reducedMotion=usePrefersReducedMotion();
 const scrollTop=()=>window.scrollTo({top:0,behavior:reducedMotion?"auto":"smooth"});
 // Roadmap #10/#11 — connectivity is a HINT (navigator.onLine + online/offline events); it never means the
 // API is reachable. lastSavedAt is SERVER-authoritative only (state.draftSavedAt initially, response.savedAt
 // after each confirmed save). saveError = the bounded retry policy gave up.
 const [online,setOnline]=useState(typeof navigator==="undefined"||navigator.onLine!==false),[lastSavedAt,setLastSavedAt]=useState(""),[saveError,setSaveError]=useState(false);
 const onlineRef=useRef(online),stateRef=useRef<State|null>(null),answersRef=useRef<Answers>({}),dirtyAttemptRef=useRef<AttemptCtx>(null);
 // Roadmap #10/#11 — LEGACY untimed has no attempt identity (the server creates activeAttempt lazily on the
 // first saveDraft), so a legacy dirty snapshot is bound to a GENERATION = attemptsUsed (completed-attempt
 // count). If a resync shows attemptsUsed advanced (another tab submitted the attempt we were editing), the
 // old snapshot must never be uploaded as the next attempt; same generation keeps the normal clean/dirty rule.
 const dirtyGenerationRef=useRef(0);
 // Roadmap #10/#11 — the exact answers object last hydrated FROM THE SERVER. The autosave effect compares the
 // current `answers` against it by REFERENCE, so a server hydration (load / new attempt / adoption / reconcile)
 // is never mistaken for a user edit (a user edit always produces a brand-new object).
 const hydrationRef=useRef<Answers|null>(null);
 // QA-8 — the server draft this page's answers were composed from: its revision (asserted on every whole-draft write; null when
 // the server does not report one) and its answers (the base of a per-question merge after a 409 DRAFT_STALE).
 const draftRevisionRef=useRef<number|null>(null),draftBaseRef=useRef<Answers>({}),draftMergedRef=useRef(false);
 const draftBaseField=()=>draftRevisionRef.current===null?{}:{expectedDraftRevision:draftRevisionRef.current};
 // D1 — the device copy of answers the server has not confirmed (see answerJournal): written on every edit, rebased after a
 // confirmed save that left newer edits, removed when nothing is unsent or when the page adopts the server draft.
 // O4 (docs/enterprise-school-lab-mode-o4.md) — «وضع مختبر المدرسة» of the assignment's class (only the server's exact `true`): the copy is
 // kept in this tab only; anything else keeps it on the device, as before.
 const journalKeyRef=useRef({studentId:studentIdFromToken(token),assignmentId:assignment.assignmentId,perTab:assignment.labMode===true});
 useEffect(()=>{journalKeyRef.current={studentId:studentIdFromToken(token),assignmentId:assignment.assignmentId,perTab:assignment.labMode===true}},[token,assignment.assignmentId,assignment.labMode]);
 const [journalRestored,setJournalRestored]=useState(false);
 const dropJournal=()=>clearJournal(journalKeyRef.current.studentId,journalKeyRef.current.assignmentId);
 // A device copy may be restored only into the live writable attempt it was typed in (the recoverAndSave rule): modern = the same
 // attempt identity, not expired; legacy untimed = the same generation.
 const journalLive=(st:State,j:AnswerJournal<Answer>|null):j is AnswerJournal<Answer>=>{if(!j||!st.canWrite)return false;const rs=!!st.timed||Number(st.attemptModelVersion||0)>=2||!!st.requiresStart;
  return rs?(!st.attemptExpired&&!!st.activeAttempt&&sameAttempt(attemptId(st),j.attempt)):Number(st.attemptsUsed||0)===j.generation};
 // B3 — the time left before the attempt's last known end (the timed end, else the assignment's closing time, on the server-anchored
 // clock; null = none known): the device copies record that end and are kept until it + 3 days (deviceBinding.ts), never by the
 // edit's age alone. The page itself never reads the device clock for it.
 const knownEndIn=()=>retryRemainingMs();
 const syncJournal=(unsent:boolean)=>{if(!unsent){dropJournal();return}
  writeJournal<Answer>({...journalKeyRef.current,attempt:dirtyAttemptRef.current,generation:dirtyGenerationRef.current,base:draftBaseRef.current,answers:answersRef.current,endsInMs:knownEndIn()})};
 // QA-14 — one key per submit of one draft (attempt context + revision + generation): a retry of the SAME submit (a lost response)
 // re-sends the same key, so the server returns that submit's result instead of recording a second attempt.
 const submitKeyRef=useRef<{sig:string;key:string}|null>(null);
 const submitKeyFor=(sig:string)=>{if(!submitKeyRef.current||submitKeyRef.current.sig!==sig){const bytes=new Uint8Array(16);globalThis.crypto.getRandomValues(bytes);submitKeyRef.current={sig,key:Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("")}}return submitKeyRef.current.key};
 const loaded=useRef(false),timer=useRef<number|null>(null),revision=useRef(0),savedRevision=useRef(0),saveQueue=useRef<Promise<void>>(Promise.resolve()),submittingRef=useRef(false),mountedRef=useRef(true),latestTargetRevision=useRef(0);
 // Roadmap #10/#11 — a monotonically-increasing "save context" generation. Every AUTHORITATIVE server
 // hydration that resets attempt/save bookkeeping (applyServerAttemptState) bumps it. An in-flight save (or
 // its retry/error/reconcile side effects) captures the epoch when scheduled and is DROPPED SILENTLY if the
 // epoch has since changed, so a stale attempt-1 response can never contaminate attempt 2 (savedRevision /
 // lastSavedAt / dirty / error / retry). The server-side stale-attempt guard remains the final write backstop.
 const saveEpoch=useRef(0);
 const startingRef=useRef(false),finalizingRef=useRef(false);
 // Batch 5 (F3): after a finalize that failed while online (server error / dropped request), the countdown tick waits
 // 2s, 4s, 8s … (max 30s) before the next attempt instead of re-sending it every second. Reset on success and on reconnect.
 const finalizeRetryAt=useRef(0),finalizeFailures=useRef(0);
 const monotonicMs=()=>typeof performance!=="undefined"?performance.now():0;   // never the device clock (UX-7b timer authority)
 // Phase 17E-C — server-read tickets (see readAndAdopt). invalidateReads() makes every read issued before it stale.
 const readSeq=useRef(0),appliedRead=useRef(0);
 const invalidateReads=()=>{appliedRead.current=++readSeq.current};
 // Server-anchored clock: we never trust the device wall clock. On each server response we store the
 // server's effective-end and a performance.now() anchor; the countdown is (effEnd - (serverNow + (perf-anchor))).
 const effEndMs=useRef(0),serverAnchorMs=useRef(0),perfAnchor=useRef(0);
 const closeAnchor=useRef({closeMs:0,serverMs:0,perf:0});
 const timed=!!(state?.timed)|| (assignment.durationMinutes||0)>0;
 const hasActive=!!state?.activeAttempt;
 // B2A: an assignment REQUIRES an explicit server start when it is TIMED (B1) OR uses the unified
 // lifecycle (attemptModelVersion>=2, incl. UNTIMED). The pre-start payload carries requiresStart:true;
 // once loaded, state.timed / state.attemptModelVersion confirm it. Legacy untimed => false (historical).
 const requiresStart=timed||!!assignment.requiresStart||Number(state?.attemptModelVersion||0)>=2||!!state?.requiresStart;
 // INVARIANT: for a start-gated exam the question UI must NEVER render until the full exam body has
 // actually loaded. A server activeAttempt alone is NOT enough — the body fetch may have failed.
 // examBodyLoaded is derived from the presence of real questions/sections in the current local exam
 // (pre-start metadata has neither), so a resync that flips activeAttempt true can never reveal a
 // body-less exam.
 const examBodyLoaded=(exam.questions?.length||0)>0||(exam.sections||[]).some(s=>((s as {questions?:unknown[]}).questions?.length||0)>0);
 const needsStart=requiresStart&&!examBodyLoaded&&!result;
 // Can begin OR resume/retry loading: a fresh start (canStartAttempt) OR an existing server attempt whose
 // body has not loaded (so the compact button is never permanently disabled just because canStartAttempt
 // is false once an activeAttempt exists).
 const canStartOrResume=!!(state?.canStartAttempt||state?.activeAttempt);
 const writable=!!state?.canWrite&&!expired&&!strictEnded;
 // Phase 7A — the assignment's attempt policy (server-authoritative; a missing field is "continuous").
 const policy=normalizeAttemptPolicy(state?.attemptPolicy??assignment.attemptPolicy);
 const paused=state?.activeAttempt?.status==="paused";

 // Batch 5 (F2): the status decides before the body is read (a non-JSON 401 still logs out); a dropped connection or a non-JSON
 // body is shown in Arabic. A network failure stays a plain Error (not ApiError), so it stays retryable exactly as before.
 async function subApi<T>(options:RequestInit={}):Promise<T>{const h=new Headers(options.headers||{});h.set("Content-Type","application/json");h.set("x-student-token",token);h.set("Authorization","Bearer "+token);let r:Response;try{r=await fetch("/api/student-submission/"+encodeURIComponent(assignment.assignmentId),{...options,headers:h})}catch(e){if(e instanceof Error&&e.name==="AbortError")throw e;throw new Error(NETWORK_ERROR_TEXT)}const j=await safeJson<T&{error?:string;code?:string}>(r);if(r.status===401){onLogout();throw new ApiError(401,"انتهت الجلسة.")}if(!r.ok)throw new ApiError(r.status,userFacingMessage(j?.error,r.status,"حدث خطأ."),r.headers?.get?.("x-request-id")||"",typeof j?.code==="string"?j.code:"");if(j===null)throw new Error(UNEXPECTED_RESPONSE_TEXT);return j}
 const api=subApi;
 // Phase 17B — the generic attempt seam for registered renderers (coding practice runs): same-origin /api/ paths only; the
 // token is added HERE and never handed to the renderer, the Answer, storage or the builder.
 const attemptApi=useMemo<StudentAttemptApi>(()=>({assignmentId:assignment.assignmentId,request:(path,init={})=>{if(!path.startsWith("/api/")||path.includes("//"))return Promise.reject(new Error("path"));const h=new Headers(init.headers||{});h.set("x-student-token",token);h.set("Authorization","Bearer "+token);return fetch(path,{...init,headers:h})}}),[assignment.assignmentId,token]);
 // Re-anchor the local countdown clock to a fresh server state (serverNow + effectiveAttemptEndsAt).
 const anchorClock=useCallback((st:State)=>{
  const end=st.effectiveAttemptEndsAt?Date.parse(st.effectiveAttemptEndsAt):0;
  const sn=st.serverNow?Date.parse(st.serverNow):Date.now();
  // B2 Review Fix 1 (M2) — an untimed attempt has no end to count down, but the assignment closes it (the due date, or the end of
  // the late window): the automatic save retries are bounded by that moment on the same server-anchored clock.
  const close=!st.timed&&st.serverNow?Date.parse((st.lateWindow&&st.lateWindow.until)||st.effectiveDueAt||"")||0:0;
  closeAnchor.current={closeMs:close,serverMs:sn,perf:typeof performance!=="undefined"?performance.now():0};
  if(end){effEndMs.current=end;serverAnchorMs.current=sn;perfAnchor.current=(typeof performance!=="undefined"?performance.now():0);setRemainingMs(Math.max(0,end-sn))}
 },[]);
 // Loads the FULL student-sanitized exam body (only available after startAttempt). Never swallows a
 // failure into "empty exam": a non-2xx throws, a 401 runs the normal logout, and a still-pre-start
 // payload (requiresStart / no exam body) is treated as a retryable failure. The caller reveals the
 // questions ONLY when this resolves.
 async function fetchExamBody():Promise<ExamBody>{
  const h=new Headers();h.set("x-student-token",token);h.set("Authorization","Bearer "+token);
  let r:Response;try{r=await fetch("/api/student-assignment/"+encodeURIComponent(assignment.assignmentId),{headers:h})}catch{throw new Error(NETWORK_ERROR_TEXT)}   // Batch 5 (F2): never "Failed to fetch"
  let j:{assignment?:{exam?:ExamBody;requiresStart?:boolean};error?:string}={};try{j=await r.json()}catch{}
  if(r.status===401){onLogout();throw new ApiError(401,"انتهت الجلسة.")}
  if(!r.ok)throw new ApiError(r.status,j.error||"تعذر تحميل الأسئلة.",r.headers?.get?.("x-request-id")||"");
  if(j.assignment?.requiresStart||!j.assignment?.exam||(!j.assignment.exam.questions&&!j.assignment.exam.sections))throw new ApiError(409,"تعذر تحميل الأسئلة بعد بدء المحاولة. حاول مرة أخرى.");
  return j.assignment.exam;
 }
 // B2 — automatic retry of a failed save (student/exam/saveRetry.ts; docs/enterprise-exam-save-auto-retry-b2.md). A transient failure
 // (the network while the browser still says online, or a 5xx such as 503 "busy") is retried after about 2 s, 5 s, 10 s and 20 s
 // (±20 %), never later than 1 s before the attempt's end. The back-off belongs to the SAVE CONTEXT, not to one write: `saveGate` is
 // the earliest time the next write of this context may be sent, so a newer edit typed during an outage waits for it too (one
 // request per back-off step, never one per edit). `saveFailures` counts the transient failures since the last answer from the
 // server. Both restart on a confirmed save or any other answer of the server, a reconnect, a manual retry, a submit / pause / strict
 // exit, and a new save context (applyServerAttemptState).
 // Every pending automatic retry (this back-off and the reconnect check's, below) is a cancellable wait. Cancelling it ends the
 // write or check that was waiting WITHOUT sending anything: «إعادة محاولة الحفظ», a submit, a pause, a strict exit, the time-up
 // finalize, going offline, a new save context and closing the page each cancel it, so an automatic retry never runs beside (or
 // after) the action that replaced it.
 const retryWaits=useRef(new Set<(go:boolean)=>void>()),saveFailures=useRef(0),saveGate=useRef(0);
 // EX-17 — the wait before an automatic retry of the start. Its own set: no save back-off reset (a visibility resync, a reconnect)
 // cancels it; only closing the page does, and then nothing more is sent.
 const startWaits=useRef(new Set<(go:boolean)=>void>());
 // Review Fix 1 (M1) — every reset starts a new back-off generation. A request that was already in flight when an action reset the
 // back-off belongs to the old one: its failure starts no new chain (the action that reset it saves, pauses, checks or finalizes
 // itself). `actionSave` is set while a submit or a strict exit waits for its own save: that save is retried on the short chain.
 const backoffGen=useRef(0),actionSave=useRef(false);
 // Review Fix 2 — the strict exit's own save. From the confirmed exit until it is sent, every save runs as the EXIT'S save
 // (`exitSaving`): its own back-off (`exitFailures`, `exitGate`, the short chain), its own waits (`exitWaits`) that no
 // resetSaveBackoff cancels (a second back press, going offline, coming back, a reconnect, a new back-off), and it waits for the
 // connection instead of giving up offline (`onlineWaits`). The exit is sent only once that save is confirmed, its short chain is
 // exhausted or the server refused it. Only closing the page ends these waits — and then nothing is sent, the exit included.
 const exitSaving=useRef(false),exitFailures=useRef(0),exitGate=useRef(0),exitMergeFailures=useRef(0),exitInFlight=useRef(0);
 const exitWaits=useRef(new Set<(go:boolean)=>void>()),onlineWaits=useRef(new Set<(go:boolean)=>void>());
 // Review Fix 3 (M4) — the strict exit FLOW (from the confirmation, or from reopening an attempt whose exit is pending, until the exit
 // is answered) is not ended by leaving the page inside the app: its own saves and the exit itself are still sent after the unmount —
 // and nothing else — while the tab's platform session is still the one it started with (`exitToken`). After a sign-out or another
 // account's sign-in nothing more is sent; the durable marker (rememberStrictExit) keeps the exit for that student's next open.
 const mergeReadFailed=useRef(false),exitFlow=useRef(false),exitToken=useRef(""),exitFlowEnded=useRef<()=>void>(()=>{});
 // B3 (L9) — whether the durable marker of the exit in progress is really stored on this device (rememberStrictExit's answer).
 const markerDurable=useRef(true);
 // Once the flow finds the page closed without that session it is abandoned for good (`exitFlow` cleared): a session that comes back
 // later never lets this page send an exit whose save was cut short.
 const exitFlowAlive=useCallback(()=>{if(!exitFlow.current)return false;if(mountedRef.current||sessionStillHolds(exitToken.current))return true;exitFlow.current=false;return false},[]);
 const retryWait=useCallback((ms:number,exitOwned=false)=>new Promise<boolean>(resolve=>{
  if(!mountedRef.current&&!(exitOwned&&exitFlowAlive())){resolve(false);return}   // the page closed: no new wait, no write after it (but the exit flow's)
  const set=exitOwned?exitWaits.current:retryWaits.current;
  const done=(go:boolean)=>{window.clearTimeout(t);set.delete(done);resolve(go)};
  const t=window.setTimeout(()=>done(true),ms);set.add(done);
 }),[exitFlowAlive]);
 // The exit's save waits here while the browser is offline: true once it is back, false if the page closed (outside the exit flow).
 const onlineWait=()=>new Promise<boolean>(resolve=>{
  if(!mountedRef.current&&!exitFlowAlive()){resolve(false);return}
  if(onlineRef.current){resolve(true);return}
  const done=(go:boolean)=>{onlineWaits.current.delete(done);resolve(go)};
  onlineWaits.current.add(done);
 });
 const resetSaveBackoff=useCallback(()=>{backoffGen.current+=1;saveFailures.current=0;saveGate.current=0;for(const done of [...retryWaits.current])done(false)},[]);
 const endActionSave=()=>{actionSave.current=false;saveFailures.current=0;saveGate.current=0};
 // The attempt's time left on the server-anchored clock (anchorClock), or null when the attempt has no end (untimed).
 const attemptRemainingMs=():number|null=>stateRef.current?.effectiveAttemptEndsAt&&effEndMs.current?effEndMs.current-(serverAnchorMs.current+(monotonicMs()-perfAnchor.current)):null;
 // The time left for an AUTOMATIC retry: the attempt's end when it is timed, else the assignment's closing time (Review Fix 1, M2);
 // null when there is neither (an untimed attempt with no due date). A first send is not bounded by the closing time: the server
 // decides it (a 409 is reconciled), so a later due date the page has not seen yet never drops an edit.
 const retryRemainingMs=():number|null=>{const r=attemptRemainingMs();if(r!==null)return r;const c=closeAnchor.current;return c.closeMs?c.closeMs-(c.serverMs+(monotonicMs()-c.perf)):null};
 async function saveDraftSnapshot(snapshot:Answers,myRevision:number,attemptCtx:AttemptCtx,epoch:number){
  // B1 — duplicate-send guard: the server already confirmed this revision (or a newer one) of this context and the report the page
  // holds, so the same answers are never sent twice (a reconnect recovery and an edit's debounce queued for the same revision).
  const confirmed=()=>myRevision<=savedRevision.current&&failureSyncRef.current===reportKey(failureReportRef.current);
  if(myRevision<latestTargetRevision.current)return;
  if(epoch!==saveEpoch.current)return; // an authoritative hydration replaced the context before we started
  if(confirmed())return;
  // Review Fix 2 — a save that starts while the strict exit is saving is the exit's save (see exitSaving).
  const owned=exitSaving.current;
  if(owned)exitInFlight.current+=1;   // Review Fix 3 (L7): a reconnect queues no second exit save while one runs
  // Offline before we even start: don't fire a doomed request; leave the revision dirty for reconnect (#7). The exit's save waits for
  // the connection instead (below), so the exit never goes out before it.
  if(!onlineRef.current&&!owned){if(mountedRef.current){setSaving(false);setRetrying(false)}return}
  if(mountedRef.current)setSaveError(false);
  // The request carries the attempt identity the snapshot was produced under so the SERVER rejects a late
  // write that would land on a DIFFERENT (newer) attempt (stale-attempt guard).
  const identity=attemptCtx?{expectedAttemptNumber:attemptCtx.attemptNumber,expectedStartedAt:attemptCtx.startedAt,...(typeof attemptCtx.attemptEpoch==="number"?{expectedAttemptEpoch:attemptCtx.attemptEpoch}:{})}:{};
  let retry=false,sent=-1;
  try{
   for(;;){
    // B2 — the back-off of this save context: wait until the time the last failure set. «تتم إعادة المحاولة» meanwhile.
    const wait=(owned?exitGate.current:saveGate.current)-monotonicMs();
    if(wait>0){
     if(mountedRef.current){setSaving(false);setRetrying(true)}
     if(!(await retryWait(wait,owned)))return;   // cancelled: the action that cancelled it decides (nothing is sent from here)
    }
    if(myRevision<latestTargetRevision.current)return;
    if(epoch!==saveEpoch.current)return; // authoritative hydration replaced the context → drop silently
    if(!onlineRef.current){if(mountedRef.current){setSaving(false);setRetrying(false)}if(owned&&(await onlineWait()))continue;return}
    // B2 — never a write once the time-up finalize runs or the attempt's end has passed: the finalize grades the server's draft.
    if(finalizingRef.current)return;
    const remaining=attemptRemainingMs();
    if(remaining!==null&&remaining<=0)return;
    // Review Fix 1 — no automatic retry at or after the assignment's closing time (untimed, M2): the error and its button instead.
    // Review Fix 2 (Q8): none at or after that moment less the margin — the schedules keep a lead before it (leadRemaining).
    if(retry&&retryTooLate(retryRemainingMs())){if(mountedRef.current){setSaveFailed(true);setSaveError(true)}return}
    // Review Fix 1 (L1) — the page closed (or the student signed out): nothing is sent with this session afterwards, not even a
    // write that was queued behind a request still in flight at the close. The device copy (D1) keeps the answers.
    // Review Fix 3 (M4): except the strict exit flow's own save after an in-app leave, while the session is still the same.
    if(!mountedRef.current&&!(owned&&exitFlowAlive()))return;
    // (No second duplicate-send check here: every write runs through the serial saveQueue, so nothing else can confirm this revision
    // during this write's back-off — submit queues behind it, and the paths that reset the counters bump the epoch, checked above.)
    if(mountedRef.current){setSaving(true);setRetrying(false)} // B1: SAVING = a request is actually in flight
    try{
     const sentKey=reportKey(failureReportRef.current);sent=backoffGen.current;
     const resp=await api<{savedAt?:string;draftRevision?:number}>({method:"POST",body:JSON.stringify({action:"saveDraft",answers:snapshot,...failureField(),...usageField(),...identity,...draftBaseField()})});
     // STALE-SUCCESS GUARD: if the context changed while this request was in flight (another tab started a new
     // attempt / this one closed), this 200 belongs to the OLD attempt — never advance savedRevision or claim
     // a saved time for the new context. The server-side guard already refused any real cross-attempt write.
     if(epoch!==saveEpoch.current)return;
     if(owned){exitFailures.current=0;exitGate.current=0}else{saveFailures.current=0;saveGate.current=0}   // B2: the server answered — the back-off restarts
     savedRevision.current=Math.max(savedRevision.current,myRevision);failureSyncRef.current=sentKey;
     if(resp&&typeof resp.draftRevision==="number"){draftRevisionRef.current=resp.draftRevision;draftBaseRef.current=snapshot}   // QA-8: the new base
     syncJournal(revision.current>savedRevision.current);   // D1: nothing unsent → removed; newer edits → rebased on the confirmed draft
     // SERVER-authoritative saved time (#3): use response.savedAt, never Date.now().
     if(mountedRef.current){if(resp&&resp.savedAt)setLastSavedAt(String(resp.savedAt));setSaveFailed(false);setSaveError(false);setRetrying(false);setError("");setDirty(revision.current>savedRevision.current)}
     return;
    }catch(e){
     // STALE-ERROR GUARD: a failure of a superseded context must not reconcile, show an error/tracking code,
     // or retry for the new attempt (nor touch its back-off).
     if(epoch!==saveEpoch.current)return;
     // B2 — a transient failure (no answer from the server, or a 5xx) moves the back-off of this context forward, even when a newer
     // edit has superseded this write: that edit's save waits for it too. Any other answer of the server restarts the back-off.
     const transient=!(e instanceof ApiError)||e.status>=500;
     // Review Fix 1 (M1, L2) — this request was in flight when an action replaced the back-off (a submit, a pause, an exit, the
     // manual retry, a reconnect, the finalize): its failure starts no new chain and changes nothing the action now owns.
     // (The exit's save has its own back-off, which no reset replaces: its failures always count on its own short chain.)
     if(transient&&!owned&&sent!==backoffGen.current)return;
     let next:number|null=null;
     if(transient&&onlineRef.current){
      const remaining=leadRemaining(retryRemainingMs());
      if(owned){next=actionSaveRetryDelay(exitFailures.current,remaining);exitFailures.current+=1;exitGate.current=monotonicMs()+(next??0)}
      else if(actionSave.current){next=actionSaveRetryDelay(saveFailures.current,remaining);saveFailures.current+=1;saveGate.current=monotonicMs()+(next??0)}
      else{next=saveRetryDelay(saveFailures.current,Math.random(),remaining);saveFailures.current+=1;saveGate.current=monotonicMs()+(next??exhaustedSaveGap(Math.random(),remaining))}
      retry=next!==null;
     }else if(!transient){if(owned){exitFailures.current=0;exitGate.current=0}else{saveFailures.current=0;saveGate.current=0}}
     if(myRevision<latestTargetRevision.current)return;
     // A 409 (start-gated expiry, a stale autosave after another tab finalized/started a new attempt, or a
     // stale-attempt guard rejection) is NEVER blindly retried: reconcile against AUTHORITATIVE server state.
     if(e instanceof ApiError&&e.status===409){
      if(mountedRef.current){setSaving(false);setRetrying(false)}
      if(isDraftStale(e)&&await mergeAfterStaleDraft())return;   // QA-8: merged per question; the merged draft is queued against the new base
      // Review Fix 3 (L8): the exit's save was refused DRAFT_STALE and the merge could not read the server's draft (no answer): the
      // read is tried again inside the exit's own short chain (by sending the save again: refused again, then read). Exhausted → as
      // before: the exit follows and grades the server's draft; the device copy keeps this device's answers.
      if(owned&&isDraftStale(e)&&mergeReadFailed.current){
       const n=actionSaveRetryDelay(exitMergeFailures.current,leadRemaining(retryRemainingMs()));exitMergeFailures.current+=1;
       if(n!==null){exitGate.current=monotonicMs()+n;retry=true;continue}
      }
      if(requiresStart){const res=await reconcileTimed409();if(res!=="other")return}
      else{void resync()}
      if(epoch!==saveEpoch.current)return; // reconcile adopted a new context → don't stamp the old 409 message on it
      if(mountedRef.current){setError(e.message);setSaveFailed(true)} // expected 409 → message only, no tracking suffix
      return;
     }
     // A network TypeError while the browser has since gone offline → pause here; the reconnect flow resyncs
     // then re-saves the LATEST snapshot. No endless retry storm while offline (#9).
     if(!onlineRef.current){if(mountedRef.current){setSaving(false);setRetrying(false)}if(owned&&(await onlineWait()))continue;return}
     // Not transient, or no automatic retry left (the four retries were used, or the attempt's end is too close): the error and
     // «إعادة محاولة الحفظ». A later edit or the button saves again; nothing more is scheduled from here.
     if(!transient||next===null){
      if(mountedRef.current){setError(errText(e,"تعذر الحفظ التلقائي."));setSaveFailed(true);setSaveError(true);setSaving(false);setRetrying(false)}
      return;
     }
     // B1: during backoff we are NOT in flight → RETRYING (never masked by SAVING). The wait itself is at the top of the loop.
     if(mountedRef.current){setSaving(false);setRetrying(true)}
    }
   }
  }finally{
   if(owned)exitInFlight.current-=1;
   // Only clear the in-flight indicators if THIS context still owns them (a stale save must not reset the
   // new attempt's saving/retrying state).
   if(mountedRef.current&&epoch===saveEpoch.current){setSaving(false);setRetrying(false)}
  }
 }
 useEffect(()=>{mountedRef.current=true;pruneDeviceCopies();const waits=retryWaits.current,exitW=exitWaits.current,onlineW=onlineWaits.current,startW=startWaits.current;return()=>{
  mountedRef.current=false;for(const done of [...waits,...startW])done(false);   // EX-17: a start waiting for its retry sends nothing more
  // Review Fix 3 (M4): a strict exit flow still running goes on after an in-app leave — its waits stay, and the connection is followed
  // here (the page's own online / offline handlers are gone) until the flow ends. Otherwise every wait ends: nothing is sent.
  if(exitFlowAlive()){const on=()=>{onlineRef.current=true;for(const done of [...onlineW])done(true)},off=()=>{onlineRef.current=false};
   window.addEventListener("online",on);window.addEventListener("offline",off);
   exitFlowEnded.current=()=>{window.removeEventListener("online",on);window.removeEventListener("offline",off)};return}
  for(const done of [...exitW,...onlineW])done(false)}},[exitFlowAlive]);   // B2: closing the page ends every pending retry
 // D1 — the initial load found a device copy of unsent answers for THIS live writable attempt (the caller checked the identity /
 // legacy generation against authoritative state). Merge it per question onto the server draft exactly like a stale-draft merge
 // (questions changed on this device since the copy's base win; everything else is the server's), show it, and queue ONE ordinary
 // save. Nothing unsent (the server already has it all) → nothing to do. Returns whether answers were restored.
 function restoreJournal(st:State,journal:AnswerJournal<Answer>):boolean{
  const server=st.draftAnswers||{},merged=mergeStaleDraft(journal.base,journal.answers,server);
  if(JSON.stringify(merged)===JSON.stringify(server))return false;
  answersRef.current=merged;hydrationRef.current=merged;setAnswers(merged);   // shown now; saved below (not via the edit effect)
  revision.current+=1;latestTargetRevision.current=revision.current;setDirty(true);syncJournal(true);setJournalRestored(true);
  const myRevision=revision.current,ctx=attemptId(st),epoch=saveEpoch.current;
  saveQueue.current=saveQueue.current.catch(()=>{}).then(()=>saveDraftSnapshot(merged,myRevision,ctx,epoch));
  return true;
 }
 // Keep refs current for use inside window event handlers / async loops without re-subscribing.
 // B1 review fix — onlineRef is written ONLY by the online / offline handlers (synchronously, the latest event wins). It was also copied
 // from the rendered `online` state by an effect: when the connection returned right after the offline state rendered, that render's
 // effect ran after the "online" event and set the ref back to offline, and a save started then returned as if offline (no write,
 // no retry). The handlers are the only places `online` changes, so the copy added nothing but that stale write.
 useEffect(()=>{stateRef.current=state},[state]);
 useEffect(()=>{answersRef.current=answers},[answers]);
 useEffect(()=>{let cancelled=false;(async()=>{setLoading(true);try{const r=await api<{state:State}>();if(cancelled)return;const st=r.state;const journal=readJournal<Answer>(journalKeyRef.current.studentId,journalKeyRef.current.assignmentId);applyServerAttemptState(st);anchorClock(st);
  const rs=!!st.timed||Number(st.attemptModelVersion||0)>=2||!!st.requiresStart;
  if(rs){
   if(st.activeAttempt){
    // AUTHORITATIVE: a live/active attempt ALWAYS takes precedence over a historical latestResult (e.g.
    // attempt 2 active while attempt 1 already has a result). Otherwise the stale result would silently
    // suppress the countdown, timeout firing and resync during the active attempt.
    setResult(null);setStarted(true);
    if(st.attemptExpired){clearStrictExit(assignment.assignmentId,journalKeyRef.current.studentId);void triggerTimeout()}   // timed, paused, or (QA2-2) untimed past the due date: the server ends it
    else{
     setExpired(false);
     // Phase 7A strict: an exit that was sent while this page went away (possibly lost) is completed now, before any
     // question is shown again — the same attempt is never continued. Only for the SAME attempt identity (and the same student).
     // Review Fix 3 — also an exit confirmed but not answered (the page left inside the app, a tab closed, a sign-out, a long outage):
     // no answer can be edited; the newest device copy is saved first (the exit's own save), then the exit is sent.
     const sid=journalKeyRef.current.studentId,pending=pendingStrictExit(assignment.assignmentId,sid);
     if(normalizeAttemptPolicy(st.attemptPolicy)==="strict"&&pending&&sameAttempt(pending,attemptId(st))){exitSentRef.current=true;setStrictEnded(true);void resumeStrictExit(pending,st,journal)}
     else{if(pending)clearStrictExit(assignment.assignmentId,sid);if(journalLive(st,journal))restoreJournal(st,journal)}
    }
   }else{setResult(st.latestResult);setStarted(false);clearStrictExit(assignment.assignmentId,journalKeyRef.current.studentId)}
  }else{setResult(st.latestResult);const restored=journalLive(st,journal)&&restoreJournal(st,journal);setStarted(restored||st.attemptsUsed===0||Object.keys(st.draftAnswers||{}).length>0)}
  loaded.current=true}catch(e){if(!cancelled)setError(e instanceof Error?e.message:"تعذر تحميل المحاولة.")}finally{if(!cancelled)setLoading(false)}})();return()=>{cancelled=true;if(timer.current)window.clearTimeout(timer.current)}},[assignment.assignmentId,token]);
 useEffect(()=>{if(!loaded.current||!started||!writable||!examBodyLoaded||submittingRef.current)return;if(answers===hydrationRef.current)return;/* server hydration, not a user edit */revision.current+=1;latestTargetRevision.current=revision.current;setDirty(true);const myRevision=revision.current,snapshot=answers,ctx=attemptId(stateRef.current),epoch=saveEpoch.current;dirtyAttemptRef.current=ctx;dirtyGenerationRef.current=Number(stateRef.current?.attemptsUsed||0);syncJournal(true);if(timer.current)window.clearTimeout(timer.current);timer.current=window.setTimeout(()=>{if(submittingRef.current)return;if(epoch!==saveEpoch.current)return;/* context replaced before debounce fired */saveQueue.current=saveQueue.current.catch(()=>{}).then(()=>saveDraftSnapshot(snapshot,myRevision,ctx,epoch))},800);return()=>{if(timer.current)window.clearTimeout(timer.current)}},[answers,started,writable]);
 // Phase 21E.3 — when the set of unavailable questions changes (a card failed, recovered, or the student moved on), the server's draft
 // record follows shortly: one ordinary saveDraft of the CURRENT snapshot (the same revision — never a new edit), so a time-out, a
 // strict exit or a teacher end grades the saved draft WITH the report. A pending edit's save carries it anyway (the body reads the ref).
 const failureKey=useMemo(()=>reportKey(failureReport),[failureReport]);
 const saveSnapshotRef=useRef(saveDraftSnapshot);
 useEffect(()=>{saveSnapshotRef.current=saveDraftSnapshot});
 useEffect(()=>{
  if(!loaded.current||!started||!writable||!examBodyLoaded||submittingRef.current)return;
  if(failureSyncRef.current===failureKey)return;
  const t=window.setTimeout(()=>{
   if(submittingRef.current||!mountedRef.current)return;
   // Review Fix 4 (P1): never marked synced here — only a CONFIRMED save sets failureSyncRef; a save skipped offline or exhausted is
   // retried by the reconnect / manual-retry path (recoverAndSave) exactly like unsaved answers.
   const myRevision=revision.current,snapshot=answersRef.current,ctx=attemptId(stateRef.current),epoch=saveEpoch.current,save=saveSnapshotRef.current;
   saveQueue.current=saveQueue.current.catch(()=>{}).then(()=>save(snapshot,myRevision,ctx,epoch));
  },1200);
  return()=>window.clearTimeout(t);
 },[failureKey,started,writable,examBodyLoaded]);
 useEffect(()=>{const handler=(e:BeforeUnloadEvent)=>{if(!shouldWarnBeforeUnload(revision.current,savedRevision.current))return;e.preventDefault();e.returnValue=""};window.addEventListener("beforeunload",handler);return()=>window.removeEventListener("beforeunload",handler)},[]);
 // Resync the server-authoritative timer on reconnect and when returning to the tab; never a per-second poll.
 // Resync from AUTHORITATIVE server state. Not gated on `result` (a stale completed result must never
 // block resyncing a live active attempt). A live attempt takes precedence over latestResult and clears
 // any stale local `expired` (supports a freshly applied dueAtOverride reviving the attempt).
 // B2A #16: follow AUTHORITATIVE server state across tabs. When a start-gated attempt is active, take it
 // (active beats a stale result). When it is gone on the server (another tab submitted / it timed out),
 // stop the writable UI and show the latest result. Legacy untimed keeps its historical result-only sync.
 // THE single server-hydration / attempt-transition helper. Applies answers that came FROM THE SERVER
 // (initial load, a newly started attempt, adoption of a different attempt, a 409 reconcile). It marks the
 // draft object in hydrationRef so the autosave effect treats it as hydration (never a user edit), binds the
 // local dirty-attempt identity to this attempt, and RESETS all per-attempt bookkeeping (revision,
 // savedRevision, lastSavedAt, save flags) so a new attempt never inherits the previous attempt's state.
 const applyServerAttemptState=useCallback((st:State)=>{
  const draft=st.draftAnswers||{};
  // Bump the save epoch FIRST: any in-flight save (and its pending retry/error/reconcile) is now stale and
  // will be dropped silently, and cancel any queued autosave debounce so an obsolete snapshot is not even sent.
  saveEpoch.current+=1;resetSaveBackoff();   // B2: a pending automatic retry belongs to the replaced context — it ends without a write
  if(timer.current){window.clearTimeout(timer.current);timer.current=null}
  stateRef.current=st;setState(st);
  answersRef.current=draft;hydrationRef.current=draft;setAnswers(draft);
  draftRevisionRef.current=typeof st.draftRevision==="number"?st.draftRevision:null;draftBaseRef.current=draft;   // QA-8
  revision.current=0;savedRevision.current=0;latestTargetRevision.current=0;
  dirtyAttemptRef.current=attemptId(st);dirtyGenerationRef.current=Number(st.attemptsUsed||0);
  setLastSavedAt(String(st.draftSavedAt||""));setSaveError(false);setRetrying(false);setSaving(false);setDirty(false);
  clearJournal(journalKeyRef.current.studentId,journalKeyRef.current.assignmentId,false);   // D1: the server draft replaces the local answers (an unsent copy is restored only on the initial load, read before this); B3 RF1: nothing was sent, so an earlier version's copy stays until restored and stored again
 },[resetSaveBackoff]);
 // For an authoritative resync/reconcile that returns a LIVE active attempt, decide clean-vs-dirty. The SERVER
 // wins whenever this tab has no unsaved work: a DIFFERENT attempt, OR the SAME attempt while this tab is clean
 // (revision<=savedRevision) — another tab saved a newer draft, so adopt it via applyServerAttemptState (fresh
 // draftAnswers/draftSavedAt, reset bookkeeping, no autosave from hydration). ONLY when the SAME attempt has
 // genuine local unsaved edits do we preserve them and refresh timer/state alone (no cross-tab merge — a clean
 // stale tab must never overwrite the newer server draft, but real unsaved work is never discarded).
 const adoptOrKeepActive=useCallback((st:State)=>{
  const differentAttempt=!sameAttempt(attemptId(st),dirtyAttemptRef.current);
  const hasLocalUnsaved=revision.current>savedRevision.current;
  if(differentAttempt||!hasLocalUnsaved){applyServerAttemptState(st);if(differentAttempt)resetPager()}else{stateRef.current=st;setState(st)}
 },[applyServerAttemptState,resetPager]);
 // Resync AUTHORITATIVE server state. Returns the fresh State on success, or null on failure (so callers
 // never act on stale state). SAME active attempt → update timer/state only, PRESERVING legitimate unsaved
 // local answers. DIFFERENT attempt → adopt it via applyServerAttemptState (never keep a cross-attempt snapshot).
 // Phase 17E-C — every authoritative GET takes a ticket. A response OLDER than one already applied (or issued before a transition
 // called invalidateReads — starting / submitting an attempt) is dropped, so a late read (a slow poll, a visibility resync) can
 // never overwrite newer state or pull the student out of a newly started attempt. Request ordering is never relied upon.
 const readAndAdopt=useCallback(async(signal?:AbortSignal):Promise<{st:State}|"failed"|"skipped">=>{if(!mountedRef.current||submittingRef.current||finalizingRef.current)return "skipped";const ticket=++readSeq.current;let st:State;try{st=(await api<{state:State}>(signal?{signal}:{})).state}catch{return signal?.aborted?"skipped":"failed"}if(!mountedRef.current)return {st};if(signal?.aborted||ticket<=appliedRead.current)return "skipped";appliedRead.current=ticket;const rs=!!st.timed||Number(st.attemptModelVersion||0)>=2||!!st.requiresStart;if(rs){if(st.activeAttempt){adoptOrKeepActive(st);anchorClock(st);setResult(null);setStarted(true);if((st.timed||st.activeAttempt.status==="paused")&&st.attemptExpired){void triggerTimeout()}else{setExpired(false)}}else{applyServerAttemptState(st);anchorClock(st);setResult(st.latestResult);setStarted(false);setExpired(false)}}else{
  // LEGACY untimed (no attempt identity — activeAttempt is created lazily). Bind to the GENERATION
  // (attemptsUsed): if it advanced, the attempt we were editing was submitted elsewhere → discard the local
  // snapshot and adopt authoritative server state (result/next attempt). Same generation keeps clean-vs-dirty
  // parity: a CLEAN tab adopts the server draft (server wins), a tab with genuine unsaved edits keeps them.
  const genChanged=Number(st.attemptsUsed||0)!==dirtyGenerationRef.current;
  const hasLocalUnsaved=revision.current>savedRevision.current;
  if(!genChanged&&hasLocalUnsaved){stateRef.current=st;setState(st);anchorClock(st);setResult(st.latestResult)}
  else{applyServerAttemptState(st);if(genChanged)resetPager();anchorClock(st);setResult(st.latestResult);setStarted(st.attemptsUsed===0||Object.keys(st.draftAnswers||{}).length>0)}
 }return {st}},[applyServerAttemptState,adoptOrKeepActive,resetPager]);
 // Returns the fresh State on success, or null on failure / a superseded read (callers never act on stale state).
 const resync=useCallback(async():Promise<State|null>=>{const r=await readAndAdopt();return typeof r==="object"?r.st:null/* transient resync failure — caller must not act on stale state */},[readAndAdopt]);
 // Phase 17E-C — while the RESULT screen shows OPEN automatic coding grading, re-read the read-only GET politely (one chain,
 // back-off, paused while hidden; see useCodingGradingPoll). Bound to the completed attempt's identity; never while starting a
 // new attempt. Adoption is the SAME readAndAdopt path as every resync (no second reconciliation model).
 const codingStatus=!started&&result?codingGradingStatusOf(result):undefined;
 // Not memoized: useCodingGradingPoll calls the latest function through a ref, so its identity never restarts the chain.
 const pollCodingGrading=async(signal:AbortSignal):Promise<PollOutcome>=>{if(startingRef.current)return "skipped";const r=await readAndAdopt(signal);return r==="failed"?"failed":r==="skipped"?"skipped":"ok"};
 const codingPoll=useCodingGradingPoll(shouldPollCodingGrading(codingStatus)&&!starting,result?result.attemptNumber+"|"+result.submittedAt:"",pollCodingGrading);
 // Reconnect recovery (#8): server authority FIRST (resync — which also finalizes an expired attempt and
 // adopts a changed one), THEN save the latest dirty snapshot ONLY if the server still reports the SAME
 // attempt writable. A failed resync never saves or finalizes on stale state.
 // B1 — a failed check with unsaved answers is retried AUTOMATICALLY (RECOVER_RETRY_MS: 1 s, 2 s, 4 s — the same backoff as a
 // failed write), shown as «تتم إعادة المحاولة»; only after the last retry fails does the page show the save error and its
 // «إعادة محاولة الحفظ» (manualSave runs this again). Before, the page stayed on «تغييرات غير محفوظة» with nothing scheduled.
 // Each recovery takes a ticket: only the LATEST one decides (a superseded check's late failure or success is dropped, and its
 // pending retry stops), and only for the save context it started in (saveEpoch), only while online and only while something is
 // unsaved. A check overtaken by a newer applied read ("skipped") decides on that newer authoritative state instead of giving up.
 // B1 review fix 2 — a recovery writes ONLY into the attempt it started for: the legacy generation / the attempt identity the unsaved
 // work belongs to is taken when it starts, and a read that adopted another one (submitted here or elsewhere, a next attempt) ends it
 // without a write. Before, adoption re-bound the page to the next attempt and an unconfirmed render-failure report of the previous
 // one was written into it (an empty draft that pre-created the next legacy attempt with a stale report).
 const recoverSeq=useRef(0);
 const recoverAndSave=useCallback(async()=>{
  if(!mountedRef.current||submittingRef.current)return;
  const mine=++recoverSeq.current,epoch=saveEpoch.current,boundGeneration=dirtyGenerationRef.current,boundAttempt=dirtyAttemptRef.current;
  const live=()=>mountedRef.current&&!submittingRef.current&&!finalizingRef.current&&mine===recoverSeq.current;   // a newer recovery decides
  const unsaved=()=>revision.current>savedRevision.current||failureSyncRef.current!==reportKey(failureReportRef.current);
  const mayRetry=()=>live()&&epoch===saveEpoch.current&&onlineRef.current&&unsaved();
  let read:Awaited<ReturnType<typeof readAndAdopt>>;
  try{
   for(let attempt=0;;attempt++){
    read=await readAndAdopt();
    if(!live())return;
    if(read!=="failed")break;
    if(!mayRetry())return;
    if(attempt>=RECOVER_RETRY_MS.length){setSaveError(true);return}
    setCheckRetrying(true);
    if(!(await retryWait(RECOVER_RETRY_MS[attempt])))return;   // B2: a cancelled wait (manual retry, offline, time up, page closed) ends it
    if(!mayRetry())return;
   }
  }finally{
   if(mountedRef.current&&mine===recoverSeq.current)setCheckRetrying(false);
  }
  const st=read==="skipped"?stateRef.current:read.st;
  if(!st)return;
  if(!unsaved())return; // nothing unsaved (answers or report)
  const rs=!!st.timed||Number(st.attemptModelVersion||0)>=2||!!st.requiresStart;
  // MODERN: only save when the SAME live attempt is still writable (identity match). LEGACY: activeAttempt may
  // be null (server creates it lazily on the first saveDraft), so gate on canWrite + the SAME generation
  // (attemptsUsed) the snapshot was composed under — never upload an old-generation snapshot as a new attempt.
  const canSave=rs
   ? (st.canWrite&&!st.attemptExpired&&!!st.activeAttempt&&sameAttempt(attemptId(st),dirtyAttemptRef.current)&&sameAttempt(attemptId(st),boundAttempt))
   : (st.canWrite&&Number(st.attemptsUsed||0)===dirtyGenerationRef.current&&dirtyGenerationRef.current===boundGeneration);
  if(canSave){
   if(exitSaving.current&&exitInFlight.current>0)return;   // Review Fix 3 (L7): the exit's save in progress already carries the answers
   const myRevision=revision.current,snapshot=answersRef.current,ctx=attemptId(st),epoch=saveEpoch.current;
   saveQueue.current=saveQueue.current.catch(()=>{}).then(()=>saveDraftSnapshot(snapshot,myRevision,ctx,epoch));
  }
 },[readAndAdopt,retryWait]);
 useEffect(()=>{
  // Update the ref synchronously (event handlers/submit read it immediately, before the state re-render commits).
  // B1 — an autosave debounce scheduled while offline is cancelled on reconnect: the recovery above saves the LATEST answers once the
  // server confirmed the attempt, so the snapshot composed offline is never written unchecked (nor a second time).
  // B2 — a reconnect starts the save back-off afresh (the recovery checks, then saves at once); going offline ends a pending automatic
  // retry (nothing is sent offline; the reconnect recovery takes over).
  const handleOnline=()=>{if(!onlineRef.current&&timer.current){window.clearTimeout(timer.current);timer.current=null}onlineRef.current=true;finalizeRetryAt.current=0;finalizeFailures.current=0;resetSaveBackoff();if(mountedRef.current)setOnline(true);for(const done of [...onlineWaits.current])done(true);void recoverAndSave()};
  const handleOffline=()=>{onlineRef.current=false;resetSaveBackoff();if(mountedRef.current)setOnline(false)};
  window.addEventListener("online",handleOnline);
  window.addEventListener("offline",handleOffline);
  const onVis=()=>{if(document.visibilityState==="visible")void resync()};
  document.addEventListener("visibilitychange",onVis);
  return()=>{window.removeEventListener("online",handleOnline);window.removeEventListener("offline",handleOffline);document.removeEventListener("visibilitychange",onVis)};
 },[recoverAndSave,resync,resetSaveBackoff]);
 // Local 1s countdown between server syncs, anchored to performance.now() (device wall-clock changes
 // cannot reset it). Fires timeout finalization exactly once when it reaches zero.
 useEffect(()=>{
  if(!timed||!hasActive||result||!state?.effectiveAttemptEndsAt)return;
  const tick=()=>{const elapsed=(typeof performance!=="undefined"?performance.now():0)-perfAnchor.current;const est=serverAnchorMs.current+elapsed;const rem=effEndMs.current-est;setRemainingMs(Math.max(0,rem));if(rem<=0){void triggerTimeout()}};
  tick();const idv=window.setInterval(tick,1000);return()=>window.clearInterval(idv);
 },[timed,hasActive,result,state?.effectiveAttemptEndsAt]);

 // EX-17 (docs/enterprise-ex17-bell-start.md) — the time left before the assignment closes (the end of the late window, else the
 // effective due date) on the server-anchored clock of the last state (anchorClock), or null when it has no closing time. A start is
 // bounded by it whether or not the attempt is timed: its timer does not run before the start succeeds.
 const startRemainingMs=():number|null=>{const st=stateRef.current;const close=st?Date.parse((st.lateWindow&&st.lateWindow.until)||st.effectiveDueAt||"")||0:0;if(!close)return null;const c=closeAnchor.current;return close-(c.serverMs+(monotonicMs()-c.perf))};
 const startWait=(ms:number)=>new Promise<boolean>(resolve=>{
  if(!mountedRef.current){resolve(false);return}
  const set=startWaits.current;const done=(go:boolean)=>{window.clearTimeout(t);set.delete(done);resolve(go)};
  const t=window.setTimeout(()=>done(true),ms);set.add(done);
 });
 // EX-17 — send the idempotent start, and send it again by itself after a transient failure (no answer while online, or a 5xx such
 // as 503 START_BUSY when the class starts together): about 1 s, 2 s, 4 s, 8 s, then every 15 s (±20 %), eight retries, never at or
 // after the closing time less the margin (startRetry.ts). Meanwhile «يبدأ الامتحان الآن…» is shown, never the save message. Any other
 // answer (a 409, a 403, a 401) is thrown at once, exactly as before, even after a 5xx in the same chain. Returns null when the page
 // closed while waiting (nothing sent). Review Fix 1 (F1): only the server's own START_BUSY code counts as "the class starting
 // together"; allBusy stays true only while EVERY failure of this chain was START_BUSY, the one case the timer is certainly not running.
 async function sendStart():Promise<{state:State}|null>{
  let allBusy=true;
  for(let failures=0;;failures+=1){
   try{return await api<{state:State}>({method:"POST",body:JSON.stringify({action:"startAttempt"})})}
   catch(e){
    const status=e instanceof ApiError?e.status:null;
    if(!isTransientStartFailure(status))throw e;
    if(!mountedRef.current)return null;
    if(!onlineRef.current)throw new Error(NETWORK_ERROR_TEXT);   // offline: nothing is sent; the offline banner and the button stay
    const kind=startFailureKind(status,e instanceof ApiError?e.code:"");
    if(kind!=="busy")allBusy=false;
    // No retry left: the start's own message after an answer of the server (never the save message), else the network's.
    const giveUp=kind==="network"?e:new Error(startGiveUpText(kind));
    const next=startRetryDelay(failures,Math.random(),leadRemaining(startRemainingMs()));
    if(next===null)throw giveUp;
    setStartRetry({kind,allBusy});
    if(!(await startWait(next)))return null;
    if(!onlineRef.current)throw new Error(NETWORK_ERROR_TEXT);
    if(retryTooLate(startRemainingMs()))throw giveUp;
   }
  }
 }
 async function startTimedAttempt(){
  if(startingRef.current)return;startingRef.current=true;setStarting(true);setError("");invalidateReads();
  try{
   // 1) Start on the server (the timer is now running). startAttempt is IDEMPOTENT, so a retry after a
   //    failed exam fetch returns the SAME startedAt/endsAt and never restarts the timer.
   // EX-17: a transient failure of the start itself is retried automatically (sendStart).
   const r=await sendStart();
   if(!r)return;   // the page closed while the start waited for its retry
   setStartRetry(null);
   // 2) Load the full exam BEFORE revealing anything. If this throws we keep the start gate visible and
   //    surface the error — we never reveal an empty exam or drop the student into a blank timed screen.
   const body=await fetchExamBody();
   // 3) Only now, with questions in hand, reveal the exam and anchor the countdown to the server window.
   //    Clearing result here (not in startNext) means a FAILED next-attempt start never wipes the
   //    previous result — the old result stays until a new attempt has actually begun.
   // Reveal the new attempt. applyServerAttemptState hydrates its server draft and RESETS all per-attempt
   // bookkeeping (revision/savedRevision/lastSavedAt/save flags) so attempt N+1 never inherits attempt N's
   // state, and no autosave is scheduled by the hydration (ref-marker).
   // Phase 17E-C review fix (F1): attempt N+1 is now authoritative in the UI. Every read issued under the previous result /
   // attempt generation — including a visibility resync sent WHILE the start request was in flight and answered with pre-start
   // state — is stale from here on and can never replace this attempt. Reads issued after this point are accepted as usual.
   invalidateReads();
   const journal=readJournal<Answer>(journalKeyRef.current.studentId,journalKeyRef.current.assignmentId);   // D1: read before the hydration removes it
   setExam(body);resetRenderFailures();applyServerAttemptState(r.state);anchorClock(r.state);if(journalLive(r.state,journal))restoreJournal(r.state,journal);setExpired(false);finalizingRef.current=false;setResult(null);setStarted(true);setCoverStarted(true);
   exitSentRef.current=false;setStrictEnded(false);setLeaving(false); // Phase 7A: a NEW strict attempt starts un-exited
   resetPager(); // new attempt → first question (presentation only)
   scrollTop();
  }catch(e){
   // A 409 on start can mean the PRIOR server start (e.g. a failed body-fetch retry, or a next attempt)
   // expired before this click — the server-side activeAttempt is now past its effective deadline
   // (duration OR due date). Confirm with AUTHORITATIVE server state (never the device clock / message
   // text) and, only if an expired active attempt truly exists, finalize it through the normal timeout
   // flow instead of stranding the student on the gate. No new attempt, no timer restart, no reveal.
   if(e instanceof ApiError&&e.status===409){
    try{
     const st=await api<{state:State}>();
     if(st.state.activeAttempt&&st.state.attemptExpired){setStarting(false);startingRef.current=false;await triggerTimeout();return}
    }catch{/* fall through to plain error display */}
   }
   // Gate/result stays (we did NOT setStarted/setCoverStarted, did NOT replace exam, did NOT clear
   // result). Pressing start again re-runs startAttempt (same timer) then retries the exam fetch.
   setError(errText(e,"تعذر بدء المحاولة."));
  }finally{setStarting(false);startingRef.current=false;if(mountedRef.current)setStartRetry(null)}
 }
 // Reconcile a 409 on a start-gated write/start against AUTHORITATIVE server state (never the device clock
 // or the Arabic message). Works for TIMED and UNTIMED v2. Finalizes a genuinely-expired timed attempt;
 // RESUMES a still-live one (e.g. a freshly applied dueAtOverride revived it); STOPS and shows the latest
 // result when the attempt is gone on the server (another tab submitted / it timed out). Returns what it did.
 // QA-8 — a whole-draft write was refused because another device / tab saved this attempt's draft since this page's base. Re-read
 // AUTHORITATIVE state; while it is still the SAME writable attempt (the recoverAndSave rule), merge per question — the server's
 // newer draft plus only the questions this page changed since its base — adopt the new base and queue ONE save of the merged
 // draft. Returns false when the attempt changed or closed (the caller's ordinary 409 reconciliation then applies).
 async function mergeAfterStaleDraft():Promise<boolean>{
  mergeReadFailed.current=false;
  let st:State;try{st=(await api<{state:State}>()).state}catch(e){mergeReadFailed.current=!(e instanceof ApiError)||e.status>=500;return false}
  if((!mountedRef.current&&!(exitSaving.current&&exitFlowAlive()))||typeof st.draftRevision!=="number")return false;
  const rs=!!st.timed||Number(st.attemptModelVersion||0)>=2||!!st.requiresStart;
  const live=rs?(st.canWrite&&!st.attemptExpired&&!!st.activeAttempt&&sameAttempt(attemptId(st),dirtyAttemptRef.current)):(st.canWrite&&Number(st.attemptsUsed||0)===dirtyGenerationRef.current);
  if(!live)return false;
  const server=st.draftAnswers||{},merged=mergeStaleDraft(draftBaseRef.current,answersRef.current,server);
  stateRef.current=st;setState(st);anchorClock(st);
  draftRevisionRef.current=st.draftRevision;draftBaseRef.current=server;draftMergedRef.current=true;
  answersRef.current=merged;hydrationRef.current=merged;setAnswers(merged);   // shown now; saved below (not via the edit effect)
  revision.current+=1;latestTargetRevision.current=revision.current;setDirty(true);syncJournal(true);
  const myRevision=revision.current,ctx=attemptId(st),epoch=saveEpoch.current;
  saveQueue.current=saveQueue.current.catch(()=>{}).then(()=>saveDraftSnapshot(merged,myRevision,ctx,epoch));
  return true;
 }
 // After a merge that blocked a submit or a pause: let the merged draft's save finish, then say why the action did not go through.
 async function settleMergedDraft(){await saveQueue.current.catch(()=>{});if(mountedRef.current)setError(DRAFT_MERGED_TEXT)}
 async function reconcileTimed409():Promise<"finalized"|"resumed"|"stopped"|"other">{
  try{
   const st=(await api<{state:State}>()).state;
   if(!mountedRef.current)return "other";
   const rs=!!st.timed||Number(st.attemptModelVersion||0)>=2||!!st.requiresStart;
   // LIVE attempt → adoptOrKeepActive: DIFFERENT attempt or a CLEAN same attempt adopts the server draft;
   // only a SAME attempt with genuine local unsaved edits keeps them (update timer/state alone). No active
   // attempt (another tab submitted / it timed out) → full authoritative closed-state adoption via
   // applyServerAttemptState: obsolete local answers discarded, revision/savedRevision/dirtyAttempt reset,
   // lastSavedAt from server, no delayed save, beforeunload no longer warns. Then show the latest result.
   if(rs&&st.activeAttempt&&st.attemptExpired){adoptOrKeepActive(st);anchorClock(st);setResult(null);setStarted(true);void triggerTimeout();return "finalized"}
   if(rs&&st.activeAttempt){adoptOrKeepActive(st);anchorClock(st);setResult(null);setStarted(true);setExpired(false);finalizingRef.current=false;submittingRef.current=false;setError("");return "resumed"}
   if(rs&&!st.activeAttempt){applyServerAttemptState(st);setResult(st.latestResult);setStarted(false);setExpired(false);setError("");return "stopped"}
  }catch{/* ignore */}
  return "other";
 }
 async function triggerTimeout(){
  if(finalizingRef.current)return;
  // Offline (#B2): the deadline passed but we cannot reach the server — LOCK inputs and wait. Do NOT call
  // finalize, and do NOT retry every countdown tick (no finalize storm). The reconnect flow resyncs
  // authoritative state first and finalizes exactly once (or resumes if the attempt was extended).
  if(!onlineRef.current){if(mountedRef.current)setExpired(true);return}
  if(monotonicMs()<finalizeRetryAt.current){if(mountedRef.current)setExpired(true);return}   // F3: backing off after a failure
  finalizingRef.current=true;setExpired(true);submittingRef.current=true;
  resetSaveBackoff();   // B2: a pending automatic retry ends here — nothing is sent once the time is up
  try{
   await saveQueue.current.catch(()=>{});
   const r=await api<{result:Result;state:State}>({method:"POST",body:JSON.stringify({action:"finalizeTimedOutAttempt",...failureField(),...usageField()})});
   // Adopt the authoritative CLOSED/finalized state through the SHARED hydration path: invalidate the save
   // context (epoch bump), cancel any pending autosave debounce, reset revision/savedRevision/dirtyAttempt/
   // dirtyGeneration and save flags, and take the server's finalized draft (NEVER upload post-deadline local
   // answers). Then show the result. `expired` stays true (a timed-out result); beforeunload no longer warns.
   finalizeRetryAt.current=0;finalizeFailures.current=0;
   if(mountedRef.current){applyServerAttemptState(r.state);setResult(r.result||r.state.latestResult);setStarted(false);setError("");scrollTop()}
  }catch(e){
   finalizingRef.current=false;
   finalizeFailures.current++;finalizeRetryAt.current=monotonicMs()+Math.min(30000,2000*2**(finalizeFailures.current-1));
   // A 409 here can mean the attempt is NOT actually expired anymore (a dueAtOverride extended the effective
   // deadline), or another tab already submitted/started a new attempt. Decide from AUTHORITATIVE server state
   // through the SAME attempt-context logic (adoptOrKeepActive) — never resume a new attempt with stale answers.
   if(e instanceof ApiError&&e.status===409){
    try{
     const st=(await api<{state:State}>()).state;
     if(mountedRef.current){
      const rs=!!st.timed||Number(st.attemptModelVersion||0)>=2||!!st.requiresStart;
      if(rs&&st.activeAttempt&&!st.attemptExpired){
       // LIVE again: SAME attempt + local unsaved edits keeps them; SAME clean or DIFFERENT adopts the server
       // draft (discarding obsolete old-attempt answers). No autosave is caused merely by hydration.
       adoptOrKeepActive(st);anchorClock(st);setResult(null);setStarted(true);setExpired(false);finalizingRef.current=false;submittingRef.current=false;setError("");return;
      }
      if(rs&&!st.activeAttempt){
       // Already closed elsewhere → authoritative closed-state adoption: show the result, clear obsolete local
       // answers/context, no finalize retry, no stale timeout error, beforeunload no longer warns.
       applyServerAttemptState(st);setResult(st.latestResult);setStarted(false);setExpired(false);setError("");submittingRef.current=false;return;
      }
     }
    }catch{/* ignore — fall through to the timeout-locked messaging */}
   }
   // Offline / transient — keep answers locked (time is over) and retry when connectivity returns.
   // Roadmap #9: for an UNEXPECTED 5xx finalize failure that carries a correlation id, keep the timeout/
   // offline wording and append the subtle tracking code so the student can quote it. A network failure
   // (no ApiError) keeps the message with no fake id; an expected domain error uses its own message.
   if(mountedRef.current){
    const is5xx=e instanceof ApiError&&e.status>=500;
    const base=(is5xx||!(e instanceof ApiError))?"انتهى الوقت. سيتم إنهاء المحاولة تلقائيًا عند عودة الاتصال.":(e as Error).message;
    setError(is5xx?base+trackingSuffix((e as ApiError).requestId):base);
   }
  }finally{submittingRef.current=false}
 }

 // ── Phase 7A — STRICT: leaving the exam page ends the running attempt (server action finalizeIntegrityExit). ──
 // Armed ONLY once the attempt is really running with its questions on screen (never before startAttempt succeeds,
 // never while paused, never after a result/expiry). Exit signals: visibilitychange→hidden, pagehide, leaving this
 // page inside the app (unmount) and the explicit back button. `blur` is deliberately NOT used (a select, the keyboard
 // or an accessibility tool must never end an exam). Duplicate signals are idempotent (exitSentRef + the server).
 const strictArmed=policy==="strict"&&started&&examBodyLoaded&&hasActive&&!paused&&!result&&!expired;
 useEffect(()=>{strictArmedRef.current=strictArmed},[strictArmed]);
 // Best-effort delivery while the page is going away: an authenticated keepalive fetch carrying ONLY the attempt
 // identity (the server grades its own saved draft). A per-tab marker lets the next load finish it if it was lost.
 function sendIntegrityExitBeacon(){
  if(exitSentRef.current||!strictArmedRef.current||submittingRef.current||finalizingRef.current)return;
  const ctx=attemptId(stateRef.current);if(!ctx)return;
  exitSentRef.current=true;resetSaveBackoff();markerDurable.current=rememberStrictExit(assignment.assignmentId,ctx,journalKeyRef.current.studentId,knownEndIn());   // Review Fix 1 (L3): a pending retry ends with the exit
  if(mountedRef.current)setStrictEnded(true);
  // The page's single authenticated submission client, with keepalive so the request outlives the page.
  void api<{result?:Result|null;state?:State}>({method:"POST",keepalive:true,body:JSON.stringify({action:"finalizeIntegrityExit",...failureField(),...usageField(),...identityOf(ctx)})})
   .then(j=>{clearStrictExit(assignment.assignmentId,journalKeyRef.current.studentId);if(mountedRef.current&&j.state){applyServerAttemptState(j.state);setResult(j.result||j.state.latestResult);setStarted(false)}})
   .catch(e=>{if(e instanceof ApiError&&e.status===409)clearStrictExit(assignment.assignmentId,journalKeyRef.current.studentId)/* else: best effort — completed on return (confirmStrictExit) */});
 }
 // The awaited form (explicit back, return to a visible page, next load with a pending marker). Idempotent on the server.
 // Review Fix 3 — while the exit flow still saves, only the flow itself sends the exit (`fromFlow`): the ended screen's «عرض النتيجة»
 // and its visibility / reconnect listeners wait for it, so the exit never overtakes the flow's save.
 async function confirmStrictExit(target?:AttemptCtx,fromFlow=false){
  if(exitFlow.current&&!fromFlow)return;
  const sid=journalKeyRef.current.studentId;
  const ctx=target||attemptId(stateRef.current)||pendingStrictExit(assignment.assignmentId,sid);
  if(!ctx)return;
  exitSentRef.current=true;if(mountedRef.current)setStrictEnded(true);
  try{
   // B3 (L9) — keepalive: an exit already sent is delivered even when the tab closes before its answer (with or without the marker).
   const r=await api<{result:Result|null;state:State}>({method:"POST",keepalive:true,body:JSON.stringify({action:"finalizeIntegrityExit",...failureField(),...usageField(),...identityOf(ctx)})});
   clearStrictExit(assignment.assignmentId,sid);
   if(mountedRef.current){applyServerAttemptState(r.state);setResult(r.result||r.state.latestResult);setStarted(false);setError("")}
  }catch(e){
   // 409 = that attempt is not the live one any more (a newer attempt): never end it — adopt the server state instead.
   if(e instanceof ApiError&&e.status===409){clearStrictExit(assignment.assignmentId,sid);exitSentRef.current=false;if(mountedRef.current){setStrictEnded(false);setLeaving(false);void resync()}return}
   if(mountedRef.current)setError(errText(e,"تعذر تأكيد إنهاء المحاولة. سيُعاد إرسال الطلب عند عودة الاتصال."));
  }
 }
 // Event handlers read the latest closures through refs (no re-subscription on every render).
 const exitBeaconRef=useRef(sendIntegrityExitBeacon),confirmExitRef=useRef(confirmStrictExit);
 useEffect(()=>{exitBeaconRef.current=sendIntegrityExitBeacon;confirmExitRef.current=confirmStrictExit});
 useEffect(()=>{
  if(!strictArmed)return;
  const onVis=()=>{if(document.visibilityState==="hidden")exitBeaconRef.current()};
  const onHide=()=>exitBeaconRef.current();
  document.addEventListener("visibilitychange",onVis);window.addEventListener("pagehide",onHide);
  return()=>{document.removeEventListener("visibilitychange",onVis);window.removeEventListener("pagehide",onHide)};
 },[strictArmed]);
 // Leaving the exam page inside the app (unmount while still armed) is also an exit.
 useEffect(()=>()=>{if(strictArmedRef.current)exitBeaconRef.current()},[]);
 // Back on the page after an exit was sent: make sure the server has it (idempotent) and show the result.
 useEffect(()=>{
  if(!strictEnded||result)return;
  const onVis=()=>{if(document.visibilityState==="visible")void confirmExitRef.current()};
  document.addEventListener("visibilitychange",onVis);window.addEventListener("online",onVis);
  return()=>{document.removeEventListener("visibilitychange",onVis);window.removeEventListener("online",onVis)};
 },[strictEnded,result]);

 // ── Phase 7A — PAUSABLE: explicit «حفظ مؤقت والخروج» and «متابعة المحاولة». The server stores the answers and the
 // remaining budget atomically; the page leaves ONLY after the server confirmed the pause. ──
 async function pauseAndExit(){
  if(!writable||submitBusy||pausing||policy!=="pausable")return;
  if(!onlineRef.current){setError("لا يمكن الحفظ المؤقت دون اتصال بالإنترنت. تحقق من الاتصال وحاول مرة أخرى.");return}
  const ok=await confirm({title:"حفظ مؤقت والخروج",message:timed?"سيتم حفظ إجاباتك وإيقاف المؤقت. يمكنك متابعة المحاولة نفسها لاحقًا بالوقت المتبقي، قبل آخر موعد للواجب.":"سيتم حفظ إجاباتك. يمكنك متابعة المحاولة نفسها لاحقًا قبل آخر موعد للواجب.",confirmLabel:"حفظ والخروج",cancelLabel:"متابعة الحل"});
  if(!ok)return;
  submittingRef.current=true;setPausing(true);setError("");resetSaveBackoff();   // B2: the pause request carries the answers itself
  if(timer.current){window.clearTimeout(timer.current);timer.current=null}
  try{
   await saveQueue.current.catch(()=>{});
   const snapshot=answersRef.current,ctx=attemptId(stateRef.current);
   const r=await api<{state:State}>({method:"POST",body:JSON.stringify({action:"pauseAttempt",answers:snapshot,...failureField(),...usageField(),...identityOf(ctx),...draftBaseField()})});
   applyServerAttemptState(r.state);                                // paused: bookkeeping reset → no unsaved-changes warning
   onBack();
  }catch(e){
   submittingRef.current=false;
   if(isDraftStale(e)&&await mergeAfterStaleDraft()){await settleMergedDraft();return}   // QA-8
   if(e instanceof ApiError&&e.status===409){await reconcileTimed409()}
   setError(errText(e,"تعذر الحفظ المؤقت."));
  }finally{if(mountedRef.current)setPausing(false);submittingRef.current=false}
 }
 async function resumePausedAttempt(){
  if(startingRef.current)return;startingRef.current=true;setStarting(true);setError("");
  try{
   const r=await api<{state:State}>({method:"POST",body:JSON.stringify({action:"resumeAttempt",...identityOf(attemptId(stateRef.current))})});
   // The attempt is running again on the server: adopt it FIRST (a failed body fetch then leaves the ordinary
   // «متابعة المحاولة» gate, which only reloads the questions — it never restarts or re-pauses anything).
   applyServerAttemptState(r.state);anchorClock(r.state);setExpired(false);finalizingRef.current=false;
   const body=await fetchExamBody();
   setExam(body);resetRenderFailures();setResult(null);setStarted(true);setCoverStarted(true);resetPager();scrollTop();
  }catch(e){
   if(e instanceof ApiError&&e.status===409){await reconcileTimed409()}
   setError(errText(e,"تعذر متابعة المحاولة."));
  }finally{setStarting(false);startingRef.current=false}
 }

 const norm=useMemo(()=>normalizeExamStructure(exam),[exam]);
 const structured=norm.structured;
 const cover=useMemo<ExamCoverPage|undefined>(()=>normalizeCoverPage(exam.coverPage),[exam.coverPage]);
 const coverDistribution=useMemo(()=>assignment.marksDistribution&&assignment.marksDistribution.rows.length?assignment.marksDistribution:examMarksDistribution(norm),[assignment.marksDistribution,norm]);
 const questionTotal=useMemo(()=>structured?norm.sections.reduce((n,s)=>n+s.questions.length,0):qs.length,[structured,norm,qs]);
 const {done,total,pct}=useMemo(()=>{
  if(structured){let a=0,t=0;norm.sections.forEach(s=>{const p=calculateSectionProgress(s,answers);a+=p.answered;t+=p.total});return {done:a,total:t,pct:t?Math.round(a/t*100):0}}
  const d=qs.reduce((n,q,i)=>n+(answered(answers[qid(q,i)])?1:0),0);return {done:d,total:qs.length,pct:qs.length?Math.round(d/qs.length*100):0};
 },[structured,norm,answers,qs]);
 // UX-7b-2 — ordered presentation pages over the SAME exam/ids (no answer transformation); clamped for any exam size so a
 // resumed attempt, an authoritative body change or an unexpected question-count change can never point past the end.
 const pages=useMemo(()=>buildQuestionPages(norm,exam.questions||[]),[norm,exam.questions]);
 // Tadris+ TU3 — the open revision (server state) and the display numbers of its returned questions, in exam order.
 const returned=state?.revision||null;
 const returnedFromPages=returned?pages.map((p,i)=>({id:p.id,n:p.question.displayNumber??(i+1)})).filter(x=>returned.questionIds.includes(x.id)).map(x=>x.n):[];
 // TU5 — before the attempt starts the questions are not loaded: the server's numbers of the returned questions name them on the result page.
 const returnedNumbers:(number|string)[]=returnedFromPages.length?returnedFromPages:(returned?.questionNumbers||[]);
 const currentIndex=clampPageIndex(pageIndex,pages.length); // derived every render — the stored index is never trusted as-is
 const currentPage=pages[currentIndex];
 const answeredPages=useMemo(()=>countAnsweredPages(pages,answers),[pages,answers]);
 // Phase 21E.3 — the questions the student could not display AND did not answer (never counted among the plain blanks).
 const unavailable=useMemo(()=>unavailablePages(pages,answers,failedIds),[pages,answers,failedIds]);
 // firstN "extra answer" hints for the CURRENT structured section only — the shared selectGradedUnits, never a second rule.
 const currentCountedKeys=useMemo(()=>currentPage?.section?selectGradedUnits(currentPage.section,answers).countedKeys:new Set<string>(),[currentPage,answers]);
 // Intentional navigation (local, immediate, zero requests). The save queue/debounce run independently.
 const goTo=(index:number)=>{setNavOpen(false);setView("answer");setPageIndex(clampPageIndex(index,pages.length));pendingFocusRef.current="question"};
 const goPrevious=()=>goTo(currentIndex-1);
 const goNext=()=>goTo(currentIndex+1);
 const openReview=()=>{setNavOpen(false);setView("review");pendingFocusRef.current="review"};
 const backToAnswering=()=>{setView("answer");pendingFocusRef.current="question"};
 // After an intentional navigation renders, focus the NEW heading (not the page top, not the navigator opener) and bring
 // it into view with reduced-motion-aware scrolling. Runs only when the displayed question/view changes; a timer tick,
 // an autosave or a same-question resync never re-runs it, and it does nothing unless navigation asked for focus.
 useEffect(()=>{
  const want=pendingFocusRef.current;if(!want)return;pendingFocusRef.current=null;
  const el=want==="review"?reviewHeadingRef.current:questionHeadingRef.current;
  if(!el)return;
  const behavior:ScrollBehavior=reducedMotion?"auto":"smooth";
  el.focus({preventScroll:true});
  if(typeof el.scrollIntoView==="function")el.scrollIntoView({block:"start",behavior});
  else window.scrollTo({top:0,behavior});
 },[currentIndex,view,reducedMotion]);
 // Phase 21E.3 — focus after the MAJOR transitions. The page shows one "screen" at a time; when it changes (never on the first
 // render — opening the page keeps the browser's own focus), focus moves once: entering the questions (start, resume, cover,
 // next attempt) → the question heading, revealed with the least scrolling so the open details stay in view; reaching the
 // result (submit, time-out, teacher end, strict end) → the result heading. Typing, autosave, timer ticks and resyncs never
 // change the screen, so they never move focus.
 const screen=loading?"loading":(!started&&result)?"result":(strictEnded&&!result)?"strict":(paused&&!result&&state?.activeAttempt)?"paused":needsStart?"gate":(structured&&cover?.enabled&&!coverStarted&&!timed&&!requiresStart)?"cover":"exam";
 const prevScreenRef=useRef(screen);
 // Brings a PROGRAMMATICALLY focused heading after a screen change clear of both sticky bars with the smallest instant scroll.
 // Never used for pointer focus. After a recovery only when the retry was a keyboard press and nothing moved (review fix 3).
 const revealElement=useCallback((el:HTMLElement)=>{
  const r=el.getBoundingClientRect(),bar=document.querySelector(".iex-topbar")?.getBoundingClientRect(),nav=document.querySelector(".iex-bottom-nav")?.getBoundingClientRect();
  const d=revealDelta(r.top,r.bottom,bar?Math.max(0,bar.bottom):0,nav?Math.min(window.innerHeight,nav.top):window.innerHeight);
  if(Math.abs(d)>=1)window.scrollBy({top:d,left:0,behavior:"auto"});
 },[]);
 useEffect(()=>{
  const prev=prevScreenRef.current;prevScreenRef.current=screen;
  if(prev===screen||prev==="loading")return;
  const behavior:ScrollBehavior=reducedMotion?"auto":"smooth";
  if(screen==="exam"){
   const el=view==="review"?reviewHeadingRef.current:questionHeadingRef.current;
   if(!el)return;
   el.focus({preventScroll:true});
   // Review fix 1 (#80): instant, from the top. A screen change replaces the page; an instant scroll also stops a smooth
   // scrollTop() still running from the start handler, which would otherwise carry the focused heading off-screen.
   window.scrollTo({top:0,behavior:"auto"});
   revealElement(el);
  }else if(screen==="result"||screen==="strict"){
   const el=resultHeadingRef.current;
   if(!el)return;
   el.focus({preventScroll:true});
   window.scrollTo({top:0,behavior});
  }
 },[screen,view,reducedMotion,revealElement]);
 // Phase 21E.3 (S-8), review fix 1 — a control reached with the KEYBOARD that lands partly under the sticky top bar or bottom
 // navigation is scrolled clear of both bars. Mouse / touch focus and programmatic focus never scroll, and nothing scrolls while
 // a pointer is down: a scroll between press and release would record a hotspot point / 3D part the student did not press, drop
 // a button or chart click, or turn a textarea press into a selection (student/exam/keyboardReveal.ts).
 useEffect(()=>{
  if(screen!=="exam")return;
  // Review fix 3: the headings and a recovery's line are focused only by the page's own code (preventScroll) — never revealed.
  return installKeyboardReveal({doc:document,win:window,within:".iex-page,.iex-review",topBar:".iex-topbar",bottomBar:".iex-bottom-nav",skip:"#iex-page-heading,.iex-review-title,["+RECOVERY_LINE_ATTRIBUTE+"]"});
 },[screen]);
 // Phase 21E.3 — timer thresholds (5 min, 1 min): announced once per threshold per attempt identity, remembered per tab, from
 // the page's existing server-anchored remainingMs (read only; expiry and submission are untouched).
 const timerAttempt=timed&&hasActive&&!paused&&state?.activeAttempt?timerNoticeKey(assignment.assignmentId,Number(state.activeAttempt.attemptNumber),String(state.activeAttempt.startedAt||"")):"";
 // Review fix 1: only while the questions (and so the announcer) are shown, and a threshold is recorded only once its message
 // was actually written — a start gate or resume screen never consumes a notice that nobody heard.
 const timerScheduledRef=useRef("");
 useEffect(()=>{
  if(screen!=="exam"||!timerAttempt||remainingMs===null||expired)return;
  const done=readTimerNotices(timerAttempt),next=timerAnnouncement(remainingMs,done);
  if(!next)return;
  const key=timerAttempt+"|"+next.record.join(",");
  if(timerScheduledRef.current===key)return;
  timerScheduledRef.current=key;
  const scheduled=announce(next.text,()=>{const d=readTimerNotices(timerAttempt);next.record.forEach(t=>d.add(t));writeTimerNotices(timerAttempt,d);timerScheduledRef.current=""},()=>{if(timerScheduledRef.current===key)timerScheduledRef.current=""});
  if(!scheduled)timerScheduledRef.current="";
 },[screen,timerAttempt,remainingMs,expired,announce]);
 // Phase 21E.3 — calm save announcements: only offline, failed-after-retries, and saved again after one of those.
 // B1 review fix — «تتم إعادة المحاولة» covers a write in its back-off AND a reconnect check waiting for its automatic retry.
 const retrying=writeRetrying||checkRetrying;
 const liveSaveKind=deriveSaveState({localRevision:revision.current,savedRevision:savedRevision.current,saving,retrying,errorExhausted:saveError,online});
 const prevSaveKindRef=useRef<SaveStateKind|null>(null),saveProblemRef=useRef(false);
 useEffect(()=>{
  const r=saveAnnouncement(prevSaveKindRef.current,liveSaveKind,saveProblemRef.current);
  prevSaveKindRef.current=liveSaveKind;saveProblemRef.current=r.problemOpen;
  if(r.text)announce(r.text);
 },[liveSaveKind,announce]);
 const setChoice=(id:string,index:number)=>setAnswers(a=>({...a,[id]:{kind:"choice",index}}));
 const setSeq=(id:string,index:number,value:string)=>setAnswers(a=>{const prev=a[id]?.kind==="sequence"?(a[id] as {kind:"sequence";values:string[]}).values:[];const values=[...prev];values[index]=value;return {...a,[id]:{kind:"sequence",values}}});
 const setTable=(id:string,index:number,value:string|boolean)=>setAnswers(a=>{const prev=a[id]?.kind==="table"?(a[id] as {kind:"table";values:(string|boolean)[]}).values:[];const values=[...prev];values[index]=value;return {...a,[id]:{kind:"table",values}}});
 const setField=(id:string,fieldId:string,value:FieldValue)=>setAnswers(a=>{const prev=a[id]?.kind==="fields"?(a[id] as {kind:"fields";values:Record<string,FieldValue>}).values:{};return {...a,[id]:{kind:"fields",values:{...prev,[fieldId]:value}}}});
 const setPart=(id:string,partId:string,ans:Answer)=>setAnswers(a=>{const prev=a[id]?.kind==="compound"?(a[id] as {kind:"compound";parts:Record<string,Answer>}).parts:{};return {...a,[id]:{kind:"compound",parts:{...prev,[partId]:ans}}}});
 // Phase 16A — the generic seam for registered question types: the renderer emits the whole next Answer; it lands in the SAME
 // Record<questionId, Answer> store, so autosave / submission / resync are untouched.
 const setAnswer=(id:string,next:Answer)=>setAnswers(a=>({...a,[id]:next}));
 // The exact former window.confirm messages, now through the shared ConfirmDialog (same gating order; cancel = no request).
 const SUBMIT_CONFIRM={title:"تسليم الامتحان",confirmLabel:"تسليم الآن",cancelLabel:"متابعة الحل",tone:"danger" as const};
 // Phase 21E.3 — the exact former messages, each followed (when it applies) by the explicit warning that some questions could not be
 // displayed: how many, why, that they are not counted as wrong answers but go to the teacher, and that the student may go back first.
 function confirmSubmit():Promise<boolean>{
  const warn=(message:string)=>confirm({...SUBMIT_CONFIRM,message:unavailable.length?message+"\n\n"+renderFailureSubmitWarning(unavailable.length):message});
  if(structured){
   const short=norm.sections.filter(s=>s.gradingPolicy==="firstNAnswered"&&s.requiredAnswers!=null).map(s=>({s,p:calculateSectionProgress(s,answers)})).find(x=>x.p.required!=null&&x.p.answered<x.p.required);
   if(short)return warn("أجبت عن "+short.p.answered+" من "+short.p.required+" بنود مطلوبة"+(short.s.title?" في «"+short.s.title+"»":"")+". هل تريد التسليم؟");
   return warn("سيتم إرسال الحل للتصحيح. هل تريد المتابعة؟");
  }
  if(done<qs.length)return warn("لم تُجب عن جميع الأسئلة. هل تريد التسليم الآن؟");
  return warn("سيتم إرسال الحل للتصحيح. هل تريد المتابعة؟");
 }
 // A manual "retry save" (#12): resync authoritative state first, then save the LATEST snapshot if the server
 // still allows writing — never creating a new revision merely by retrying.
 // B2 — it replaces a pending automatic retry (cancelled, never sent beside it) and starts the back-off afresh. Not while a submit, a
 // pause or the time-up finalize owns the save queue (the bar does not offer it then).
 // Review Fix 1 (H1) — nor during a strict exit: it refuses whatever the bar shows (a click would cancel the exit's save, and the exit
 // would then end the attempt on an older draft).
 async function manualSave(){if(submittingRef.current||finalizingRef.current||exitSentRef.current)return;resetSaveBackoff();setError("");setSaveError(false);await recoverAndSave()}
 async function submit(){if(!writable||submitBusy||exitSentRef.current)return;
  // Offline submit guard (#11): never send a final submit while offline — the latest answers may be unsaved.
  if(!onlineRef.current){setError("لا يمكن تسليم الامتحان قبل حفظ التغييرات. تحقق من الاتصال بالإنترنت.");return}
  if(!(await confirmSubmit()))return;submittingRef.current=true;setSubmitBusy(true);setError("");draftMergedRef.current=false;resetSaveBackoff();actionSave.current=true/* B2: the student's submit saves now, not after a pending back-off, on the short chain */;if(timer.current)window.clearTimeout(timer.current);const submitSnapshot=answers,submitRevision=revision.current,submitCtx=attemptId(stateRef.current),submitEpoch=saveEpoch.current;if(submitRevision>savedRevision.current){saveQueue.current=saveQueue.current.catch(()=>{}).then(()=>saveDraftSnapshot(submitSnapshot,submitRevision,submitCtx,submitEpoch))}try{await saveQueue.current;
  // If the pre-submit save hit a stale-attempt 409 and reconciliation adopted a DIFFERENT attempt / a closed
  // result, the epoch changed: leave that authoritative reconciled UI intact — do NOT submit attempt 1's
  // answers and do NOT stamp a stale "couldn't save" message onto the new context.
  if(submitEpoch!==saveEpoch.current)return;
  if(draftMergedRef.current){await settleMergedDraft();return}   // QA-8: another device's answers were merged in — the student reviews before submitting
  if(savedRevision.current<submitRevision){setError("تعذر حفظ إجاباتك بسبب مشكلة في الاتصال. تحقق من الإنترنت وحاول التسليم مرة أخرى.");return}const identity=identityOf(submitCtx);if(submitEpoch!==saveEpoch.current)return;const submitKey=submitKeyFor(JSON.stringify(submitCtx)+"|"+submitRevision+"|"+Number(stateRef.current?.attemptsUsed||0));const sentReport=reportKey(failureReportRef.current);const r=await api<{result:Result;state:State}>({method:"POST",body:JSON.stringify({action:"submit",answers:submitSnapshot,...failureField(),...usageField(),...identity,...draftBaseField(),submitKey})});
  // The attempt is over on the server. Disarm the strict exit NOW, not at the next render: `submittingRef` is released
  // in `finally` below, before React re-renders, and a hide in that instant would send an exit for a submitted attempt.
  strictArmedRef.current=false;
  // B1 review fix (M-2): the ref follows at once, so a reconnect check overtaken by this answer decides on the submitted state.
  // B1 review fix 2: the server confirmed the submit WITH the render-failure report it carried, so that report is confirmed too (as
  // the answers are): nothing of the submitted attempt is left unsaved, and no reconnect check keeps retrying for it.
  invalidateReads();setResult(r.result);stateRef.current=r.state;setState(r.state);setStarted(false);setAnswers({});savedRevision.current=revision.current;failureSyncRef.current=sentReport;dropJournal();scrollTop()}catch(e){
  // Race at the deadline: a 409 may be an expired attempt (duration OR due-clipped => finalize) or a
  // still-live one (=> resume). Decide from AUTHORITATIVE server state, not the Arabic message text.
  if(isDraftStale(e)){submittingRef.current=false;if(await mergeAfterStaleDraft()){await settleMergedDraft();return}}
  if(requiresStart&&e instanceof ApiError&&e.status===409){submittingRef.current=false;const res=await reconcileTimed409();if(res==="other")setError(e.message)}
  else setError(errText(e,"تعذر تسليم الواجب."))
 }finally{endActionSave();setSubmitBusy(false);if(!finalizingRef.current)submittingRef.current=false}}
 // Start-gated next-attempt (TIMED or UNTIMED v2): DON'T clear the previous result here —
 // startTimedAttempt clears it only after the new attempt has actually started AND its exam body loaded,
 // so a failed start keeps the result visible. Legacy untimed reveals locally (no server start).
 function startNext(){if(requiresStart){if(!state?.canStartAttempt)return;setError("");void startTimedAttempt();return}if(!state?.canAttempt)return;
  // Legacy untimed reveals the next attempt locally (no server start). Begin a CLEAN R10/#11 save context so
  // attempt N+1 inherits NOTHING (revision/savedRevision/lastSavedAt/flags), no autosave fires from the reset
  // (empty answers marked as hydration), the epoch is refreshed and any pending debounce cleared, and the
  // legacy generation is bound to the current attemptsUsed. Only a real student edit schedules the first save.
  saveEpoch.current+=1;resetSaveBackoff();invalidateReads();if(timer.current){window.clearTimeout(timer.current);timer.current=null}
  const empty:Answers={};answersRef.current=empty;hydrationRef.current=empty;setAnswers(empty);resetRenderFailures();
  revision.current=0;savedRevision.current=0;latestTargetRevision.current=0;
  dirtyAttemptRef.current=null;dirtyGenerationRef.current=Number(state.attemptsUsed||0);dropJournal();
  setLastSavedAt("");setSaveError(false);setRetrying(false);setSaving(false);setDirty(false);setError("");
  setResult(state.latestResult);setStarted(true);setCoverStarted(false);resetPager();scrollTop()}
 // Review Fix 2 / 3 — the strict exit flow: the exit's own save (exitSaving: own back-off and waits, waits for the connection), every
 // save queued meanwhile (the merged draft after DRAFT_STALE, a reconnect's), then the exit for the confirmed attempt. It goes on
 // after an in-app leave while the session holds (exitFlowAlive); one flow per student and assignment on this device at a time
 // (a page opened again while an earlier page's flow still runs waits for it first).
 async function runStrictExit(target:AttemptCtx,queueFirst:()=>void){
  const sid=journalKeyRef.current.studentId,key=sid+":"+assignment.assignmentId,prior=runningStrictExits.get(key);
  exitFlow.current=true;exitToken.current=token;
  // B3 (L9) — the marker could not be stored on this device (storage full, blocked or failing): closing the tab now would leave the
  // attempt open with nothing to finish it on the next open, so the browser asks before the tab closes while the flow runs. Nothing
  // is sent from the closing page except the exit request itself once the flow sent it (keepalive): never an exit before its save.
  const holdTab=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=""};
  const unheld=!markerDurable.current;if(unheld)window.addEventListener("beforeunload",holdTab);
  const run=(async()=>{
   if(prior){await prior;if(!pendingStrictExit(assignment.assignmentId,sid))queueFirst=()=>{}}   // the earlier flow's exit was answered
   exitSaving.current=true;exitFailures.current=0;exitGate.current=0;exitMergeFailures.current=0;
   try{
    queueFirst();
    for(let round=0;round<8;round++){const q=saveQueue.current;await q.catch(()=>{});if(q===saveQueue.current)break}
   }finally{exitSaving.current=false;exitFailures.current=0;exitGate.current=0}   // saved, refused, or its short chain ended
   // The page was left inside the app and the session ended meanwhile (a sign-out, another account): nothing is sent; the marker
   // keeps the exit for that student's next open.
   if(!exitFlowAlive())return;
   await confirmStrictExit(target||undefined,true);
  })();
  runningStrictExits.set(key,run);
  try{await run}finally{if(unheld)window.removeEventListener("beforeunload",holdTab);if(runningStrictExits.get(key)===run)runningStrictExits.delete(key);exitFlow.current=false;exitFlowEnded.current();exitFlowEnded.current=()=>{}}
 }
 // Review Fix 3 — reopening an attempt whose strict exit is pending (same student, same attempt): the answers stay closed (the ended
 // screen), the newest device copy for this live attempt is saved as the exit's own save, then the exit is sent. The server's deadline
 // still decides (no save once the attempt's time is over; the server ends it).
 async function resumeStrictExit(target:AttemptCtx,st:State,journal:AnswerJournal<Answer>|null){
  markerDurable.current=rememberStrictExit(assignment.assignmentId,target,journalKeyRef.current.studentId,knownEndIn());   // B3: refreshed (its end, its durability)
  await runStrictExit(target,()=>{const j=readJournal<Answer>(journalKeyRef.current.studentId,assignment.assignmentId)||journal;if(j&&journalLive(st,j))restoreJournal(st,j)});
 }
 async function backWithoutSubmit(){
  // Phase 7A strict: the explicit back action ends the running attempt — after a clear confirmation, the latest edit is
  // saved, then the attempt is closed on the server and its result shown (never continued).
  // Review Fix 2 (H1b) — while a strict exit is saving and ending the attempt, a second press does nothing (no second confirmation,
  // no second save, nothing that could cut the exit's save short); the back control is also disabled then.
  if(exitSentRef.current)return;
  if(strictArmedRef.current){
   if(!(await confirm({title:"مغادرة الامتحان",message:"هذا امتحان بوضع صارم: مغادرة صفحة الامتحان تنهي هذه المحاولة وتُصحَّح إجاباتك المحفوظة، ولا يمكن متابعتها. هل تريد المغادرة؟",confirmLabel:"إنهاء المحاولة والمغادرة",cancelLabel:"البقاء",tone:"danger"})))return;
   if(exitSentRef.current)return;   // another confirmation already started the exit
   const target=attemptId(stateRef.current);   // the exit ends the attempt it was confirmed for, never one adopted meanwhile
   exitSentRef.current=true;setLeaving(true);resetSaveBackoff();   // B2: the exit saves the latest answers now (short chain)
   // Review Fix 3 (M4) — the confirmed exit is remembered on the device for this student and attempt before anything is sent: if
   // the exit is not answered (the page left, the tab closed, a sign-out, an outage), the next open of that attempt finishes it.
   markerDurable.current=rememberStrictExit(assignment.assignmentId,target,journalKeyRef.current.studentId,knownEndIn());
   if(timer.current){window.clearTimeout(timer.current);timer.current=null}
   await runStrictExit(target,()=>{if(revision.current>savedRevision.current){const snap=answersRef.current,rev=revision.current,ctx=attemptId(stateRef.current),ep=saveEpoch.current;saveQueue.current=saveQueue.current.catch(()=>{}).then(()=>saveDraftSnapshot(snap,rev,ctx,ep))}});
   return;
  }
  if(revision.current>savedRevision.current&&!(await confirm({title:"مغادرة بدون تسليم",message:"توجد إجابات لم تُحفظ بعد. هل تريد المغادرة على أي حال؟",confirmLabel:"المغادرة",cancelLabel:"البقاء",tone:"danger"})))return;onBack()}
 // 20D.1 — the page root: the scoped presentation root when the delivered exam carries a presentation object, else the legacy theme root.
 const xpRaw=exam.presentation!==undefined?exam.presentation:assignment.exam.presentation,xpOn=xpRaw!==undefined&&xpRaw!==null;
 const shell=(children:ReactNode)=>xpOn?<PresentationRoot as="main" className="interactive-exam-page" presentation={xpRaw}>{children}</PresentationRoot>:<main className={"interactive-exam-page exam-theme-"+theme} dir="rtl">{children}</main>;
 if(loading)return <main className="interactive-exam-page" dir="rtl"><div className="iex-wrap"><p className="iex-loading" role="status">جارٍ تجهيز صفحة الامتحان...</p></div></main>;
 // EX-17 — shown on every start button's page while the start waits for its automatic retry (a status, read politely).
 const startRetryNotice=startRetry?<p className="iex-start-retry" role="status" data-testid="start-retry">{startRetryText(startRetry.kind,startRetry.allBusy&&timed&&!state?.activeAttempt)}</p>:null;
 if(!started&&result)return shell(<>{/* UX-S3 (docs/enterprise-ux-student-s3.md §2.3): the result page names its assignment, class and attempt */}<ExamTopBar title={assignment.title} titleAs="p" backLabel="رجوع" context={(className||"الصف")+" · المحاولة "+result.attemptNumber+" من "+(state?.allowedAttempts||assignment.maxAttempts)} onBack={onBack} timer={null}/><div className="iex-wrap"><section className="iex-result-card"><span className="iex-eyebrow">النتيجة</span><h1 className="iex-result-title" tabIndex={-1} ref={resultHeadingRef}>تم تسليم المحاولة {result.attemptNumber}{result.endReason==="integrityExit"?" (غادرت صفحة الامتحان)":result.endReason==="teacherEnded"?" (أنهى المعلم المحاولة)":result.timedOut?" (انتهى الوقت)":""}</h1>{error&&<div className="platform-error iex-error">{error}</div>}{startRetryNotice}{(()=>{const withheld=scoreWithheld(result);return <><div className="iex-score" data-testid="result-headline" data-pending={withheld?"true":"false"}>{withheld?PENDING_SCORE_DASH:result.score}<small> / {result.totalMarks}</small></div><strong className={withheld?"iex-score-pending":undefined} data-testid="result-percent">{withheld?withheldScoreLabel(result):result.percentage+"%"}</strong></>})()}{(()=>{const gs=resultGradingStatus(result);const hidden=resultsNotReleased(result);return <>{!hidden&&<span className={"iex-grade-badge iex-grade-"+gradingClass(gs)}>{scoreLabel(gs)}</span>}{result.timedOut&&<p className="iex-timeout-note">تم إنهاء هذه المحاولة تلقائيًا عند انتهاء الوقت، وصُحّحت الإجابات المحفوظة.</p>}{result.endReason==="integrityExit"&&<p className="iex-timeout-note">تم إنهاء هذه المحاولة لأنك غادرت صفحة الامتحان في الوضع الصارم، وصُحّحت الإجابات المحفوظة.</p>}{result.endReason==="teacherEnded"&&<p className="iex-timeout-note">أنهى المعلم هذه المحاولة، وصُحّحت آخر إجابات محفوظة.</p>}{hidden?<p className="iex-provisional" data-testid="result-not-released">{resultsNotReleasedLabel(result)}. ستظهر علامتك وملاحظات المعلم هنا وفي مهامك عندئذٍ.</p>:gs==="pendingReview"?<p className="iex-provisional">العلامة مؤقتة — بانتظار مراجعة المعلم{result.manualReviewMarks>0?" ("+result.manualReviewMarks+" علامة قيد المراجعة)":""}.</p>:<p className="iex-finalized"><IconCheck size={14} aria-hidden="true"/>العلامة النهائية معتمدة.</p>}{(result.technicalHolds||0)>0&&<p className="iex-provisional" data-testid="result-technical-holds">{result.technicalHolds===1?"تعذّر عرض سؤال واحد":"تعذّر عرض "+result.technicalHolds+" أسئلة"} على جهازك أثناء المحاولة. لم يُحتسب ذلك كإجابة خاطئة؛ أُحيل إلى المعلم للمراجعة قبل اعتماد العلامة.</p>}{codingStatus?<CodingGradingStatusPanel status={codingStatus} gradingStatus={gs} windowEnded={codingPoll.windowEnded} refreshFailed={codingPoll.refreshFailed}/>:result.autoGradingPending&&<p className="iex-provisional" data-testid="coding-grading-pending">تم تسليم الامتحان بنجاح. جارٍ استكمال التصحيح الآلي لأسئلة البرمجة.</p>}</>})()}{result.teacherFeedback&&<div className="iex-teacher-feedback"><strong>ملاحظة المعلم</strong><span>{result.teacherFeedback}</span></div>}<LateResultNote result={result} showMarks={!resultsNotReleased(result)&&!scoreWithheld(result)}/>{result.questionBreakdown&&!resultsNotReleased(result)&&!scoreWithheld(result)&&<ResultBreakdown breakdown={result.questionBreakdown}/>}<p className="iex-result-when">تم الحفظ في حسابك بتاريخ {formatDateTimeLatn(result.submittedAt)}</p>{returned&&!returned.started&&<RevisionBanner revision={returned} numbers={returnedNumbers}/>}<div className="iex-result-actions"><button type="button" className="eb-button" onClick={onBack}>العودة إلى المهام</button>{(requiresStart?state?.canStartAttempt:state?.canAttempt)&&<button type="button" className="eb-button is-primary primary" onClick={startNext} disabled={starting}>{starting?"جارٍ البدء...":returned&&!returned.started?"ابدأ التعديل":"بدء محاولة جديدة ("+((state?.attemptsUsed||0)+1)+" من "+(state?.allowedAttempts||assignment.maxAttempts)+")"}</button>}</div>{!(requiresStart?state?.canStartAttempt:state?.canAttempt)&&<div className="iex-no-retry">لا توجد محاولة إضافية متاحة. يستطيع المعلم السماح بمحاولة أخرى من صفحة النتائج.</div>}</section>{/* SIM-2: delivered by the server only when visible */}<SolutionReplayList items={state?.solutionReplays}/></div></>);
 // START GATE (B2A) — questions are NOT delivered by the server until startAttempt succeeds, for TIMED
 // and UNTIMED v2 assignments alike. Shows the structured cover (when enabled) or a compact start card;
 // pressing start calls the server, refetches the exam and reveals the questions. TIMED also anchors the
 // countdown; UNTIMED never shows a countdown.
 // Phase 7A — a strict attempt that ended because the student left: never show its questions again.
 if(strictEnded&&!result){
  return shell(<div className="iex-wrap">
   <section className="iex-start-card iex-strict-ended" role="status"><span className="iex-eyebrow">وضع صارم</span><h1 className="iex-result-title" tabIndex={-1} ref={resultHeadingRef}>انتهت المحاولة</h1>
    <p>تم إنهاء هذه المحاولة لأنك غادرت صفحة الامتحان. ستُصحَّح الإجابات المحفوظة وتظهر النتيجة هنا.</p>
    {error&&<div className="platform-error iex-error">{error}</div>}
    <div className="iex-start-actions"><button type="button" className="eb-button" onClick={onBack}>العودة إلى المهام</button><button type="button" className="eb-button is-primary primary" onClick={()=>{void confirmStrictExit()}}>عرض النتيجة</button></div>
   </section>
  </div>);
 }
 // Phase 7A — a PAUSED (save & resume) attempt: its questions stay hidden and its clock stopped until «متابعة المحاولة».
 if(paused&&!result&&state?.activeAttempt){
  const aa=state.activeAttempt;
  const rem=typeof aa.pausedRemainingMs==="number"?aa.pausedRemainingMs:null;
  return shell(<div className="iex-wrap">
   {error&&<div className="platform-error iex-error" role="alert">{error}</div>}
   <section className="iex-start-card iex-paused-card" aria-labelledby="iex-paused-title"><span className="iex-eyebrow">حفظ مؤقت</span>
    <h1 id="iex-paused-title">لديك محاولة محفوظة مؤقتًا</h1>
    <p>{assignment.title}</p>
    <dl className="iex-paused-meta">
     <div><dt>المحاولة</dt><dd>{aa.attemptNumber} / {state.allowedAttempts||assignment.maxAttempts}</dd></div>
     <div><dt>آخر حفظ</dt><dd>{formatDateTimeLatn(aa.lastSavedAt||aa.pausedAt||"")}</dd></div>
     {rem!==null&&<div><dt>الوقت المتبقي</dt><dd>{formatRemaining(rem)}</dd></div>}
     <div><dt>آخر موعد للواجب</dt><dd>{formatDateTimeLatn(state.effectiveDueAt||assignment.effectiveDueAt||assignment.dueAt)}</dd></div>
    </dl>
    <p className="iex-start-hint">{rem!==null?"إجاباتك محفوظة. عند المتابعة يُستأنف المؤقت بالوقت المتبقي فقط، ولا يتجاوز آخر موعد للواجب.":"إجاباتك محفوظة. ستتابع المحاولة نفسها قبل آخر موعد للواجب."}</p>
    <div className="iex-start-actions"><button type="button" className="eb-button" onClick={onBack}>العودة</button><button type="button" className="eb-button is-primary primary" onClick={()=>{void resumePausedAttempt()}} disabled={starting}>{starting?"جارٍ المتابعة...":"متابعة المحاولة"}</button></div>
   </section>
  </div>);
 }
 if(needsStart){
  const rawDate=assignment.openAt||assignment.effectiveDueAt||assignment.dueAt;
  const examDate=formatDateLatn(rawDate);
  const dur=durationLabel(assignment.durationMinutes||state?.durationMinutes);
  // "متابعة المحاولة" when a server attempt already exists but its body hasn't loaded (e.g. start
  // succeeded then the exam fetch failed); "بدء المحاولة" for a fresh start.
  const resumeMode=!!state?.activeAttempt;
  const startLabel=starting?"جارٍ البدء...":(resumeMode?"متابعة المحاولة":"بدء المحاولة");
  // Pre-start, the server deliberately omits sections/questions, so `structured` is false here. Cover
  // selection must therefore depend only on the (safe) coverPage config, never on the hidden structure.
  // Phase 7A — the strict warning is shown BEFORE the student starts (nothing is armed until the attempt runs).
  // Phase T2 — the tools the teacher allowed, announced before the attempt starts (the tools themselves open only inside it).
  const toolNames=studentToolsSummary(projectStudentToolsForStudent(exam.studentTools));
  const toolsNotice=toolNames.length?<p className="iex-tools-notice" role="note" data-testid="tools-notice"><strong>الأدوات المسموحة:</strong> {toolNames.join("، ")} — تجدها في زر «الأدوات» أثناء المحاولة.</p>:null;
  const strictWarning=policy==="strict"&&!resumeMode?<div className="iex-strict-warning" role="note"><strong>تنبيه:</strong> هذا امتحان بوضع صارم. بعد بدء المحاولة، مغادرة صفحة الامتحان أو الانتقال إلى تطبيق أو تبويب آخر ستؤدي إلى إنهاء المحاولة.</div>:null;
  if(cover?.enabled){
   return shell(<div className="iex-wrap">
    {error&&<div className="platform-error iex-error">{error}</div>}
    {startRetryNotice}
    {strictWarning}
    {toolsNotice}
    <StructuredExamCover cover={cover} title={assignment.title||exam.title||"امتحان"} distribution={coverDistribution}
     runtime={{studentName,className:className||exam.metadata?.className||"",examDate,duration:timed?dur:"",typeLabel:assignmentTypeLabel(assignment.assignmentType)}}
     starting={starting} onStart={()=>{void startTimedAttempt()}}/>
   </div>);
  }
  return shell(<div className="iex-wrap">
   {error&&<div className="platform-error iex-error">{error}</div>}
   {startRetryNotice}
   <section className="iex-start-card"><span className="iex-eyebrow">{assignmentTypeLabel(assignment.assignmentType)?assignmentTypeLabel(assignment.assignmentType)+" · ":""}{timed?"محاولة مؤقتة":"محاولة"}</span><h1>{assignment.title}</h1><p>{assignment.instructions}</p><LateWindowNotice lateWindow={state?.lateWindow}/>
    {strictWarning}
    {toolsNotice}
    <div className="iex-start-meta">{timed&&<span>مدة المحاولة: <strong>{dur}</strong></span>}<span>{assignment.questionCount} سؤال · {assignment.totalMarks} علامة</span><span>المحاولة {(state?.attemptsUsed||0)+1} / {state?.allowedAttempts||assignment.maxAttempts}</span></div>
    <p className="iex-start-hint">{resumeMode?(timed?"محاولتك جارية على الخادم — اضغط لمتابعة تحميل الأسئلة. لن يُعاد ضبط العدّاد.":"محاولتك جارية على الخادم — اضغط لمتابعة تحميل الأسئلة."):(timed?"لن تظهر الأسئلة إلا بعد بدء المحاولة، وسيبدأ العدّاد فور الضغط على الزر.":"لن تظهر الأسئلة إلا بعد بدء المحاولة.")}</p>
    <div className="iex-start-actions"><button type="button" className="eb-button" onClick={onBack}>العودة</button><button type="button" className="eb-button is-primary primary" onClick={()=>{void startTimedAttempt()}} disabled={starting||!canStartOrResume}>{startLabel}</button></div>
    {!canStartOrResume&&!starting&&<div className="iex-no-retry">لا يمكن بدء المحاولة الآن (قد يكون الموعد انتهى أو استُنفدت المحاولات).</div>}
   </section>
  </div>);
 }
 // Legacy untimed cover (no server start): reveal locally on press. v2 untimed uses the START GATE above,
 // so this is gated on !requiresStart to keep the two flows separate.
 if(structured&&cover?.enabled&&!coverStarted&&!timed&&!requiresStart){
  const rawDate=assignment.openAt||assignment.effectiveDueAt||assignment.dueAt;
  const examDate=formatDateLatn(rawDate);
  return shell(<div className="iex-wrap">
   <StructuredExamCover cover={cover} title={assignment.title||exam.title||"امتحان"} distribution={coverDistribution}
    runtime={{studentName,className:className||exam.metadata?.className||"",examDate,typeLabel:assignmentTypeLabel(assignment.assignmentType)}}
    onStart={()=>{setCoverStarted(true);scrollTop()}}/>
  </div>);
 }
 const inputsDisabled=submitBusy||expired||strictEnded||pausing||leaving;
 // Roadmap #10/#11 — ONE authoritative derived save state for rendering; server-confirmed lastSavedAt only.
 const saveKind=liveSaveKind;
 // B2 — «إعادة محاولة الحفظ» is offered once the automatic retries are exhausted (as before) AND while a failed SAVE waits for its
 // automatic retry (up to 20 s): pressing it cancels that retry and checks, then saves at once. Not while the reconnect check waits
 // for its own short retry (B1: 1 s, 2 s, 4 s), nor while a submit, a pause or the time-up finalize runs.
 const retryOffered=!submitBusy&&!pausing&&!expired&&!leaving&&!strictEnded&&(saveKind==="error"||(saveKind==="retrying"&&writeRetrying&&!checkRetrying));
 const attemptLine="المحاولة "+((state?.attemptsUsed||0)+1)+" / "+(state?.allowedAttempts||assignment.maxAttempts);
 const classLine=className||exam.metadata?.className||"الصف";
 const hasGeneralInstructions=!!String(exam.metadata?.generalInstructions||"").trim();
 // 21E.1 slice 2 RF1 (audit F3, owner decision): the teacher's assignment instructions are visible by default; without any
 // instructions the details panel starts collapsed.
 const hasAssignmentInstructions=!!String(assignment.instructions||"").trim();
 // Phase 21E.3 — what a question recovery card may offer: a manual reload only when it cannot cost anything (every answer
 // server-confirmed, nothing submitting, not strict — leaving a strict attempt ends it). Focus returns to the question heading.
 // Review fix 1: and only while online (a reload while offline would leave the exam for the offline page).
 const recovery:QuestionRecovery={scope:"exam",reloadAllowed:policy!=="strict"&&online&&saveKind==="saved"&&!submitBusy&&!pausing,strict:policy==="strict",announce,reveal:revealElement,
  focusAnchor:()=>{const h=view==="review"?reviewHeadingRef.current:questionHeadingRef.current;if(!h)return false;h.focus({preventScroll:true});return true}};
 // UX-7b-1 — one compact sticky top region (back · title · context · timer chip), the metadata behind a disclosure,
 // one progress row with the SINGLE live save-status region, then the unchanged question rendering.
 return shell(<QuestionRecoveryContext.Provider value={recovery}><div className="iex-wrap">
  {/* Phase 21E.3 — the single polite announcer of the running exam (timer thresholds, save problems, recovery cards). */}
  <p className="eb-visually-hidden iex-announcer" role="status" aria-live="polite" aria-atomic="true" data-testid="exam-announcer" ref={attachAnnouncer}/>
  {/* Phase 21E.3 — an error anywhere below stays inside the page: StudentExamPage (answers, autosave, timer, strict state) stays mounted. */}
  <QuestionErrorBoundary variant="exam">
  <ExamTopBar title={assignment.title} context={classLine+" · "+attemptLine} onBack={()=>{void backWithoutSubmit()}} backDisabled={leaving} timer={timed&&hasActive&&remainingMs!==null?{remainingMs,tone:countdownTone(remainingMs)}:null} save={{kind:saveKind,onRetry:()=>{void manualSave()},retry:retryOffered}}/>
  {error&&<div className="platform-error iex-error" role="alert">{error}</div>}
  {policy==="strict"&&hasActive&&<div className="iex-strict-badge" role="note"><strong>وضع صارم</strong><span>مغادرة هذه الصفحة أو التبديل إلى تطبيق أو تبويب آخر تنهي المحاولة.</span></div>}
  {journalRestored&&writable&&<div className="platform-notice" role="status" data-testid="journal-restored">{JOURNAL_RESTORED_TEXT}</div>}
  {expired&&!result&&<div className="platform-notice iex-error" role="status">انتهى وقت المحاولة — لم يعد بالإمكان تعديل الإجابات، ويجري إنهاء المحاولة وتصحيح ما تم حفظه.</div>}
  <div className="iex-progress">
   <div className="iex-position">
    <div className="iex-position-text">
     <strong className="iex-position-main">{view==="review"?"مراجعة الإجابات":"السؤال "+(pages.length?currentIndex+1:0)+" / "+pages.length}</strong>
     {view==="answer"&&currentPage?.section&&<span className="iex-position-sub">القسم {currentPage.sectionIndex+1} · السؤال {currentPage.positionInSection+1} / {currentPage.sectionSize}</span>}
    </div>
    <button type="button" className="eb-button is-small iex-nav-trigger" aria-haspopup="dialog" onClick={()=>setNavOpen(true)}><IconMenu size={16} aria-hidden="true"/>قائمة الأسئلة<span className="iex-nav-trigger-count">{answeredPages} / {pages.length} مجاب</span></button>
   </div>
   <div className="iex-progress-bar"><ProgressBar label="تقدّمك" value={pct} showValue={false} size="sm"/><strong className="iex-progress-count">{done} / {total}</strong></div>
   <SaveStatus kind={saveKind} lastSavedAt={lastSavedAt} onRetry={()=>{void manualSave()}} retryButton={false}/>{/* B1 review fix: its retry button is in the sticky bar */}
   {policy==="pausable"&&writable&&<div className="iex-pause-row">
    <button type="button" className="eb-button is-small iex-pause-button" onClick={()=>{void pauseAndExit()}} disabled={pausing||submitBusy}>{pausing?"جارٍ الحفظ المؤقت...":"حفظ مؤقت والخروج"}</button>
    <small>{timed?"يحفظ إجاباتك ويوقف المؤقت حتى تعود. مغادرة الصفحة دون حفظ مؤقت لا توقف المؤقت.":"يحفظ إجاباتك لتتابع المحاولة نفسها لاحقًا."}</small>
   </div>}
  </div>
  <ExamDetailsDisclosure summary={questionTotal+" أسئلة · "+assignment.totalMarks+" علامة"} defaultOpen={hasGeneralInstructions||hasAssignmentInstructions}>
   {assignment.instructions&&<p className="iex-details-instructions">{assignment.instructions}</p>}
   <dl className="iex-details-list">
    <div><dt>الطالب</dt><dd>{studentName}</dd></div>
    <div><dt>الصف</dt><dd>{classLine}</dd></div>
    <div><dt>الأسئلة</dt><dd>{questionTotal}</dd></div>
    <div><dt>العلامات</dt><dd>{assignment.totalMarks}</dd></div>
    {timed&&<div><dt>مدة المحاولة</dt><dd>{durationLabel(assignment.durationMinutes||state?.durationMinutes)}</dd></div>}
    <div><dt>آخر موعد</dt><dd>{formatDateTimeLatn(assignment.effectiveDueAt||assignment.dueAt)}</dd></div>
    <div><dt>المحاولة</dt><dd>{attemptLine}</dd></div>
    {state?.lateWindow?.until&&<div><dt>التسليم المتأخر</dt><dd>حتى {formatDateTimeLatn(state.lateWindow.until)}{state.lateWindow.deductionPercent?" · خصم "+state.lateWindow.deductionPercent+"٪":""}</dd></div>}
    {exam.metadata?.school&&<div><dt>المدرسة</dt><dd>{exam.metadata.school}</dd></div>}
   </dl>
   {/* Roadmap #17/#15 — exam-level general instructions (presentation only), shared with the teacher preview. */}
   <ExamGeneralInstructions text={exam.metadata?.generalInstructions}/>
  </ExamDetailsDisclosure>
  {/* UX-7b-2 — ONE paged rendering model for every theme and width: one logical question mounted at a time (the theme
      class stays purely visual). Structured questions render through the section renderer's per-question code with a
      compact section context; flat questions through the same StudentQuestionCard as before. Keys are unchanged. */}
  {returned?.started&&view==="answer"&&<RevisionBanner revision={returned} numbers={returnedNumbers}/>}
  {view==="review"?(
   // Review fix 1: a failing review screen keeps the exam chrome and offers the way back to the questions.
   <QuestionErrorBoundary variant="review" resetKey="review" secondaryAction={{label:"العودة إلى الأسئلة",onClick:backToAnswering}}><ExamReviewScreen title={assignment.title} pages={pages} answers={answers} sections={structured?norm.sections:[]} headingRef={reviewHeadingRef} onJump={goTo} onBackToAnswering={backToAnswering} onSubmit={()=>{void submit()}} submitBusy={submitBusy} submitDisabled={submitBusy||!writable} unavailable={failedIds}/></QuestionErrorBoundary>
  ):currentPage?(()=>{const page=currentPage,id=page.id,q=page.question;
   // 19G — a page whose question belongs to a scenario gets the two-column layout on wide screens (sources beside the question); the lazy
   // ScenarioView decides validity, this flag only chooses the layout. Raw check on purpose: this module is in the student chunk, the contract is lazy.
   const inScenario=!!page.section&&Array.isArray(page.section.scenarios)&&page.section.scenarios.some(s=>!!s&&typeof s==="object"&&Array.isArray((s as {questionIds?:unknown}).questionIds)&&((s as {questionIds:unknown[]}).questionIds).includes(id));
   // 20D.1 — presentation mode: the shared section shell above the page and the section-scoped presentation around it (no-op otherwise).
   const rawSection=page.section?(exam.sections||[])[page.sectionIndex]:undefined;
   const scoped=(n:ReactNode)=>xpOn?<SectionPresentationScope section={rawSection}>{n}</SectionPresentationScope>:n;
   // 21E.3 — the cards of THIS question report into the page's record under its answer key (the exam-level provider above reports nothing).
   const pageRecovery:QuestionRecovery={...recovery,questionId:id,report:reportRenderFailure};
   return <StudentAttemptContext.Provider value={attemptApi} key={id}><QuestionRecoveryContext.Provider value={pageRecovery}>{xpOn&&page.section&&<QuestionErrorBoundary variant="section" resetKey={id}><SectionShellHeader section={sectionShellOf(page.section,rawSection)} index={page.sectionIndex} marksLabel={sectionMarksLabel(page.section)}/></QuestionErrorBoundary>}{scoped(<section className={"iex-page"+(inScenario?" has-scenario":"")} aria-labelledby="iex-page-heading" data-scenario-page={inScenario||undefined}>
   <h2 id="iex-page-heading" className="iex-page-heading" tabIndex={-1} ref={questionHeadingRef}>السؤال {q.displayNumber??(currentIndex+1)} من {pages.length}</h2>
   {returned?.started&&<RevisionQuestionNote revision={returned} questionId={id}/>}
   <QuestionErrorBoundary variant="page" resetKey={id}>
   {page.section&&<ExamSectionContext section={page.section} sectionNumber={page.sectionIndex+1} positionInSection={page.positionInSection} sectionSize={page.sectionSize} firstInSection={page.firstInSection} answers={answers} shellHeader={xpOn} richInstructions={(rawSection as {instructionsRichContent?:unknown}|undefined)?.instructionsRichContent}/>}
   {inScenario&&page.section&&<div className="iex-page-scenario"><QuestionErrorBoundary variant="part" resetKey={id+"-scenario"}><Suspense fallback={null}><ScenarioView section={page.section} questionId={id}/></Suspense></QuestionErrorBoundary></div>}
   {page.section
    ?<div className="iex-page-question"><StructuredSectionQuestion section={page.section} q={q} questionIndex={page.positionInSection} globalIndex={currentIndex} answers={answers} countedKeys={currentCountedKeys} showStimulus={!!q.groupId} showScenario={false} disabled={inputsDisabled||isLockedInRevision(returned,id)} onChoice={setChoice} onSeq={setSeq} onTable={setTable} onText={(qid2,v)=>setAnswers(x=>({...x,[qid2]:{kind:"text",value:v}}))} onField={setField} onPart={setPart} onAnswer={setAnswer}/></div>
    :<StudentQuestionCard q={q} index={currentIndex} id={id} answer={answers[id]} onChoice={n=>setChoice(id,n)} onSeq={(n,v)=>setSeq(id,n,v)} onTable={(n,v)=>setTable(id,n,v)} onText={v=>setAnswers(x=>({...x,[id]:{kind:"text",value:v}}))} onAnswer={next=>setAnswer(id,next)} disabled={inputsDisabled||isLockedInRevision(returned,id)}/>}
   </QuestionErrorBoundary>
  </section>)}</QuestionRecoveryContext.Provider></StudentAttemptContext.Provider>})():<p className="iex-loading" role="status">لا توجد أسئلة في هذا الامتحان.</p>}
  {view==="answer"&&<ExamBottomNavigation index={currentIndex} total={pages.length} onPrevious={goPrevious} onNext={goNext} onReview={openReview}/>}
  <QuestionNavigatorDialog open={navOpen} onClose={()=>setNavOpen(false)} pages={pages} answers={answers} currentIndex={view==="answer"?currentIndex:-1} onJump={goTo} answeredCount={answeredPages} unavailable={failedIds}/>
  </QuestionErrorBoundary>
  {/* Phase T2 — the teacher-allowed tools, only while the attempt is writable. Outside the exam's error boundary and render-failure
      accounting on purpose: the dock has its own containment, and a tool can never mark a question as failed. */}
  {writable&&exam.studentTools!=null&&<ToolDockBoundary><Suspense fallback={null}><StudentToolDock studentTools={exam.studentTools} onToolOpen={onToolOpen} sectionId={currentPage?.section?String(currentPage.section.id??""):undefined}/></Suspense></ToolDockBoundary>}
  {confirmDialog}
 </div></QuestionRecoveryContext.Provider>)
}
