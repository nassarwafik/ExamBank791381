const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { BlobServiceClient } = require("@azure/storage-blob");
const crypto = require("crypto");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");   // Tadris+ P3-B
const { mutateJsonWithRetry, StorageConflictError, uploadJsonConditional, isConcurrencyConflict } = require("../lib/platform-storage");
// Roadmap #25 — explicit, teacher-triggered roster-index repair (the only O(all-users) path in this function;
// the normal class list stays O(classes) and reads the cheap studentIds count).
const { canonicalMemberIds, reconcileRosterIndex } = require("../lib/class-roster-index");
// Phase H1-4 (PF-06) — the class guards (archive's two pending-grading checks, reconcileRoster) may read the class's students through the member
// index while MEMBER_INDEX_READS is "shadow" or "on" (docs/enterprise-h1-4-index-reads.md); off runs the full read unchanged. canonicalMemberIds
// applies the membership predicate to whatever documents are read, as before.
const memberIndexReads = require("../lib/member-index-reads");
const { normalizeClassStatus, applyClassLifecycleAction } = require("../lib/class-lifecycle");
const { recordAuditEvent, recordAuditEventStrict } = require("../lib/audit-log");
// Phase 21G.0 — teacher tenancy: a teacher sees and changes only their own classes (shared pre-tenancy classes stay visible).
const { tenantOf, canAccessDocument, ownerStamp } = require("../lib/teacher-tenancy");
const { isSchoolId } = require("../lib/schools");
const { schoolStampForTeacher } = require("../lib/school-stamp");   // Tadris+ SK1 — the school key stamped at creation (H8-1)
const { isSupportedProject } = require("../lib/project-tracker/registry");
const { getClassProgramCodes, normalizeProgramCodes, validateProgramCodes } = require("../lib/project-tracker/class-programs");
// Class Learning Materials — an INDEPENDENT domain from projects (programCodes): which book/course a class uses
// and which of its modules are currently published to students. Normalization + validation live in the lib; the
// handler only wires auth, lifecycle, CAS persistence and audit.
const { getClassLearningMaterials, setClassLearningCourseModules, removeClassLearningCourse, getVisibleLearningModuleIds, setClassLearningCourseReleases, getReleasedLearningModuleIds } = require("../lib/class-learning-materials");
const { setClassLearningCourseTools, getClassLearningCourseTools } = require("../lib/class-learning-materials");   // Phase T11
const { validateBookStudentTools } = require("../lib/shared-finalization/studentTools/studentToolsSpec");   // Phase T11
const { setClassLearningTraceColumns, getClassLearningTraceColumns } = require("../lib/class-learning-materials");   // Visual lab V27
const { readExampleSpecs, okExampleKey } = require("../lib/shared-finalization/studentTools/traceTableSpec");   // Visual lab V27
const { csharpExampleModule } = require("../lib/learning-content");   // Visual lab V27
const { recordEventSafely } = require("../lib/notification-events");
const { validateLearningModuleIds, findLearningCourse, courseHasSolutionRelease } = require("../lib/learning-materials-registry");
// Classes & Students hardening — the classId is a blob-name segment: only the safe-id alphabet is accepted (a value such
// as "../auth/<hash>" would otherwise be resolved by the storage SDK to a document outside platform/classes/).
const { isSafeId, cleanText, LIMITS } = require("../lib/roster-input");
const { createPendingGradingReader, pendingForClassMembers, pendingClassMessage } = require("../lib/pending-grading");
const { loadDocs } = require("../lib/classes-students-read-cache");
// Phase H1-3 — the teacher index's maintenance at the class's creation (its owner). OFF unless the server setting
// MEMBER_INDEX_MAINTENANCE is "on": the call is then exactly the plain create. The other class writes here keep the owner.
const memberIndex = require("../lib/member-index");
const { teacherCourseDecision, courseRefusal } = require("../lib/access/course-access");   // Tadris+ P5-A
const { classTypeOf, parseClassType, applyClassType } = require("../lib/class-type");   // Tadris+ TU1
const { labModeOf, parseLabMode, applyLabMode, labModeField } = require("../lib/class-lab-mode");   // Tadris+ O4
const { assistantEnabledOf, parseAssistantEnabled, applyAssistantEnabled, assistantEnabledField } = require("../lib/assistant/class-setting");   // H7-3a
const { classConsentGap } = require("../lib/assistant/school-consent");   // H7-3a — the school's consent (owner decision H7-ق5)

/**
 * Validates + normalizes the teacher-typed class labels (NFC, invisible/bidi characters removed, whitespace
 * collapsed, bounded length). Returns { ok:true, value } or { ok:false, error } — pure, exported for unit tests.
 */
function normalizeClassFields(input) {
  const name = cleanText(input?.name);
  const grade = cleanText(input?.grade);
  const schoolYear = cleanText(input?.schoolYear);
  if (!name) return { ok: false, error: "اسم الصف مطلوب." };
  if (name.length > LIMITS.className) return { ok: false, error: "اسم الصف أطول من " + LIMITS.className + " حرفًا." };
  if (grade.length > LIMITS.grade) return { ok: false, error: "المرحلة أطول من " + LIMITS.grade + " حرفًا." };
  if (schoolYear.length > LIMITS.schoolYear) return { ok: false, error: "السنة الدراسية أطول من " + LIMITS.schoolYear + " حرفًا." };
  return { ok: true, value: { name, grade, schoolYear } };
}

// A class's programCode is valid only when it is empty (no project) or a project the registry knows.
// Pure + exported so the rule is unit-tested and enforced server-side (never trusting the UI).
function programCodeAccepted(programCode) {
  const code = String(programCode || "").trim();
  return code === "" || isSupportedProject(code);
}

const CONFLICT_MESSAGE = "حدث تعارض مؤقت أثناء حفظ البيانات. حاول مرة أخرى.";
// Thrown inside a CAS callback to mean "nothing to write" (idempotent no-op); carries the current document.
class NoChange extends Error { constructor(document) { super("no-change"); this.name = "NoChange"; this.document = document; } }
const BANK_CONTAINER = "bank";
const CLASS_PREFIX = "platform/classes/";
const USER_PREFIX = "platform/users/";

