
const {app}=require("@azure/functions");
const {lockAnswers,finishRevisionAttempt,closeRequest}=require("../lib/tutoring-revision");   // Tadris+ TU2 — the teacher ends a revision attempt
const {withObservability}=require("../lib/observability");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");   // Tadris+ P3-B
const {getContainer,downloadJsonOrNull,mutateJsonWithRetry,StorageConflictError,mapConcurrent,getReadConcurrency}=require("../lib/platform-storage");
// Phase 21G.0 — teacher tenancy: results of an assignment belong to the teacher of its class.
const {tenantOf,classAccessible}=require("../lib/teacher-tenancy");
const {recordAuditEvent}=require("../lib/audit-log");
const {timerState,normalizeEndReason,extendRejection,activeAttemptOf,toMs,attemptPolicyOf,attemptModelVersion,attemptEpochOf}=require("../lib/assignment-availability");
const {gradeExam,attemptGenerationContext}=require("../lib/assignment-grading");
const {recordEventSafely}=require("../lib/notification-events");
const {normalizeAssignmentStatus}=require("../lib/assignment-lifecycle");
const {deriveGradingStatus}=require("../lib/grading-status");
// Phase 21E.3 — a verified render-failure hold (an unanswered question the student's device could not display) on the teacher-ended path, and
// the per-attempt count of such holds for the gradebook row (information only; the review screen carries the question-level reason).
const {normalizeRenderFailures,applyRenderFailureHolds,technicalHoldsField}=require("../lib/render-failures");
const {attemptToolUsage}=require("../lib/student-tool-usage");   // Phase T8
const {stampLateAttempt,lateInfo,lateMarks,latePolicyOf}=require("../lib/late-policy");   // D5 (item 10)
const {rebuildAttemptGrades}=require("../lib/attempt-grade-rebuild");
const {syncAssessmentMedal}=require("../lib/achievement-feed");
// Tadris+ P11-A — the gradebook population is the class's members INCLUDING the students the owner added to it (a shared class).
// Tadris+ P11-B — «remindStudents» reaches them too (the notification center now serves shared classes).
const {isStudentInClass}=require("../lib/class-membership");
// Phase H1-1 (PF-06) — the class's member list still comes from EVERY user document, listed on every request; an unchanged document is
// read from the shared ETag-verified cache instead of downloaded again (docs/enterprise-h1-1-teacher-reads-cache.md).
const {listJsonCached}=require("../lib/classes-students-read-cache");
// Phase H1-4 (PF-06) — with MEMBER_INDEX_READS "shadow" or "on" the class's documents may come from the member index (docs/enterprise-h1-4-index-reads.md);
// off (the default) runs the full read above, unchanged. The predicates below are applied to whatever documents are read, as before.
const memberIndexReads=require("../lib/member-index-reads");
// Phase 17C — a teacher-ended attempt records the official coding grading intent in the same CAS and dispatches after it.
const {planCodingGrading,dispatchPlannedGrading,autoGradingPending,codingGradingStatus,teacherCodingSummary}=require("../lib/coding/official-grading");
// Phase 17D-A — a server-derived AGGREGATE coding grading status per attempt ({pending,retryable,stale} counts, only while something
// is open) and an assignment-level codingSummary for the bulk retry action. Never a technical code, job id or recovery internals.
// Phase 17E-D — plus ONE compact teacher evidence summary per attempt ({status,openTargets,delayedTargets,supersededTargets});
// per-case evidence is NEVER part of the gradebook (it is loaded lazily, one student / attempt, by assignment-review).
function codingFields(x,nowMs){const c=codingGradingStatus(x,nowMs),e=teacherCodingSummary(x);return {...(c?{codingGrading:c}:{}),...(e?{codingEvidenceSummary:e}:{})}}
const AP="platform/assignments/",SP="platform/submissions/",UP="platform/users/";
const CONFLICT_MESSAGE="حدث تعارض مؤقت أثناء حفظ البيانات. حاول مرة أخرى.";
// Additive audit view of a completed attempt for the teacher gradebook (B2A #20 / B2B #16). startedAt/
// endsAt/extendedEndsAt/endedAt are "" for legacy attempts; endReason is normalized (never mutates data).
function attemptAudit(x){return {startedAt:String(x.startedAt||""),endsAt:String(x.endsAt||""),extendedEndsAt:String(x.extendedEndsAt||""),endedAt:String(x.endedAt||""),endReason:normalizeEndReason(x),timedOut:!!x.timedOut,...(x.pauseCount!==undefined?{pauseCount:Math.max(0,Number(x.pauseCount)||0)}:{})}}
// One authoritative per-student lifecycle snapshot (B2B #18) derived from the shared timerState. Given to
// the teacher GET row AND returned by every mutating action so the UI never has to guess.
function lifecycle(a,s){
 const ts=timerState(a,s);
 return {attemptStatus:ts.attemptStatus,activeAttempt:ts.activeAttempt,effectiveAttemptEndsAt:ts.effectiveAttemptEndsAt,
  attemptDurationEndsAt:ts.attemptDurationEndsAt,attemptExpired:ts.attemptExpired,canStartAttempt:ts.canStartAttempt,
  canWrite:ts.canWrite,timed:ts.timed,durationMinutes:ts.durationMinutes,attemptsUsed:ts.attemptsUsed,
  allowedAttempts:ts.allowedAttempts,dueAtOverride:s&&s.dueAtOverride?String(s.dueAtOverride):null};
}
// The graded-result half of a gradebook row (completed attempts + latest result + its grading status). Shared by the GET
// row and by endActiveAttempt, so the row a teacher action returns is byte-for-byte the row a reload would show.
function resultFields(s,nowMs=Date.now()){
 const attempts=Array.isArray(s?.attempts)?s.attempts:[],latest=attempts.length?attempts[attempts.length-1]:null,latestGrading=deriveGradingStatus(latest);
 return {gradingStatus:latestGrading,attempts:attempts.map(x=>({attemptNumber:x.attemptNumber,score:x.score,totalMarks:x.totalMarks,percentage:x.percentage,submittedAt:x.submittedAt,finalized:x.finalized,manualReviewMarks:x.manualReviewMarks,gradingStatus:deriveGradingStatus(x),...attemptAudit(x),...lateFields(x),...(autoGradingPending(x)?{autoGradingPending:true}:{}),...codingFields(x,nowMs),...technicalHoldsField(x)})),latestResult:latest?{attemptNumber:latest.attemptNumber,score:latest.score,totalMarks:latest.totalMarks,percentage:latest.percentage,submittedAt:latest.submittedAt,finalized:latest.finalized,manualReviewMarks:latest.manualReviewMarks,gradingStatus:latestGrading,teacherFeedback:String(latest.teacherFeedback||""),...attemptAudit(latest),...lateFields(latest),...(autoGradingPending(latest)?{autoGradingPending:true}:{}),...codingFields(latest,nowMs),...technicalHoldsField(latest)}:null};
}
// D5 (item 10) — a late attempt's stamp and marks for the teacher ({} when on time).
function lateFields(x){const li=lateInfo(x);return li?{late:li,...lateMarks(x)}:{}}
// Phase 7B — the identity a teacher's endActiveAttempt was composed under. STRICT, fail closed (same rules as the student
// write guard): attemptNumber a real integer >= 1, startedAt a non-empty string, and for model 3 an attemptEpoch integer
// >= 1. Returns null when anything is missing or malformed — a generic "end this student's attempt" is never accepted.
function teacherEndIdentity(a,b){
 const en=b&&b.expectedAttemptNumber,es=b&&b.expectedStartedAt,ee=b&&b.expectedAttemptEpoch;
 if(typeof en!=="number"||!Number.isInteger(en)||en<1)return null;
 if(typeof es!=="string"||es==="")return null;
 if(attemptModelVersion(a)<3)return {attemptNumber:en,startedAt:es};
 if(typeof ee!=="number"||!Number.isInteger(ee)||ee<1)return null;
 return {attemptNumber:en,startedAt:es,attemptEpoch:ee};
}
const SAFE_ID=/^[A-Za-z0-9_-]{1,128}$/;
function httpError(status,message){const err=new Error(message);err.httpStatus=status;return err}
// PR-15 (review fix 1): no copy of the identity number or the name in a new submission (see student-submission.js defaultSubmission).
function defaultSub(id,studentId,a){return {schemaVersion:1,assignmentId:id,studentId,classId:a.classId,allowedAttempts:null,draftAnswers:{},attempts:[],activeAttempt:null,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()}}
// Validate teacher + assignment + that the student belongs to the assignment's class. Returns
// { a, student, name } or { error:{status,error} }.
async function loadTarget(dl,c,id,studentId){
 if(!id||!studentId)return {error:{status:400,error:"assignmentId and studentId are required."}};
 const a=await dl(c,AP+id+".json");if(!a)return {error:{status:404,error:"الواجب غير موجود."}};
 const student=await dl(c,UP+studentId+".json");if(!student)return {error:{status:404,error:"الطالب غير موجود."}};
 if(String(student.classId||"")!==String(a.classId||"")&&!isStudentInClass(student,a.classId))return {error:{status:403,error:"الطالب لا ينتمي إلى صف هذا الواجب."}};
 // Roadmap #7: an archived assignment's attempt controls (allowRetry/setDueAtOverride/reopenStudent/
 // extendActiveAttempt) are blocked — restore it first. Read paths (GET results/review) stay available.
 if(normalizeAssignmentStatus(a)==="archived")return {error:{status:409,error:"الواجب مؤرشف. استعد الواجب أولًا قبل تعديل محاولات الطلاب."}};
 return {a,student,name:SP+id+"/"+studentId+".json"};
}
// `deps` is an optional dependency-injection seam for unit tests (production passes nothing).
async function handler(request,deps={},obs=null){
 const gradeFn=deps.gradeExam||gradeExam,authFn=requireTeacherSession,getC=deps.getContainer||getContainer,dl=deps.downloadJsonOrNull||downloadJsonOrNull,ls=deps.listJson||listJsonCached,mut=deps.mutateJsonWithRetry||mutateJsonWithRetry,rec=deps.recordAuditEvent||recordAuditEvent;
 try{const auth=await authFn(request, deps);if(!auth.ok)return auth.response;const capabilityDenial=await requireCapability(auth, "assignment-results.js", request.method==="GET"?"GET":"*", deps, obs);if(capabilityDenial)return capabilityDenial;const c=getC();
  if(request.method==="GET"){
   const u=new URL(request.url),id=String(u.searchParams.get("assignmentId")||"");if(!id)return {status:400,jsonBody:{ok:false,error:"assignmentId is required."}};const a=await dl(c,AP+id+".json");if(!a||!(await classAccessible(n=>dl(c,n),a.classId,tenantOf(auth.user))))return {status:404,jsonBody:{ok:false,error:"الواجب غير موجود."}};
   // Phase 8A: an optional STUDENT scope (the dashboard's student drill). When `studentId` is present the population is
   // exactly that one student — who must exist, be a student and be a canonical member of the assignment's class — so
   // no other student's row, marks, attempts or aggregate can appear; stats are that student's own. A malformed,
   // unknown or foreign id is rejected (never a silent fallback to the whole class). Without it: unchanged.
   const scopedStudentId=u.searchParams.has("studentId")?String(u.searchParams.get("studentId")||"").trim():null;
   let scopedStudent=null;
   if(scopedStudentId!==null){
    if(!SAFE_ID.test(scopedStudentId))return {status:400,jsonBody:{ok:false,error:"studentId غير صالح."}};
    scopedStudent=await dl(c,UP+scopedStudentId+".json");
    if(!scopedStudent||scopedStudent.role!=="student"||String(scopedStudent.userId||"")!==scopedStudentId)return {status:404,jsonBody:{ok:false,error:"الطالب غير موجود."}};
    if(!isStudentInClass(scopedStudent,a.classId))return {status:403,jsonBody:{ok:false,error:"الطالب لا ينتمي إلى صف هذا الواجب."}};
   }
   // Roadmap #24: the gradebook population is CLASS MEMBERSHIP (canonical predicate) — a login-disabled
   // (active:false, non-archived) student keeps their row, results and pending-review visibility.
   const allUsers=scopedStudent?null:memberIndexReads.isOff(deps)?await ls(c,UP):await memberIndexReads.classUserDocs(c,{read:memberIndexReads.READS.GRADEBOOK,classIds:[String(a.classId||"")],populations:["membership","movedOut"],fullScan:()=>ls(c,UP),deps,obs});
   const users=scopedStudent?[scopedStudent]:allUsers.filter(x=>isStudentInClass(x,a.classId)),out=[];
   let submitted=0,pending=0,finalizedCount=0,notSubmitted=0,active=0,sum=0,highest=null,lowest=null;const codingSummary={pending:0,retryable:0,stale:0},codingEvidenceTotals={open:0,delayed:0,superseded:0},nowMs=Date.now();
   // Roadmap #27: fetch every member's submission with bounded concurrency (aligned with `users`), then aggregate in order.
   const submissionsByIndex=await mapConcurrent(users,getReadConcurrency(),student=>dl(c,SP+id+"/"+student.userId+".json"));
   for(let index=0;index<users.length;index++){
    const student=users[index];
    const s=submissionsByIndex[index],rf=resultFields(s,nowMs),latest=rf.latestResult;
    for(const x of rf.attempts){if(x.codingGrading){codingSummary.pending+=x.codingGrading.pending;codingSummary.retryable+=x.codingGrading.retryable;codingSummary.stale+=x.codingGrading.stale}if(x.codingEvidenceSummary){codingEvidenceTotals.open+=x.codingEvidenceSummary.openTargets;codingEvidenceTotals.delayed+=x.codingEvidenceSummary.delayedTargets;codingEvidenceTotals.superseded+=x.codingEvidenceSummary.supersededTargets}}
    const latestGrading=rf.gradingStatus;                                   // notSubmitted | pendingReview | final
    if(latest){submitted++;if(latestGrading==="pendingReview")pending++;else if(latestGrading==="final"){finalizedCount++;const v=Number(latest.percentage||0);sum+=v;highest=highest===null?v:Math.max(highest,v);lowest=lowest===null?v:Math.min(lowest,v)}}   // Phase R-1 (D-1): average / highest / lowest over FINAL results only — a result awaiting the teacher is never a mark
    else notSubmitted++;
    if(activeAttemptOf(s))active++;                                         // active attempt is INDEPENDENT of grading status
    out.push({studentId:student.userId,studentName:student.displayName,studentCode:student.code,...lifecycle(a,s),...rf})}
   out.sort((x,y)=>String(x.studentName).localeCompare(String(y.studentName),"ar"));
   // Tadris+ P5-B3b (owner decision §19.21, D16) — students the owner MOVED to another teacher keep their results here as an archive:
   // «منقول», read-only (every write still requires class membership, loadTarget), outside the class statistics above. Only a
   // student whose transfer history names THIS class and who has a submission to it is listed; nothing about the new class is shown.
   const movedStudents=[];
   if(!scopedStudent){
    // Tadris+ P11-A — the same archive for a student who LEFT this class as a shared class (sharedHistory: removed): `leftClass`.
    const leftAt=x=>{const h=(Array.isArray(x.sharedHistory)?x.sharedHistory:[]).filter(e=>e&&e.action==="removed"&&e.classId===String(a.classId)).pop();return h?String(h.at||""):null};
    const movedAt=x=>{const t=(Array.isArray(x.transferHistory)?x.transferHistory:[]).filter(e=>e&&e.fromClassId===String(a.classId)).pop();return t?String(t.at||""):null};
    const movedOut=allUsers.filter(x=>x&&x.role==="student"&&!isStudentInClass(x,a.classId)&&(movedAt(x)!==null||leftAt(x)!==null));
    const movedSubs=await mapConcurrent(movedOut,getReadConcurrency(),student=>dl(c,SP+id+"/"+student.userId+".json"));
    for(let i=0;i<movedOut.length;i++){const sub=movedSubs[i];if(!sub||!Array.isArray(sub.attempts)||!sub.attempts.length)continue;const left=leftAt(movedOut[i]),moved=movedAt(movedOut[i]),leftClass=left!==null&&(moved===null||left>moved);const rf=resultFields(sub,nowMs);movedStudents.push({studentId:movedOut[i].userId,studentName:movedOut[i].displayName,studentCode:movedOut[i].code,movedOut:true,...(leftClass?{leftClass:true}:{}),movedAt:leftClass?left:moved,gradingStatus:rf.gradingStatus,latestResult:rf.latestResult,attemptsUsed:rf.attempts.length})}
    movedStudents.sort((x,y)=>String(x.studentName).localeCompare(String(y.studentName),"ar"));
   }
   return {status:200,jsonBody:{ok:true,movedStudents,assignment:{assignmentId:a.assignmentId,title:a.title,dueAt:String(a.dueAt||""),durationMinutes:Number(a.durationMinutes||0),maxAttempts:Math.max(1,Number(a.maxAttempts||1)),totalMarks:Number(a.totalMarks||0),attemptPolicy:attemptPolicyOf(a),latePolicy:latePolicyOf(a)},stats:{students:users.length,submitted,pendingReview:pending,finalized:finalizedCount,notSubmitted,active,average:finalizedCount?Number((sum/finalizedCount).toFixed(1)):null,highest,lowest},codingSummary,codingEvidenceTotals,students:out,...(scopedStudent?{scope:{mode:"student",studentId:scopedStudentId}}:{})}};
  }
  let b={};try{b=await request.json()}catch{}const resultAction=String(b.action||"");
  {const tenant=tenantOf(auth.user);if(tenant){const target=await dl(c,AP+String(b.assignmentId||"")+".json");if(target&&!(await classAccessible(n=>dl(c,n),target.classId,tenant)))return {status:404,jsonBody:{ok:false,error:"الواجب غير موجود."}}}}

  // ── Phase 21G.7 — remindStudents: a personal «تذكير» notification to every chosen class member (all of them when no studentIds
  // are given) who has NOT submitted yet and can still submit (the assignment is published and open for them, by the same
  // timerState as their own page). One reminder per student per assignment per day: the dedupe key carries the date, so a
  // repeated click the same day records nothing new. Notifications are secondary — a failure is reported, never thrown. ──
  if(resultAction==="remindStudents"){
   const id=String(b.assignmentId||"");if(!id)return {status:400,jsonBody:{ok:false,error:"assignmentId is required."}};
   const a=await dl(c,AP+id+".json");if(!a)return {status:404,jsonBody:{ok:false,error:"الواجب غير موجود."}};
   if(normalizeAssignmentStatus(a)!=="published")return {status:409,jsonBody:{ok:false,error:"لا يمكن تذكير الطلاب إلا بواجب منشور."}};
   if(b.studentIds!==undefined&&(!Array.isArray(b.studentIds)||b.studentIds.some(x=>!SAFE_ID.test(String(x)))))return {status:400,jsonBody:{ok:false,error:"studentIds غير صالحة."}};
   const wanted=Array.isArray(b.studentIds)?new Set(b.studentIds.map(String)):null;
   const users=(memberIndexReads.isOff(deps)?await ls(c,UP):await memberIndexReads.classUserDocs(c,{read:memberIndexReads.READS.REMIND,classIds:[String(a.classId||"")],populations:["membership"],fullScan:()=>ls(c,UP),deps,obs})).filter(x=>isStudentInClass(x,a.classId)&&(!wanted||wanted.has(String(x.userId))));
   const subs=await mapConcurrent(users,getReadConcurrency(),u=>dl(c,SP+id+"/"+u.userId+".json"));
   const nowMs=Date.now(),day=new Date(nowMs).toISOString().slice(0,10);
   let reminded=0,alreadyToday=0,notNeeded=0,failed=0;
   for(let i=0;i<users.length;i++){
    const u=users[i],s=subs[i],attempts=Array.isArray(s?.attempts)?s.attempts:[];
    const ts=timerState(a,s||defaultSub(id,u.userId,a),nowMs);
    if(attempts.length>0||ts.isClosed||ts.availability==="scheduled"){notNeeded++;continue}
    const r=await recordEventSafely(c,{scope:"student",studentId:u.userId,type:"assignment_reminder",dedupeKey:"reminder:"+id+":"+u.userId+":"+day,data:{assignmentId:id,assignmentTitle:a.title,dueAt:ts.effectiveDueAt||a.dueAt||""}},deps,obs);
    if(r&&r.recorded)reminded++;else if(r&&r.duplicate)alreadyToday++;else failed++;
   }
   await rec(c,{actor:auth.user?.sub,action:"assignment.remindStudents",targetType:"assignment",targetId:id,targetLabel:String(a.title||""),details:{assignmentId:id,reminded,alreadyToday,notNeeded,failed}});
   return {status:200,jsonBody:{ok:true,reminded,alreadyToday,notNeeded,failed}};
  }
  // ── D5 (item 10) — setLateWaiver: the teacher waives (or restores) the late deduction of ONE late attempt. The attempt keeps its
  // late stamp (it was late); only the deduction is switched, through the canonical rebuild, so every reader sees the new score.
  // Idempotent: the same value again writes nothing. An attempt that is not late is refused. ──
  if(resultAction==="setLateWaiver"){
   const t=await loadTarget(dl,c,String(b.assignmentId||""),String(b.studentId||""));if(t.error)return {status:t.error.status,jsonBody:{ok:false,error:t.error.error}};
   const n=b.attemptNumber;if(typeof n!=="number"||!Number.isInteger(n)||n<1)return {status:400,jsonBody:{ok:false,error:"attemptNumber غير صالح."}};
   if(typeof b.waived!=="boolean")return {status:400,jsonBody:{ok:false,error:"waived يجب أن تكون true أو false."}};
   const {a,student,name}=t;let row=null,changed=false,finalized=false;
   try{
    await mut(c,name,current=>{
     const attempts=Array.isArray(current?.attempts)?current.attempts:[],i=attempts.findIndex(x=>Number(x&&x.attemptNumber)===n);
     if(i<0)throw httpError(404,"المحاولة غير موجودة.");
     const at=attempts[i];
     if(!lateInfo(at))throw httpError(409,"هذه المحاولة لم تُسلَّم متأخرة.");
     changed=at.late.waived===true!==b.waived;
     if(!changed){row={...lifecycle(a,current),...resultFields(current)};return current}
     at.late={...at.late,waived:b.waived};rebuildAttemptGrades(at);finalized=!!at.finalized;
     current.updatedAt=new Date().toISOString();row={...lifecycle(a,current),...resultFields(current)};
     return current;
    });
   }catch(e){if(e instanceof StorageConflictError){obs?.logWarn("assignment.lifecycle.conflict",{action:resultAction,assignmentId:String(b.assignmentId||""),retryable:true});return {status:503,jsonBody:{ok:false,error:CONFLICT_MESSAGE}}}if(e?.httpStatus)return {status:e.httpStatus,jsonBody:{ok:false,error:e.message}};throw e}
   if(changed){
    if(finalized)await (deps.syncAssessmentMedal||syncAssessmentMedal)(c,{classId:a.classId,studentId:student.userId,studentDisplayName:student.displayName,assignmentId:a.assignmentId,assignmentTitle:a.title,shareAchievements:student.shareAchievements});
    await rec(c,{actor:auth.user?.sub,action:"assignment.setLateWaiver",targetType:"student",targetId:student.userId,targetLabel:String(student.displayName||student.code||""),details:{assignmentId:a.assignmentId,attemptNumber:n,waived:b.waived}});
   }
   obs?.logInfo("assignment.lifecycle.completed",{action:resultAction,assignmentId:a.assignmentId});
   return {status:200,jsonBody:{ok:true,changed,...row}};
  }
  // ── allowRetry — ensure the student has at least one unused NEXT attempt. Never deletes/resets a
  // completed attempt, never overwrites grades, never touches an active attempt (B2B #1/#2). ──
  if(resultAction==="allowRetry"){
   const t=await loadTarget(dl,c,String(b.assignmentId||""),String(b.studentId||""));if(t.error)return {status:t.error.status,jsonBody:{ok:false,error:t.error.error}};
   const {a,student,name}=t;let snap=null,finalAllowed=null,retryGranted=false;
   try{
    await mut(c,name,current=>{
     const doc=current||defaultSub(a.assignmentId,student.userId,a);
     const used=Array.isArray(doc.attempts)?doc.attempts.length:0,base=Math.max(1,Number(a.maxAttempts||1));
     const allowedBefore=timerState(a,doc).allowedAttempts;                  // effective allowance before this commit
     // An active attempt already occupies the next slot (it is not yet in attempts.length), so to grant a
     // genuinely FUTURE unused attempt we must reserve one BEYOND it (B2B blocker-1). No active => used+1.
     const hasActive=!!activeAttemptOf(doc);
     doc.allowedAttempts=Math.max(base,Number(doc.allowedAttempts||0),used+(hasActive?2:1));
     doc.updatedAt=new Date().toISOString();
     finalAllowed=doc.allowedAttempts;snap=lifecycle(a,doc);
     retryGranted=snap.allowedAttempts>allowedBefore;                        // a real new attempt for the student
     return doc;
    });
   }catch(e){if(e instanceof StorageConflictError){obs?.logWarn("assignment.lifecycle.conflict",{action:resultAction,assignmentId:String(b.assignmentId||""),retryable:true});return {status:503,jsonBody:{ok:false,error:CONFLICT_MESSAGE}}}obs?.logWarn("assignment.lifecycle.failed",{action:resultAction,assignmentId:String(b.assignmentId||"")});throw e}
   // Phase 6D — personal notification only when the student really gained an attempt (a repeated grant that changes
   // nothing notifies nothing); secondary — never fails the grant.
   if(retryGranted&&a.status==="published")await recordEventSafely(c,{scope:"student",studentId:student.userId,type:"assignment_retry_granted",dedupeKey:"retry:"+a.assignmentId+":"+finalAllowed,data:{assignmentId:a.assignmentId,assignmentTitle:a.title}},deps,obs);
   await rec(c,{actor:auth.user?.sub,action:"assignment.allowRetry",targetType:"student",targetId:student.userId,targetLabel:String(student.displayName||student.code||""),details:{assignmentId:a.assignmentId,allowedAttempts:finalAllowed}});
   obs?.logInfo("assignment.lifecycle.completed",{action:resultAction,assignmentId:a.assignmentId});
   return {status:200,jsonBody:{ok:true,allowedAttempts:finalAllowed,...snap}};
  }

  // ── setDueAtOverride — unchanged semantics (per-student due date). Returns a lifecycle snapshot too. ──
  if(resultAction==="setDueAtOverride"){
   const t=await loadTarget(dl,c,String(b.assignmentId||""),String(b.studentId||""));if(t.error)return {status:t.error.status,jsonBody:{ok:false,error:t.error.error}};
   const {a,student,name}=t;const raw=b.dueAtOverride;let nextOverride;
   if(raw===null||raw===undefined||raw===""){nextOverride=null}
   else{
    const ms=new Date(raw).getTime();if(!Number.isFinite(ms))return {status:400,jsonBody:{ok:false,error:"تاريخ غير صالح."}};
    // With a global dueAt: the per-student override must EXTEND it (be later). Without a global dueAt
    // (B2B: a reopen/timer flow on an undated assignment), a per-student override is still allowed — it
    // just has to be a valid FUTURE timestamp (effectiveDueAt = dueAtOverride || dueAt handles the rest).
    if(a.dueAt){
     if(ms<=new Date(a.dueAt).getTime())return {status:400,jsonBody:{ok:false,error:"يجب أن يكون الموعد الجديد بعد الموعد الأصلي للواجب."}};
    }else if(ms<=Date.now()){
     return {status:400,jsonBody:{ok:false,error:"يجب أن يكون الموعد الجديد في المستقبل."}};
    }
    nextOverride=new Date(ms).toISOString();
   }
   let snap=null,prevOverride=null;
   try{
    await mut(c,name,current=>{
     const doc=current||defaultSub(a.assignmentId,student.userId,a);
     prevOverride=doc.dueAtOverride?String(doc.dueAtOverride):null;
     doc.dueAtOverride=nextOverride;doc.updatedAt=new Date().toISOString();snap=lifecycle(a,doc);
     return doc;
    });
   }catch(e){if(e instanceof StorageConflictError){obs?.logWarn("assignment.lifecycle.conflict",{action:resultAction,assignmentId:String(b.assignmentId||""),retryable:true});return {status:503,jsonBody:{ok:false,error:CONFLICT_MESSAGE}}}obs?.logWarn("assignment.lifecycle.failed",{action:resultAction,assignmentId:String(b.assignmentId||"")});throw e}
   // Phase 6D — a GENUINE personal extension: a new override later than the student's previous effective deadline
   // (the previous override, else the class deadline). Clearing / re-saving the same / an earlier value notifies nothing.
   const prevEffectiveMs=Date.parse(prevOverride||String(a.dueAt||""));
   if(nextOverride&&a.status==="published"&&(!Number.isFinite(prevEffectiveMs)||Date.parse(nextOverride)>prevEffectiveMs)){
    await recordEventSafely(c,{scope:"student",studentId:student.userId,type:"assignment_deadline_extended",dedupeKey:"override:"+a.assignmentId+":"+nextOverride,data:{assignmentId:a.assignmentId,assignmentTitle:a.title,dueAt:nextOverride}},deps,obs);
   }
   await rec(c,{actor:auth.user?.sub,action:"assignment.setDueAtOverride",targetType:"student",targetId:student.userId,targetLabel:String(student.displayName||student.code||""),details:{assignmentId:a.assignmentId,dueAtOverride:nextOverride}});
   obs?.logInfo("assignment.lifecycle.completed",{action:resultAction,assignmentId:a.assignmentId});
   return {status:200,jsonBody:{ok:true,dueAtOverride:nextOverride,...snap}};
  }

  // ── reopenStudent — restore eligibility for one student to begin another attempt, even after the due
  // date. Never starts the attempt, never touches completed attempts/grades, never changes global dueAt
  // (B2B #3–7). Rejects while an active attempt exists. reopenUntil is REQUIRED when currently closed. ──
  if(resultAction==="reopenStudent"){
   const t=await loadTarget(dl,c,String(b.assignmentId||""),String(b.studentId||""));if(t.error)return {status:t.error.status,jsonBody:{ok:false,error:t.error.error}};
   const {a,student,name}=t;const existing=await dl(c,name);
   const stNow=timerState(a,existing,Date.now());
   if(stNow.activeAttempt)return {status:409,jsonBody:{ok:false,error:"لا يمكن إعادة الفتح أثناء وجود محاولة نشطة للطالب."}};
   const raw=b.reopenUntil;const hasReopen=!(raw===null||raw===undefined||raw==="");
   let nextOverride=existing&&existing.dueAtOverride?String(existing.dueAtOverride):null;
   if(hasReopen){
    const ms=new Date(raw).getTime();if(!Number.isFinite(ms))return {status:400,jsonBody:{ok:false,error:"تاريخ إعادة الفتح غير صالح."}};
    if(ms<=Date.now())return {status:400,jsonBody:{ok:false,error:"يجب أن يكون موعد إعادة الفتح في المستقبل."}};
    if(a.dueAt&&ms<=new Date(a.dueAt).getTime())return {status:400,jsonBody:{ok:false,error:"يجب أن يكون موعد إعادة الفتح بعد الموعد الأصلي للواجب."}};
    nextOverride=new Date(ms).toISOString();
   }else if(stNow.availability==="closed"){
    return {status:400,jsonBody:{ok:false,error:"الواجب مغلق: يجب تحديد موعد إعادة الفتح (reopenUntil)."}};
   }
   let snap=null,finalAllowed=null,reopenChanged=false;
   try{
    await mut(c,name,current=>{
     const doc=current||defaultSub(a.assignmentId,student.userId,a);
     if(activeAttemptOf(doc)){const err=new Error("لا يمكن إعادة الفتح أثناء وجود محاولة نشطة للطالب.");err.httpStatus=409;throw err} // race backstop
     const before=timerState(a,doc,Date.now());                               // student-facing state before this commit
     const used=Array.isArray(doc.attempts)?doc.attempts.length:0,base=Math.max(1,Number(a.maxAttempts||1));
     doc.allowedAttempts=Math.max(base,Number(doc.allowedAttempts||0),used+1);
     if(hasReopen)doc.dueAtOverride=nextOverride;
     doc.updatedAt=new Date().toISOString();
     finalAllowed=doc.allowedAttempts;snap=lifecycle(a,doc);
     // Real reopen = the student can now start an attempt they could not start before, or gained an allowance / a later
     // personal deadline. A repeated reopen that changes nothing notifies nothing.
     const after=timerState(a,doc,Date.now());
     reopenChanged=(after.canStartAttempt&&!before.canStartAttempt)||after.allowedAttempts>before.allowedAttempts||(hasReopen&&String(before.effectiveDueAt||"")!==String(after.effectiveDueAt||""));
     return doc;
    });
   }catch(e){if(e instanceof StorageConflictError){obs?.logWarn("assignment.lifecycle.conflict",{action:resultAction,assignmentId:String(b.assignmentId||""),retryable:true});return {status:503,jsonBody:{ok:false,error:CONFLICT_MESSAGE}}}if(e?.httpStatus){obs?.logWarn(e.httpStatus===409?"assignment.lifecycle.conflict":"assignment.lifecycle.failed",{action:resultAction,assignmentId:String(b.assignmentId||""),status:e.httpStatus});return {status:e.httpStatus,jsonBody:{ok:false,error:e.message}}}obs?.logWarn("assignment.lifecycle.failed",{action:resultAction,assignmentId:String(b.assignmentId||"")});throw e}
   if(reopenChanged&&a.status==="published")await recordEventSafely(c,{scope:"student",studentId:student.userId,type:"assignment_reopened",dedupeKey:"reopen:"+a.assignmentId+":"+finalAllowed+":"+String(nextOverride||""),data:{assignmentId:a.assignmentId,assignmentTitle:a.title,dueAt:nextOverride||String(a.dueAt||"")}},deps,obs);
   await rec(c,{actor:auth.user?.sub,action:"assignment.reopenStudent",targetType:"student",targetId:student.userId,targetLabel:String(student.displayName||student.code||""),details:{assignmentId:a.assignmentId,allowedAttempts:finalAllowed,dueAtOverride:nextOverride}});
   obs?.logInfo("assignment.lifecycle.completed",{action:resultAction,assignmentId:a.assignmentId});
   return {status:200,jsonBody:{ok:true,allowedAttempts:finalAllowed,dueAtOverride:nextOverride,...snap}};
  }

  // ── extendActiveAttempt — extend the timer of an existing TIMED active attempt (B2B #8–17/#26). Adds
  // activeAttempt.extendedEndsAt (a strictly-later absolute deadline); NEVER changes startedAt/endsAt/
  // attemptNumber, never shortens, never starts a new attempt. Reviving an expired-but-not-finalized
  // attempt is intentional. dueAtOverride and the timer extension stay separate controls. ──
  if(resultAction==="extendActiveAttempt"){
   const t=await loadTarget(dl,c,String(b.assignmentId||""),String(b.studentId||""));if(t.error)return {status:t.error.status,jsonBody:{ok:false,error:t.error.error}};
   const {a,student,name}=t;const newEndsAt=b.newEndsAt;const existing=await dl(c,name);
   const rej=extendRejection(a,existing,newEndsAt,Date.now());
   if(rej)return {status:rej.status,jsonBody:{ok:false,error:rej.error}};
   let snap=null,auditDetails=null;
   try{
    await mut(c,name,current=>{
     const rj=extendRejection(a,current,newEndsAt,Date.now()); // atomic re-check against live state
     if(rj){const err=new Error(rj.error);err.httpStatus=rj.status;throw err}
     const doc=current,active=doc.activeAttempt; // extendRejection guarantees a live active attempt
     const oldOriginal=String(active.endsAt||""),oldExtended=String(active.extendedEndsAt||"");
     active.extendedEndsAt=new Date(toMs(newEndsAt)).toISOString(); // canonical ISO; startedAt/endsAt/number untouched
     doc.updatedAt=new Date().toISOString();
     const ts=timerState(a,doc,Date.now());snap=lifecycle(a,doc);
     auditDetails={assignmentId:a.assignmentId,oldOriginalEndsAt:oldOriginal,oldExtendedEndsAt:oldExtended,newExtendedEndsAt:active.extendedEndsAt,effectiveAttemptEndsAt:ts.effectiveAttemptEndsAt};
     return doc;
    });
   }catch(e){if(e instanceof StorageConflictError){obs?.logWarn("assignment.lifecycle.conflict",{action:resultAction,assignmentId:String(b.assignmentId||""),retryable:true});return {status:503,jsonBody:{ok:false,error:CONFLICT_MESSAGE}}}if(e?.httpStatus){obs?.logWarn(e.httpStatus===409?"assignment.lifecycle.conflict":"assignment.lifecycle.failed",{action:resultAction,assignmentId:String(b.assignmentId||""),status:e.httpStatus});return {status:e.httpStatus,jsonBody:{ok:false,error:e.message}}}obs?.logWarn("assignment.lifecycle.failed",{action:resultAction,assignmentId:String(b.assignmentId||"")});throw e}
   // Phase 6D — extendRejection guarantees a strictly later deadline, so every committed extension is a real change.
   if(a.status==="published")await recordEventSafely(c,{scope:"student",studentId:student.userId,type:"attempt_time_extended",dedupeKey:"attemptExt:"+a.assignmentId+":"+auditDetails.newExtendedEndsAt,data:{assignmentId:a.assignmentId,assignmentTitle:a.title,attemptNumber:Number(snap&&snap.activeAttempt&&snap.activeAttempt.attemptNumber)||0}},deps,obs);
   await rec(c,{actor:auth.user?.sub,action:"assignment.extendActiveAttempt",targetType:"student",targetId:student.userId,targetLabel:String(student.displayName||student.code||""),details:auditDetails});
   obs?.logInfo("assignment.lifecycle.completed",{action:resultAction,assignmentId:a.assignmentId});
   return {status:200,jsonBody:{ok:true,...snap}};
  }

  // ── endActiveAttempt (Phase 7B) — the teacher ends ONE student's CURRENT attempt from the gradebook. The request must
  // carry the identity of the attempt the teacher saw (attemptNumber + startedAt, + attemptEpoch on model 3); inside the
  // single CAS the LIVE activeAttempt is re-read and must match exactly, so a stale request can never end a newer attempt
  // (409). Grades ONLY the server's draftAnswers (client answers are never read), appends exactly ONE completed attempt,
  // clears the active attempt + draft, and never deletes/resets attempts, attemptsUsed or allowedAttempts. A PAUSED
  // attempt may be ended too: its clock is NOT resumed and pausedRemainingMs is never recomputed — the attempt simply
  // closes. If the attempt had already expired by the server clock it is closed with the server semantics ("timedOut",
  // endedAt = the effective deadline), exactly as the student's finalizeTimedOutAttempt would. Races with submit /
  // pause / resume / timeout / a duplicate click are decided by the CAS: exactly one writer closes the attempt; the loser
  // gets 409 — except a duplicate of THIS teacher end, which is an idempotent 200 (alreadyEnded) and writes nothing. ──
  if(resultAction==="endActiveAttempt"){
   const t=await loadTarget(dl,c,String(b.assignmentId||""),String(b.studentId||""));if(t.error)return {status:t.error.status,jsonBody:{ok:false,error:t.error.error}};
   const {a,student,name}=t;const want=teacherEndIdentity(a,b);
   if(!want)return {status:400,jsonBody:{ok:false,error:"بيانات المحاولة المطلوب إنهاؤها ناقصة. حدّث القائمة ثم حاول مرة أخرى."}};
   const ALREADY={};let snap=null,auditDetails=null,codingPlan=null,endedAttemptNumber=0;
   try{
    await mut(c,name,async current=>{
     // The LIVE assignment, re-read on every CAS attempt, is the ONLY authority for every decision below (archived
     // status, timing/expiry → end reason, policy, model/epoch rules, the returned lifecycle). The outer `a` from
     // loadTarget is kept only for immutable identifiers: a concurrent updateTiming (assignment-blob CAS, independent of
     // this submission CAS) may have moved dueAt/duration since, and must not be judged against the stale copy.
     const fa=await dl(c,AP+a.assignmentId+".json");
     if(!fa)throw httpError(404,"الواجب غير موجود.");
     if(normalizeAssignmentStatus(fa)==="archived")throw httpError(409,"الواجب مؤرشف. استعد الواجب أولًا قبل تعديل محاولات الطلاب.");
     const live=teacherEndIdentity(fa,b);                                   // model/epoch rule of the LIVE assignment (fail closed)
     if(!live)throw httpError(400,"بيانات المحاولة المطلوب إنهاؤها ناقصة. حدّث القائمة ثم حاول مرة أخرى.");
     const doc=current,active=activeAttemptOf(doc);
     const same=!!active&&Number(active.attemptNumber)===want.attemptNumber&&String(active.startedAt||"")===want.startedAt;
     if(!same){
      // The asserted attempt is no longer live. A duplicate of this very teacher end finds it completed as teacherEnded →
      // idempotent (no write). Anything else (the student submitted, it timed out, a newer attempt started) → 409.
      const done=(Array.isArray(doc?.attempts)?doc.attempts:[]).find(x=>Number(x.attemptNumber)===want.attemptNumber&&String(x.startedAt||"")===want.startedAt);
      if(done&&normalizeEndReason(done)==="teacherEnded"){snap={...lifecycle(fa,doc),...resultFields(doc)};throw ALREADY}
      throw httpError(409,done?"انتهت هذه المحاولة بالفعل. حدّث القائمة.":"تغيّرت محاولة الطالب. حدّث القائمة ثم حاول مرة أخرى.");
     }
     if(live.attemptEpoch!==undefined&&attemptEpochOf(active)!==live.attemptEpoch)throw httpError(409,"تغيّرت حالة محاولة الطالب (حفظ مؤقت أو استئناف). حدّث القائمة ثم حاول مرة أخرى.");
     const nowMs=Date.now(),now=new Date(nowMs).toISOString(),ts=timerState(fa,doc,nowMs);
     const previousStatus=ts.activeAttempt?ts.activeAttempt.status:"started",timedOut=!!ts.attemptExpired;
     const serverAnswers=lockAnswers(doc,active,doc.draftAnswers&&typeof doc.draftAnswers==="object"?doc.draftAnswers:{});   // TU2: a revision attempt's locked answers
     const g=gradeFn(fa.examSnapshot,serverAnswers,attemptGenerationContext(a.assignmentId,student.userId,active)),endReason=timedOut?"timedOut":"teacherEnded",endedAt=timedOut?(ts.effectiveAttemptEndsAt||now):now;
     const holds=applyRenderFailureHolds(g,normalizeRenderFailures(doc.draftRenderFailures,fa.examSnapshot||null),serverAnswers,fa.examSnapshot,now);   // 21E.3 — the record saved with the draft
     const attempt={attemptNumber:active.attemptNumber,submittedAt:now,score:g.score,totalMarks:g.totalMarks,percentage:g.percentage,manualReviewMarks:g.manualReviewMarks,finalized:g.finalized,questionGrades:g.questions,sections:g.sections,answers:serverAnswers,manualOverrides:{},teacherFeedback:"",timedOut,startedAt:active.startedAt,endsAt:active.endsAt||"",extendedEndsAt:active.extendedEndsAt?String(active.extendedEndsAt):"",endedAt,endReason,...(attemptModelVersion(fa)>=3?{pauseCount:Math.max(0,Number(active.pauseCount)||0)}:{}),...(holds?{renderFailures:holds}:{}),...(()=>{const u=attemptToolUsage(doc,undefined,fa.examSnapshot||null,now);return u?{toolUsage:u}:{}})()};   // T8 — the draft's tool record, as saved
     finishRevisionAttempt(doc,active,attempt);                                      // TU2: carry the teacher's decisions on the locked questions
     stampLateAttempt(attempt,fa,ts.dueMs,Date.parse(endedAt));                  // D5 (item 10) — a late attempt keeps its deduction
     codingPlan=planCodingGrading(fa.examSnapshot,attempt,{assignmentId:a.assignmentId,studentId:student.userId,now});endedAttemptNumber=attempt.attemptNumber;   // Phase 17C — atomic with the attempt
     doc.attempts=Array.isArray(doc.attempts)?doc.attempts:[];doc.attempts.push(attempt);closeRequest(doc,attempt,now);
     doc.draftAnswers={};doc.draftSavedAt="";doc.activeAttempt=null;doc.updatedAt=now;delete doc.draftRenderFailures;delete doc.draftToolUsage;{const r=Number(doc.draftRevision);doc.draftRevision=(Number.isInteger(r)&&r>=0?r:0)+1}   // QA2-11: a device still holding the cleared draft's revision is stale
     snap={...lifecycle(fa,doc),...resultFields(doc)};
     // Audit: identity + timing + policy only — NEVER answers, grades of questions, tokens or exam content.
     auditDetails={assignmentId:a.assignmentId,attemptNumber:attempt.attemptNumber,startedAt:String(attempt.startedAt),endedAt,endReason,attemptPolicy:attemptPolicyOf(fa),pauseCount:Math.max(0,Number(active.pauseCount)||0),previousStatus,timed:!!ts.timed};
     return doc;
    });
   }catch(e){
    if(e===ALREADY){obs?.logInfo("assignment.lifecycle.completed",{action:resultAction,assignmentId:a.assignmentId,alreadyEnded:true});return {status:200,jsonBody:{ok:true,alreadyEnded:true,...snap}}}
    if(e instanceof StorageConflictError){obs?.logWarn("assignment.lifecycle.conflict",{action:resultAction,assignmentId:String(b.assignmentId||""),retryable:true});return {status:503,jsonBody:{ok:false,error:CONFLICT_MESSAGE}}}if(e?.httpStatus){obs?.logWarn(e.httpStatus===409?"assignment.lifecycle.conflict":"assignment.lifecycle.failed",{action:resultAction,assignmentId:String(b.assignmentId||""),status:e.httpStatus});return {status:e.httpStatus,jsonBody:{ok:false,error:e.message}}}obs?.logWarn("assignment.lifecycle.failed",{action:resultAction,assignmentId:String(b.assignmentId||"")});throw e}
   await dispatchPlannedGrading(c,{assignmentId:a.assignmentId,studentId:student.userId,attemptNumber:endedAttemptNumber},codingPlan,deps,obs);   // AFTER the commit
   await rec(c,{actor:auth.user?.sub,action:"assignment.endActiveAttempt",targetType:"student",targetId:student.userId,targetLabel:String(student.displayName||student.code||""),details:auditDetails});
   obs?.logInfo("assignment.lifecycle.completed",{action:resultAction,assignmentId:a.assignmentId,endReason:auditDetails.endReason});
   return {status:200,jsonBody:{ok:true,alreadyEnded:false,...snap}};
  }

  return {status:400,jsonBody:{ok:false,error:"Unsupported result action."}};
 }catch(e){obs?.logError("assignment.results.error",e);return {status:500,jsonBody:{ok:false,error:"تعذر تنفيذ عملية النتائج حاليًا."}}}
}
app.http("assignmentResults",{methods:["GET","POST"],authLevel:"anonymous",route:"assignment-results",handler:withObservability("assignment-results",handler)});
module.exports={handler};
