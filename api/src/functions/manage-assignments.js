
const {app}=require("@azure/functions");
const {withObservability}=require("../lib/observability");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");   // Tadris+ P3-B
const {getContainer,downloadJsonOrNull,uploadJson,uploadJsonConditional,isConcurrencyConflict,listJson,listBlobNames,deleteBlob,mutateJsonWithRetry,StorageConflictError}=require("../lib/platform-storage");
// A create request may carry the wizard's requestKey: the same submission names the same assignment per class (no duplicate on a retry).
const {assignmentIdFor,createRequestDigest,canonical}=require("../lib/assignment-create-key");
const {recordAuditEvent}=require("../lib/audit-log");
const {examOfficialStats}=require("../lib/exam-structure");
const {validateStudentTools}=require("../lib/shared-finalization/studentTools/studentToolsSpec");   // Phase T1
const {normalizeAssignmentStatus,applyAssignmentArchive,applyAssignmentRestore}=require("../lib/assignment-lifecycle");
const {normalizeClassStatus}=require("../lib/class-lifecycle");
const {activeAttemptOf,attemptPolicyOf,ATTEMPT_POLICIES}=require("../lib/assignment-availability");
const {withAssignmentLock,AssignmentLockBusyError}=require("../lib/assignment-lock");
const {recordEventSafely}=require("../lib/notification-events");
// The «واجب جديد» of a create as published goes through an outbox record (written before the assignment), so a stop after the
// assignment was saved is repaired by a retry with the same key or by the teacher's next list (docs/data-integrity-assignment-notifications.md).
const {recordAssignmentNotificationOwed,deliverAssignmentPublished,repairOwedAssignmentNotifications}=require("../lib/assignment-notification-outbox");
const {capabilityFor}=require("../lib/access/route-capabilities");
const {pushResultsReleased}=require("../lib/event-push");const {notifyWithTimeout}=require("../lib/push-notify");   // D4
// Phase 12E-B — the per-class PUBLISHED-assignment index (hot-path discovery). Invariant: a pointer is STRICTLY ensured
// BEFORE any transition to "published" commits (create-as-published, draft→published, restore-to-published) and removed
// only AFTER a published assignment stopped being published (best-effort; a stale pointer is filtered by readers). The
// setstatus / archive / restore / purge transitions all run under the per-assignment lifecycle lock, so a delayed
// removal can never erase the pointer of a concurrent re-publish of the same assignment.
const {ensurePublishedAssignmentIndexed,removePublishedAssignmentFromIndex}=require("../lib/class-assignment-index");
// Phase 21G.0 — teacher tenancy: an assignment belongs to the teacher of its class (shared pre-tenancy classes stay shared).
const {tenantOf,canAccessDocument,accessibleClassIds,classIdAllowed,classAccessible}=require("../lib/teacher-tenancy");
const {releaseMode,normalizeReleaseMode}=require("../lib/results-release");
const {latePolicyOf,parseLatePolicyInput}=require("../lib/late-policy");   // D5 (item 10)
// Bank image assets are persisted by durable identity only; the signed URL is minted when the student is served (student-assignment).
const {normalizeBankAssetsForStorage}=require("../lib/bank-asset-hydrate");
// Tadris+ P6-C (owner decision D8) — a library assignment is built from the SERVER's frozen library item (never from the browser).
const {libraryItemEntry,VALID_ID:LIBRARY_ID}=require("../lib/exam-library-store");
const {IMPORTED_ID,ImportedLibraryError,resolveLibraryItemEntry}=require("../lib/exam-library-imported");   // Tadris+ P6-E
const {teacherLibraryFilter,importedLibraryFilter,libraryAccessUnavailable}=require("../lib/access/library-access");   // Tadris+ P6-D, P6-E
const {authorize}=require("../lib/access/authorize");
// Phase 14A — GOVERNED exams: an assignment binds the exact immutable PUBLISHED revision the server owns (manifest →
// publishedRevisionId → revision, fail closed); the browser's exam body is never the source for a governed exam. Legacy
// (non-governed) exams keep the historical behaviour byte-for-byte: no governance blob is read into existence, the posted
// snapshot is stored as before.
const {resolveGovernedExamSource,GovernanceError}=require("../lib/exam-governance");
const PREFIX="platform/assignments/",CLASS_PREFIX="platform/classes/",SUB_PREFIX="platform/submissions/";
const CONFLICT_MESSAGE="حدث تعارض مؤقت أثناء حفظ البيانات. حاول مرة أخرى.";
const MAX_TITLE=200,MAX_INSTRUCTIONS=5000;
// Phase 21G.2 — bump SUMMARY_VERSION whenever summary() changes shape: every cached summary is then recomputed once.
const {solutionReplayCount}=require("../lib/solution-replays");   // SIM-2
const {examActivityContext}=require("../lib/shared-finalization/assessmentActivityPolicy");   // SIM-2
const SUMMARY_VERSION=5;   // 2: + resultsRelease / resultsReleasedAt (21G.5); 3: + latePolicy (D5); 4: + showSolutionReplays / solutionReplayCount (SIM-2); 5: + assignmentType (P4)
const {assignmentTypeOf,parseAssignmentTypeInput}=require("../lib/assignment-type");   // P4 — the optional assignment type (a label)
const {loadAssignmentSummaries}=require("../lib/assignment-summary-cache");
// Read-only impact of deleting/archiving an assignment (Roadmap #7). submissionDocuments is the count of
// stored submission blobs (authoritative for purge-blocking); the rest are derived from the parsed docs.
function computeImpact(a,submissionDocuments,subs){
 let completedAttempts=0,studentsWithCompletedAttempts=0,activeAttempts=0,draftDocuments=0;
 for(const s of (Array.isArray(subs)?subs:[])){
  const attempts=Array.isArray(s&&s.attempts)?s.attempts:[];
  completedAttempts+=attempts.length;if(attempts.length>0)studentsWithCompletedAttempts++;
  if(activeAttemptOf(s))activeAttempts++;
  const da=s&&s.draftAnswers&&typeof s.draftAnswers==="object"?s.draftAnswers:{};
  if((s&&s.draftSavedAt)||Object.keys(da).length>0)draftDocuments++;
 }
 const status=normalizeAssignmentStatus(a);
 return {assignmentId:a.assignmentId,status,submissionDocuments,studentsWithCompletedAttempts,completedAttempts,activeAttempts,draftDocuments,canPurge:status==="archived"&&submissionDocuments===0};
}
const iso=v=>{const s=String(v||"").trim();if(!s)return "";const d=new Date(s);if(Number.isNaN(d.getTime()))throw new Error("صيغة التاريخ غير صحيحة.");return d.toISOString()};
function cleanExam(v){const x=normalizeBankAssetsForStorage(JSON.parse(JSON.stringify(v||{})));if(Array.isArray(x.questions))x.questions=x.questions.map(q=>({...q,history:[],redoStack:[]}));x.revisionHistory=[];return x}
// Validate the optional per-attempt duration. null / undefined / "" / 0 => untimed (0). A positive
// INTEGER 1..1440 => timed. Anything else (negative, fractional, NaN, >1440) is a teacher error and is
// REJECTED (never silently clamped). Returns { ok, value } | { ok:false }.
function parseDurationMinutes(v){
 if(v===undefined||v===null||v==="")return {ok:true,value:0};
 const n=Number(v);
 if(!Number.isFinite(n)||!Number.isInteger(n))return {ok:false};
 if(n===0)return {ok:true,value:0};
 if(n<1||n>1440)return {ok:false};
 return {ok:true,value:n};
}
function summary(a){return {assignmentId:a.assignmentId,classId:a.classId,className:a.className,title:a.title,instructions:a.instructions,status:a.status,openAt:a.openAt||"",dueAt:a.dueAt||"",sourceExamId:a.sourceExamId||"",sourceExamTitle:a.sourceExamTitle||"",questionCount:Number(a.questionCount||0),totalMarks:Number(a.totalMarks||0),maxAttempts:Math.max(1,Number(a.maxAttempts||1)),durationMinutes:Number(a.durationMinutes||0),attemptModelVersion:Number(a.attemptModelVersion||0),attemptPolicy:attemptPolicyOf(a),resultsRelease:releaseMode(a),resultsReleasedAt:String(a.resultsReleasedAt||""),latePolicy:latePolicyOf(a),assignmentType:assignmentTypeOf(a),showSolutionReplays:a.showSolutionReplays===true,solutionReplayCount:solutionReplayCount(a.examSnapshot),...(a.source&&typeof a.source==="object"?{source:a.source}:{}),archivedAt:String(a.archivedAt||""),archivedBy:String(a.archivedBy||""),archivedFromStatus:String(a.archivedFromStatus||""),archiveReason:String(a.archiveReason||""),createdAt:a.createdAt||"",updatedAt:a.updatedAt||""}}
// `deps` is an optional dependency-injection seam for unit tests (production passes nothing, so the
// real implementations are used). It does not change runtime behavior.
async function handler(request,deps={},obs=null){
 const authFn=requireTeacherSession,getC=deps.getContainer||getContainer,dl=deps.downloadJsonOrNull||downloadJsonOrNull,up=deps.uploadJson||uploadJson,ls=deps.listJson||listJson,lbn=deps.listBlobNames||listBlobNames,db=deps.deleteBlob||deleteBlob,mut=deps.mutateJsonWithRetry||mutateJsonWithRetry,rec=deps.recordAuditEvent||recordAuditEvent,wl=deps.withAssignmentLock||withAssignmentLock;
 const ensureIdx=deps.ensurePublishedAssignmentIndexed||ensurePublishedAssignmentIndexed,removeIdx=deps.removePublishedAssignmentFromIndex||removePublishedAssignmentFromIndex;
 try{
  const auth=await authFn(request, deps);if(!auth.ok)return auth.response;const c=getC();
  const tenant=tenantOf(auth.user);
  // Phase 21G.2 — the LIGHT list: summaries from the ETag-verified cache; only new / changed documents are downloaded.
  if(request.method==="GET"){const capabilityDenial=await requireCapability(auth,"manage-assignments.js","GET",deps,obs);if(capabilityDenial)return capabilityDenial;const u=new URL(request.url),classId=String(u.searchParams.get("classId")||"");const loaded=await (deps.loadAssignmentSummaries||loadAssignmentSummaries)(c,{prefix:PREFIX,summarize:summary,summaryVersion:SUMMARY_VERSION},{...(deps.summaryCacheDeps||{}),onCacheError:()=>obs?.logWarn?.("assignment.summary_cache.failed",{retryable:true})});let list=loaded.summaries;if(classId)list=list.filter(x=>x.classId===classId);
   const allowed=tenant?accessibleClassIds(await ls(c,CLASS_PREFIX),tenant):null;if(tenant)list=list.filter(x=>classIdAllowed(allowed,x.classId));list.sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
   // A class notification still owed by one of this teacher's creates (the create stopped after saving the assignment) is delivered
   // now: only for the teacher who created it, in a class of their space, while they may still create assignments (fail closed:
   // «would deny» and «could not decide» repair nothing). Secondary: never changes or fails the list. The capability question is
   // asked without a logger: it is not the teacher's request being refused, so it writes no access.denied / would_deny line.
   let mayCreate=null;
   const mayRepair=async a=>{
    if(tenant&&String(a&&a.createdBy||"")!==tenant)return false;
    if(!(auth.user&&auth.user.am==="managed"))return true;
    if(mayCreate===null){try{const r=await authorize(auth.user,capabilityFor("manage-assignments.js","create"),{...deps,container:c},null);mayCreate=r.allowed===true&&r.decision!=="would-deny"&&r.decision!=="unavailable"}catch{mayCreate=false}}
    return mayCreate;
   };
   await (deps.repairOwedAssignmentNotifications||repairOwedAssignmentNotifications)(c,{classAllowed:id=>classIdAllowed(allowed,id),allow:mayRepair},deps,obs);
   return {status:200,jsonBody:{ok:true,assignments:list}}}
  let b={};try{b=await request.json()}catch{}
  const action=String(b.action||"create").toLowerCase();
  const capabilityDenial=await requireCapability(auth,"manage-assignments.js",action,deps,obs);if(capabilityDenial)return capabilityDenial;   // Tadris+ P3-B
  // Phase 21G.0 — an action on an existing assignment acts only on one of the teacher's own classes; another teacher's assignment
  // is reported exactly like a missing one. (The class of an assignment never changes; the class's owner may — P5-B3a — and then
  // its assignments follow the class to the new teacher.)
  if(action!=="create"&&tenant&&b.assignmentId){
   const target=await dl(c,PREFIX+String(b.assignmentId)+".json");
   if(target&&!(await classAccessible(n=>dl(c,n),target.classId,tenant)))return {status:404,jsonBody:{ok:false,error:"الواجب غير موجود."}};
  }
  if(action==="create"){
   const classId=String(b.classId||"").trim(),title=String(b.title||"").trim(),instructions=String(b.instructions||"").trim();let exam=cleanExam(b.examSnapshot),source=null,activityContext="";
   if(!classId||!title)return {status:400,jsonBody:{ok:false,error:"الصف وعنوان الواجب مطلوبان."}};
   // The request key (lib/assignment-create-key.js): absent → a random id, exactly as before; present but malformed → refused.
   const idFor=assignmentIdFor(b.requestKey,tenant,classId);
   if(!idFor.ok)return {status:400,jsonBody:{ok:false,code:"REQUEST_KEY_INVALID",error:"مفتاح الطلب غير صالح."}};
   // What this request names as its content, read BEFORE the server replaces it (a library item, a governed revision): a library item
   // by its id, any other exam by the snapshot the browser sent.
   const requestedContent=!idFor.keyed?null:(b.libraryRef!==undefined&&b.libraryRef!==null)?{libraryItemId:String(b.libraryRef&&b.libraryRef.itemId||"").trim()}:{examSnapshot:canonical(exam)};
   // Tadris+ P6-C — `libraryRef: { itemId }` (owner decision D8): the snapshot is the SERVER's frozen library item, answer keys
   // included, so a teacher never needs (or sees) the keys to assign it and grading is exactly what it was. Any examSnapshot the
   // browser sends alongside is ignored. Without it, a teacher who may only assign READY assignments (assignments.ready.assign,
   // no assignments.assignment.create — evaluated like every capability: only while enforcing) cannot send a snapshot of their own.
   if(b.libraryRef!==undefined&&b.libraryRef!==null){
    const itemId=String(b.libraryRef&&b.libraryRef.itemId||"").trim();
    // Tadris+ P6-E — a bundled item, else an exam the owner imported (its index decides it exists; unreadable → 503, fail closed).
    let entry;try{entry=LIBRARY_ID.test(itemId)?(libraryItemEntry(itemId)||(IMPORTED_ID.test(itemId)?await resolveLibraryItemEntry(c,itemId,deps):null)):null}catch(e){if(e instanceof ImportedLibraryError)return libraryAccessUnavailable();throw e}
    if(!entry||!entry.value||!entry.value.examSnapshot)return {status:404,jsonBody:{ok:false,code:"LIBRARY_ITEM_NOT_FOUND",error:"العنصر غير موجود في المكتبة."}};
    // Tadris+ P6-D — only an exam of the teacher's own bank (its audience): another exam is answered exactly like a missing one.
    let bank;try{bank=await teacherLibraryFilter(c,auth.user,{...deps,container:c})}catch{return libraryAccessUnavailable()}
    if(bank&&!bank(itemId))return {status:404,jsonBody:{ok:false,code:"LIBRARY_ITEM_NOT_FOUND",error:"العنصر غير موجود في المكتبة."}};
    // Tadris+ P6-E — an imported exam follows its audience for every session (also where the bundled library is not narrowed).
    if(!bank&&IMPORTED_ID.test(itemId)){let seen;try{seen=await importedLibraryFilter(c,auth.user,{...deps,container:c})}catch{return libraryAccessUnavailable()}if(!seen(itemId))return {status:404,jsonBody:{ok:false,code:"LIBRARY_ITEM_NOT_FOUND",error:"العنصر غير موجود في المكتبة."}}}
    exam=cleanExam(entry.value.examSnapshot);source={kind:"library",itemId,etag:String(entry.etag||"")};
    // Phase SIM-1 — a library item published as «تدريب» is delivered in the TRAINING activity context, one published as «امتحان»
    // in the EXAM context (src/assessmentActivityPolicy.ts). Stamped once, server-side, from the library's own record; the browser
    // cannot claim it. A bundled item without the field leaves it to the exam's own cover.
    if(entry.value.activityType==="training"||entry.value.activityType==="exam")activityContext=entry.value.activityType;
   }else if(auth.user&&auth.user.am==="managed"){   // like requireCapability: only a managed session is evaluated
    const own=await authorize(auth.user,"assignments.assignment.create",{...deps,container:c},obs);
    if(!own.allowed&&own.decision!=="unavailable")return {status:403,headers:{"Cache-Control":"no-store"},jsonBody:{ok:false,code:"READY_ASSIGNMENTS_ONLY",error:"حسابك يسمح بإسناد الواجبات الجاهزة من المكتبة فقط."}};
    if(!own.allowed)return own.response;
   }
   // Phase 14A — governed exam ⇒ the server's published revision is the ONLY snapshot source (P15/P16/P17).
   if(!source&&exam.examId){
    try{
     const gov=await (deps.resolveGovernedExamSource||resolveGovernedExamSource)(c,String(exam.examId),{downloadJsonOrNull:dl});
     if(gov.governed){
      // Tadris+ P6-B (risk S6): the published revision — content AND answer keys — is bound only by a teacher who may access that
      // exam: the tenancy rule of its saved exam (as enabling governance, QA2-7), else of its manifest's creator. Anyone else is
      // answered exactly like a missing exam (404, §7.9). No tenant (single workspace) → unchanged.
      if(tenant){const saved=await dl(c,"exams/"+String(exam.examId)+".json");if(!canAccessDocument(saved||{ownerId:gov.manifest&&gov.manifest.createdBy},tenant))return {status:404,jsonBody:{ok:false,code:"EXAM_NOT_FOUND",error:"الامتحان غير موجود."}}}
      exam=cleanExam(gov.revision.exam);source={kind:"governed-revision",examId:String(gov.revision.examId),revisionId:String(gov.revision.revisionId),revisionNumber:Number(gov.revision.revisionNumber),contentHash:String(gov.revision.contentHash)}}
    }catch(e){if(e instanceof GovernanceError)return {status:e.status===404?409:e.status,jsonBody:{ok:false,code:e.code,error:e.message}};throw e}
   }
   // AUTHORITATIVE structural stats — the CURRENT exam structure is the single source of truth for
   // questionCount and totalMarks. A stale/imported top-level exam.totalMarks can NEVER override it
   // (see examOfficialStats). The values match gradeExam() so the assignment total, the grader total
   // and the cover total agree.
   const stats=examOfficialStats(exam);
   if(!stats.questionCount)return {status:400,jsonBody:{ok:false,error:"افتح أو أنشئ امتحانًا قبل إنشاء الواجب."}};
   // Phase T1 — the snapshot freezes the student tools with the exam. A malformed spec is REJECTED (never coerced, never silently
   // dropped): the teacher announced tools that the student projection would withhold. Absent ⇒ no tools, exactly as before. The stored
   // value is the canonical one, so every later read projects the same tools.
   if(exam.studentTools!==undefined&&exam.studentTools!==null){const st=validateStudentTools(exam.studentTools);if(!st.ok)return {status:400,jsonBody:{ok:false,code:"STUDENT_TOOLS_INVALID",error:"إعدادات أدوات الطالب في الامتحان غير صالحة: "+st.issues[0].message}};exam.studentTools=st.value}
   // Normalize the CLEANED snapshot's own totalMarks to the authoritative structural value so
   // assignment.totalMarks and assignment.examSnapshot.totalMarks can never contradict each other.
   // `exam` is a deep clone (cleanExam), so the original source exam object is never mutated.
   exam.totalMarks=stats.totalMarks;
   // Optional server-authoritative per-attempt timer (B1). 0 => untimed (unchanged behavior).
   const dur=parseDurationMinutes(b.durationMinutes);
   if(!dur.ok)return {status:400,jsonBody:{ok:false,error:"مدة المحاولة يجب أن تكون رقمًا صحيحًا بين 1 و1440 دقيقة، أو بدون مؤقت."}};
   // Phase 7A — the teacher's explicit attempt policy (طريقة المحاولة). Omitted → "continuous" (today's behaviour);
   // anything else that is not one of the three values is a client error and is REJECTED (never silently coerced).
   const policyRaw=b.attemptPolicy===undefined||b.attemptPolicy===null||b.attemptPolicy===""?"continuous":b.attemptPolicy;
   if(!ATTEMPT_POLICIES.includes(policyRaw))return {status:400,jsonBody:{ok:false,error:"طريقة المحاولة غير صالحة."}};
   const attemptPolicy=policyRaw;
   // Phase 21G.5 (D2) — when students see the results. Omitted → "immediate" (today's behaviour); anything else that is not one
   // of the three modes is REJECTED (never silently coerced).
   const resultsRelease=normalizeReleaseMode(b.resultsRelease);
   if(resultsRelease===null)return {status:400,jsonBody:{ok:false,error:"طريقة إظهار النتائج غير صالحة."}};
   // D5 (item 10) — the optional late policy. Omitted / null → none (the assignment closes at its due date, as before); anything
   // malformed is REJECTED (never coerced). A late window needs a due date to start from.
   const late=parseLatePolicyInput(b.latePolicy);
   if(!late.ok)return {status:400,jsonBody:{ok:false,error:late.error}};
   if(late.value&&!String(b.dueAt||"").trim())return {status:400,jsonBody:{ok:false,error:"التسليم المتأخر يحتاج إلى موعد تسليم."}};
   // P4 — the optional type (a label only). Omitted → none; anything that is not one of the four values is REJECTED.
   const type=parseAssignmentTypeInput(b.assignmentType);
   if(!type.ok)return {status:400,jsonBody:{ok:false,error:type.error}};
   const classroom=await dl(c,CLASS_PREFIX+classId+".json");if(!classroom||!canAccessDocument(classroom,tenant)||normalizeClassStatus(classroom)==="archived")return {status:400,jsonBody:{ok:false,error:"الصف غير موجود أو مؤرشف."}};
   const openAt=iso(b.openAt),dueAt=iso(b.dueAt);if(openAt&&dueAt&&new Date(dueAt)<new Date(openAt))return {status:400,jsonBody:{ok:false,error:"موعد التسليم يجب أن يكون بعد موعد الفتح."}};
   const now=new Date().toISOString(),assignmentId=idFor.value,maxAttempts=Math.min(10,Math.max(1,Number(b.maxAttempts||1)));
   // attemptModelVersion:2 (B2A) marks this assignment as using the UNIFIED attempt lifecycle: even an
   // UNTIMED assignment now requires an explicit server startAttempt (opening != starting). Assignments
   // created before B2A lack this flag and are treated as LEGACY (version 0) — there is NO bulk migration
   // and those documents keep their exact historical untimed behavior.
   // Phase 7A: strict / pausable attempts need the per-attempt epoch → attemptModelVersion 3. A continuous assignment
   // stays on model 2, i.e. EXACTLY the pre-7A lifecycle. The policy is persisted on the document and never changed
   // afterwards (there is no edit action — historical assignments keep theirs).
   const a={schemaVersion:2,attemptModelVersion:attemptPolicy==="continuous"?2:3,attemptPolicy,resultsRelease,...(activityContext?{activityContext}:{}),...(late.value?{latePolicy:late.value}:{}),...(type.value?{assignmentType:type.value}:{}),assignmentId,classId,className:String(classroom.name||""),title,instructions,status:b.publish===true?"published":"draft",...(b.publish===true?{publishedAt:now}:{}),openAt,dueAt,maxAttempts,durationMinutes:dur.value,sourceExamId:String(exam.examId||""),sourceExamTitle:String(exam.title||title),questionCount:stats.questionCount,totalMarks:stats.totalMarks,examSnapshot:exam,...(source?{source}:{}),createdBy:String(auth.user?.sub||"teacher"),createdAt:now,updatedAt:now};
   // A keyed create: the digest of what was asked is stored with the assignment, so a repeat of the same request is told from another
   // request that reuses its key. Answering a repeat writes and indexes nothing; it only delivers the class notification the first
   // request may still owe (the outbox below), never a second one.
   const name=PREFIX+assignmentId+".json";
   let answerRepeat=null,repeat=null;
   if(idFor.keyed){
    a.createRequestDigest=createRequestDigest({classId,title,instructions,openAt,dueAt,maxAttempts,durationMinutes:dur.value,attemptPolicy,resultsRelease,latePolicy:late.value||null,assignmentType:type.value||null,publish:b.publish===true,content:requestedContent});
    answerRepeat=existing=>{
     // Fail closed: only the assignment this very request created (same class, same request) is answered; anything else is refused.
     if(!existing||String(existing.classId||"")!==classId||existing.createRequestDigest!==a.createRequestDigest)return {status:409,jsonBody:{ok:false,code:"REQUEST_KEY_CONFLICT",error:"أُنشئ هذا الواجب في هذا الصف من قبل بقيم مختلفة، ولم يُنشأ مرة ثانية. راجع قائمة الواجبات."}};
     return {status:200,jsonBody:{ok:true,duplicate:true,assignment:summary(existing)}};
    };
    // A repeat of a create that stopped after saving the assignment delivers the class notification it still owes (once: the outbox
    // record is claimed, everything is checked again, and the class's notifications are searched first).
    repeat=async existing=>{
     const r=answerRepeat(existing);
     if(r.status===200&&normalizeAssignmentStatus(existing)==="published")await deliverAssignmentPublished(c,{classId,assignmentId},{repair:true},deps,obs);
     return r;
    };
    const existing=await dl(c,name);
    if(existing)return repeat(existing);
   }
   // Phase 12E-B — STRICT: the published pointer exists BEFORE the published document does. If the index cannot be
   // updated the assignment is NOT created (retryable); a later failure of the upload below only leaves a harmless
   // stale pointer (readers ignore a missing document). A draft is never indexed.
   if(a.status==="published"){
    try{await ensureIdx(c,classId,assignmentId,deps)}
    catch(e){obs?.logWarn("assignment.index.ensure_failed",{action:"create",retryable:true});if(e instanceof StorageConflictError)return {status:503,jsonBody:{ok:false,error:CONFLICT_MESSAGE}};throw e}
    // The notification this create owes is recorded BEFORE the assignment exists (like the pointer above): a stop after the write
    // below leaves it owed, never lost. If it cannot be recorded the assignment is NOT created (retryable).
    try{await (deps.recordAssignmentNotificationOwed||recordAssignmentNotificationOwed)(c,{classId,assignmentId,classOwnerId:classroom.ownerId},deps)}
    catch(e){obs?.logWarn("assignment.notification.outbox",{outcome:"record_failed",retryable:true});if(e instanceof StorageConflictError)return {status:503,jsonBody:{ok:false,error:CONFLICT_MESSAGE}};throw e}
   }
   if(idFor.keyed){
    try{await (deps.uploadJsonConditional||uploadJsonConditional)(c,name,a,null)}   // create-only: a concurrent repeat cannot overwrite it
    catch(e){if(!isConcurrencyConflict(e))throw e;const existing=await dl(c,name);if(!existing)throw e;return repeat(existing)}
   }
   else await up(c,name,a);
   // Phase 6D — a NEW assignment created directly as published is a real publication → one class notification
   // (secondary: a notification failure never fails the create — it stays owed in the outbox for a retry or the next list).
   // A draft notifies nothing until it is published. The dedupe key is unchanged: "published:create:<id>:<createdAt>".
   if(a.status==="published")await deliverAssignmentPublished(c,{classId,assignmentId},{repair:false},deps,obs);
   return {status:200,jsonBody:{ok:true,assignment:summary(a)}};
  }
  if(action==="setstatus"||action==="setmaxattempts"){
   const id=String(b.assignmentId||""),name=PREFIX+id+".json";
   let nextStatus=null,nextMaxAttempts=null;
   if(action==="setstatus"){
    nextStatus=String(b.status||"").toLowerCase();
    // Archiving/restoring are dedicated actions now (Roadmap #7); setstatus handles ONLY draft/published.
    if(!["draft","published"].includes(nextStatus))return {status:400,jsonBody:{ok:false,error:"حالة الواجب غير صحيحة."}};
   }else{
    nextMaxAttempts=Math.min(10,Math.max(1,Number(b.maxAttempts||1)));
   }
   let updated=null,prevStatus="";
   // Phase 12E-B — a status change runs under the per-assignment lifecycle lock (like archive/restore/purge) so its
   // index pointer ensure / removal is serialized with every other status transition of the same assignment.
   // setmaxattempts changes no status and stays lock-free exactly as before.
   const commit=async()=>{
    updated=await mut(c,name,async current=>{
     if(!current){const err=new Error("الواجب غير موجود.");err.httpStatus=404;throw err}
     prevStatus=String(current.status||"");     // of the attempt that COMMITS (re-set on every CAS retry)
     // An archived assignment must be restored before any status/attempt change (never bypass restore).
     if(normalizeAssignmentStatus(current)==="archived"){const err=new Error(action==="setstatus"?"الواجب مؤرشف. استعد الواجب أولًا.":"الواجب مؤرشف. استعده أولًا قبل تعديل عدد المحاولات.");err.httpStatus=409;throw err}
     // Roadmap #20 class-lifecycle gate: PUBLISHING is new active school work, so it must target an ACTIVE
     // class. Re-read the class inside the mutation (authoritative) and reject if archived. Unpublishing
     // (published->draft) and maxAttempts are historical/administrative and are NOT class-gated here.
     if(action==="setstatus"&&nextStatus==="published"){
      const cls=await dl(c,CLASS_PREFIX+String(current.classId||"")+".json");
      if(!cls||normalizeClassStatus(cls)==="archived"){const err=new Error("صف الواجب مؤرشف — لا يمكن نشر واجب جديد له. فعّل الصف أولًا.");err.httpStatus=409;throw err}
      // Phase 12E-B — STRICT: the pointer (for the STORED class) exists before "published" commits; an index failure
      // aborts this mutation, so the assignment stays as it was. published→published also ensures it (repair).
      await ensureIdx(c,String(current.classId||""),id,deps);
     }
     const at=new Date().toISOString();
     // Reports R-6 — the FIRST publication is stamped by the server (never by the browser) and never replaced afterwards: the reports
     // date an assessment by it (docs/enterprise-reports-period-basis-r6.md). A document published before R-6 is stamped only by a
     // real draft → published transition here — never by a restore, nor by re-sending «published» to an already published one.
     if(action==="setstatus"&&nextStatus==="published"&&normalizeAssignmentStatus(current)!=="published"&&!(typeof current.publishedAt==="string"&&Number.isFinite(Date.parse(current.publishedAt))))current.publishedAt=at;
     if(action==="setstatus")current.status=nextStatus;else current.maxAttempts=nextMaxAttempts;
     current.updatedAt=at;
     return current;
    });
    // Phase 12E-B — AFTER published→draft committed: drop the pointer (best-effort; a stale one is filtered by readers).
    if(action==="setstatus"&&prevStatus==="published"&&updated&&updated.status!=="published")await removeIdx(c,String(updated.classId||""),id,deps,obs,"setstatus");
   };
   try{
    if(action==="setstatus")await wl(c,id,commit);else await commit();
   }catch(e){
    if(e instanceof AssignmentLockBusyError)return {status:503,jsonBody:{ok:false,error:CONFLICT_MESSAGE}};
    if(e instanceof StorageConflictError)return {status:503,jsonBody:{ok:false,error:CONFLICT_MESSAGE}};
    if(e?.httpStatus)return {status:e.httpStatus,jsonBody:{ok:false,error:e.message}};
    throw e;
   }
   // Phase 6D — only a REAL draft→published transition of the committed document notifies the class; re-publishing an
   // already published assignment (a retry) changes nothing and notifies nothing. The dedupe key is the committed
   // transition (its updatedAt), so a retried event write never duplicates it.
   if(action==="setstatus"&&nextStatus==="published"&&prevStatus!=="published"&&updated&&updated.status==="published"){
    await recordEventSafely(c,{scope:"class",classId:String(updated.classId||""),type:"assignment_published",dedupeKey:"published:status:"+id+":"+updated.updatedAt,data:{assignmentId:id,assignmentTitle:updated.title}},deps,obs);
   }
   return {status:200,jsonBody:{ok:true,assignment:summary(updated)}};
  }

  // ── updateTiming (Phase 5A) — class-wide TIME AVAILABILITY edit: move the submission dueAt (primarily an
  // EXTENSION of an expired/near assignment) and optionally the default per-attempt durationMinutes. It
  // changes ONLY timing on the assignment blob — never status, maxAttempts, examSnapshot, submissions,
  // attempts, drafts, grades or results — so the server-authoritative attempt lifecycle stays the sole
  // authority: an extension reopens the assignment for students who still have attempts left and gives an
  // EXHAUSTED student nothing. Assignment-blob-only, so it uses plain ETag CAS (like setmaxattempts) and
  // does NOT take the per-assignment lifecycle lock — unrelated students are never serialized. Changing the
  // default duration affects only FUTURE attempts: an already-started attempt keeps its stored
  // startedAt/endsAt/extendedEndsAt (timerState never recomputes a live attempt from the new duration). ──
  // Phase 21G.0 — edit the title and instructions at any time (also after students started): they are presentation, never
  // grading. P4: the optional assignment type travels with them (also a label). The questions, marks, policy, attempts and submissions are untouched; an archived assignment is read-only.
  if(action==="updatedetails"){
   const id=String(b.assignmentId||"");if(!id)return {status:400,jsonBody:{ok:false,error:"assignmentId is required."}};
   const title=typeof b.title==="string"?b.title.trim():"",instructions=typeof b.instructions==="string"?b.instructions.trim():null;
   if(!title)return {status:400,jsonBody:{ok:false,error:"عنوان الواجب مطلوب."}};
   if(title.length>MAX_TITLE)return {status:400,jsonBody:{ok:false,error:"عنوان الواجب أطول من "+MAX_TITLE+" حرفًا."}};
   if(instructions!==null&&instructions.length>MAX_INSTRUCTIONS)return {status:400,jsonBody:{ok:false,error:"التعليمات أطول من "+MAX_INSTRUCTIONS+" حرف."}};
   // P4 — the type is a label, editable at any time like the title. A request WITHOUT the key leaves it as it is (an older
   // client); "" / null removes it; anything that is not one of the four values is REJECTED.
   const typeGiven=Object.prototype.hasOwnProperty.call(b,"assignmentType"),type=typeGiven?parseAssignmentTypeInput(b.assignmentType):{ok:true,value:""};
   if(!type.ok)return {status:400,jsonBody:{ok:false,error:type.error}};
   let previous=null,updated=null;
   try{
    updated=await mut(c,PREFIX+id+".json",current=>{
     if(!current){const err=new Error("الواجب غير موجود.");err.httpStatus=404;throw err}
     if(normalizeAssignmentStatus(current)==="archived"){const err=new Error("الواجب مؤرشف. استعده أولًا قبل تعديل بياناته.");err.httpStatus=409;throw err}
     previous={title:String(current.title||""),instructions:String(current.instructions||""),assignmentType:assignmentTypeOf(current)};
     current.title=title;if(instructions!==null)current.instructions=instructions;
     if(typeGiven){if(type.value)current.assignmentType=type.value;else delete current.assignmentType}
     current.updatedAt=new Date().toISOString();
     return current;   // examSnapshot / status / timing / attempts / submissions intentionally untouched
    });
   }catch(e){
    if(e instanceof StorageConflictError)return {status:503,jsonBody:{ok:false,error:CONFLICT_MESSAGE}};
    if(e?.httpStatus)return {status:e.httpStatus,jsonBody:{ok:false,error:e.message}};
    throw e;
   }
   await rec(c,{actor:auth.user?.sub,action:"assignment.updateDetails",targetType:"assignment",targetId:id,targetLabel:updated.title,details:{assignmentId:id,titleChanged:previous.title!==updated.title,instructionsChanged:previous.instructions!==String(updated.instructions||""),...(typeGiven?{typeChanged:previous.assignmentType!==assignmentTypeOf(updated),assignmentType:assignmentTypeOf(updated)}:{})}});
   return {status:200,jsonBody:{ok:true,assignment:summary(updated)}};
  }
  // Phase 21G.5 (D2) — the results release, editable at any time (it decides what students SEE, never a grade or an attempt):
  //   setresultsrelease {resultsRelease}: the mode; changing it clears a manual publication (a later switch back to "manual"
  //     starts unpublished — never a surprise release);
  //   releaseresults {released}: in "manual" mode only, publish (now) or withdraw the results.
  // An archived assignment is read-only, as for its other settings.
  if(action==="setresultsrelease"||action==="releaseresults"){
   const id=String(b.assignmentId||"");if(!id)return {status:400,jsonBody:{ok:false,error:"assignmentId is required."}};
   const mode=action==="setresultsrelease"?normalizeReleaseMode(b.resultsRelease):null;
   if(action==="setresultsrelease"&&(mode===null||b.resultsRelease===undefined))return {status:400,jsonBody:{ok:false,error:"طريقة إظهار النتائج غير صالحة."}};
   if(action==="releaseresults"&&typeof b.released!=="boolean")return {status:400,jsonBody:{ok:false,error:"released must be true or false."}};
   let previous=null,updated=null;
   try{
    updated=await mut(c,PREFIX+id+".json",current=>{
     if(!current){const err=new Error("الواجب غير موجود.");err.httpStatus=404;throw err}
     if(normalizeAssignmentStatus(current)==="archived"){const err=new Error("الواجب مؤرشف. استعده أولًا قبل تعديل إعداداته.");err.httpStatus=409;throw err}
     previous={mode:releaseMode(current),releasedAt:String(current.resultsReleasedAt||"")};
     if(action==="setresultsrelease"){if(mode!==previous.mode){current.resultsRelease=mode;delete current.resultsReleasedAt}}
     else{
      if(previous.mode!=="manual"){const err=new Error("نشر النتائج يدويًا متاح فقط عندما تكون طريقة الإظهار «يدويًا».");err.httpStatus=409;throw err}
      if(b.released)current.resultsReleasedAt=previous.releasedAt||new Date().toISOString();else delete current.resultsReleasedAt;
     }
     current.updatedAt=new Date().toISOString();
     return current;   // grades, attempts, submissions untouched
    });
   }catch(e){
    if(e instanceof StorageConflictError)return {status:503,jsonBody:{ok:false,error:CONFLICT_MESSAGE}};
    if(e?.httpStatus)return {status:e.httpStatus,jsonBody:{ok:false,error:e.message}};
    throw e;
   }
   await rec(c,{actor:auth.user?.sub,action:action==="setresultsrelease"?"assignment.setResultsRelease":"assignment.releaseResults",targetType:"assignment",targetId:id,targetLabel:String(updated.title||""),details:{assignmentId:id,from:previous.mode,to:releaseMode(updated),released:!!updated.resultsReleasedAt}});
   // D4 (item 8) — results NEWLY released by hand: one «نتيجة جديدة» push to each student who submitted (bounded, never thrown).
   if(action==="releaseresults"&&b.released&&!previous.releasedAt)await notifyWithTimeout((deps.pushResultsReleased||pushResultsReleased)(c,updated,deps,obs));
   return {status:200,jsonBody:{ok:true,assignment:summary(updated)}};
  }
  // Phase SIM-2 (D3) — setsolutionreplays {showSolutionReplays}: «إظهار الحل المتحرك» for this assignment (off by default). It only
  // decides what students SEE once the results are released and the assignment is closed (api/src/lib/solution-replays.js), never a
  // grade or an attempt. Refused when the exam has no valid moving solution, or is an official exam. Archived = read-only.
  if(action==="setsolutionreplays"){
   const id=String(b.assignmentId||"");if(!id)return {status:400,jsonBody:{ok:false,error:"assignmentId is required."}};
   if(typeof b.showSolutionReplays!=="boolean")return {status:400,jsonBody:{ok:false,error:"showSolutionReplays must be true or false."}};
   let previous=false,updated=null;
   try{
    updated=await mut(c,PREFIX+id+".json",current=>{
     if(!current){const err=new Error("الواجب غير موجود.");err.httpStatus=404;throw err}
     if(normalizeAssignmentStatus(current)==="archived"){const err=new Error("الواجب مؤرشف. استعده أولًا قبل تعديل إعداداته.");err.httpStatus=409;throw err}
     previous=current.showSolutionReplays===true;
     if(b.showSolutionReplays){
      if(!solutionReplayCount(current.examSnapshot)){const err=new Error("لا يوجد في أسئلة هذا الواجب حل متحرك.");err.httpStatus=409;throw err}
      if(examActivityContext(current.examSnapshot,current.activityContext)==="exam"){const err=new Error("لا يُعرض الحل المتحرك في امتحان رسمي.");err.httpStatus=409;throw err}
      current.showSolutionReplays=true;
     }else delete current.showSolutionReplays;
     current.updatedAt=new Date().toISOString();
     return current;
    });
   }catch(e){
    if(e instanceof StorageConflictError)return {status:503,jsonBody:{ok:false,error:CONFLICT_MESSAGE}};
    if(e?.httpStatus)return {status:e.httpStatus,jsonBody:{ok:false,error:e.message}};
    throw e;
   }
   await rec(c,{actor:auth.user?.sub,action:"assignment.setSolutionReplays",targetType:"assignment",targetId:id,targetLabel:String(updated.title||""),details:{assignmentId:id,from:previous,to:updated.showSolutionReplays===true}});
   return {status:200,jsonBody:{ok:true,assignment:summary(updated)}};
  }
  // D5 (item 10) — setlatepolicy {latePolicy | null}: enable, change or remove the late window / deduction. It governs attempts that
  // END from now on; an attempt already stamped late keeps the policy it was stamped with (no result is rewritten). Removing the
  // policy closes the assignment at its due date again (a student inside the window can no longer start or submit).
  if(action==="setlatepolicy"){
   const id=String(b.assignmentId||"");if(!id)return {status:400,jsonBody:{ok:false,error:"assignmentId is required."}};
   if(b.latePolicy===undefined)return {status:400,jsonBody:{ok:false,error:"latePolicy is required (null to remove it)."}};
   const late=parseLatePolicyInput(b.latePolicy);if(!late.ok)return {status:400,jsonBody:{ok:false,error:late.error}};
   let previous=null,updated=null;
   try{
    updated=await mut(c,PREFIX+id+".json",current=>{
     if(!current){const err=new Error("الواجب غير موجود.");err.httpStatus=404;throw err}
     if(normalizeAssignmentStatus(current)==="archived"){const err=new Error("الواجب مؤرشف. استعده أولًا قبل تعديل إعداداته.");err.httpStatus=409;throw err}
     if(late.value&&!current.dueAt){const err=new Error("التسليم المتأخر يحتاج إلى موعد تسليم.");err.httpStatus=409;throw err}
     previous=latePolicyOf(current);
     if(late.value)current.latePolicy=late.value;else delete current.latePolicy;
     current.updatedAt=new Date().toISOString();
     return current;   // grades, attempts, submissions untouched
    });
   }catch(e){
    if(e instanceof StorageConflictError)return {status:503,jsonBody:{ok:false,error:CONFLICT_MESSAGE}};
    if(e?.httpStatus)return {status:e.httpStatus,jsonBody:{ok:false,error:e.message}};
    throw e;
   }
   await rec(c,{actor:auth.user?.sub,action:"assignment.setLatePolicy",targetType:"assignment",targetId:id,targetLabel:String(updated.title||""),details:{assignmentId:id,from:previous,to:latePolicyOf(updated)}});
   return {status:200,jsonBody:{ok:true,assignment:summary(updated)}};
  }
  if(action==="updatetiming"){
   const id=String(b.assignmentId||"");if(!id)return {status:400,jsonBody:{ok:false,error:"assignmentId is required."}};
   // New class-wide submission deadline. Must be a valid timestamp and in the FUTURE (this is an extension).
   let newDueAt;try{newDueAt=iso(b.dueAt)}catch{return {status:400,jsonBody:{ok:false,error:"صيغة موعد التسليم غير صحيحة."}}}
   if(!newDueAt)return {status:400,jsonBody:{ok:false,error:"موعد التسليم الجديد مطلوب."}};
   const newDueMs=new Date(newDueAt).getTime();
   if(!(newDueMs>Date.now()))return {status:400,jsonBody:{ok:false,error:"يجب أن يكون موعد التسليم الجديد في المستقبل."}};
   // Optional duration edit — the SAME validator as create (integer 1..1440, or 0/"" untimed). When the key
   // is omitted entirely the stored duration is left unchanged.
   const durationProvided=b.durationMinutes!==undefined;
   let durValue=0;
   if(durationProvided){const dur=parseDurationMinutes(b.durationMinutes);if(!dur.ok)return {status:400,jsonBody:{ok:false,error:"مدة المحاولة يجب أن تكون رقمًا صحيحًا بين 1 و1440 دقيقة، أو بدون مؤقت."}};durValue=dur.value;}
   let prevDueAt="",prevDuration=0,newDuration=0,auditTitle="";
   let updated=null;
   try{
    updated=await mut(c,PREFIX+id+".json",current=>{
     if(!current){const err=new Error("الواجب غير موجود.");err.httpStatus=404;throw err}
     // An archived assignment must be restored before any timing change (never bypass restore).
     if(normalizeAssignmentStatus(current)==="archived"){const err=new Error("الواجب مؤرشف. استعده أولًا قبل تعديل الوقت والموعد.");err.httpStatus=409;throw err}
     // Extension-only guard (authoritative, read under CAS): never silently SHORTEN an existing deadline.
     // Equal is allowed (e.g. a duration-only edit that keeps the same deadline); strictly earlier is rejected.
     const curDueMs=(()=>{const t=new Date(String(current.dueAt||"")).getTime();return Number.isFinite(t)?t:0})();
     if(curDueMs&&newDueMs<curDueMs){const err=new Error("لا يمكن تقليص موعد التسليم. أدخل موعدًا لاحقًا لتمديد الواجب.");err.httpStatus=400;throw err}
     prevDueAt=String(current.dueAt||"");prevDuration=Number(current.durationMinutes||0);auditTitle=String(current.title||"");
     current.dueAt=newDueAt;
     if(durationProvided)current.durationMinutes=durValue;
     newDuration=Number(current.durationMinutes||0);
     current.updatedAt=new Date().toISOString();
     return current;   // status / maxAttempts / examSnapshot / submissions / attempts intentionally untouched
    });
   }catch(e){
    if(e instanceof StorageConflictError)return {status:503,jsonBody:{ok:false,error:CONFLICT_MESSAGE}};
    if(e?.httpStatus)return {status:e.httpStatus,jsonBody:{ok:false,error:e.message}};
    throw e;
   }
   // Phase 6D — notify the class only when the committed deadline really moved LATER on a published assignment (an
   // equal deadline, a duration-only edit, a first deadline on an undated assignment or a failed mutation notify nothing).
   const prevDueMsForNotice=Date.parse(prevDueAt);
   if(updated&&updated.status==="published"&&Number.isFinite(prevDueMsForNotice)&&newDueMs>prevDueMsForNotice){
    await recordEventSafely(c,{scope:"class",classId:String(updated.classId||""),type:"assignment_deadline_extended",dedupeKey:"due:"+id+":"+newDueAt,data:{assignmentId:id,assignmentTitle:updated.title,dueAt:newDueAt}},deps,obs);
   }
   // Safe audit metadata only — timing values, never student/exam content. Emitted once on success.
   await rec(c,{actor:auth.user?.sub,action:"assignment.updateTiming",targetType:"assignment",targetId:id,targetLabel:auditTitle,details:{assignmentId:id,previousDueAt:prevDueAt,newDueAt,previousDurationMinutes:prevDuration,newDurationMinutes:newDuration}});
   return {status:200,jsonBody:{ok:true,assignment:summary(updated)}};
  }

  // ── deleteImpact — read-only impact report used by the teacher UI before archive/purge (Roadmap #7). ──
  if(action==="deleteimpact"){
   const id=String(b.assignmentId||"");if(!id)return {status:400,jsonBody:{ok:false,error:"assignmentId is required."}};
   const a=await dl(c,PREFIX+id+".json");if(!a)return {status:404,jsonBody:{ok:false,error:"الواجب غير موجود."}};
   const names=await lbn(c,SUB_PREFIX+id+"/"),subs=await ls(c,SUB_PREFIX+id+"/");
   return {status:200,jsonBody:{ok:true,impact:computeImpact(a,names.length,subs)}};
  }

  // ── archive (default deletion) + legacy "delete" alias — archive-first, NEVER physical deletion.
  // Preserves examSnapshot/timing/submissions/attempts/drafts/results. Idempotent. When students have live
  // active attempts, requires an explicit confirmActiveAttempts. The ENTIRE impact scan + commit runs under
  // the per-assignment lifecycle lock, so no student state-write (startAttempt / first submission / lazy
  // active attempt) can interleave between the scan and the commit: a newly-started attempt is either
  // observed here (=> 409 requiresConfirmation) or is blocked by the committed archived state. ──
  if(action==="archive"||action==="delete"){
   const id=String(b.assignmentId||"");if(!id)return {status:400,jsonBody:{ok:false,error:"assignmentId is required."}};
   const legacyDelete=action==="delete";
   let auditImpact=null,auditTitle="";
   try{
    const out=await wl(c,id,async()=>{
     const a=await dl(c,PREFIX+id+".json");if(!a)return {status:404,jsonBody:{ok:false,error:"الواجب غير موجود."}};
     auditTitle=a.title||"";
     if(normalizeAssignmentStatus(a)==="archived")return {status:200,jsonBody:{ok:true,archived:true,alreadyArchived:true,...(legacyDelete?{legacyDeleteRedirected:true}:{}),assignment:summary(a)}};
     // Authoritative impact scan, serialized by the lock (no student write can appear between here and the
     // commit below). computeImpact reads the live submission set.
     const names=await lbn(c,SUB_PREFIX+id+"/"),subs=await ls(c,SUB_PREFIX+id+"/"),impact=computeImpact(a,names.length,subs);
     if(impact.activeAttempts>0&&b.confirmActiveAttempts!==true){
      return {status:409,jsonBody:{ok:false,requiresConfirmation:true,impact,error:"يوجد طلاب في محاولات نشطة. تأكيد الأرشفة سيمنعهم من المتابعة حتى تتم الاستعادة، ولن تُحذف إجاباتهم أو محاولاتهم."}};
     }
     // ETag CAS on the assignment blob keeps this correct against the lock-free setstatus/setmaxattempts
     // (which mutate the same blob without the lifecycle lock).
     let wasPublished=false;
     const updated=await mut(c,PREFIX+id+".json",current=>{
      if(!current){const err=new Error("الواجب غير موجود.");err.httpStatus=404;throw err}
      wasPublished=normalizeAssignmentStatus(current)==="published";   // of the attempt that COMMITS
      if(normalizeAssignmentStatus(current)==="archived")return current;
      return applyAssignmentArchive(current,{actor:auth.user?.sub,now:new Date().toISOString(),reason:"manual"});
     });
     // Phase 12E-B — AFTER the archive committed: drop the published pointer (best-effort; never fails the archive).
     if(wasPublished)await removeIdx(c,String(updated.classId||""),id,deps,obs,"archive");
     auditImpact=impact;
     return {status:200,jsonBody:{ok:true,archived:true,...(legacyDelete?{legacyDeleteRedirected:true}:{}),assignment:summary(updated)}};
    });
    if(auditImpact){await rec(c,{actor:auth.user?.sub,action:"assignment.archive",targetType:"assignment",targetId:id,targetLabel:auditTitle,details:{previousStatus:auditImpact.status,activeAttempts:auditImpact.activeAttempts,submissionDocuments:auditImpact.submissionDocuments,requestedAction:action}});}
    // Safe technical lifecycle outcome: action + assignmentId + status only — never submission content.
    if(out&&out.status>=400)obs?.logWarn((out.status===409||out.status===503)?"assignment.lifecycle.conflict":"assignment.lifecycle.failed",{action,assignmentId:id,status:out.status,retryable:out.status===503});
    else obs?.logInfo("assignment.lifecycle.completed",{action,assignmentId:id});
    return out;
   }catch(e){
    if(e instanceof AssignmentLockBusyError||e instanceof StorageConflictError)obs?.logWarn("assignment.lifecycle.conflict",{action,assignmentId:id,retryable:true});
    else obs?.logWarn("assignment.lifecycle.failed",{action,assignmentId:id,errorClass:e?.httpStatus?undefined:"internal_error"});
    if(e instanceof AssignmentLockBusyError)return {status:503,jsonBody:{ok:false,error:CONFLICT_MESSAGE}};
    if(e instanceof StorageConflictError)return {status:503,jsonBody:{ok:false,error:CONFLICT_MESSAGE}};
    if(e?.httpStatus)return {status:e.httpStatus,jsonBody:{ok:false,error:e.message}};
    throw e;
   }
  }

  // ── restore — bring an archived assignment back to its prior draft/published state (legacy => draft).
  // Preserves all submissions/results/active attempts; never restarts a timer (timerState re-derives). ──
  if(action==="restore"){
   const id=String(b.assignmentId||"");if(!id)return {status:400,jsonBody:{ok:false,error:"assignmentId is required."}};
   // Under the lifecycle lock so restore is serialized against archive/purge on the same assignment.
   let restoredStatus=null,auditTitle="";
   try{
    const out=await wl(c,id,async()=>{
     const a=await dl(c,PREFIX+id+".json");if(!a)return {status:404,jsonBody:{ok:false,error:"الواجب غير موجود."}};
     auditTitle=a.title||"";
     if(normalizeAssignmentStatus(a)!=="archived")return {status:409,jsonBody:{ok:false,error:"الواجب غير مؤرشف."}};
     const updated=await mut(c,PREFIX+id+".json",async current=>{
      if(!current){const err=new Error("الواجب غير موجود.");err.httpStatus=404;throw err}
      if(normalizeAssignmentStatus(current)!=="archived"){const err=new Error("الواجب غير مؤرشف.");err.httpStatus=409;throw err}
      const next=applyAssignmentRestore(current,{now:new Date().toISOString()});
      // Phase 12E-B — STRICT: restoring to PUBLISHED needs the pointer first; an index failure keeps it archived.
      if(normalizeAssignmentStatus(next)==="published")await ensureIdx(c,String(current.classId||""),id,deps);
      restoredStatus=next.status;return next;
     });
     return {status:200,jsonBody:{ok:true,restored:true,assignment:summary(updated)}};
    });
    if(restoredStatus)await rec(c,{actor:auth.user?.sub,action:"assignment.restore",targetType:"assignment",targetId:id,targetLabel:auditTitle,details:{restoredStatus}});
    // Safe technical lifecycle outcome: action + assignmentId + status only — never submission content.
    if(out&&out.status>=400)obs?.logWarn((out.status===409||out.status===503)?"assignment.lifecycle.conflict":"assignment.lifecycle.failed",{action,assignmentId:id,status:out.status,retryable:out.status===503});
    else obs?.logInfo("assignment.lifecycle.completed",{action,assignmentId:id});
    return out;
   }catch(e){
    if(e instanceof AssignmentLockBusyError||e instanceof StorageConflictError)obs?.logWarn("assignment.lifecycle.conflict",{action,assignmentId:id,retryable:true});
    else obs?.logWarn("assignment.lifecycle.failed",{action,assignmentId:id,errorClass:e?.httpStatus?undefined:"internal_error"});
    if(e instanceof AssignmentLockBusyError)return {status:503,jsonBody:{ok:false,error:CONFLICT_MESSAGE}};
    if(e instanceof StorageConflictError)return {status:503,jsonBody:{ok:false,error:CONFLICT_MESSAGE}};
    if(e?.httpStatus)return {status:e.httpStatus,jsonBody:{ok:false,error:e.message}};
    throw e;
   }
  }

  // ── purge — the ONLY physical deletion path (Roadmap #7). Allowed ONLY for an archived assignment with
  // ZERO submission history and an exact id+title confirmation; re-checks history immediately before the
  // delete so a submission created after the impact check aborts it. NO cascade — history always wins. ──
  if(action==="purge"){
   const id=String(b.assignmentId||"");if(!id)return {status:400,jsonBody:{ok:false,error:"assignmentId is required."}};
   // The ENTIRE verify → final-list → delete sequence runs under the per-assignment lifecycle lock. Because
   // a state-CREATING student write also takes this lock (and re-reads the assignment under it), it is
   // impossible for an in-flight first submission to commit inside this window: either it created its blob
   // BEFORE the purge acquired the lock (=> the final list sees it => 409 blockedByHistory, nothing deleted)
   // or it runs AFTER the delete (=> its under-lock assignment re-read is gone/archived => 403, no orphan).
   // Ordering inside the lock: (1) fresh-read assignment, (2) verify archived, (3) verify confirmation
   // against the FRESH doc, (4) FINAL submission list, (5) delete. Nothing reads between the final list and
   // the delete.
   let purgedTitle=null;
   try{
    const out=await wl(c,id,async()=>{
     const a=await dl(c,PREFIX+id+".json");if(!a)return {status:404,jsonBody:{ok:false,error:"الواجب غير موجود."}};
     if(normalizeAssignmentStatus(a)!=="archived")return {status:409,jsonBody:{ok:false,error:"لا يمكن الحذف النهائي إلا لواجب مؤرشف. أرشفه أولًا."}};
     if(String(b.confirmAssignmentId||"")!==String(a.assignmentId||"")||String(b.confirmTitle||"")!==String(a.title||"")){
      return {status:400,jsonBody:{ok:false,error:"تأكيد الحذف النهائي غير مطابق."}};
     }
     const names=await lbn(c,SUB_PREFIX+id+"/");   // FINAL check — closest operation to the physical delete
     if(names.length>0){
      const subs=await ls(c,SUB_PREFIX+id+"/");
      return {status:409,jsonBody:{ok:false,blockedByHistory:true,impact:computeImpact(a,names.length,subs),error:"لا يمكن حذف الواجب نهائيًا لأن له بيانات طلاب محفوظة. اتركه مؤرشفًا للحفاظ على السجل."}};
     }
     await db(c,PREFIX+id+".json");
     // Phase 12E-B — AFTER the physical delete: drop any leftover pointer (best-effort; a missing blob is ignored anyway).
     await removeIdx(c,String(a.classId||""),id,deps,obs,"purge");
     purgedTitle=a.title||"";
     return {status:200,jsonBody:{ok:true,purged:true,assignmentId:id}};
    });
    if(purgedTitle!==null)await rec(c,{actor:auth.user?.sub,action:"assignment.purge",targetType:"assignment",targetId:id,targetLabel:purgedTitle,details:{submissionDocuments:0,previousStatus:"archived"}});
    // Safe technical lifecycle outcome: action + assignmentId + status only — never submission content.
    if(out&&out.status>=400)obs?.logWarn((out.status===409||out.status===503)?"assignment.lifecycle.conflict":"assignment.lifecycle.failed",{action,assignmentId:id,status:out.status,retryable:out.status===503});
    else obs?.logInfo("assignment.lifecycle.completed",{action,assignmentId:id});
    return out;
   }catch(e){
    if(e instanceof AssignmentLockBusyError||e instanceof StorageConflictError)obs?.logWarn("assignment.lifecycle.conflict",{action,assignmentId:id,retryable:true});
    else obs?.logWarn("assignment.lifecycle.failed",{action,assignmentId:id,errorClass:e?.httpStatus?undefined:"internal_error"});
    if(e instanceof AssignmentLockBusyError)return {status:503,jsonBody:{ok:false,error:CONFLICT_MESSAGE}};
    if(e instanceof StorageConflictError)return {status:503,jsonBody:{ok:false,error:CONFLICT_MESSAGE}};
    if(e?.httpStatus)return {status:e.httpStatus,jsonBody:{ok:false,error:e.message}};
    throw e;
   }
  }

  return {status:400,jsonBody:{ok:false,error:"Unsupported assignment action."}};
 }catch(e){obs?.logError("assignment.manage.error",e);return {status:500,jsonBody:{ok:false,error:"تعذر تنفيذ إجراء الواجب حاليًا."}}}
}
app.http("manageAssignments",{methods:["GET","POST"],authLevel:"anonymous",route:"assignments",handler:withObservability("assignments",handler)});
module.exports={handler,summary};