async function streamToBuffer(stream) {
  const chunks = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

function getContainer() {
  const connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING;
  if (!connectionString) throw new Error("AZURE_STORAGE_CONNECTION_STRING is not configured.");
  return BlobServiceClient.fromConnectionString(connectionString).getContainerClient(BANK_CONTAINER);
}

async function downloadJsonOrNull(container, blobName) {
  try {
    const response = await container.getBlobClient(blobName).download();
    if (!response.readableStreamBody) return null;
    return JSON.parse((await streamToBuffer(response.readableStreamBody)).toString("utf8"));
  } catch (error) {
    if (error?.statusCode === 404 || error?.code === "BlobNotFound") return null;
    throw error;
  }
}

async function uploadJson(container, blobName, document) {
  const body = JSON.stringify(document, null, 2);
  await container.getBlockBlobClient(blobName).upload(body, Buffer.byteLength(body), {
    overwrite: true,
    blobHTTPHeaders: { blobContentType: "application/json; charset=utf-8" }
  });
}

// Phase S.2 — every class document is read through the shared ETag-verified cache (classes-students-read-cache): one listing,
// and only a new or changed document is downloaded (in parallel). `dl` (the handler's injected downloadJsonOrNull test seam)
// keeps the plain one-by-one read.
async function classDocuments(container, dl) {
  if (!dl) return loadDocs(container, CLASS_PREFIX);
  const docs = [];
  for await (const blob of container.listBlobsFlat({ prefix: CLASS_PREFIX })) if (blob.name.endsWith(".json")) docs.push(await dl(container, blob.name));
  return docs;
}

async function listClasses(container, dl, tenant = null) {
  const classes = [];
  for (const document of await classDocuments(container, dl)) {
    if (!document || !canAccessDocument(document, tenant)) continue;
    classes.push({
      classId: String(document.classId || ""),
      name: String(document.name || ""),
      grade: String(document.grade || ""),
      schoolYear: String(document.schoolYear || ""),
      programCode: String(document.programCode || ""),
      programCodes: getClassProgramCodes(document),
      classType: classTypeOf(document),   // Tadris+ TU1: "regular" | "tutoring"
      ...labModeField(document),   // Tadris+ O4: `labMode: true` only when on (a class without it keeps the pre-O4 row)
      ...assistantEnabledField(document),   // H7-3a: `assistantEnabled: true` only when on (every other row keeps its shape)
      active: document.active !== false,
      status: normalizeClassStatus(document),
      archivedAt: document.archivedAt || "",
      archivedBy: document.archivedBy || "",
      archiveReason: document.archiveReason || "",
      graduationYear: document.graduationYear || "",
      studentCount: Array.isArray(document.studentIds) ? document.studentIds.length : 0,
      // Normalized learning materials (course assignment + published module ids); [] when none. Derived from
      // this same document — no extra storage read.
      learningMaterials: getClassLearningMaterials(document),
      createdAt: String(document.createdAt || "")
    });
  }
  classes.sort((left, right) => String(right.createdAt).localeCompare(String(left.createdAt)));
  return classes;
}

// A class's project link may be changed only while the class is active (an archived class is read-only
// for the project tracker). Pure + exported so the rule is unit-tested.
function programChangeAllowed(classroom) {
  return normalizeClassStatus(classroom) !== "archived";
}

// Learning materials (course assignment / module publication) may be changed only while the class is active — an
// archived class is read-only for its teacher (view configuration, no publish/hide/remove). Same authority as the
// project link: normalizeClassStatus, never the raw `active` flag alone. Pure + exported for unit tests.
function learningMaterialsChangeAllowed(classroom) {
  return normalizeClassStatus(classroom) !== "archived";
}

// Batch-4 fix (D3) — a create request may carry a client `requestKey` (one per «إنشاء الصف» submission, reused by a
// double click or a retry). The class id is then derived from (teacher, key), so the same submission always names the same
// class and is stored with a create-only write: a repeat returns that class instead of creating a duplicate. Without a key
// (older clients) the id is random, as before.
const REQUEST_KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{7,63}$/;
function classIdForRequestKey(requestKey, tenant) {
  if (typeof requestKey !== "string" || !REQUEST_KEY_PATTERN.test(requestKey.trim())) return null;
  return "cls-" + crypto.createHash("sha256").update(String(tenant || "") + "\u0000" + requestKey.trim()).digest("hex").slice(0, 32);
}

// Tadris+ SK1 — `schoolStamp` is what lib/school-stamp.js resolved for the OWNING teacher (`{ schoolId }` or `{}`); an owned class only.
function buildNewClassroomDocument({ name, grade, schoolYear, programCode, classType }, now, tenant = null, classId = null, schoolStamp = null) {
  const doc = {
    schemaVersion: 1,
    classId: classId || crypto.randomUUID(),
    ...ownerStamp(tenant),
    ...(tenant && schoolStamp && isSchoolId(schoolStamp.schoolId) ? { schoolId: schoolStamp.schoolId } : {}),
    name, grade, schoolYear,
    active: true,
    studentIds: [],
    createdAt: now,
    updatedAt: now
  };
  // Project membership is written in the CANONICAL multi-project shape (programCodes[]; [] = no project).
  // The legacy scalar `programCode` is never written for new documents — it stays readable through
  // class-programs.getClassProgramCodes for historical classrooms only (no migration).
  const code = String(programCode || "").trim();
  doc.programCodes = code ? [code] : [];
  // Tadris+ TU1 — only a tutoring class stores its type; a regular class keeps the exact pre-TU1 document shape.
  applyClassType(doc, classType === "tutoring" ? "tutoring" : "regular");
  return doc;
}

// Tadris+ P5-B2 — the class edit and the class lifecycle are shared by the teacher's route (below) and the owner's
// (owner-classes.js): the SAME CAS write, the SAME archived-class rule and the SAME pending-grading guards (Phase S.1, QA2-8).
// `record(event)` receives the audit event without its actor (each route adds its own); every other effect is identical.
async function updateClassLabels(container, classId, input, { mut, record }) {
  const fields = normalizeClassFields(input);
  if (!fields.ok) return { status: 400, jsonBody: { ok: false, error: fields.error } };
  let before = null;
  let updated = null;
  try {
    updated = await mut(container, CLASS_PREFIX + classId + ".json", current => {
      if (!current) { const notFound = new Error("الصف غير موجود."); notFound.httpStatus = 404; throw notFound; }
      if (normalizeClassStatus(current) === "archived") { const blocked = new Error("الصف مؤرشف — فعّله أولًا لتعديل بياناته."); blocked.httpStatus = 403; throw blocked; }
      before = { name: String(current.name || ""), grade: String(current.grade || ""), schoolYear: String(current.schoolYear || "") };
      const next = fields.value;
      if (before.name === next.name && before.grade === next.grade && before.schoolYear === next.schoolYear) throw new NoChange(current);
      return { ...current, ...next, updatedAt: new Date().toISOString() };
    });
  } catch (mutateError) {
    if (mutateError instanceof NoChange) updated = null;
    else if (mutateError instanceof StorageConflictError) return { status: 503, jsonBody: { ok: false, error: CONFLICT_MESSAGE } };
    else if (mutateError?.httpStatus) return { status: mutateError.httpStatus, jsonBody: { ok: false, error: mutateError.message } };
    else throw mutateError;
  }
  if (updated) {
    const changed = ["name", "grade", "schoolYear"].filter(k => before[k] !== String(updated[k] || ""));
    await record({ action: "class.update", targetType: "class", targetId: classId, targetLabel: String(updated.name || ""), details: { fields: changed, previousName: before.name } });
  }
  return { status: 200, jsonBody: { ok: true, classId, changed: Boolean(updated), ...fields.value } };
}

async function changeClassLifecycle(container, classId, action, { mut, ls, record, actor, deps = {}, obs = null }) {
  const blobName = CLASS_PREFIX + classId + ".json";
  // H1-4: off → exactly `ls(container, USER_PREFIX)`; shadow / on → through the member index (with the full read as its fallback)
  const memberDocs = () => (memberIndexReads.isOff(deps) ? ls(container, USER_PREFIX) : memberIndexReads.classUserDocs(container, { read: memberIndexReads.READS.ARCHIVE_CHECK, classIds: [classId], populations: ["membership"], fullScan: () => ls(container, USER_PREFIX), deps, obs }));

  // Phase S.1 (AGENTS.md §10) — an archived class takes its members' open attempts out of reach (submissions are
  // refused) and its pending results out of the day's follow-up: refused while a CURRENT member has such work.
  if (action !== "unarchive" && isSafeId(classId)) {
    const memberIds = canonicalMemberIds(await memberDocs(), classId);
    const pending = memberIds.length ? await pendingForClassMembers(createPendingGradingReader(container), classId, memberIds) : 0;
    if (pending > 0) return { status: 409, jsonBody: { ok: false, code: "PENDING_GRADING", pendingCount: pending, error: pendingClassMessage(action, pending) } };
  }

  let updatedClassroom = null, beforeLifecycle = null;
  const lifecycleNow = new Date().toISOString();
  try {
    updatedClassroom = await mut(container, blobName, current => {
      if (!current) { const notFound = new Error("الصف غير موجود."); notFound.httpStatus = 404; throw notFound; }
      beforeLifecycle = current;
      return applyClassLifecycleAction(current, action, { actor, now: lifecycleNow });
    });
  } catch (mutateError) {
    if (mutateError instanceof StorageConflictError) return { status: 503, jsonBody: { ok: false, error: CONFLICT_MESSAGE } };
    if (mutateError?.httpStatus) return { status: mutateError.httpStatus, jsonBody: { ok: false, error: mutateError.message } };
    throw mutateError;
  }
  // QA2-8 — the archive and a student's startAttempt write different documents: re-check pending work AFTER the archive committed.
  // An attempt started in the meantime is now visible here: the archive is withdrawn (its own lifecycle fields restored, only if
  // nothing changed them since) and refused like the pre-check. The start side re-reads the class after it commits, so at least one
  // side sees the other.
  if (action !== "unarchive" && isSafeId(classId) && beforeLifecycle) {
    const memberIds = canonicalMemberIds(await memberDocs(), classId);
    const pendingAfter = memberIds.length ? await pendingForClassMembers(createPendingGradingReader(container), classId, memberIds) : 0;
    if (pendingAfter > 0) {
      const LIFECYCLE = ["status", "active", "archivedAt", "archivedBy", "archiveReason", "graduationYear", "updatedAt"];
      await mut(container, blobName, cur => {
        if (!cur || cur.archivedAt !== lifecycleNow) return cur;
        const next = { ...cur };
        for (const k of LIFECYCLE) { if (Object.prototype.hasOwnProperty.call(beforeLifecycle, k)) next[k] = beforeLifecycle[k]; else delete next[k]; }
        return next;
      });
      return { status: 409, jsonBody: { ok: false, code: "PENDING_GRADING", pendingCount: pendingAfter, error: pendingClassMessage(action, pendingAfter) } };
    }
  }

  await record({
    action: action === "unarchive" ? "class.unarchive" : action === "graduateandarchive" ? "class.graduate" : "class.archive",
    targetType: "class",
    targetId: classId,
    targetLabel: updatedClassroom.name || "",
    ...(updatedClassroom.graduationYear ? { details: { graduationYear: updatedClassroom.graduationYear } } : {})
  });

  return {
    status: 200,
    jsonBody: {
      ok: true,
      active: updatedClassroom.active,
      status: normalizeClassStatus(updatedClassroom),
      archivedAt: updatedClassroom.archivedAt || "",
      archiveReason: updatedClassroom.archiveReason || "",
      graduationYear: updatedClassroom.graduationYear || ""
    }
  };
}

// `deps` is an optional dependency-injection seam for unit tests (production passes nothing, so the real
// implementations are used). It does not change runtime behavior.
async function handler(request, deps = {}, obs = null) {
  const authFn = requireTeacherSession;
  const getC = deps.getContainer || getContainer;
  const dl = deps.downloadJsonOrNull || downloadJsonOrNull;
  const up = deps.uploadJson || uploadJson;
  const mut = deps.mutateJsonWithRetry || mutateJsonWithRetry;
  // Phase S.2 — the class guards read the users through the shared ETag-verified cache (the documents are as current as a
  // plain listing: an unchanged ETag is the only reuse). deps.listJson stays the test seam.
  const ls = deps.listJson || loadDocs;
  // Audit is secondary — a recorder failure must never fail the class mutation (Roadmap #19). The real
  // recordAuditEvent already swallows; this wrapper extends the guarantee to any injected recorder.
  const rawRec = deps.recordAuditEvent || recordAuditEvent;
  const rec = async (c, ev) => { try { await rawRec(c, ev); } catch { /* audit is secondary */ } };
  try {
    const auth = await authFn(request, deps);
    if (!auth.ok) return auth.response;
    const container = deps.container || getC();
    const tenant = tenantOf(auth.user);

    if (request.method === "GET") {
      const capabilityDenial = await requireCapability(auth, "manage-classrooms.js", "GET", deps, obs);   // Tadris+ P3-B
      if (capabilityDenial) return capabilityDenial;
      return { status: 200, jsonBody: { ok: true, classes: await listClasses(container, deps.downloadJsonOrNull ? dl : null, tenant) } };
    }

    let body = {};
    try { body = await request.json(); } catch { body = {}; }
    const action = String(body?.action || "create").trim().toLowerCase();
    const capabilityDenial = await requireCapability(auth, "manage-classrooms.js", action, deps, obs);   // Tadris+ P3-B
    if (capabilityDenial) return capabilityDenial;

    // Every action on an existing class names it by a SAFE id (checked before any storage read).
    if (action !== "create" && body?.classId !== undefined && body?.classId !== null && String(body.classId).trim() !== "" && !isSafeId(String(body.classId).trim())) {
      return { status: 400, jsonBody: { ok: false, error: "معرّف الصف غير صالح." } };
    }

    // Phase 21G.0 — every action on an existing class acts only on the teacher's own (or a shared pre-tenancy) class; another
    // teacher's class is reported exactly like a missing one. (ownerId changes only through the owner's class transfer, P5-B3a.)
    if (action !== "create" && tenant) {
      const targetId = String(body?.classId || "").trim();
      const target = targetId ? await dl(container, CLASS_PREFIX + targetId + ".json") : null;
      if (targetId && (!target || !canAccessDocument(target, tenant) || (target.classId !== undefined && String(target.classId) !== targetId))) return { status: 404, jsonBody: { ok: false, error: "الصف غير موجود." } };
    }

    if (action === "create") {
      const fields = normalizeClassFields(body);
      if (!fields.ok) return { status: 400, jsonBody: { ok: false, error: fields.error } };
      const { name, grade, schoolYear } = fields.value;
      const programCode = String(body?.programCode || "").trim();
      if (!programCodeAccepted(programCode)) return { status: 400, jsonBody: { ok: false, error: "مشروع غير مدعوم." } };
      const type = parseClassType(body?.classType);   // Tadris+ TU1: omitted = regular; an unknown value is refused
      if (!type.ok) return { status: 400, jsonBody: { ok: false, code: "CLASS_TYPE_INVALID", error: type.error } };

      if (body?.requestKey !== undefined && body?.requestKey !== null && !classIdForRequestKey(body.requestKey, tenant)) {
        return { status: 400, jsonBody: { ok: false, error: "مفتاح الطلب غير صالح." } };
      }
      const keyedId = classIdForRequestKey(body?.requestKey, tenant);
      const now = new Date().toISOString();
      // SK1 — the owning teacher's school, from their stored account (never the request); none for a session without one.
      const schoolStamp = tenant ? await schoolStampForTeacher(container, auth.user, deps, obs) : null;
      const classroom = buildNewClassroomDocument({ name, grade, schoolYear, programCode, classType: type.value }, now, tenant, keyedId, schoolStamp);
      const classId = classroom.classId;
      if (keyedId) {
        try { await memberIndex.createClass(container, classId, classroom, () => (deps.uploadJsonConditional || uploadJsonConditional)(container, CLASS_PREFIX + classId + ".json", classroom, null), { deps }); }
        catch (e) {
          if (!isConcurrencyConflict(e)) throw e;
          // The same submission already created this class: answer with it, write and audit nothing.
          const existing = await dl(container, CLASS_PREFIX + classId + ".json");
          if (!existing || !canAccessDocument(existing, tenant)) throw e;
          const codes = getClassProgramCodes(existing);
          return {
            status: 200,
            jsonBody: { ok: true, duplicate: true, classroom: { classId, name: existing.name, grade: existing.grade, schoolYear: existing.schoolYear, programCodes: codes, programCode: codes[0] || "", classType: classTypeOf(existing), active: existing.active !== false, studentCount: Array.isArray(existing.studentIds) ? existing.studentIds.length : 0, createdAt: existing.createdAt } }
          };
        }
      }
      else await memberIndex.createClass(container, classId, classroom, () => up(container, CLASS_PREFIX + classId + ".json", classroom), { deps });
      // Roadmap #19: audit the class creation (high-value lifecycle mutation).
      const programCodes = getClassProgramCodes(classroom);
      await rec(container, { actor: auth.user?.sub, action: "class.create", targetType: "class", targetId: classId, targetLabel: name, details: { grade, schoolYear, ...(programCodes.length ? { programCodes } : {}), ...(type.value === "tutoring" ? { classType: "tutoring" } : {}) } });
      return {
        status: 200,
        // programCodes is canonical; programCode is kept (first code or "") only for older clients of this response.
        jsonBody: { ok: true, classroom: { classId, name, grade, schoolYear, programCodes, programCode: programCodes[0] || "", classType: type.value, active: true, studentCount: 0, createdAt: now } }
      };
    }

    // Class details edit (name / grade / school year). CAS-protected; touches ONLY these labels + updatedAt (roster,
    // lifecycle, projects and learning materials untouched). An archived class is read-only (403), like every other
    // class mutation except the lifecycle itself. Idempotent: unchanged values write and audit nothing.
    if (action === "update") {
      const classId = String(body?.classId || "").trim();
      if (!classId) return { status: 400, jsonBody: { ok: false, error: "classId is required." } };
      return await updateClassLabels(container, classId, body, { mut, record: ev => rec(container, { actor: auth.user?.sub, ...ev }) });
    }

    // Tadris+ TU1 — setClassType {classId, classType}: «صف عادي» ↔ «تعليم فردي», in both directions. CAS-protected; touches ONLY
    // classType + updatedAt (roster, lifecycle, projects, materials untouched). Nothing else is deleted: a tutoring class turned regular
    // keeps its lessons in storage (unreachable until it is turned back). An archived class is read-only (403). Idempotent: the
    // current type writes and audits nothing. A missing or unknown type is refused (400), never defaulted.
    if (action === "setclasstype") {
      const classId = String(body?.classId || "").trim();
      if (!classId) return { status: 400, jsonBody: { ok: false, error: "classId is required." } };
      const type = parseClassType(body?.classType, { allowMissing: false });
      if (!type.ok) return { status: 400, jsonBody: { ok: false, code: "CLASS_TYPE_INVALID", error: type.error } };
      let changed = false, before = "regular";
      try {
        const updated = await mut(container, CLASS_PREFIX + classId + ".json", current => {
          if (!current) { const notFound = new Error("الصف غير موجود."); notFound.httpStatus = 404; throw notFound; }
          if (normalizeClassStatus(current) === "archived") { const blocked = new Error("الصف مؤرشف — لا يمكن تغيير نوعه."); blocked.httpStatus = 403; throw blocked; }
          before = classTypeOf(current); changed = before !== type.value;
          if (!changed) throw new NoChange(current);
          applyClassType(current, type.value);
          current.updatedAt = new Date().toISOString();
          return current;
        });
        await rec(container, { actor: auth.user?.sub, action: "class.setType", targetType: "class", targetId: classId, targetLabel: String(updated.name || ""), details: { from: before, to: type.value } });
        return { status: 200, jsonBody: { ok: true, classType: classTypeOf(updated) } };
      } catch (mutateError) {
        if (mutateError instanceof NoChange) return { status: 200, jsonBody: { ok: true, classType: classTypeOf(mutateError.document), unchanged: true } };
        if (mutateError instanceof StorageConflictError) return { status: 503, jsonBody: { ok: false, error: CONFLICT_MESSAGE } };
        if (mutateError?.httpStatus) return { status: mutateError.httpStatus, jsonBody: { ok: false, error: mutateError.message } };
        throw mutateError;
      }
    }

    // Tadris+ O4 — setLabMode {classId, labMode}: «وضع مختبر المدرسة» on / off (docs/enterprise-school-lab-mode-o4.md). The same rules as
    // setClassType: CAS-protected; touches ONLY labMode + updatedAt; an archived class is read-only (403); the current value writes and
    // audits nothing; a missing or non-boolean value is refused (400), never defaulted. Off removes the field (the pre-O4 document).
    if (action === "setlabmode") {
      const classId = String(body?.classId || "").trim();
      if (!classId) return { status: 400, jsonBody: { ok: false, error: "classId is required." } };
      const wanted = parseLabMode(body?.labMode);
      if (!wanted.ok) return { status: 400, jsonBody: { ok: false, code: "LAB_MODE_INVALID", error: wanted.error } };
      let before = false;
      try {
        const updated = await mut(container, CLASS_PREFIX + classId + ".json", current => {
          if (!current) { const notFound = new Error("الصف غير موجود."); notFound.httpStatus = 404; throw notFound; }
          if (normalizeClassStatus(current) === "archived") { const blocked = new Error("الصف مؤرشف — لا يمكن تغيير إعداداته."); blocked.httpStatus = 403; throw blocked; }
          before = labModeOf(current);
          if (before === wanted.value) throw new NoChange(current);
          applyLabMode(current, wanted.value);
          current.updatedAt = new Date().toISOString();
          return current;
        });
        await rec(container, { actor: auth.user?.sub, action: "class.setLabMode", targetType: "class", targetId: classId, targetLabel: String(updated.name || ""), details: { from: before, to: wanted.value } });
        return { status: 200, jsonBody: { ok: true, classId, labMode: labModeOf(updated) } };
      } catch (mutateError) {
        if (mutateError instanceof NoChange) return { status: 200, jsonBody: { ok: true, classId, labMode: labModeOf(mutateError.document), unchanged: true } };
        if (mutateError instanceof StorageConflictError) return { status: 503, jsonBody: { ok: false, error: CONFLICT_MESSAGE } };
        if (mutateError?.httpStatus) return { status: mutateError.httpStatus, jsonBody: { ok: false, error: mutateError.message } };
        throw mutateError;
      }
    }

    // H7-3a — setAssistant {classId, enabled}: the student assistant for this class on / off (owner decision H7-ق1; capability
    // learning.assistant.use, a paid service the owner grants by name, asked above at the dispatch point; the class is the teacher's
    // own — tenancy above). ON needs the school's consent recorded by the owner for the school stamped on the class (H7-ق5): without it
    // 409 ASSISTANT_CONSENT_MISSING, and a consent that cannot be read is 503 — nothing is written. OFF never needs a consent. Every
    // change is recorded in the audit log BEFORE it is written (strict: no record → 503, nothing changes). The same storage rules as
    // setLabMode: CAS on the class document, ONLY assistantEnabled + updatedAt are touched, an archived class is read-only (403), the
    // current value writes and records nothing, and a missing or non-boolean value is refused (400). The switch alone opens nothing for a
    // student: the switch, the consent and the capability are checked again on every request by the class gate
    // (lib/assistant/class-access.js), and the exam lock (lib/assistant/exam-lock.js) by the student route (H7-3b).
    if (action === "setassistant") {
      const classId = String(body?.classId || "").trim();
      if (!classId) return { status: 400, jsonBody: { ok: false, error: "classId is required." } };
      const wanted = parseAssistantEnabled(body?.enabled);
      if (!wanted.ok) return { status: 400, jsonBody: { ok: false, code: "ASSISTANT_SWITCH_INVALID", error: wanted.error } };
      const current = await dl(container, CLASS_PREFIX + classId + ".json");
      if (!current || typeof current !== "object" || Array.isArray(current)) return { status: 404, jsonBody: { ok: false, error: "الصف غير موجود." } };
      if (normalizeClassStatus(current) === "archived") return { status: 403, jsonBody: { ok: false, error: "الصف مؤرشف — لا يمكن تغيير إعداداته." } };
      const before = assistantEnabledOf(current);
      if (before === wanted.value) return { status: 200, jsonBody: { ok: true, classId, assistantEnabled: before, unchanged: true } };
      if (wanted.value) {
        let gap;
        try { gap = await classConsentGap(container, current, { downloadJsonOrNull: dl }); }
        catch { obs?.logWarn?.("assistant.consent.unavailable", { action }); return { status: 503, jsonBody: { ok: false, code: "ASSISTANT_UNAVAILABLE", error: "تعذّر التحقق من موافقة المدرسة حاليًا. حاول مرة أخرى." } }; }
        if (gap) return { status: 409, jsonBody: { ok: false, code: "ASSISTANT_CONSENT_MISSING", reason: gap, error: "لا يمكن تفعيل المساعد التعليمي لهذا الصف قبل أن تسجّل إدارة المنصة موافقة المدرسة (مع إبلاغ الأهل)." } };
      }
      try { await (deps.recordAuditEventStrict || recordAuditEventStrict)(container, { actor: auth.user?.sub, action: "class.setAssistant", targetType: "class", targetId: classId, targetLabel: String(current.name || ""), details: { from: before, to: wanted.value } }); }
      catch { obs?.logWarn?.("assistant.switch.audit_unavailable", { action }); return { status: 503, jsonBody: { ok: false, code: "AUDIT_UNAVAILABLE", error: "تعذّر تسجيل التغيير في السجل، فلم يُحفظ. حاول مرة أخرى." } }; }
      try {
        const updated = await mut(container, CLASS_PREFIX + classId + ".json", doc => {
          if (!doc) { const notFound = new Error("الصف غير موجود."); notFound.httpStatus = 404; throw notFound; }
          if (normalizeClassStatus(doc) === "archived") { const blocked = new Error("الصف مؤرشف — لا يمكن تغيير إعداداته."); blocked.httpStatus = 403; throw blocked; }
          if (assistantEnabledOf(doc) === wanted.value) throw new NoChange(doc);
          applyAssistantEnabled(doc, wanted.value);
          doc.updatedAt = new Date().toISOString();
          return doc;
        });
        return { status: 200, jsonBody: { ok: true, classId, assistantEnabled: assistantEnabledOf(updated) } };
      } catch (mutateError) {
        if (mutateError instanceof NoChange) return { status: 200, jsonBody: { ok: true, classId, assistantEnabled: assistantEnabledOf(mutateError.document), unchanged: true } };
        if (mutateError instanceof StorageConflictError) return { status: 503, jsonBody: { ok: false, error: CONFLICT_MESSAGE } };
        if (mutateError?.httpStatus) return { status: mutateError.httpStatus, jsonBody: { ok: false, error: mutateError.message } };
        throw mutateError;
      }
    }

    // Modern multi-project action, and the legacy single-project setProgram kept as a thin wrapper
    // (setProgram("899373") -> ["899373"]; setProgram("") -> []). Both write the modern programCodes[]
    // canonical field and drop the legacy programCode so no stale logic depends on it.
    if (action === "setprograms" || action === "setprogram") {
      const classId = String(body?.classId || "").trim();
      if (!classId) return { status: 400, jsonBody: { ok: false, error: "classId is required." } };
      let nextCodes, baseCodes = null;
      try {
        nextCodes = action === "setprogram"
          ? validateProgramCodes([String(body?.programCode || "").trim()].filter(Boolean))
          : validateProgramCodes(body?.programCodes);
        // QA-7 — `baseProgramCodes` = the list this page started from. With it the request is applied as a CHANGE (codes it
        // added / removed) to the CURRENT stored list, so two teachers enrolling the class in different projects at the same
        // time both keep their enrollment. Without it (a bundle cached from before QA-7) the list is set as before.
        if (action !== "setprogram" && body?.baseProgramCodes !== undefined) {
          if (!Array.isArray(body.baseProgramCodes)) { const bad = new Error("قائمة المشاريع الأساسية غير صالحة."); bad.httpStatus = 400; throw bad; }
          baseCodes = normalizeProgramCodes(body.baseProgramCodes);
        }
      } catch (e) {
        return { status: e.httpStatus || 400, jsonBody: { ok: false, error: e.message } };
      }

      let updatedLabel = "";
      try {
        const updated = await mut(container, CLASS_PREFIX + classId + ".json", current => {
          if (!current) { const notFound = new Error("الصف غير موجود."); notFound.httpStatus = 404; throw notFound; }
          if (!programChangeAllowed(current)) { const blocked = new Error("الصف مؤرشف — لا يمكن تعديل مشاريعه."); blocked.httpStatus = 403; throw blocked; }
          if (baseCodes) {
            const added = nextCodes.filter(c => !baseCodes.includes(c)), removed = baseCodes.filter(c => !nextCodes.includes(c));
            const stored = getClassProgramCodes(current);
            current.programCodes = [...stored.filter(c => !removed.includes(c)), ...added.filter(c => !stored.includes(c))];
          } else current.programCodes = nextCodes;   // canonical modern field
          delete current.programCode;         // stop relying on the legacy field once migrated
          current.updatedAt = new Date().toISOString();
          return current;
        });
        updatedLabel = String(updated.name || "");
        // Roadmap #19: audit the project/program change (persistent class mutation, previously uncovered).
        await rec(container, { actor: auth.user?.sub, action: "class.setPrograms", targetType: "class", targetId: classId, targetLabel: updatedLabel, details: { programCodes: getClassProgramCodes(updated) } });
        return { status: 200, jsonBody: { ok: true, programCodes: getClassProgramCodes(updated) } };
      } catch (mutateError) {
        if (mutateError instanceof StorageConflictError) return { status: 503, jsonBody: { ok: false, error: CONFLICT_MESSAGE } };
        if (mutateError?.httpStatus) return { status: mutateError.httpStatus, jsonBody: { ok: false, error: mutateError.message } };
        throw mutateError;
      }
    }

    // Class Learning Materials — setLearningCourseModules: attach the course to the class if needed, then set
    // EXACTLY which of its modules are published to students (moduleIds:[] = attached, nothing released). Ids are
    // validated against the SERVER registry (unknown course/module → 400, skeleton modules are unknown here),
    // de-duplicated and canonicalized into content order. CAS-protected; touches ONLY learningMaterials +
    // updatedAt (projects, roster, lifecycle fields untouched). Archived class → 403. Audited.
    if (action === "setlearningcoursemodules") {
      const classId = String(body?.classId || "").trim();
      const courseId = String(body?.courseId || "").trim();
      if (!classId) return { status: 400, jsonBody: { ok: false, error: "classId is required." } };
      if (!courseId) return { status: 400, jsonBody: { ok: false, error: "courseId is required." } };
      let moduleIds;
      try {
        moduleIds = validateLearningModuleIds(courseId, body?.moduleIds);
      } catch (e) {
        return { status: e.httpStatus || 400, jsonBody: { ok: false, error: e.message } };
      }
      // Tadris+ P5-A — releasing a course to a class needs the course published and within this teacher's entitlement.
      // (Removing a course from a class is always allowed.)
      const courseDecision = await teacherCourseDecision(container, auth.user, courseId, deps);
      if (!courseDecision.ok) return courseRefusal(courseDecision, { teacher: true });
      try {
        let newlyPublished = [];
        const updated = await mut(container, CLASS_PREFIX + classId + ".json", current => {
          if (!current) { const notFound = new Error("الصف غير موجود."); notFound.httpStatus = 404; throw notFound; }
          if (!learningMaterialsChangeAllowed(current)) { const blocked = new Error("الصف مؤرشف — لا يمكن تعديل مواده التعليمية."); blocked.httpStatus = 403; throw blocked; }
          // Phase 6D — the AUTHORITATIVE previous publication (of the version this CAS attempt commits over) vs the next.
          const before = new Set(getVisibleLearningModuleIds(current, courseId));
          const next = setClassLearningCourseModules(current, courseId, moduleIds);
          newlyPublished = getVisibleLearningModuleIds(next, courseId).filter(id => !before.has(id));
          next.updatedAt = new Date().toISOString();
          return next;
        });
        // Phase 6D — one class notification per module NEWLY added to the published set (already-published, hidden or
        // unchanged modules notify nothing). Only ids are stored; titles come from the registry at read time and a module
        // hidden again drops out of the students' projection. Secondary: never fails the publication.
        for (const moduleId of newlyPublished) {
          await recordEventSafely(container, { scope: "class", classId, type: "learning_module_published", dedupeKey: "module:" + courseId + ":" + moduleId + ":" + updated.updatedAt, data: { courseId, moduleId } }, deps, obs);
        }
        const learningMaterials = getClassLearningMaterials(updated);
        await rec(container, { actor: auth.user?.sub, action: "class.learningMaterials.setModules", targetType: "class", targetId: classId, targetLabel: String(updated.name || ""), details: { courseId, moduleIds } });
        return { status: 200, jsonBody: { ok: true, classId, learningMaterials } };
      } catch (mutateError) {
        if (mutateError instanceof StorageConflictError) return { status: 503, jsonBody: { ok: false, error: CONFLICT_MESSAGE } };
        if (mutateError?.httpStatus) return { status: mutateError.httpStatus, jsonBody: { ok: false, error: mutateError.message } };
        throw mutateError;
      }
    }

    // 899371 enrichment P13 (decision D1) — setLearningCourseReleases: set EXACTLY which modules of an ATTACHED course have their BOOK
    // solutions and output tracers open to this class's students (moduleIds:[] = all closed). Only a course with a solutions release
    // (registry) and only when it is attached; ids validated against the server registry. The publication is untouched (a released
    // module stays closed while it is hidden: the gate needs both). CAS-protected; archived class → 403. Audited with the ids opened
    // and closed. Same capability as publishing (learning.module.release).
    if (action === "setlearningcoursereleases") {
      const classId = String(body?.classId || "").trim();
      const courseId = String(body?.courseId || "").trim();
      if (!classId) return { status: 400, jsonBody: { ok: false, error: "classId is required." } };
      if (!courseId) return { status: 400, jsonBody: { ok: false, error: "courseId is required." } };
      if (!courseHasSolutionRelease(courseId)) return { status: 400, jsonBody: { ok: false, error: "لا حلول قابلة للفتح في هذه المادة." } };
      let moduleIds;
      try {
        moduleIds = validateLearningModuleIds(courseId, body?.moduleIds);
      } catch (e) {
        return { status: e.httpStatus || 400, jsonBody: { ok: false, error: e.message } };
      }
      const courseDecision = await teacherCourseDecision(container, auth.user, courseId, deps);
      if (!courseDecision.ok) return courseRefusal(courseDecision, { teacher: true });
      try {
        let before = [], after = [];
        const updated = await mut(container, CLASS_PREFIX + classId + ".json", current => {
          if (!current) { const notFound = new Error("الصف غير موجود."); notFound.httpStatus = 404; throw notFound; }
          if (!learningMaterialsChangeAllowed(current)) { const blocked = new Error("الصف مؤرشف — لا يمكن تعديل مواده التعليمية."); blocked.httpStatus = 403; throw blocked; }
          if (!getClassLearningMaterials(current).some(e => e.courseId === courseId)) { const unattached = new Error("أضف المادة إلى الصف أولًا."); unattached.httpStatus = 400; throw unattached; }
          before = getReleasedLearningModuleIds(current, courseId);
          const next = setClassLearningCourseReleases(current, courseId, moduleIds);
          after = getReleasedLearningModuleIds(next, courseId);
          next.updatedAt = new Date().toISOString();
          return next;
        });
        const learningMaterials = getClassLearningMaterials(updated);
        await rec(container, { actor: auth.user?.sub, action: "class.learningMaterials.setReleases", targetType: "class", targetId: classId, targetLabel: String(updated.name || ""),
          details: { courseId, moduleIds: after, opened: after.filter(id => !before.includes(id)), closed: before.filter(id => !after.includes(id)) } });
        return { status: 200, jsonBody: { ok: true, classId, learningMaterials } };
      } catch (mutateError) {
        if (mutateError instanceof StorageConflictError) return { status: 503, jsonBody: { ok: false, error: CONFLICT_MESSAGE } };
        if (mutateError?.httpStatus) return { status: mutateError.httpStatus, jsonBody: { ok: false, error: mutateError.message } };
        throw mutateError;
      }
    }

    // Visual lab V27 — setLearningTraceColumns: the trace-table columns the class's teacher keeps with ONE C# example of the book
    // (docs/enterprise-csharp-book-trace-columns.md §2): `example` = "<pageId>/<blockId>", which must be a C# code block of this course's
    // content; `specs` read by the SAME strict reader as the page (readExampleSpecs), or null to drop them. Only for an ATTACHED course the
    // teacher may use (P5-A). CAS-protected; archived class → 403; at most 60 examples per book per class. Audited with ids and counts only
    // (never an expression's text). Same capability as the book's tools (learning.module.release). Nothing about any student is stored.
    if (action === "setlearningtracecolumns") {
      const classId = String(body?.classId || "").trim();
      const courseId = String(body?.courseId || "").trim();
      const example = body ? body.example : undefined;
      if (!classId) return { status: 400, jsonBody: { ok: false, error: "classId is required." } };
      if (!courseId) return { status: 400, jsonBody: { ok: false, error: "courseId is required." } };
      if (!okExampleKey(example)) return { status: 400, jsonBody: { ok: false, code: "EXAMPLE_INVALID", error: "example is required: \"<pageId>/<blockId>\"." } };
      const raw = body ? body.specs : undefined;
      if (raw === undefined) return { status: 400, jsonBody: { ok: false, error: "specs is required (null drops the example's columns)." } };
      let specs = null;
      if (raw !== null) {
        specs = readExampleSpecs(raw);
        if (!specs) return { status: 400, jsonBody: { ok: false, code: "TRACE_COLUMNS_INVALID", error: "أعمدة جدول التتبّع غير صالحة." } };
      }
      const courseDecision = await teacherCourseDecision(container, auth.user, courseId, deps);
      if (!courseDecision.ok) return courseRefusal(courseDecision, { teacher: true });
      const course = findLearningCourse(courseId);
      if (!course || csharpExampleModule(courseId, course.modules.map(m => m.moduleId), example) === null)
        return { status: 400, jsonBody: { ok: false, code: "EXAMPLE_NOT_FOUND", error: "ليس هذا مثال C# في هذا الكتاب." } };
      try {
        let before, after;
        const updated = await mut(container, CLASS_PREFIX + classId + ".json", current => {
          if (!current) { const notFound = new Error("الصف غير موجود."); notFound.httpStatus = 404; throw notFound; }
          if (!learningMaterialsChangeAllowed(current)) { const blocked = new Error("الصف مؤرشف — لا يمكن تعديل مواده التعليمية."); blocked.httpStatus = 403; throw blocked; }
          if (!getClassLearningMaterials(current).some(e => e.courseId === courseId)) { const unattached = new Error("أضف المادة إلى الصف أولًا."); unattached.httpStatus = 400; throw unattached; }
          before = getClassLearningTraceColumns(current, courseId)?.[example];
          let next;
          try { next = setClassLearningTraceColumns(current, courseId, example, specs); }
          catch { const full = new Error("بلغت أعمدة الجدول المحفوظة حدّها في هذا الكتاب (60 مثالًا)."); full.httpStatus = 400; throw full; }
          after = getClassLearningTraceColumns(next, courseId)?.[example];
          next.updatedAt = new Date().toISOString();
          return next;
        });
        const learningMaterials = getClassLearningMaterials(updated);
        await rec(container, { actor: auth.user?.sub, action: "class.learningMaterials.setTraceColumns", targetType: "class", targetId: classId, targetLabel: String(updated.name || ""),
          details: { courseId, example, before: before ? before.length : 0, after: after ? after.length : 0 } });
        return { status: 200, jsonBody: { ok: true, classId, learningMaterials } };
      } catch (mutateError) {
        if (mutateError instanceof StorageConflictError) return { status: 503, jsonBody: { ok: false, error: CONFLICT_MESSAGE } };
        if (mutateError?.httpStatus) return { status: mutateError.httpStatus, jsonBody: { ok: false, error: mutateError.message } };
        throw mutateError;
      }
    }

    // Phase T11 — setLearningCourseTools: the student tools the BOOK offers this class's students (docs/enterprise-student-tools-t.md §18).
    // `studentTools` is a version-1 spec checked by validateBookStudentTools (no sections, no formula sheet; [] = tools off), or null to go
    // back to the book's built-in set. Only for an ATTACHED course the teacher may use (P5-A). CAS-protected; archived class → 403. Audited
    // with the tool ids only. Same capability as publishing (learning.module.release). Nothing about any student is stored or read.
    if (action === "setlearningcoursetools") {
      const classId = String(body?.classId || "").trim();
      const courseId = String(body?.courseId || "").trim();
      if (!classId) return { status: 400, jsonBody: { ok: false, error: "classId is required." } };
      if (!courseId) return { status: 400, jsonBody: { ok: false, error: "courseId is required." } };
      const raw = body ? body.studentTools : undefined;
      if (raw === undefined) return { status: 400, jsonBody: { ok: false, error: "studentTools is required (null restores the book's tools)." } };
      let spec = null;
      if (raw !== null) {
        const v = validateBookStudentTools(raw);
        if (!v.ok) return { status: 400, jsonBody: { ok: false, code: "STUDENT_TOOLS_INVALID", error: v.issues[0] ? v.issues[0].message : "إعدادات أدوات الكتاب غير صالحة.", issues: v.issues.slice(0, 10) } };
        spec = v.value;
      }
      const courseDecision = await teacherCourseDecision(container, auth.user, courseId, deps);
      if (!courseDecision.ok) return courseRefusal(courseDecision, { teacher: true });
      try {
        let before, after;
        const updated = await mut(container, CLASS_PREFIX + classId + ".json", current => {
          if (!current) { const notFound = new Error("الصف غير موجود."); notFound.httpStatus = 404; throw notFound; }
          if (!learningMaterialsChangeAllowed(current)) { const blocked = new Error("الصف مؤرشف — لا يمكن تعديل مواده التعليمية."); blocked.httpStatus = 403; throw blocked; }
          if (!getClassLearningMaterials(current).some(e => e.courseId === courseId)) { const unattached = new Error("أضف المادة إلى الصف أولًا."); unattached.httpStatus = 400; throw unattached; }
          before = getClassLearningCourseTools(current, courseId);
          const next = setClassLearningCourseTools(current, courseId, spec);
          after = getClassLearningCourseTools(next, courseId);
          next.updatedAt = new Date().toISOString();
          return next;
        });
        const learningMaterials = getClassLearningMaterials(updated);
        const ids = t => (t ? t.tools.map(x => x.id) : null);   // null = the book's built-in set
        await rec(container, { actor: auth.user?.sub, action: "class.learningMaterials.setTools", targetType: "class", targetId: classId, targetLabel: String(updated.name || ""),
          details: { courseId, before: ids(before), after: ids(after) } });
        return { status: 200, jsonBody: { ok: true, classId, learningMaterials } };
      } catch (mutateError) {
        if (mutateError instanceof StorageConflictError) return { status: 503, jsonBody: { ok: false, error: CONFLICT_MESSAGE } };
        if (mutateError?.httpStatus) return { status: mutateError.httpStatus, jsonBody: { ok: false, error: mutateError.message } };
        throw mutateError;
      }
    }

    // Class Learning Materials — removeLearningCourse: detach the course (and its publication list) from THIS
    // class. Content is never deleted; students, assignments and projects are untouched. IDEMPOTENT: removing a
    // course that is not attached is a 200 with removed:false and writes/audits nothing. Archived class → 403.
    if (action === "removelearningcourse") {
      const classId = String(body?.classId || "").trim();
      const courseId = String(body?.courseId || "").trim();
      if (!classId) return { status: 400, jsonBody: { ok: false, error: "classId is required." } };
      if (!courseId) return { status: 400, jsonBody: { ok: false, error: "courseId is required." } };
      let removed = false;
      let updated = null;
      try {
        updated = await mut(container, CLASS_PREFIX + classId + ".json", current => {
          if (!current) { const notFound = new Error("الصف غير موجود."); notFound.httpStatus = 404; throw notFound; }
          if (!learningMaterialsChangeAllowed(current)) { const blocked = new Error("الصف مؤرشف — لا يمكن تعديل مواده التعليمية."); blocked.httpStatus = 403; throw blocked; }
          const result = removeClassLearningCourse(current, courseId);
          if (!result.changed) throw new NoChange(current);   // idempotent no-op: nothing is written
          result.classroom.updatedAt = new Date().toISOString();
          return result.classroom;
        });
        removed = true;
      } catch (mutateError) {
        if (mutateError instanceof NoChange) { updated = mutateError.document; removed = false; }
        else if (mutateError instanceof StorageConflictError) return { status: 503, jsonBody: { ok: false, error: CONFLICT_MESSAGE } };
        else if (mutateError?.httpStatus) return { status: mutateError.httpStatus, jsonBody: { ok: false, error: mutateError.message } };
        else throw mutateError;
      }
      const learningMaterials = getClassLearningMaterials(updated);
      if (removed) await rec(container, { actor: auth.user?.sub, action: "class.learningMaterials.removeCourse", targetType: "class", targetId: classId, targetLabel: String(updated.name || ""), details: { courseId, ...(findLearningCourse(courseId) ? { courseTitle: findLearningCourse(courseId).title } : {}) } });
      return { status: 200, jsonBody: { ok: true, classId, removed, learningMaterials } };
    }

    // Roadmap #25 — reconcileRoster: rebuild ONE class's denormalized studentIds index from the authoritative
    // user documents. Explicit and rare (repair-only), so a full users scan is acceptable here; it is never part
    // of the class listing. Returns counts only — no student data.
    if (action === "reconcileroster") {
      const classId = String(body?.classId || "").trim();
      if (!classId) return { status: 400, jsonBody: { ok: false, error: "classId is required." } };
      const classroom = await dl(container, CLASS_PREFIX + classId + ".json");
      if (!classroom) return { status: 404, jsonBody: { ok: false, error: "الصف غير موجود." } };
      const scanStartedAt = Date.now();
      const memberIds = canonicalMemberIds(memberIndexReads.isOff(deps) ? await ls(container, USER_PREFIX) : await memberIndexReads.classUserDocs(container, { read: memberIndexReads.READS.RECONCILE, classIds: [classId], populations: ["membership"], fullScan: () => ls(container, USER_PREFIX), deps, obs }), classId);
      const result = await reconcileRosterIndex(container, classId, memberIds, { scanStartedAt, obs, operation: "reconcileRoster" });
      if (!result.synced) return { status: 503, jsonBody: { ok: false, error: CONFLICT_MESSAGE } };
      if (result.changed) {
        await rec(container, { actor: auth.user?.sub, action: "class.reconcileRoster", targetType: "class", targetId: classId, targetLabel: String(classroom.name || ""), details: { beforeCount: result.beforeCount, authoritativeCount: result.authoritativeCount, repairedCount: result.repairedCount } });
      }
      return {
        status: 200,
        jsonBody: { ok: true, classId, beforeCount: result.beforeCount, authoritativeCount: result.authoritativeCount, repairedCount: result.repairedCount, changed: result.changed, skipped: result.skipped, rosterSynced: result.synced }
      };
    }

    if (action === "archive" || action === "unarchive" || action === "graduateandarchive") {
      const classId = String(body?.classId || "").trim();
      if (!classId) return { status: 400, jsonBody: { ok: false, error: "classId is required." } };
      return await changeClassLifecycle(container, classId, action, { mut, ls, record: ev => rec(container, { actor: auth.user?.sub, ...ev }), actor: auth.user?.sub, deps, obs });
    }

    return { status: 400, jsonBody: { ok: false, error: "Unsupported classroom action." } };
  } catch (e) {
    obs?.logError("classrooms.manage.error", e);
    return { status: 500, jsonBody: { ok: false, error: "تعذر تنفيذ إجراء الصف حاليًا." } };
  }
}

app.http("manageClassrooms", { methods: ["GET", "POST"], authLevel: "anonymous", route: "classrooms", handler: withObservability("classrooms", handler) });

module.exports = { handler, buildNewClassroomDocument, classIdForRequestKey, programChangeAllowed, programCodeAccepted, learningMaterialsChangeAllowed, normalizeClassFields, updateClassLabels, changeClassLifecycle, CLASS_PREFIX };
