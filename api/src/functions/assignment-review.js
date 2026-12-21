
const {app}=require("@azure/functions");
const {withObservability}=require("../lib/observability");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");   // Tadris+ P3-B
const {getContainer,downloadJsonOrNull,mutateJsonWithRetry,StorageConflictError}=require("../lib/platform-storage");
// Phase 21G.0 — teacher tenancy: an assignment's attempts belong to the teacher of its class.
const {tenantOf,classAccessible}=require("../lib/teacher-tenancy");
const {recordAuditEvent}=require("../lib/audit-log");
const {isStudentInClass}=require("../lib/class-membership");   // Tadris+ P11-A
const {syncAssessmentMedal}=require("../lib/achievement-feed");
const {flattenQuestions,effectiveMaxMarks}=require("../lib/exam-structure");
// Phase 19D — a visual question's review needs its canonical image (bank assets get a fresh signed delivery URL, never persisted) and
// its public config; the private targets / mapping arrive as expectedAnswer (teacher only), exactly like every other key.
const {hydrateBankAssetsInQuestion,hydrateBankAssets}=require("../lib/bank-asset-hydrate");
// Phase 21A.1 — the chart-selection public config (the chart) for the teacher's review view; the key is already `expectedAnswer`.
// Phase 21A.2 — likewise the function-graph selection config (the graph, with its teacher-only semantics) for the teacher's review view.
function chartReviewFields(q){return {...(q.chartSelection!==undefined?{chartSelection:q.chartSelection}:{}),...(q.functionGraphSelection!==undefined?{functionGraphSelection:q.functionGraphSelection}:{}),...(q.scene3DSelection!==undefined?{scene3DSelection:q.scene3DSelection}:{}),...(q.meshPartSelection!==undefined?{meshPartSelection:q.meshPartSelection}:{}),...(q.automatonDesign!==undefined?{automatonDesign:q.automatonDesign}:{}),...(q.machineDesign!==undefined?{machineDesign:q.machineDesign}:{}),...(q.machineTrace!==undefined?{machineTrace:q.machineTrace}:{})}}   // hotfix: the 3D scene too; 21D-B.3: the mesh model too; AUTO-A11a: the machine design rules too; AUTO-A15a: the machine to trace (teacher-only payloads)
function visualReviewFields(q){if(q.hotspot===undefined&&q.labelDiagram===undefined)return {};let image=q.image??null;try{image=hydrateBankAssetsInQuestion(q).image??null}catch{}return {...(q.hotspot!==undefined?{hotspot:q.hotspot}:{}),...(q.labelDiagram!==undefined?{labelDiagram:q.labelDiagram}:{}),image}}
// Phase 17C — the ONE canonical attempt-score rebuild, shared with the automatic coding grading callback.
const {rebuildAttemptGrades}=require("../lib/attempt-grade-rebuild");
const {normalizeEndReason}=require("../lib/assignment-availability");
const {deriveGradingStatus}=require("../lib/grading-status");
// Phase 21E.3 — a question the student's device could not display: the per-question record (code + whether the grade was held) and the
// attempt-level count, so the teacher sees the reason beside the held grade and decides (a score, or a retry from the results page).
const {technicalHoldsField}=require("../lib/render-failures");
const {toolUsageForTeacher}=require("../lib/student-tool-usage");   // Phase T8 — which student tools the student opened (teacher only)
const renderFailureOf=(attempt,id)=>{const r=attempt&&attempt.renderFailures&&typeof attempt.renderFailures==="object"&&!Array.isArray(attempt.renderFailures)?attempt.renderFailures:null;const v=r&&Object.prototype.hasOwnProperty.call(r,id)?r[id]:null;return v&&typeof v==="object"?{renderFailure:{code:String(v.code||""),held:v.held===true,reportedAt:String(v.reportedAt||"")}}:{}};
const {recordEventSafely}=require("../lib/notification-events");
// Phase 17E-D — the ONE teacher-safe coding evidence projection (published snapshot + stored attempt; never internal identifiers).
const {teacherCodingEvidence,legacyAutoGradingWithhold,isTerminalState,overrideScoreOf}=require("../lib/coding/official-grading");
// Tadris+ TU2 — «إرجاع للتعديل» (tutoring classes only): returnForRevision opens one revision request on the student's latest completed attempt
// (lib/tutoring-revision.js). The class decides (tenancy, type, archive) and the submission CAS decides the rest; nothing is graded here.
const {applyReturn,teacherRevisionView,hasParametric}=require("../lib/tutoring-revision");
// TU9 — the teacher's revision view says whether the assignment has parametric questions (the panel then explains the numbers stay).
const revisionViewOf=(doc,assignment)=>({...teacherRevisionView(doc),parametric:hasParametric(assignment&&assignment.examSnapshot)});
const {isTutoringClass,notTutoringResponse}=require("../lib/class-type");
const {normalizeClassStatus}=require("../lib/class-lifecycle");
const {attemptState}=require("../lib/assignment-availability");
const crypto=require("crypto");
// Phase 19F — a coding@3 (locked template) answer is shown to the teacher as the program the SERVER reconstructs from the PUBLISHED
// template and the stored gap values (the same shared binding the official grading dispatches); a refusal is reported, never guessed.
const {bindCodingTemplateAnswerToQuestion}=require("../lib/shared-finalization/codingQuestion");
const templateReview=(q,a)=>{if(!a||typeof a!=="object"||a.kind!=="codeTemplate")return {};const b=bindCodingTemplateAnswerToQuestion(a,q);return {codeTemplateReview:b.ok?{ok:true,language:b.answer.language,source:b.source}:{ok:false,code:b.code}}};
// Phase 19B — the EXACT official parametric instance of the reviewed attempt, regenerated with the SAME shared authority as grading
// (assignment storage id + student id + the attempt's own number + the section-scoped question key) — never a preview seed. Teachers only.
const {parametricReviewInstance}=require("../lib/shared-finalization/parametricNumericQuestion");
const {seedAttemptOf}=require("../lib/assignment-grading");   // TU9 — a revision attempt is reviewed on its ORIGINAL numbers
const isParametricQuestion=q=>!!q&&typeof q==="object"&&q.presentationType==="parametricNumeric";
// Phase 19E — openResponse@1 is graded ONLY through its published rubric: for such a question an override must carry `rubricAwards`
// ({ criterionId: { levelId } | { points } }); the server binds them to the PUBLISHED rubric of THAT question (the immutable assignment
// snapshot) and computes the official score itself — a client score / total / maximum never counts. Any malformed, partial, unknown,
// forged or score-only entry (or a malformed published rubric) rejects the WHOLE save with 400 before anything is written. The
// canonical awards are persisted additively on the existing override record ({ score, comment, reviewedAt, rubric }) through the SAME
// CAS write and canonical rebuild; every other type's override is unchanged.
const {scoreOpenResponseRubric,isOpenResponseQuestion}=require("../lib/shared-finalization/openResponseQuestion");
// Phase 19G — the scenario CONTEXT a teacher needs to grade a linked question in context (title, instructions, the shared sources): the SAME
// strict projection the student receives — a scenario has no private field by contract — emitted ONCE per scenario with its sectionId, plus a
// per-question `scenarioId`. A malformed stored scenario is withheld (fail closed), never the raw object; no server secret is involved.
const {projectSectionScenariosForStudent}=require("../lib/shared-finalization/scenarioSource");
function scenarioReviewContext(exam){const out=[];let hydrated=exam;try{hydrated=hydrateBankAssets(exam)}catch{hydrated=exam}const sections=hydrated&&Array.isArray(hydrated.sections)?hydrated.sections:[];sections.forEach((s,i)=>{const p=projectSectionScenariosForStudent(s);if(!p)return;const sectionId=String(s&&s.id!=null?s.id:"section-"+(i+1));for(const sc of p)out.push({...sc,sectionId})});return out}
// Phase 20A — a trusted SmartSim answer is reviewed with the SAME shared authority that graded it: the server re-validates the published
// envelope + private weighted checks, REPLAYS the stored actions (never the stored state) and returns the per-check facts with derived points,
// the derived canonical state and the plugin's review evidence (e.g. per-device command histories, as text). Teachers only; never a grade.
// Review Fix 1 — the outer question-type version is decided by the SAME catalog authority the official grader is bound to
// (smartSimQuestionVersion: absent ⇒ 1; anything but the registered version ⇒ undefined). An unsupported version fails CLOSED
// here too: no v1 score, checks, state or transcripts — never a v1 fallback, never a reinterpretation of a future version.
const {evaluateSmartSim,smartSimQuestionVersion}=require("../lib/shared-finalization/trustedSimPlugins");
const isSmartSimQuestion=q=>!!q&&typeof q==="object"&&String(q.presentationType??q.type??"")==="smartSim";
const SMARTSIM_REVIEW_VERSION_UNSUPPORTED={valid:false,manualReview:true,checks:[],issues:["إصدار نوع السؤال غير مدعوم في هذا الإصدار من التطبيق؛ لا تُعرض نتيجة آلية والسؤال بحاجة إلى تصحيح يدوي."]};
function smartSimReviewOf(q,response){if(smartSimQuestionVersion(q)!==1)return {...SMARTSIM_REVIEW_VERSION_UNSUPPORTED,checks:[],issues:[...SMARTSIM_REVIEW_VERSION_UNSUPPORTED.issues]};try{const e=evaluateSmartSim({envelope:q.smartSim,answerKey:q.answer,response,maxMarks:Number(q.marks||q.points||0)},{withDetails:true});return {valid:e.valid,score:e.score,maxMarks:e.maxMarks,totalWeight:e.totalWeight,passedWeight:e.passedWeight,manualReview:e.manualReview,checks:e.checks,...(e.state!==undefined?{state:e.state}:{}),...(e.details||{}),...(e.issues?{issues:e.issues.map(i=>i.message)}:{})}}catch{return {valid:false,checks:[]}}}
// Phase 20D — composite@1: the per-part teacher review (shared context once, per-part evidence by the grading authorities) and the per-part
// override authority (child key <questionId>::part::<partId>; unknown / uncounted parts refused; open-response children rubric-only).
const {compositeReviewOf,compositePartOverrides,compositePartCap}=require("../lib/composite-review");
const RUBRIC_MESSAGES={RUBRIC_GRADE_REQUIRED:"هذا السؤال يُصحَّح بسلم التقييم فقط: اختر مستوى لكل معيار.",RUBRIC_AUTHORITY_INVALID:"سلم التقييم المنشور لهذا السؤال غير صالح؛ لا يمكن احتساب درجة منه."};
function rubricGrades(snapshot,incoming){
 const byId=new Map(flattenQuestions(snapshot).map(x=>[String(x.questionId),x.question])),out=new Map();
 for(const [questionId,value] of Object.entries(incoming)){
  const q=byId.get(String(questionId));if(!isOpenResponseQuestion(q))continue;
  const fail=(code,criterionId)=>({error:{code,questionId:String(questionId),...(criterionId?{criterionId}:{}),message:RUBRIC_MESSAGES[code]||"اختيارات سلم التقييم غير صالحة لهذا السؤال."}});
  const probe=scoreOpenResponseRubric(q,{});if(!probe.ok&&probe.code==="RUBRIC_AUTHORITY_INVALID")return fail("RUBRIC_AUTHORITY_INVALID");
  if(!value||typeof value!=="object"||!Object.prototype.hasOwnProperty.call(value,"rubricAwards"))return fail("RUBRIC_GRADE_REQUIRED");
  const r=scoreOpenResponseRubric(q,value.rubricAwards);if(!r.ok)return fail(r.code,r.criterionId);
  out.set(String(questionId),{score:r.score,rubric:{v:1,awards:r.awards,awarded:r.awarded,total:r.total}});
 }
 return {grades:out};
}
// Phase 17E-D — identifiers are validated before they ever become a storage path; attemptNumber must be a real positive integer.
const SAFE_ID=/^[A-Za-z0-9._:-]{1,128}$/;
const safeId=v=>typeof v==="string"&&SAFE_ID.test(v)&&!v.includes("..");
function attemptNumberOf(v){if(v===undefined||v===null||v==="")return 1;const n=typeof v==="number"?v:/^[0-9]{1,6}$/.test(String(v))?Number(v):NaN;return Number.isInteger(n)&&n>=1?n:null}
// Phase 6D — the student-facing meaning of an attempt's review state: finalized, the score, the overall feedback and the
// per-question teacher comments (never reviewedAt timestamps, which change on every save).
function reviewFacts(attempt){
 const comments={};const o=attempt&&attempt.manualOverrides&&typeof attempt.manualOverrides==="object"?attempt.manualOverrides:{};
 for(const [id,v] of Object.entries(o))if(v&&String(v.comment||"").trim())comments[id]=String(v.comment).trim();
 return {finalized:!!(attempt&&attempt.finalized),score:round(attempt&&attempt.score),feedback:String(attempt&&attempt.teacherFeedback||"").trim(),comments};
}
// FEATURE-004 RF1 — the identity of ONE committed review transition for the notification dedupe key: the timestamp alone collided for two
// DISTINCT commits inside one millisecond (a CI runner, two quick saves), silently dropping the second notification. The key now also
// binds the student-facing facts before and after the commit, so every real change is its own key while a retried write of the SAME
// committed transition still deduplicates (the facts of a no-op re-save never reach the store: reviewChange is not meaningful).
function reviewTransitionHash(before,after){return crypto.createHash("sha256").update(JSON.stringify([before,after])).digest("hex").slice(0,16)}
function reviewChange(before,after){
 const becameFinal=!before.finalized&&after.finalized;
 const scoreChanged=before.score!==after.score;
 const newComment=Object.entries(after.comments).some(([id,c])=>before.comments[id]!==c);
 const feedbackChanged=(!!after.feedback&&after.feedback!==before.feedback)||newComment;
 return {becameFinal,scoreChanged,feedbackChanged,meaningful:becameFinal||scoreChanged||feedbackChanged};
}
const AP="platform/assignments/",SP="platform/submissions/",UP="platform/users/";
const CONFLICT_MESSAGE="حدث تعارض مؤقت أثناء حفظ البيانات. حاول مرة أخرى.";
// QA-7 — a review form opened before another tab / teacher saved this attempt's review would replace that newer decision with its
// older values. Every saveReview advances the attempt's `reviewRevision` (the GET carries it); a save that sends
// `expectedReviewRevision` from an older version is refused (409 REVIEW_STALE, nothing written) and the page reloads, keeping only
// the fields the teacher actually changed. A save without the field (a bundle cached from before QA-7) behaves as before.
const REVIEW_STALE_MESSAGE="حُفظ تصحيح أحدث لهذه المحاولة من نافذة أو جهاز آخر بعد فتحك لها. حُدّثت الصفحة بآخر نسخة مع إبقاء تعديلاتك غير المحفوظة؛ راجعها ثم احفظ مجددًا.";
const reviewRevisionOf=a=>{const n=Number(a&&a.reviewRevision);return Number.isInteger(n)&&n>=0?n:0};
const reviewStale=(attempt,b)=>{const n=b?b.expectedReviewRevision:undefined;if(n===undefined||n===null)return false;return !(Number.isInteger(n)&&n>=0)||n!==reviewRevisionOf(attempt)};
const hasMark=v=>v!==undefined&&v!==null&&!(typeof v==="string"&&v.trim()==="")&&Number.isFinite(Number(v));   // QA-13: a mark is a finite number, never "absent"; QA2-16: nor blank text (Number(" ") is 0)
// Additive lifecycle audit view for a completed attempt (B2A #21 / B2B #16). Read-time normalization only.
function attemptAudit(x){return {startedAt:String(x.startedAt||""),endsAt:String(x.endsAt||""),extendedEndsAt:String(x.extendedEndsAt||""),endedAt:String(x.endedAt||""),endReason:normalizeEndReason(x),timedOut:!!x.timedOut}}
function round(n){return Number(Number(n||0).toFixed(2))}
function clamp(v,min,max){return Math.min(max,Math.max(min,Number(v)||0))}
// A student who has since moved classes must still be reviewable for a submission they
// genuinely made while in the assignment's class — the submission path itself already ties it
// to this exact assignmentId+studentId, so this only needs to rule out an actual mismatch.
// Each field is checked only when present, so older submissions missing one of them are not
// auto-rejected (the storage path already proves assignmentId/studentId; classId is the one
// field this can't infer, so it's the meaningful check when present).
function historicalSubmissionProvesOwnership(submission,assignmentId,studentId,assignmentClassId){
 if(submission.studentId!==undefined&&String(submission.studentId)!==String(studentId))return false;
 if(submission.assignmentId!==undefined&&String(submission.assignmentId)!==String(assignmentId))return false;
 if(submission.classId!==undefined&&String(submission.classId)!==String(assignmentClassId))return false;
 return true;
}
// Tadris+ TU2 — POST { action:"returnForRevision", assignmentId, studentId, attemptNumber, questionIds[], expectedReviewRevision, dueAt? }.
// Refused (nothing written) unless: the class is the teacher's own, of type «تعليم فردي» and not archived; the assignment is published
// and supports revision; the attempt is the student's latest completed one, reviewed at the revision the teacher saw, with its coding
// grading settled; no request is open and fewer than 5 rounds were used; the student can start the revision attempt (open window,
// or a later personal deadline `dueAt`). The same request repeated is answered unchanged. Audited (ids only, never answers).
async function returnForRevision(b,{c,auth,dl,mut,rec,obs}){
 const assignmentId=String(b.assignmentId||""),studentId=String(b.studentId||""),attemptNumber=b.attemptNumber===undefined||b.attemptNumber===null||b.attemptNumber===""?null:attemptNumberOf(b.attemptNumber);   // explicit: never defaulted to 1
 if(!safeId(assignmentId)||!safeId(studentId)||attemptNumber===null)return {status:400,jsonBody:{ok:false,error:"بيانات الطلب غير صالحة."}};
 const assignment=await dl(c,AP+assignmentId+".json");
 if(!assignment||!(await classAccessible(n=>dl(c,n),assignment.classId,tenantOf(auth.user))))return {status:404,jsonBody:{ok:false,error:"الواجب غير موجود."}};
 const classroom=await dl(c,"platform/classes/"+String(assignment.classId||"")+".json");
 if(!classroom)return {status:404,jsonBody:{ok:false,error:"الواجب غير موجود."}};
 if(!isTutoringClass(classroom))return notTutoringResponse();
 if(normalizeClassStatus(classroom)==="archived")return {status:403,jsonBody:{ok:false,code:"CLASS_ARCHIVED",error:"الصف مؤرشف."}};
 if(assignment.status!=="published")return {status:409,jsonBody:{ok:false,code:"ASSIGNMENT_NOT_PUBLISHED",error:"الواجب غير منشور."}};
 const student=await dl(c,UP+studentId+".json");
 if(!student||student.archived===true||!(String(student.classId||"")===String(assignment.classId||"")||isStudentInClass(student,assignment.classId)))return {status:404,jsonBody:{ok:false,error:"الطالب غير موجود في هذا الصف."}};
 const questionIds=Array.isArray(b.questionIds)?b.questionIds.filter(x=>typeof x==="string"):b.questionIds;
 if(!Array.isArray(questionIds)||questionIds.length!==b.questionIds.length||questionIds.length>500)return {status:400,jsonBody:{ok:false,code:"REVISION_QUESTIONS_INVALID",error:"قائمة الأسئلة غير صالحة."}};
 const dueAt=b.dueAt===undefined||b.dueAt===null||b.dueAt===""?"":typeof b.dueAt==="string"&&b.dueAt.length<=40?b.dueAt:null;
 if(dueAt===null)return {status:400,jsonBody:{ok:false,code:"REVISION_DEADLINE_INVALID",error:"موعد التعديل غير صالح."}};
 const name=SP+assignmentId+"/"+studentId+".json";
 let out=null,unchanged=false;
 try{
  await mut(c,name,current=>{
   const nowMs=Date.now();
   const r=applyReturn({assignment,doc:current,attemptNumber,questionIds,expectedReviewRevision:b.expectedReviewRevision,dueAt,actor:auth.user?.sub,nowMs,availability:doc=>attemptState(assignment,doc,nowMs),coding:{isTerminalState,overrideScoreOf}});
   unchanged=r.unchanged;out=r.doc;return r.doc;
  });
 }catch(e){
  if(e instanceof StorageConflictError)return {status:503,jsonBody:{ok:false,error:CONFLICT_MESSAGE}};
  if(e&&e.httpStatus){obs?.logInfo?.("assignment.revision.refused",{assignmentId,code:e.code||""});return {status:e.httpStatus,jsonBody:{ok:false,code:e.code,error:e.message}}}
  throw e;
 }
 if(!unchanged){
  const req=out.revisionRequest;
  // Tadris+ TU3 — «أُرجعت مهمتك للتعديل»: one personal event per round (the dedupe key binds the round, so a retried write never notifies twice).
  await recordEventSafely(c,{scope:"student",studentId,type:"assignment_returned",dedupeKey:"revision:"+assignmentId+":"+req.round,data:{assignmentId,assignmentTitle:String(assignment.title||"")}});
  try{await rec(c,{actor:auth.user?.sub,action:"assignment.returnForRevision",targetType:"student",targetId:studentId,targetLabel:String(student.displayName||student.code||""),details:{assignmentId,attemptNumber,round:req.round,questionIds:req.questionIds.slice(0,100),...(req.dueAt?{dueAt:req.dueAt}:{})}})}catch{/* audit is secondary */}
 }
 obs?.logInfo?.("assignment.revision.returned",{assignmentId,unchanged});
 return {status:200,jsonBody:{ok:true,...(unchanged?{unchanged:true}:{}),revision:revisionViewOf(out,assignment)}};
}

