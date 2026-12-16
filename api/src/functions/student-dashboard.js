
const {app}=require("@azure/functions");
// Tadris+ TU1 — a tutoring class is flagged (`tutoring:true`) so the portal asks for «حصصي» only when there is one; a regular class
// entry is unchanged.
const {isTutoringClass}=require("../lib/class-type");
const tutoringFlag=doc=>isTutoringClass(doc)?{tutoring:true}:{};
// Tadris+ TU3 — a task the teacher returned for revision carries `revision:{round}` (from the same submission read; no new read), so its card can say so.
const {openRequest}=require("../lib/tutoring-revision");
const revisionFlag=sub=>{const r=openRequest(sub);return r?{revision:{round:r.round}}:{}};
const {withObservability}=require("../lib/observability");
const {requireActiveStudentSession}=require("../lib/student-auth");
const {downloadJsonOrNull,listJson,mapConcurrent,getReadConcurrency}=require("../lib/platform-storage");
const {normalizeClassStatus}=require("../lib/class-lifecycle");
const {attemptState,deriveAttemptStatus,attemptModelVersion,activeAttemptOf}=require("../lib/assignment-availability");
const {assignmentTypeOf}=require("../lib/assignment-type");   // P4 — the optional type label on the card
const {latePolicyOf}=require("../lib/late-policy");   // D5 (item 10) — the late window is shown on the card
const {resultsReleased,releaseInfo,withholdResult}=require("../lib/results-release");
const {deriveGradingStatus}=require("../lib/grading-status");
const {technicalGradingPending}=require("../lib/technical-grading-hold");
// Phase 17C — the student sees ONLY that automatic coding grading is still completing (a boolean; never tests / evidence).
const {legacyAutoGradingWithhold,studentCodingGradingStatus}=require("../lib/coding/official-grading");
// Unified Strength (نقاط القوة): finalized school exams (each result's rounded FINAL percentage, 0..100 — 100% → 100,
// 70% → 70, 20% → 20, 0% → 0; only gradingStatus === "final" contributes) + Learning-Practice best (≤ 40 each, all 36
// items) + Study Practice (≤ 20 per module) + projects (round(overallProgress × 4), ≤ 400 each) → the raw total and
// the visible 25-stage path (80 points per stage, 2000 max) — every stage field is decided HERE by student-strength.js;
// the browser never derives a stage. Project progress comes from the SAME loader as /api/student-project-tracker.
const {buildStrengthSummary}=require("../lib/student-strength");
const {studyDocName,studyModulesForStrength,latestStudyActivity}=require("../lib/learning-study");
const {progressDocName,latestReadingPosition}=require("../lib/learning-progress");
const {listLearningCourses}=require("../lib/learning-materials-registry");
const {loadStudentProjectsAcross}=require("../lib/project-tracker/student-projects");
const {aggregateRecognition,medalTierFromPercentage,emptyRecognition}=require("../lib/achievement-feed");
const {gameResultsDocName,eligibleGamePercentages}=require("../lib/game-results-store");
const {recordGlobalRankMilestone}=require("../lib/achievement-milestones");
const {logReadCost}=require("../lib/read-cost-log");
const {loadPublishedAssignmentsForClasses}=require("../lib/class-assignment-index");
const {sharedClassIds}=require("../lib/class-membership");   // Tadris+ P11-A
const SP="platform/submissions/",LP="platform/learning-practice/";
// Roadmap #12 — a single server-derived presentation state for a dashboard assignment card. It COMBINES
// availability + attempt lifecycle + grading status into one value the UI renders directly, but never
// replaces the independent gradingStatus (a final previous result stays final even while a new attempt is
// inProgress). Precedence: active attempt wins (inProgress) → grading (awaitingReview/completed) →
// availability (scheduled / closedUnsubmitted) → available.
function deriveDashboardState(submission,availability,gradingStatus){
 if(activeAttemptOf(submission))return "inProgress";                 // a live/started/draft attempt always wins
 if(gradingStatus==="pendingReview")return "awaitingReview";
 if(gradingStatus==="final")return "completed";
 if(availability==="scheduled")return "scheduled";
 if(availability==="closed")return "closedUnsubmitted";             // closed with no completed result
 return "available";
}
// `deps` is an optional dependency-injection seam for unit tests (production passes nothing, so the real
// implementations are used). It does not change runtime behavior. Roadmap #30 adds `mapConcurrent` and
// `getReadConcurrency` seams so concurrency tests stay isolated (never by changing the global read concurrency).
async function handler(request,deps={},obs=null){
 const ras=deps.requireActiveStudentSession||requireActiveStudentSession,dl=deps.downloadJsonOrNull||downloadJsonOrNull,ls=deps.listJson||listJson,mc=deps.mapConcurrent||mapConcurrent,readConcurrency=deps.getReadConcurrency||getReadConcurrency;
 try{
  // Hardened, server-authoritative session (§7): loads + validates the current student (active/archived/
  // authVersion) and returns the loaded document + container so there is no duplicate user read.
  const sess=await ras(request,deps);if(!sess.ok)return sess.response;const c=sess.container,student=sess.student;
  const classroom=student.classId?await dl(c,"platform/classes/"+student.classId+".json"):null;
  // Tadris+ P11-A — the student's assignments are those of EVERY class of theirs that is open: the home class (as before) and the
  // classes the owner added the student to (a shared class counts only while its document exists and is not archived). An archived
  // class is closed on its own; the dashboard is refused, as before, only when no class of the student is open.
  const homeId=String(student.classId||""),homeArchived=!!classroom&&normalizeClassStatus(classroom)==="archived";
  const sharedOpen=[];
  for(const id of sharedClassIds(student)){const doc=await dl(c,"platform/classes/"+id+".json");if(doc&&normalizeClassStatus(doc)!=="archived")sharedOpen.push({classId:id,doc})}
  if(homeArchived&&!sharedOpen.length)return {status:403,jsonBody:{ok:false,error:"هذا الصف مؤرشف وانتهت السنة الدراسية."}};
  const openClassIds=[...(homeId&&!homeArchived?[homeId]:[]),...sharedOpen.map(x=>x.classId)];
  const classNameOf=new Map([[homeId,String(classroom&&classroom.name||"")],...sharedOpen.map(x=>[x.classId,String(x.doc.name||"")])]);
  const classes=[...(classroom&&!homeArchived?[{classId:homeId,name:String(classroom.name||""),grade:String(classroom.grade||""),schoolYear:String(classroom.schoolYear||""),shared:false,...tutoringFlag(classroom)}]:[]),...sharedOpen.map(x=>({classId:x.classId,name:String(x.doc.name||""),grade:String(x.doc.grade||""),schoolYear:String(x.doc.schoolYear||""),shared:true,...tutoringFlag(x.doc)}))];
  // Phase 12E-B — the class's PUBLISHED assignments through the per-class index (no global assignment listing in steady
  // state; a not-yet-bootstrapped class is served by ONE legacy scan that also bootstraps the index). Every document is
  // re-validated (published, this class) by the loader and again by `selected` below.
  const idx=openClassIds.length?await loadPublishedAssignmentsForClasses(c,openClassIds,{...deps,downloadJsonOrNull:dl,listJson:ls,mapConcurrent,getReadConcurrency:readConcurrency},obs):null;
  const raw=idx?openClassIds.flatMap(id=>idx.byClass.get(id)||[]):[],assignments=[],idxStats=idx?idx.stats:{authoritative:0,authorityChanges:0,indexReads:0,globalScans:0,bootstrapped:0,assignmentDocsLoaded:0};
  // Legacy stats (kept for backward compatibility) + Roadmap #12 additive authoritative stats.
  let completed=0,sum=0,sumCount=0;                                          // legacy: any completed latest result (sumCount: released ones)
  // Phase 21G.5 (D2) — an assignment whose results are not released yet contributes NO mark anywhere here: not to its own
  // latestResult / latestScore / latestPercentage, not to the averages, Strength or medals (the server withholds; never the UI).
  const releaseNow=Date.now();
  let submitted=0,inProgress=0,pendingReview=0,finalized=0,scheduled=0,available=0,closedUnsubmitted=0,finalSum=0,finalCount=0;
  // Exam Strength is DERIVED from the CURRENT authoritative final percentages (gradingStatus==="final"), summed and
  // rounded per result — never a flat per-exam award and never a stored counter. Collected in the SAME loop below
  // (no extra read); a correction to a stored final grade changes the value on the next dashboard read.
  const finalizedPercentages=[];
  // Roadmap #30: the selected assignments (published, this student's class) are fixed FIRST, then their
  // submissions are read with BOUNDED concurrency through the R27 primitive (order-preserving, index-aligned,
  // the first non-404 failure rejects — nothing partial). Still exactly ONE submission read per selected
  // assignment and zero for drafts/archived/other classes; the derivation below runs in the same order as before.
  const selected=raw.filter(x=>x.status==="published"&&openClassIds.includes(String(x.classId||"")));
  const submissions=await mc(selected,readConcurrency(),a=>dl(c,SP+a.assignmentId+"/"+student.userId+".json"));
  for(let i=0;i<selected.length;i++){const a=selected[i];
   // ONE submission read per assignment (unchanged) — every new field is derived from this same object.
   const s=submissions[i],attempts=Array.isArray(s?.attempts)?s.attempts:[],latest=attempts.length?attempts[attempts.length-1]:null,st=attemptState(a,s),allowed=st.allowedAttempts,effectiveDueAt=st.effectiveDueAt,avail=st.availability,canAttempt=st.canAttempt;
   const gradingStatus=deriveGradingStatus(latest);                          // notSubmitted | pendingReview | final
   const dashboardState=deriveDashboardState(s,avail,gradingStatus);
   const released=resultsReleased(a,releaseNow);
   if(latest){completed++;if(released&&!technicalGradingPending(latest)){sum+=Number(latest.percentage||0);sumCount++}}   // QA2-17: the legacy average never counts a technical hold as 0%
   if(latest)submitted++;
   if(dashboardState==="inProgress")inProgress++;
   else if(dashboardState==="awaitingReview")pendingReview++;
   else if(dashboardState==="completed")finalized++;
   else if(dashboardState==="scheduled")scheduled++;
   else if(dashboardState==="closedUnsubmitted")closedUnsubmitted++;
   else if(dashboardState==="available")available++;
   // averageFinalized: latest percentage ONLY for assignments whose latest grading status is final
   // (never includes a provisional/pending grade).
   if(gradingStatus==="final"&&latest&&released){finalSum+=Number(latest.percentage||0);finalCount++;finalizedPercentages.push(Number(latest.percentage))}
   // gradingStatus is the normalized authoritative field. `finalized` is echoed as the historical RAW value
   // and OMITTED entirely when the stored result never had it (legacy) — never fabricated to false, which
   // would contradict a legacy result whose gradingStatus normalizes to "final".
   const latestResult=latest?{attemptNumber:Number(latest.attemptNumber||0),score:Number(latest.score||0),totalMarks:Number(latest.totalMarks||0),percentage:Number(latest.percentage||0),submittedAt:String(latest.submittedAt||""),manualReviewMarks:Number(latest.manualReviewMarks||0),gradingStatus,teacherFeedback:String(latest.teacherFeedback||""),...(latest.finalized===undefined?{}:{finalized:latest.finalized}),...(legacyAutoGradingWithhold(latest)?{autoGradingPending:true}:{}),...(studentCodingGradingStatus(latest)?{autoGradingStatus:studentCodingGradingStatus(latest)}:{})}:null;
   const shownResult=latestResult?(released?{...latestResult,resultsVisible:true}:{...withholdResult(latestResult),...releaseInfo(a,releaseNow)}):null;
   assignments.push({assignmentId:String(a.assignmentId||""),title:String(a.title||""),...(assignmentTypeOf(a)?{assignmentType:assignmentTypeOf(a)}:{}),instructions:String(a.instructions||""),openAt:String(a.openAt||""),dueAt:String(a.dueAt||""),effectiveDueAt:String(effectiveDueAt||""),sourceExamTitle:String(a.sourceExamTitle||""),questionCount:Number(a.questionCount||0),totalMarks:Number(a.totalMarks||0),durationMinutes:Number(a.durationMinutes||0),attemptModelVersion:attemptModelVersion(a),attemptStatus:deriveAttemptStatus(s),hasActiveAttempt:!!activeAttemptOf(s),availability:avail,...(st.inLateWindow?{inLateWindow:true,lateUntil:st.lateUntil,lateDeductionPercent:latePolicyOf(a).deductionPercent}:{}),dashboardState,gradingStatus,attemptsUsed:attempts.length,allowedAttempts:allowed,canAttempt,latestScore:latest&&released?Number(latest.score||0):null,latestPercentage:latest&&released?Number(latest.percentage||0):null,latestResult:shownResult,createdAt:String(a.createdAt||""),classId:String(a.classId||""),className:classNameOf.get(String(a.classId||""))||"",...revisionFlag(s)})
  }
  assignments.sort((a,b)=>(a.dueAt?new Date(a.dueAt).getTime():Number.MAX_SAFE_INTEGER)-(b.dueAt?new Date(b.dueAt).getTime():Number.MAX_SAFE_INTEGER));
  // Strength: ONE practice-summary read + the class's projects (one config + one progress read per project, bounded
  // concurrency, no scans). Exam Strength is fed by `finalizedPercentages` (the rounded final % of each
  // gradingStatus==="final" result, summed) — DISTINCT from `stats.finalized`, which stays the COUNT of finalized
  // assignments: stats.finalized = how many are final, strength.examPoints = the sum of their final percentages.
  const now=new Date().toISOString();
  const practiceDoc=await dl(c,LP+student.userId+".json");
  // Study Practice: ONE completion-state read; points re-derived against the generated key index (never stored).
  const studyDoc=await dl(c,studyDocName(student.userId));
  const study=studyModulesForStrength(studyDoc,listLearningCourses().map(x=>x.courseId));
  // Tadris+ P11-C — the projects of every OPEN class of the student (a project is served by the first class that runs it: home first).
  const projects=await loadStudentProjectsAcross(c,[...(classroom&&!homeArchived?[{classId:String(student.classId||""),classroom}]:[]),...sharedOpen.map(x=>({classId:x.classId,classroom:x.doc}))],student.userId,now,{...deps,downloadJsonOrNull:dl,mapConcurrent:mc,getReadConcurrency:readConcurrency});
  // Phase 4E — educational-game Strength: ONE read of the per-student ASSIGNED-game results store; gamePoints is the sum
  // of each recorded game's best-percentage contribution (≤20 each). A missing/corrupt doc fails safe to [] → 0, so a
  // student with no assigned-game result keeps their exact previous Strength.
  const gameResultsDoc=await dl(c,gameResultsDocName(student.userId));
  const strength=buildStrengthSummary({finalizedPercentages,trainings:practiceDoc&&practiceDoc.trainings,study,games:eligibleGamePercentages(gameResultsDoc),projects:projects.map(p=>({projectCode:p.projectCode,overallProgress:p.summary.overallProgress}))});
  // Recognition (never Strength): the global stage-up milestone is observed HERE — the one place the total Strength is
  // built — against the persisted last-seen stage (create-only event ids, baseline on first sight); the summary counts
  // medals (the same finalized-only authority as the portal), reactions RECEIVED and non-medal achievements lifetime.
  const recMilestone=deps.recordGlobalRankMilestone||recordGlobalRankMilestone,recAgg=deps.aggregateRecognition||aggregateRecognition;
  await recMilestone(c,{student,classId:String(student.classId||""),strength,now},deps);
  const medals={total:0,gold:0,silver:0,bronze:0};
  for(const a of assignments){if(a.gradingStatus!=="final"||!a.latestResult||a.latestResult.resultsVisible===false)continue;const t=medalTierFromPercentage(Number(a.latestResult.percentage));if(t){medals.total++;medals[t]++}}
  let rec=emptyRecognition();
  try{rec=(await recAgg(c,[student.userId],deps)).get(student.userId)||rec}catch(e){obs?.logError("student.dashboard.recognition",e)}   // secondary: never fails the dashboard
  // Phase 4D: the SAME visible medal summary now = current exam-derived medals (above) + persisted GAME medals (only
  // medal.source === "game" from the recognition aggregate). Assessment medals stay derived from CURRENT finalized
  // results so a teacher grade correction still changes them; game medals persist independently. One combined counter —
  // no second visible game-medal counter, and no Strength/exam/finalized field is touched.
  const g=rec.gameMedals||{total:0,gold:0,silver:0,bronze:0};
  medals.total+=g.total;medals.gold+=g.gold;medals.silver+=g.silver;medals.bronze+=g.bronze;
  const recognition={medals,reactionsReceived:{total:rec.receivedReactionCount,byType:rec.receivedReactionByType},achievements:{total:rec.achievementCount,byType:rec.achievementByType}};
  // Phase 9A — Today Hub: the most recent study completion (course / module / page) from the SAME study document read
  // above. The portal only offers it as a "continue reading" point when the course and module are still among the class's
  // released materials. Phase L.8 — the server's READING position (L.3, one more read: the student's progress document) is a
  // continuation too: the NEWER of the two is the one the Hub offers on any device («تابع القراءة» at the last page read, not
  // the first unit). Same shape as before ({ courseId, moduleId, pageId, completedAt }).
  const reading=latestReadingPosition(await dl(c,progressDocName(student.userId)));
  const studied=latestStudyActivity(studyDoc);
  const newer=(a,b)=>!a?b:!b?a:(Date.parse(b.completedAt)>Date.parse(a.completedAt)?b:a);
  const todayStudy={lastActivity:newer(studied,reading)};
  // Phase 12E-A — count-only read-cost telemetry (numbers the loop above already knows; never an id/title/mark).
  logReadCost(obs,"student.dashboard.read_cost",{assignmentDocsScanned:idxStats.assignmentDocsLoaded,publishedClassAssignments:selected.length,submissionReads:submissions.length,assignmentIndexReads:idxStats.indexReads,assignmentIndexesBootstrapped:idxStats.bootstrapped,globalAssignmentScans:idxStats.globalScans,assignmentIndexAuthoritative:idxStats.authoritative,assignmentIndexAuthorityChanges:idxStats.authorityChanges});
  return {status:200,jsonBody:{ok:true,study:todayStudy,student:{userId:student.userId,code:student.code,displayName:student.displayName,classId:student.classId,avatarId:String(student.avatarId||""),shareAchievements:student.shareAchievements!==false,profilePhoto:student.profilePhoto&&typeof student.profilePhoto==="object"&&Number(student.profilePhoto.version)>0?{version:Number(student.profilePhoto.version),updatedAt:String(student.profilePhoto.updatedAt||"")}:null},classroom:classroom?{classId:classroom.classId,name:classroom.name,grade:classroom.grade,schoolYear:classroom.schoolYear}:null,classes,assignments,stats:{assigned:assignments.length,completed,average:sumCount?Number((sum/sumCount).toFixed(1)):null,submitted,inProgress,pendingReview,finalized,scheduled,available,closedUnsubmitted,averageFinalized:finalCount?Number((finalSum/finalCount).toFixed(1)):null},strength,recognition,phase:"2.0C"}};
 }catch(e){obs?.logError("student.dashboard.error",e);return {status:500,jsonBody:{ok:false,error:"تعذر تحميل لوحة الطالب حاليًا."}}}
}
app.http("studentDashboard",{methods:["GET"],authLevel:"anonymous",route:"student-dashboard",handler:withObservability("student-dashboard",handler)});
module.exports={handler};
