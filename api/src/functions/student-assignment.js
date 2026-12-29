
const {app}=require("@azure/functions");
const {withObservability}=require("../lib/observability");
const {requireActiveStudentSession}=require("../lib/student-auth");
const {getContainer,downloadJsonOrNull}=require("../lib/platform-storage");
const {sanitizeExamForStudent,sanitizeCoverForStudent,projectExamMetadataForStudent}=require("../lib/student-exam-sanitize");
const {projectPresentationForStudent}=require("../lib/shared-finalization/presentation/presentationModel");
const {projectStudentToolsForPreStart,studentToolsForContext}=require("../lib/shared-finalization/studentTools/studentToolsSpec");   // Phase T1 / T5 (sheet content withheld pre-start); WL-X (tools that are not for an exam)
const {examActivityContext}=require("../lib/shared-finalization/assessmentActivityPolicy");
const {assignmentTypeOf}=require("../lib/assignment-type");   // P4 — the optional type label, shown only when the assignment has one
const typeField=a=>assignmentTypeOf(a)?{assignmentType:assignmentTypeOf(a)}:{};
// WL-X — the tools the start screen announces: the pre-start projection, through the SAME context rule as the started exam (the
// assignment's server-stamped "training" / "exam" wins; otherwise the exam's own cover decides), so it never announces a tool the
// started exam will not carry.
function preStartStudentTools(a,snap){const ac=a&&(a.activityContext==="training"||a.activityContext==="exam")?a.activityContext:undefined;return studentToolsForContext(projectStudentToolsForPreStart(snap.studentTools),examActivityContext(snap,ac))}
const {hydrateBankAssets}=require("../lib/bank-asset-hydrate");
const {getAssignmentAvailability,timerState}=require("../lib/assignment-availability");
const {normalizeExamStructure,sectionOfficialMaxMarks}=require("../lib/exam-structure");
const {parametricGenerationContext,attemptGenerationContext}=require("../lib/assignment-grading");
const PREFIX="platform/assignments/",SUB_PREFIX="platform/submissions/";
// Delegates to the single recursive student-safe sanitizer so BOTH legacy exam.questions and
// structured exam.sections[].questions (with compound parts and generalized fields) have every
// answer key / teacher-side field stripped before the exam is sent to the student's browser.
// Bank image URLs are signed at DELIVERY time (never the authoring-time credential persisted with the snapshot); the
// sanitizer runs LAST so hidden media / answer keys can never be reintroduced by hydration.
// Phase 19B — `generation` = the server-owned parametric identity of the attempt being delivered (see deliveryGeneration below).
// Phase SIM-1 — the activity context: the assignment's own server-stamped "training" / "exam" (from the library item it was made
// from), else the sanitizer reads the exam's cover (src/assessmentActivityPolicy.ts examActivityContext).
function studentExam(v,generation,a){const ac=a&&(a.activityContext==="training"||a.activityContext==="exam")?a.activityContext:undefined;return sanitizeExamForStudent(hydrateBankAssets(v),{...(generation||{}),...(ac?{activityContext:ac}:{})})}
// Phase 19B — the attempt a delivery belongs to: the ACTIVE attempt's number (live, draft or expired — the same number the grader
// will use), else the next attempt (completed attempts + 1, exactly what a legacy untimed lazy save / submit stamps). The student id
// is the authenticated session's; the assignment id is the storage path. Same attempt ⇒ same instance across refresh / pause / resume.
function deliveryGeneration(assignmentId,studentId,submission,ts){
 // TU9 — the STORED active attempt (it carries a revision's parametricSeedAttempt): the same numbers the grader will use.
 const active=submission&&submission.activeAttempt&&ts&&ts.activeAttempt&&Number(submission.activeAttempt.attemptNumber)===Number(ts.activeAttempt.attemptNumber)?submission.activeAttempt:null;
 if(active)return attemptGenerationContext(assignmentId,studentId,active);
 const attemptNumber=ts&&ts.activeAttempt?ts.activeAttempt.attemptNumber:(Array.isArray(submission&&submission.attempts)?submission.attempts.length:0)+1;
 return parametricGenerationContext(assignmentId,studentId,attemptNumber);
}
// Safe, answer-free marks distribution (section titles + official max marks) for the pre-start cover.
// Contains NO question text/options/fields/parts — only titles and totals, so it can be shown before
// the student presses Start without leaking the exam body.
function safeMarksDistribution(exam){
 const norm=normalizeExamStructure(exam);
 const rows=norm.sections.filter(s=>s.id!=="__default__").map((s,i)=>({title:String(s.title||("القسم "+(i+1))),marks:sectionOfficialMaxMarks(s)}));
 const total=norm.sections.reduce((n,s)=>n+sectionOfficialMaxMarks(s),0);
 return {rows,total};
}
// Pre-start (not yet started) safe metadata: everything needed to render the cover/start card EXCEPT the
// answerable exam body. The exam.questions/exam.sections are intentionally omitted. Applies to BOTH a
// TIMED assignment and an UNTIMED attemptModelVersion>=2 assignment (opening != starting). `timed` tells
// the client whether to show a countdown; UNTIMED reports durationMinutes 0 and never a deadline.
// Phase 7A: also served while the active attempt is PAUSED — a paused attempt's clock is stopped, so its questions stay
// hidden until resumeAttempt (otherwise "pause" would be free reading time).
// SAN1: `metadata` is the display allow-list (projectExamMetadataForStudent): what the start screen renders, never the stored object.
function preStartAssignment(a,timed,attemptPolicy){
 const snap=a.examSnapshot||{};
 return {assignmentId:a.assignmentId,title:a.title,instructions:a.instructions,openAt:a.openAt||"",dueAt:a.dueAt||"",
  effectiveDueAt:"",maxAttempts:Math.max(1,Number(a.maxAttempts||1)),durationMinutes:timed?Number(a.durationMinutes||0):0,
  sourceExamTitle:a.sourceExamTitle||"",questionCount:Number(a.questionCount||0),totalMarks:Number(a.totalMarks||0),
  requiresStart:true,timed:!!timed,attemptPolicy:attemptPolicy||"continuous",...typeField(a),marksDistribution:safeMarksDistribution(snap),
  exam:{title:snap.title||a.title,metadata:projectExamMetadataForStudent(snap.metadata),presentationTheme:snap.presentationTheme||"",coverPage:snap.coverPage?sanitizeCoverForStudent(preStartCover(snap.coverPage))||null:null,   // 20D.1: the strict cover allow-list (rich instructions projected)
   // Phase 20D.1 — the strictly projected enterprise presentation (canonical copy or absent) so the cover / start screen is themed.
   ...(presentationForPreStart(snap.presentation)?{presentation:presentationForPreStart(snap.presentation)}:{}),
   // Phase T1 — the allowed student tools (configuration only, canonical or absent) so the start screen can announce them before the
   // attempt begins; the tools open only inside the started exam.
   ...(preStartStudentTools(a,snap)?{studentTools:preStartStudentTools(a,snap)}:{})}};
}
// Review fix 1 — bank-origin images in the cover's rich instructions are stored as durable identities; sign them for delivery (the same
// hydration every exam read path applies) before the strict cover projection.
function preStartCover(cover){return hydrateBankAssets({coverPage:cover}).coverPage||cover}
function presentationForPreStart(raw){return raw===undefined||raw===null?undefined:projectPresentationForStudent(raw)}
const {studentAssignmentAccess}=require("../lib/student-class-access");   // Tadris+ P11-A
// Tadris+ O4 — «وضع مختبر المدرسة» of the assignment's OWN class reaches the exam page with the assignment (`labMode: true` only when on;
// an assignment of a class without it is answered exactly as before). It decides only where the page keeps its device copy of unsent
// answers (docs/enterprise-school-lab-mode-o4.md); no save, deadline or grade depends on it.
const {labModeField}=require("../lib/class-lab-mode");
// `deps` is an optional dependency-injection seam for unit tests (production passes nothing).
async function handler(request,deps={},obs=null){
 const ras=deps.requireActiveStudentSession||requireActiveStudentSession,dl=deps.downloadJsonOrNull||downloadJsonOrNull;
 try{
  const id=String(request.params?.assignmentId||"");if(!id)return {status:400,jsonBody:{ok:false,error:"assignmentId is required."}};
  const sess=await ras(request,deps);if(!sess.ok)return sess.response;const c=sess.container,student=sess.student;
  // Tadris+ P11-A — the assignment must belong to a class of the student's (home or shared); ITS class decides «archived».
  const access=await studentAssignmentAccess(student,n=>dl(c,n),()=>dl(c,PREFIX+id+".json"));
  if(access.denied==="archived")return {status:403,jsonBody:{ok:false,error:"هذا الصف مؤرشف وانتهت السنة الدراسية."}};
  const a=access.assignment;if(access.denied||!a||a.status!=="published")return {status:404,jsonBody:{ok:false,error:"الواجب غير متاح لهذا الحساب."}};
  const s=await dl(c,SUB_PREFIX+id+"/"+student.userId+".json"),av=getAssignmentAvailability(a,s),ts=timerState(a,s);
  // Scheduled (before openAt) => 403 and NO exam payload. CLOSED is intentionally NOT blocked here: a
  // student must still be able to open a past-due assignment to view/review a submitted result (the
  // authoritative block on NEW saves/submits after the due date lives in student-submission).
  if(av.isBeforeOpen)return {status:403,jsonBody:{ok:false,error:"الواجب لم يُفتح بعد."}};
  // QUESTION SECURITY (B2A #7): an assignment that requires a server start (TIMED, or UNTIMED
  // attemptModelVersion>=2) with NO active attempt must NOT deliver the answerable exam body (otherwise
  // the student could read the questions in DevTools before pressing Start). Only after startAttempt
  // (activeAttempt exists — live or expired) is the full student-sanitized exam returned. Legacy untimed
  // (requiresStart false) keeps its historical behavior and receives the full exam immediately.
  if(ts.requiresStart&&(!ts.activeAttempt||ts.activeAttempt.status==="paused")){return {status:200,jsonBody:{ok:true,assignment:{...preStartAssignment(a,ts.timed,ts.attemptPolicy),...labModeField(access.classroom)}}}}
  const effectiveDueAt=av.effectiveDueAt;
  return {status:200,jsonBody:{ok:true,assignment:{assignmentId:a.assignmentId,title:a.title,instructions:a.instructions,openAt:a.openAt||"",dueAt:a.dueAt||"",effectiveDueAt,maxAttempts:Math.max(1,Number(a.maxAttempts||1)),durationMinutes:Number(a.durationMinutes||0),sourceExamTitle:a.sourceExamTitle||"",questionCount:Number(a.questionCount||0),totalMarks:Number(a.totalMarks||0),attemptPolicy:ts.attemptPolicy,...typeField(a),exam:studentExam(a.examSnapshot,deliveryGeneration(id,student.userId,s,ts),a),...labModeField(access.classroom)}}};
 }catch(e){obs?.logError("student.assignment.error",e);return {status:500,jsonBody:{ok:false,error:"تعذر فتح الواجب حاليًا."}}}
}
app.http("studentAssignment",{methods:["GET"],authLevel:"anonymous",route:"student-assignment/{assignmentId}",handler:withObservability("student-assignment",handler)});
module.exports={studentExam,deliveryGeneration,preStartAssignment,handler};