// `deps` is an optional dependency-injection seam for unit tests (production passes nothing, so the real
// implementations are used). It does not change runtime behavior or the grading logic.
async function handler(request,deps={},obs=null){
 const authFn=requireTeacherSession,getC=deps.getContainer||getContainer,dl=deps.downloadJsonOrNull||downloadJsonOrNull,mut=deps.mutateJsonWithRetry||mutateJsonWithRetry,rec=deps.recordAuditEvent||recordAuditEvent,ach=deps.recordAchievementIfEligible||syncAssessmentMedal;
 try{const auth=await authFn(request, deps);if(!auth.ok)return auth.response;const capabilityDenial=await requireCapability(auth, "assignment-review.js", "*", deps, obs);if(capabilityDenial)return capabilityDenial;const c=getC();
  if(request.method==="GET"){
   const u=new URL(request.url),assignmentId=String(u.searchParams.get("assignmentId")||""),studentId=String(u.searchParams.get("studentId")||""),attemptNumber=attemptNumberOf(u.searchParams.get("attemptNumber"));
   if(!assignmentId||!studentId)return {status:400,jsonBody:{ok:false,error:"assignmentId and studentId are required."}};
   if(!safeId(assignmentId)||!safeId(studentId)||attemptNumber===null)return {status:400,jsonBody:{ok:false,error:"بيانات الطلب غير صالحة."}};
   const assignment=await dl(c,AP+assignmentId+".json"),student=await dl(c,UP+studentId+".json");
   if(!assignment||!student||!(await classAccessible(n=>dl(c,n),assignment.classId,tenantOf(auth.user))))return {status:404,jsonBody:{ok:false,error:"لم يتم العثور على بيانات المحاولة."}};
   const submission=await dl(c,SP+assignmentId+"/"+studentId+".json");
   if(!submission)return {status:404,jsonBody:{ok:false,error:"لم يتم العثور على بيانات المحاولة."}};
   const sameClass=String(student.classId||"")===String(assignment.classId||"")||isStudentInClass(student,assignment.classId);   // Tadris+ P11-A: a shared class
   if(!sameClass&&!historicalSubmissionProvesOwnership(submission,assignmentId,studentId,String(assignment.classId||"")))return {status:403,jsonBody:{ok:false,error:"الطالب لا ينتمي إلى صف هذا الواجب."}};
   const attempts=Array.isArray(submission.attempts)?submission.attempts:[],attempt=attempts.find(x=>Number(x.attemptNumber)===attemptNumber);if(!attempt)return {status:404,jsonBody:{ok:false,error:"المحاولة غير موجودة."}};
   const flat=flattenQuestions(assignment.examSnapshot),gradeMap=new Map((attempt.questionGrades||[]).map(x=>[String(x.questionId),x]));
   const scenarios=scenarioReviewContext(assignment.examSnapshot),scenarioIdOf=qid=>{const s=scenarios.find(x=>x.questionIds.includes(qid));return s?{scenarioId:s.id}:{}};
   // Review fix 4 (#963, RF4-963-1) — the teacher's read-only text view (QuestionTextBlock) tells whether the STUDENT card draws the
   // table written in the text: it needs the stored type version (when one is stored) and whether a structured grid exists — a
   // presence flag only, never the grid's content.
   const questions=flat.map(({question:q,questionId:id,sectionId,displayNumber})=>{const grade=gradeMap.get(id)||null,o=attempt.manualOverrides?.[id]??null;return {questionId:id,questionNumber:displayNumber,sectionId,...scenarioIdOf(id),text:String(q.text||""),textHtml:String(q.textHtml||""),marks:Number(q.marks||q.points||0),type:String(q.presentationType||q.type||""),options:Array.isArray(q.options)?q.options:[],fields:Array.isArray(q.fields)?q.fields:[],wordBank:Array.isArray(q.wordBank)?q.wordBank:[],parts:Array.isArray(q.parts)?q.parts:null,...(q.networkCli!==undefined?{networkCli:q.networkCli}:{}),...(q.inlineCloze!==undefined?{inlineCloze:q.inlineCloze}:{}),...visualReviewFields(q),...chartReviewFields(q),...(q.openResponse!==undefined?{openResponse:q.openResponse}:{}),...(q.codeStimulus!==undefined?{codeStimulus:q.codeStimulus}:{}),...(q.smartSim!==undefined?{smartSim:q.smartSim}:{}),...(isSmartSimQuestion(q)?{smartSimReview:smartSimReviewOf(q,attempt.answers?.[id])}:{}),...(isOpenResponseQuestion(q)?{rubricReview:o?.rubric??null,questionTypeVersion:q.questionTypeVersion??null}:{}),...(!isOpenResponseQuestion(q)&&q.questionTypeVersion!==undefined?{questionTypeVersion:q.questionTypeVersion}:{}),...(q.tableHeaders||q.tableRows?{structuredTable:true}:{}),...(isParametricQuestion(q)?{parametricInstance:parametricReviewInstance(q,{assignmentId,studentId,attemptNumber:(n=>n===null?NaN:n)(seedAttemptOf(attempt)),questionKey:id})}:{}),studentAnswer:attempt.answers?.[id]??null,...templateReview(q,attempt.answers?.[id]),expectedAnswer:q.answer??null,autoGrade:grade,...renderFailureOf(attempt,id),manualScore:o?.score??null,teacherComment:String(o?.comment||""),...(()=>{const v=teacherCodingEvidence({questionId:id,node:q},attempt);return v?{codingEvidence:v}:{}})(),...(q&&q.presentationType==="composite"?{composite:q.composite,compositeReview:compositeReviewOf(q,id,attempt,{assignmentId,studentId})}:{})}});
   const reviewClass=await dl(c,"platform/classes/"+String(assignment.classId||"")+".json"),tutoring=isTutoringClass(reviewClass);   // TU2
   return {status:200,jsonBody:{ok:true,tutoring,...(tutoring?{revision:revisionViewOf(submission,assignment)}:{}),scenarios,assignment:{assignmentId:assignment.assignmentId,title:assignment.title,totalMarks:assignment.totalMarks},student:{studentId:student.userId,studentName:student.displayName,studentCode:student.code},attempt:{attemptNumber:attempt.attemptNumber,submittedAt:attempt.submittedAt,score:attempt.score,totalMarks:attempt.totalMarks,percentage:attempt.percentage,manualReviewMarks:attempt.manualReviewMarks,finalized:attempt.finalized,gradingStatus:deriveGradingStatus(attempt),teacherFeedback:String(attempt.teacherFeedback||""),reviewRevision:reviewRevisionOf(attempt),...attemptAudit(attempt),...technicalHoldsField(attempt),...(toolUsageForTeacher(attempt).length?{toolUsage:toolUsageForTeacher(attempt)}:{})},attempts:attempts.map(x=>({attemptNumber:x.attemptNumber,submittedAt:x.submittedAt,score:x.score,totalMarks:x.totalMarks,percentage:x.percentage,manualReviewMarks:x.manualReviewMarks,finalized:x.finalized,gradingStatus:deriveGradingStatus(x),...attemptAudit(x)})),questions}};
  }
  let b={};try{b=await request.json()}catch{}
  if(String(b.action)==="returnForRevision")return await returnForRevision(b,{c,auth,dl,mut,rec,obs});   // Tadris+ TU2
  if(String(b.action)!=="saveReview")return {status:400,jsonBody:{ok:false,error:"Unsupported review action."}};
  const assignmentId=String(b.assignmentId||""),studentId=String(b.studentId||""),attemptNumber=attemptNumberOf(b.attemptNumber);if(!assignmentId||!studentId)return {status:400,jsonBody:{ok:false,error:"assignmentId and studentId are required."}};
  if(!safeId(assignmentId)||!safeId(studentId)||attemptNumber===null)return {status:400,jsonBody:{ok:false,error:"بيانات الطلب غير صالحة."}};
  const reviewAssignment=await dl(c,AP+assignmentId+".json");if(!reviewAssignment||!(await classAccessible(n=>dl(c,n),reviewAssignment.classId,tenantOf(auth.user))))return {status:404,jsonBody:{ok:false,error:"الواجب غير موجود."}};
  const reviewStudent=await dl(c,UP+studentId+".json");if(!reviewStudent)return {status:404,jsonBody:{ok:false,error:"الطالب غير موجود."}};
  const name=SP+assignmentId+"/"+studentId+".json";
  const existingSubmission=await dl(c,name);
  if(!existingSubmission)return {status:404,jsonBody:{ok:false,error:"التسليم غير موجود."}};
  const reviewSameClass=String(reviewStudent.classId||"")===String(reviewAssignment.classId||"")||isStudentInClass(reviewStudent,reviewAssignment.classId);   // Tadris+ P11-A
  if(!reviewSameClass&&!historicalSubmissionProvesOwnership(existingSubmission,assignmentId,studentId,String(reviewAssignment.classId||"")))return {status:403,jsonBody:{ok:false,error:"الطالب لا ينتمي إلى صف هذا الواجب."}};
  const incoming=b.overrides&&typeof b.overrides==="object"?b.overrides:{},teacherFeedback=String(b.teacherFeedback||"").trim(),reviewedAt=new Date().toISOString();
  const rubric=rubricGrades(reviewAssignment.examSnapshot,incoming);
  if(rubric.error)return {status:400,jsonBody:{ok:false,error:rubric.error.message,code:rubric.error.code,questionId:rubric.error.questionId,...(rubric.error.criterionId?{criterionId:rubric.error.criterionId}:{})}};
  // Phase 20D — per-PART overrides of composite questions, validated against the snapshot + the stored attempt BEFORE any write.
  const reviewedAttempt=(Array.isArray(existingSubmission.attempts)?existingSubmission.attempts:[]).find(x=>Number(x.attemptNumber)===attemptNumber);
  const partOverrides=reviewedAttempt?compositePartOverrides(reviewAssignment.examSnapshot,reviewedAttempt,incoming):{entries:new Map()};
  if(partOverrides.error)return {status:400,jsonBody:{ok:false,error:partOverrides.error.message,code:partOverrides.error.code,questionId:partOverrides.error.questionId,...(partOverrides.error.criterionId?{criterionId:partOverrides.error.criterionId}:{})}};
  let resultOut=null,appliedCount=0,change=null,appliedIds=[],factsBeforeOut=null,factsAfterOut=null,markWithheld=false;
  try{
   await mut(c,name,current=>{
    if(!current){const err=new Error("التسليم غير موجود.");err.httpStatus=404;throw err}
    const attempts=Array.isArray(current.attempts)?current.attempts:[],index=attempts.findIndex(x=>Number(x.attemptNumber)===attemptNumber);
    if(index<0){const err=new Error("المحاولة غير موجودة.");err.httpStatus=404;throw err}
    const attempt=attempts[index];
    if(reviewStale(attempt,b)){const err=new Error(REVIEW_STALE_MESSAGE);err.httpStatus=409;err.code="REVIEW_STALE";throw err}   // QA-7
    const factsBefore=reviewFacts(attempt);                     // of the attempt version this CAS attempt commits over
    attempt.manualOverrides=attempt.manualOverrides&&typeof attempt.manualOverrides==="object"?attempt.manualOverrides:{};
    appliedCount=0;appliedIds=[];
    for(const [questionId,value] of Object.entries(incoming)){if(!value||typeof value!=="object")continue;const grade=(attempt.questionGrades||[]).find(g=>String(g.questionId)===String(questionId));if(!grade)continue;const rg=rubric.grades.get(String(questionId));
     // QA-13 — a note without a mark (no score, no rubric) is a COMMENT, never a mark: clamp(undefined) used to store 0, which then
     // beat the automatic score. The question's existing teacher mark (if any) is kept; otherwise the automatic grading stands.
     if(!rg&&!hasMark(value.score)){const prev=attempt.manualOverrides[String(questionId)];attempt.manualOverrides[String(questionId)]={...(prev&&hasMark(prev.score)?{score:prev.score,...(prev.rubric?{rubric:prev.rubric}:{})}:{}),comment:String(value.comment||"").trim(),reviewedAt};appliedCount++;appliedIds.push(String(grade.questionId));continue}
     attempt.manualOverrides[String(questionId)]=rg?{score:round(clamp(rg.score,0,effectiveMaxMarks(grade))),comment:String(value.comment||"").trim(),reviewedAt,rubric:rg.rubric}:{score:round(clamp(value.score,0,effectiveMaxMarks(grade))),comment:String(value.comment||"").trim(),reviewedAt};appliedCount++;appliedIds.push(String(grade.questionId))}
    for(const [key,e] of partOverrides.entries){const cap=compositePartCap(attempt,key);if(!(cap>0))continue;const value=incoming[key];
     // QA2-4 — the QA-13 rule for a composite PART: a note without a mark (no score, no rubric) is a comment, never a mark. clamp(undefined)
     // stored 0, which beat the part's automatic score and turned a part held for the teacher (QA-1) into a reviewed 0. The part's existing
     // teacher mark (if any) is kept; otherwise its automatic grade, or its hold, stands.
     if(!e.rubric&&!hasMark(e.score)){const prev=attempt.manualOverrides[key];attempt.manualOverrides[key]={...(prev&&hasMark(prev.score)?{score:prev.score,...(prev.rubric?{rubric:prev.rubric}:{})}:{}),comment:String(value.comment||"").trim(),reviewedAt};appliedCount++;appliedIds.push(key);continue}
     attempt.manualOverrides[key]={score:round(clamp(e.score,0,cap)),comment:String(value.comment||"").trim(),reviewedAt,...(e.rubric?{rubric:e.rubric}:{})};appliedCount++;appliedIds.push(key)}
    attempt.teacherFeedback=teacherFeedback;attempt.reviewedAt=reviewedAt;attempt.reviewRevision=reviewRevisionOf(attempt)+1;rebuildAttemptGrades(attempt);
    factsBeforeOut=factsBefore;factsAfterOut=reviewFacts(attempt);change=reviewChange(factsBefore,factsAfterOut);
    // FEATURE-004 RF1 — the student's RELEASE state of the mark: while official coding grading is still open, or a compile error awaits the
    // teacher (reviewRequired), the results page withholds the headline mark (student-submission `autoGradingPending`), so the
    // notification of this commit must not disclose it either. Decided on the attempt version this CAS attempt commits.
    markWithheld=legacyAutoGradingWithhold(attempt);
    attempts[index]=attempt;current.attempts=attempts;current.updatedAt=reviewedAt;
    resultOut={attemptNumber:attempt.attemptNumber,score:attempt.score,totalMarks:attempt.totalMarks,percentage:attempt.percentage,manualReviewMarks:attempt.manualReviewMarks,finalized:attempt.finalized,gradingStatus:deriveGradingStatus(attempt),teacherFeedback:attempt.teacherFeedback,reviewRevision:attempt.reviewRevision};
    return current;
   });
  }catch(e){
   obs?.logWarn("assignment.review.failed",{action:"saveReview",assignmentId:String(b.assignmentId||""),retryable:(e instanceof StorageConflictError),errorClass:(e instanceof StorageConflictError)?"conflict":(e?.httpStatus?undefined:"internal_error")});
   if(e instanceof StorageConflictError)return {status:503,jsonBody:{ok:false,error:CONFLICT_MESSAGE}};
   if(e?.httpStatus)return {status:e.httpStatus,jsonBody:{ok:false,error:e.message,...(e.code?{code:e.code}:{})}};
   throw e;
  }
  if(appliedCount>0){
   await rec(c,{actor:auth.user?.sub,action:"assignment.manualGradeOverride",targetType:"student",targetId:studentId,targetLabel:String(reviewStudent.displayName||reviewStudent.code||""),details:{assignmentId,attemptNumber,overriddenQuestions:appliedCount,questionIds:appliedIds.slice(0,100),newScore:resultOut?.score}});
  }
  // Phase 6D — ONE coalesced personal notification per meaningful save (became final / score changed / new feedback);
  // an identical re-save changes nothing and notifies nothing. Secondary: never fails the review.
  if(change&&change.meaningful&&resultOut){
   await recordEventSafely(c,{scope:"student",studentId,type:"assignment_reviewed",dedupeKey:"review:"+assignmentId+":"+attemptNumber+":"+reviewedAt+":"+reviewTransitionHash(factsBeforeOut,factsAfterOut),data:{assignmentId,assignmentTitle:reviewAssignment.title,attemptNumber,becameFinal:change.becameFinal,scoreChanged:change.scoreChanged,feedbackChanged:change.feedbackChanged,finalized:!!resultOut.finalized,percentage:markWithheld?null:resultOut.percentage,score:markWithheld?null:resultOut.score,totalMarks:resultOut.totalMarks}},deps,obs);
  }
  if(resultOut?.finalized){
   await ach(c,{classId:reviewAssignment.classId,studentId,studentDisplayName:reviewStudent.displayName,assignmentId,assignmentTitle:reviewAssignment.title,percentage:resultOut.percentage,shareAchievements:reviewStudent.shareAchievements});
  }
  obs?.logInfo("assignment.review.completed",{action:"saveReview",assignmentId:String(b.assignmentId||""),applied:appliedCount});
  return {status:200,jsonBody:{ok:true,result:resultOut}};
 }catch(e){obs?.logError("assignment.review.error",e);return {status:500,jsonBody:{ok:false,error:"تعذر تنفيذ عملية التصحيح حاليًا."}}}
}
app.http("assignmentReview",{methods:["GET","POST"],authLevel:"anonymous",route:"assignment-review",handler:withObservability("assignment-review",handler)});
module.exports={handler,historicalSubmissionProvesOwnership};
