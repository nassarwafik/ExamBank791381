// Generic teacher-side Project Tracker API. Serves ANY project in the registry (currently 794589,
// 899373, 883589) via ?projectCode=. Data-driven:
// summary / students / student / analytics / template (GET) and program.activate / progress.update /
// project.reset / template.update (POST). Storage is namespaced per project (794589 => legacy paths),
// so a write to one project can never touch another. Phase P-9 removed the dedicated project-794589 route:
// this route serves 794589 too, and a GET here never writes (svc.readClassConfig).
// Roadmap #33: the write operations and the class catalogue live in lib/project-tracker/service.js (domain results
// only); this handler owns every status code, message, body shape and audit record.
const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { recordProjectMilestones } = require("../lib/achievement-milestones");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");   // Tadris+ P3-B
// Phase 21G.0 — teacher tenancy: project tracking covers only the teacher's own classes.
const { tenantOf, canAccessDocument, accessibleClassIds, classIdAllowed } = require("../lib/teacher-tenancy");
const { getContainer, downloadJsonOrNull, listJson, StorageConflictError } = require("../lib/platform-storage");
const { recordAuditEvent } = require("../lib/audit-log");
const { normalizeClassStatus } = require("../lib/class-lifecycle");
const { isSupportedProject, getProjectDefinition, getStorageNamespace, getProjectMeta, getSupportedProjects } = require("../lib/project-tracker/registry");
const svc = require("../lib/project-tracker/service");
const examForms = require("../lib/project-tracker/exam-form-service");   // Phase F2
const examReview = require("../lib/project-tracker/exam-form-review-service");   // Phase F3
const examStats = require("../lib/project-tracker/exam-form-stats");
const notices = require("../lib/project-tracker/project-notices");   // Phase PN1 — the student's project notices   // the form's class statistics (numbers only)
const core = require("../lib/project-tracker/core");
const performance = require("../lib/project-tracker/performance");
const { buildProjectEvaluation } = require("../lib/project-tracker/evaluation");
const { SCORE_ERROR, normalizeScore } = require("../lib/project-tracker/score");
const { mapConcurrent, getReadConcurrency } = require("../lib/platform-storage");
const { listUsersForReadViews } = require("../lib/project-tracker/user-directory-cache");
const { isSelfReported } = require("../lib/project-tracker/self-report");
const { validateTemplatePatch } = require("../lib/project-tracker/template-validation");
const analytics = require("../lib/project-tracker/analytics");
const { countReadyStages, countSelfReportedStages } = require("../lib/project-tracker/ready-count");
const { classHasProject } = require("../lib/project-tracker/class-programs");
const { classHasMeaningfulProgress } = require("../lib/project-794589-migration");

const CLASS_PREFIX = "platform/classes/";
const STUDENT_HISTORY_LIMIT = 50;
const CONFLICT_MESSAGE = "حدث تعارض مؤقت أثناء حفظ البيانات. حاول مرة أخرى.";

function studentDetailBody(projectCode, workDef, config, readOnly, student, progress, now) {
  const summary = core.buildStudentSummary(workDef, progress, now);
  return {
    ok: true, readOnly, projectCode,
    student,
    tracks: workDef.tracks,
    summary,
    // Project performance (grade / project Strength / per-stage value) from the ONE calculator — display-only downstream.
    performance: performance.buildProjectPerformanceSummary(workDef, progress, now, summary),
    // Phase 9B — the EVALUATION axis (graded / ungraded active stages, average of graded scores): derived from the
    // same document, additive to the response, never fed into progress / grade / Strength.
    evaluation: buildProjectEvaluation(workDef, progress),
    stages: config.stages,
    groups: config.groups,
    trackWeights: config.trackWeights,
    config: config.config,
    progress: progress ? progress.stages : {},
    // Phase P-2 — the newest STUDENT_HISTORY_LIMIT events only (the profile shows 20; the full log stays in storage and
    // every derived value — evaluation, performance — is computed server-side from the whole document).
    history: progress ? (progress.history || []).slice(-STUDENT_HISTORY_LIMIT) : [],
    nextStages: core.getNextStages(workDef, progress),
    balance: core.getBalanceInsight(summary.trackProgress, workDef)
  };
}

// Phase 9B — narrow score mutations: `score.set` / `score.clear` carry ONLY (studentId, stageId[, score]) and run
// through the SAME canonical pipeline as progress.update (membership → snapshot → active stage → CAS merge of ONE
// stage entry via applyProgressUpdate — the document is never replaced as a whole). A body that also tries to change
// the status or the note is refused (400): a score action never changes the workflow.
const SCORE_ACTIONS = { "score.set": "set", "score.clear": "clear" };
function scoreActionInput(action, body) {
  const studentId = String(body.studentId || "").trim();
  const stageId = String(body.stageId || "").trim();
  if (!studentId || !stageId) return { error: "studentId وstageId مطلوبان." };
  if (body.status !== undefined || body.note !== undefined) return { error: "هذا الإجراء يقبل العلامة فقط." };
  if (SCORE_ACTIONS[action] === "clear") return { studentId, stageId, score: null };
  if (body.score === undefined || body.score === null || body.score === "") return { error: SCORE_ERROR };
  return { studentId, stageId, score: body.score };
}

// Phase P1 — bulk review. ONE decision (a status and/or a score) applied to many (student, stage) pairs of ONE class in
// one request, so the teacher approves a whole stage for the class — or every stage waiting for review — at once instead
// of student by student. Every pair runs through the SAME canonical pipeline as progress.update (membership → snapshot →
// active stage → CAS merge of one stage entry); a pair that fails never blocks the others and is reported per item.
const BULK_MAX_ITEMS = 300;
function bulkInput(body) {
  if (!Array.isArray(body.items) || !body.items.length) return { error: "حدّد طالبًا ومرحلة واحدة على الأقل." };
  if (body.items.length > BULK_MAX_ITEMS) return { error: "عدد العناصر أكبر من الحد المسموح (" + BULK_MAX_ITEMS + ")." };
  if (body.note !== undefined) return { error: "الإجراء الجماعي لا يقبل الملاحظات." };
  const status = body.status === undefined || body.status === null || body.status === "" ? undefined : String(body.status);
  if (status !== undefined && !core.STATUSES.includes(status)) return { error: "حالة المرحلة غير صحيحة." };
  let score;
  if (body.score === null) score = null;
  else if (body.score !== undefined && body.score !== "") {
    if (normalizeScore(body.score) === null) return { error: SCORE_ERROR };
    score = normalizeScore(body.score);
  }
  if (status === undefined && score === undefined) return { error: "حدّد الحالة أو العلامة." };
  const seen = new Set(), items = [];
  for (const raw of body.items) {
    const studentId = String((raw && raw.studentId) || "").trim(), stageId = String((raw && raw.stageId) || "").trim();
    if (!studentId || !stageId) return { error: "studentId وstageId مطلوبان لكل عنصر." };
    const key = studentId + "\u0000" + stageId;
    if (!seen.has(key)) { seen.add(key); items.push({ studentId, stageId }); }
  }
  return { items, status, score };
}

// Phase P4 — the score grid (جدول العلامات). Many (student, stage) pairs of ONE class, each with ITS OWN score (or null =
// clear), in one request. A score write never changes a status (the P1 rule: a score and an approval are separate
// decisions). `expected` (optional, number | null) is the score the grid showed: when the stored score differs at write
// time (another write since the grid was read), that pair is refused as `stale` and nothing is written for it — a paste
// over an old grid can never overwrite a newer score silently. Every pair runs through the canonical pipeline.
const SCORE_BULK_MAX_ITEMS = 300;
function scoreBulkInput(body) {
  if (!Array.isArray(body.items) || !body.items.length) return { error: "لا توجد علامات للحفظ." };
  if (body.items.length > SCORE_BULK_MAX_ITEMS) return { error: "عدد العلامات أكبر من الحد المسموح (" + SCORE_BULK_MAX_ITEMS + ")." };
  if (body.status !== undefined || body.note !== undefined || body.score !== undefined) return { error: "هذا الإجراء يقبل علامات المراحل فقط." };
  const seen = new Set(), items = [];
  for (const raw of body.items) {
    const studentId = String((raw && raw.studentId) || "").trim(), stageId = String((raw && raw.stageId) || "").trim();
    if (!studentId || !stageId) return { error: "studentId وstageId مطلوبان لكل علامة." };
    const key = studentId + "\u0000" + stageId;
    if (seen.has(key)) return { error: "تكرّرت علامة الطالب نفسه للمرحلة نفسها في الطلب." };
    seen.add(key);
    let score = null;
    if (raw.score !== null && raw.score !== undefined && raw.score !== "") {
      score = normalizeScore(raw.score);
      if (score === null) return { error: SCORE_ERROR };
    }
    let expected;
    if (raw.expected === null) expected = null;
    else if (raw.expected !== undefined) {
      expected = normalizeScore(raw.expected);
      if (expected === null) return { error: SCORE_ERROR };
    }
    items.push({ studentId, stageId, score, expected });
  }
  return { items };
}

// Phase PF2 — the student profile's single save (`changes.bulk`): many (student, stage) pairs of ONE class, each with its own
// score (as score.bulk: a number 0–100, null = clear, optional `expected` stale guard) and/or its own workflow status (as
// progress.bulk). A pair carries at least one of the two; a pair may appear once. No note (a note stays progress.update).
function changesBulkInput(body) {
  if (!Array.isArray(body.items) || !body.items.length) return { error: "لا توجد تغييرات للحفظ." };
  if (body.items.length > SCORE_BULK_MAX_ITEMS) return { error: "عدد التغييرات أكبر من الحد المسموح (" + SCORE_BULK_MAX_ITEMS + ")." };
  if (body.status !== undefined || body.note !== undefined || body.score !== undefined) return { error: "هذا الإجراء يقبل علامة كل مرحلة وحالتها فقط." };
  const seen = new Set(), items = [];
  for (const raw of body.items) {
    const studentId = String((raw && raw.studentId) || "").trim(), stageId = String((raw && raw.stageId) || "").trim();
    if (!studentId || !stageId) return { error: "studentId وstageId مطلوبان لكل تغيير." };
    if (raw.note !== undefined) return { error: "هذا الإجراء يقبل علامة كل مرحلة وحالتها فقط." };
    const key = studentId + "\u0000" + stageId;
    if (seen.has(key)) return { error: "تكرّر تغيير الطالب نفسه للمرحلة نفسها في الطلب." };
    seen.add(key);
    const hasScore = raw.score !== undefined;
    let score;
    if (hasScore) {
      score = null;
      if (raw.score !== null && raw.score !== "") {
        score = normalizeScore(raw.score);
        if (score === null) return { error: SCORE_ERROR };
      }
    }
    let expected;
    if (raw.expected !== undefined) {
      if (!hasScore) return { error: SCORE_ERROR };
      if (raw.expected === null) expected = null;
      else {
        expected = normalizeScore(raw.expected);
        if (expected === null) return { error: SCORE_ERROR };
      }
    }
    let status;
    if (raw.status !== undefined && raw.status !== null && raw.status !== "") {
      status = String(raw.status);
      if (!core.STATUSES.includes(status)) return { error: "حالة المرحلة غير صحيحة." };
    }
    if (!hasScore && status === undefined) return { error: "حدّد الحالة أو العلامة." };
    items.push({ studentId, stageId, hasScore, score, expected, status });
  }
  return { items };
}

// Phase P1 — the class board: every member × every ACTIVE stage of the class snapshot, carrying only the non-default cells
// ({status, score[, selfReported]}) so the payload stays small. `selfReported`: the student marked it done (Phase P2)
// and the teacher has not confirmed it yet. Read-only projection of the same documents the other resources read.
// Phase G1 — each student also carries `summary` {overallProgress, grade}: the SAME calculators as the `students` cards
// (core.buildStudentSummary → performance.buildProjectPerformanceSummary), so the class matrix shows the server's figures
// at the end of every row and never computes a grade itself.
const STAGE_HISTORY_LIMIT = 200;
/** Phase G3 — one stage's events, newest first: what changed and when, and who as `by` ("you" | "teacher" | "student"). */
function stageHistoryEvents(progress, stageId, viewer) {
  const all = progress && Array.isArray(progress.history) ? progress.history : [];
  return all.filter(e => e && e.stageId === stageId).slice(-STAGE_HISTORY_LIMIT).reverse().map(e => {
    const by = e.source === "student" ? "student" : (viewer && e.actor === viewer ? "you" : "teacher");
    const out = { eventId: e.eventId, type: e.type, createdAt: e.createdAt || "", by };
    if (e.type === "status") { out.fromStatus = e.fromStatus; out.toStatus = e.toStatus; if (e.verified) out.verified = true; }
    if (e.type === "score") { out.fromScore = normalizeScore(e.fromScore); out.toScore = normalizeScore(e.toScore); }
    return out;
  });
}

function boardBody(projectCode, config, readOnly, entries, workDef, now, names = {}) {
  const stages = (config.stages || []).filter(s => s && s.active === true)
    .map(s => ({ stageId: s.stageId, track: s.track, groupId: s.groupId, title: s.title || "", order: Number(s.order) || 0, required: s.required !== false }));
  const students = entries.map(e => {
    const cells = {};
    for (const s of stages) {
      const status = core.stageStatus(e.progress, s.stageId);
      const entry = e.progress && e.progress.stages ? e.progress.stages[s.stageId] : null;
      const score = normalizeScore(entry && entry.score);
      if (status !== "not_started" || score !== null) cells[s.stageId] = isSelfReported(entry) ? { status, score, selfReported: true } : { status, score };
    }
    const summary = core.buildStudentSummary(workDef, e.progress, now);
    const perf = performance.buildProjectPerformanceSummary(workDef, e.progress, now, summary);
    return { studentId: e.studentId, displayName: e.displayName, code: e.code, cells, summary: { overallProgress: perf.overallProgress, grade: perf.grade } };
  });
  // Phase G3 — additive: the project's title and the class's name / year head the exported file («تصدير إلى Excel»).
  return { ok: true, projectCode, readOnly, stages, groups: config.groups || [], students, title: names.title || "", className: names.className || "", schoolYear: names.schoolYear || "" };
}

// `deps` is an optional dependency-injection seam for unit tests (production passes nothing, so the real
// implementations are used). It does not change runtime behavior.
// Phase PF1 — the shared executor of score.bulk, progress.bulk and (Phase PF2) changes.bulk. Before, every (student, stage)
// pair was its own read-modify-write round (the student's account, the class snapshot and the progress blob read, the blob
// written, then the audit records written one by one): ~6 storage round trips per pair, one after another, so saving 20
// stages of one student took ~20 s. Now the writes of ONE student go through svc.updateStudentProgressMany (one read of each
// document, one CAS write; each write keeps its own outcome), students run 4 at a time, the milestones are compared write by
// write from the same before / after documents as before, and the audit records of the student's changes — one per change,
// as before — are written AUDIT_CONCURRENCY at a time.
//   `ctx.ops(item)` → the writes of one request item, in order: [{ update, unchanged, audits, dependsOn? }] — `update` the
//   service update ({ score, expectedScore } | { status, score }), `unchanged` the result of a NO_CHANGE, `audits(applied,
//   targetId, ids)` the item's audit events, `dependsOn` the position (in this item's ops) of a write that must have succeeded
//   or changed nothing (a status never lands on a stage whose score was refused: `skipped`).
//   `ctx.combine(item, opResults)` → the item's result (score.bulk / progress.bulk: the single op's result, unchanged shape).
const BULK_STUDENT_CONCURRENCY = 4;
const AUDIT_CONCURRENCY = 8;
async function runBulkByStudent(items, ctx) {
  const { container, projectCode, classroom, actor, now, obs, deps, rec, projectTitle, logKey } = ctx;
  const classId = classroom.classId;
  const byStudent = new Map();
  items.forEach((item, index) => { if (!byStudent.has(item.studentId)) byStudent.set(item.studentId, []); byStudent.get(item.studentId).push({ ...item, index }); });
  const results = new Array(items.length);
  const failure = (item, op, e) => {
    const base = { studentId: item.studentId, stageId: item.stageId };
    if (e && e.code === "NO_CHANGE") return { ...base, ...op.unchanged(item) };
    if (e && e.code === "STALE_SCORE") return { ...base, ok: false, error: "stale", score: e.currentScore };
    if (e && e.code === "SKIPPED") return { ...base, ok: false, error: "skipped" };
    if (e instanceof StorageConflictError) return { ...base, ok: false, error: "conflict" };
    if (e && e.httpStatus) return { ...base, ok: false, error: "invalid" };
    obs?.logError(logKey, e);
    return { ...base, ok: false, error: "failed" };
  };
  await mapConcurrent([...byStudent.values()], BULK_STUDENT_CONCURRENCY, async group => {
    const studentId = group[0].studentId;
    // The student's writes, flattened in the request's order; `dependsOn` becomes a position in this flat list.
    const flat = [];
    for (const item of group) {
      const first = flat.length;
      ctx.ops(item).forEach(op => flat.push({ item, op, dependsOn: op.dependsOn === undefined ? undefined : first + op.dependsOn }));
    }
    const opResults = new Array(flat.length);
    const finish = () => { for (const item of group) results[item.index] = ctx.combine(item, flat.map((f, k) => (f.item === item ? opResults[k] : null)).filter(Boolean)); };
    let result;
    try {
      result = await svc.updateStudentProgressMany(container, projectCode, classroom, { studentId, actor, now, updates: flat.map(f => ({ stageId: f.item.stageId, ...f.op.update, ...(f.dependsOn === undefined ? {} : { dependsOn: f.dependsOn }) })) });
    } catch (e) {
      flat.forEach((f, k) => { opResults[k] = failure(f.item, f.op, e); });
      finish();
      return;
    }
    if (!result.ok) {
      flat.forEach((f, k) => { opResults[k] = { studentId, stageId: f.item.stageId, ok: false, error: "not_member" }; });
      finish();
      return;
    }
    const auditEvents = [];
    for (let k = 0; k < flat.length; k++) {
      const { item, op } = flat[k], applied = result.items[k];
      if (!applied.ok) { opResults[k] = applied.reason === "stage_inactive" ? { studentId, stageId: item.stageId, ok: false, error: "stage_inactive" } : failure(item, op, applied.error); continue; }
      try {
        await (deps.recordProjectMilestones || recordProjectMilestones)(container, { classId, student: { ...result.student, shareAchievements: result.shareAchievements }, projectCode, projectTitle, workDef: result.workDef, before: applied.before, after: applied.after, now });
      } catch (e) { obs?.logError(logKey, e); }   // recognition bookkeeping never fails a stored change
      auditEvents.push(...op.audits(applied, projectCode + "/" + classId + "/" + studentId + "/" + item.stageId, { studentId, stageId: item.stageId }));
      const entry = applied.after.stages[item.stageId] || {};
      opResults[k] = { studentId, stageId: item.stageId, ok: true, changed: true, status: entry.status, score: normalizeScore(entry.score) };
    }
    finish();
    // The change is stored; its records are written concurrently (each record is its own blob, best-effort as before).
    await mapConcurrent(auditEvents, AUDIT_CONCURRENCY, async event => {
      try { await rec(container, event); } catch (e) { obs?.logError(logKey, e); }
    });
  });
  return results;
}

async function handler(request, deps = {}, obs = null) {
    const rec = deps.recordAuditEvent || recordAuditEvent;
    try {
      const auth = (await requireTeacherSession(request, deps));
      if (!auth.ok) return auth.response;
      const capabilityDenial = await requireCapability(auth, "project-tracker.js", request.method === "GET" ? "GET" : "*", deps, obs);   // Tadris+ P3-B
      if (capabilityDenial) return capabilityDenial;
      const container = deps.container || (deps.getContainer || getContainer)();
      const tenant = tenantOf(auth.user);
      const ownClassroom = classroom => !!classroom && canAccessDocument(classroom, tenant);
      const now = new Date().toISOString();

      // ---- resolve projectCode (from query for GET, body for POST) ----
      let projectCode = "";
      let body = {};
      if (request.method === "POST") {
        try { body = await request.json(); } catch { body = {}; }
        projectCode = String(body.projectCode || "").trim();
      } else {
        projectCode = String(new URL(request.url).searchParams.get("projectCode") || "").trim();
      }

      // The catalogue of all supported projects (no projectCode needed) — used by the projects hub.
      if (request.method === "GET" && String(new URL(request.url).searchParams.get("resource") || "") === "projects") {
        return { status: 200, jsonBody: { ok: true, projects: getSupportedProjects().map(getProjectMeta) } };
      }

      // Global teacher "ready for review" queue across ALL projects, ACTIVE classes only. Aggregated
      // fully server-side in a single request (the frontend never fans out project×class×student).
      // Uses the SAME exactness as the ready report: only current class members (non-archived) and
      // only stages that exist & are active in the class snapshot are counted.
      if (request.method === "GET" && String(new URL(request.url).searchParams.get("resource") || "") === "projects-summary") {
        // Phase P-2 — the class list and the (cached, read-only) user directory are read together, and the active
        // class × project pairs are counted with bounded concurrency instead of one after another. Same counting rule.
        const [classroomDocs, allUsers] = await Promise.all([listJson(container, CLASS_PREFIX), listUsersForReadViews(container)]);
        const classrooms = classroomDocs.filter(ownClassroom);
        const usersById = new Map(allUsers.filter(u => u && u.role === "student").map(u => [String(u.userId), u]));
        const pairs = [];
        for (const code of getSupportedProjects()) {
          for (const c of classrooms) if (classHasProject(c, code) && normalizeClassStatus(c) === "active") pairs.push({ code, c });
        }
        const counts = await mapConcurrent(pairs, getReadConcurrency(), async ({ code, c }) => {
          const ns = getStorageNamespace(code);
          const [stored, rawDocs] = await Promise.all([downloadJsonOrNull(container, ns.configName(c.classId)), listJson(container, ns.progressPrefix(c.classId))]);
          // Phase P7 — the class as the next write will store it (a pending conversion / reset shown in memory).
          const resolved = svc.resolveStoredClass(code, c, stored, now, classHasMeaningfulProgress(rawDocs));
          const snapshot = resolved.snapshot;
          const docs = resolved.view ? rawDocs.map(d => (d ? resolved.view(d) : d)) : rawDocs;
          const activeStageIds = new Set((snapshot.stages || []).filter(s => s.active === true).map(s => s.stageId));
          const isMember = sid => svc.studentBelongsToClass(usersById.get(String(sid)), c.classId);
          return { ready: countReadyStages(docs, activeStageIds, isMember), self: countSelfReportedStages(docs, activeStageIds, isMember) };
        });
        // Phase P6 — the students' own marks awaiting the teacher's confirmation, by the same rules, and both figures per
        // active class (only classes with something waiting) for the workspace's class selector.
        const byProject = {}, selfReportedByProject = {}, byClass = {};
        let total = 0, totalSelfReported = 0;
        for (const code of getSupportedProjects()) { byProject[code] = 0; selfReportedByProject[code] = 0; byClass[code] = {}; }
        pairs.forEach(({ code, c }, i) => {
          byProject[code] += counts[i].ready; total += counts[i].ready;
          selfReportedByProject[code] += counts[i].self; totalSelfReported += counts[i].self;
          if (counts[i].ready || counts[i].self) byClass[code][c.classId] = { ready: counts[i].ready, selfReported: counts[i].self };
        });
        // The P6 figures are opt-in (`include=attention`): the default body is unchanged for every existing caller.
        const attention = String(new URL(request.url).searchParams.get("include") || "") === "attention";
        return { status: 200, jsonBody: { ok: true, totalReadyForReview: total, byProject, ...(attention ? { totalSelfReported, selfReportedByProject, byClass } : {}) } };
      }

      if (!projectCode) return { status: 400, jsonBody: { ok: false, error: "projectCode مطلوب." } };
      if (!isSupportedProject(projectCode)) return { status: 400, jsonBody: { ok: false, error: "مشروع غير مدعوم." } };
      const definition = getProjectDefinition(projectCode);

      if (request.method === "GET") {
        const url = new URL(request.url);
        const resource = String(url.searchParams.get("resource") || "").trim();
        const classId = String(url.searchParams.get("classId") || "").trim();

        // Classes enrolled in THIS project (for the class selector). No classId needed.
        if (resource === "classes") {
          const allowed = tenant ? accessibleClassIds(await listJson(container, CLASS_PREFIX), tenant) : null;
          const classes = (await svc.listProjectClasses(container, projectCode)).filter(c => classIdAllowed(allowed, c && c.classId));
          return { status: 200, jsonBody: { ok: true, projectCode, title: definition.title, tracks: definition.tracks, classes } };
        }

        if (!classId) return { status: 400, jsonBody: { ok: false, error: "classId مطلوب." } };
        const classroom = await svc.loadClassroom(container, classId);
        if (!ownClassroom(classroom)) return { status: 404, jsonBody: { ok: false, error: "الصف غير موجود." } };
        if (!classHasProject(classroom, projectCode)) return { status: 400, jsonBody: { ok: false, error: "الصف غير مسجَّل في هذا المشروع." } };
        const readOnly = normalizeClassStatus(classroom) === "archived";
        // Phase P-9 — a read never writes: the snapshot as the next write will see it (lazy create / upgrade in memory only).
        // Phase P7 — `view`: each progress document as a pending conversion / reset will store it (in memory too).
        // Phase F2 — the state of this class's exam form (none / open / closed) and the size of the form. Reads only.
        // Phase F3 — `exam-form-questions`: the questions the teacher can hide before the first open (prompts, no key).
        if (resource === "exam-form" || resource === "exam-form-questions") {
          try {
            if (resource === "exam-form-questions") return { status: 200, jsonBody: { ok: true, projectCode, classId, readOnly, ...(await examForms.classFormQuestions(container, projectCode, classId)) } };
            return { status: 200, jsonBody: { ok: true, projectCode, classId, readOnly, examForm: await examForms.classFormState(container, projectCode, classId) } };
          } catch (e) {
            if (e && e.httpStatus) return { status: e.httpStatus, jsonBody: { ok: false, error: e.message, ...(e.code ? { code: e.code } : {}) } };
            throw e;
          }
        }

        // Phase F4 — one image a student of THIS class attached to their form, for the teacher who reviews it. The same gate
        // as every read here (capability, the teacher's own class, the class enrolled in the project), then: the student
        // must be a member of the class and the image must be referenced by that student's answers. Anything else is 404.
        if (resource === "exam-form-image") {
          const studentId = String(url.searchParams.get("studentId") || "").trim();
          const imageId = String(url.searchParams.get("imageId") || "").trim();
          const membership = studentId ? await svc.requireStudentInClass(container, studentId, classId) : { ok: false };
          const image = membership.ok ? await examForms.readStudentImage(container, projectCode, classId, studentId, imageId) : null;
          if (!image) return { status: 404, jsonBody: { ok: false, error: "لا توجد صورة." } };
          return { status: 200, body: image.buffer, headers: { "content-type": image.contentType, "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff", "content-disposition": "inline" } };
        }

        // Phase F3 — the class's forms (every student's state) and one student's form with the review. Reads only. The
        // student view carries the form's answer keys: it is a teacher read behind this route's capability and tenancy.
        if (resource === "exam-form-students" || resource === "exam-form-student") {
          try {
            if (resource === "exam-form-students") {
              const classStudents = await svc.listClassStudentsForReadViews(container, classId);
              return { status: 200, jsonBody: { ok: true, projectCode, classId, readOnly, ...(await examReview.classFormStudents(container, projectCode, classId, classStudents)) } };
            }
            const studentId = String(url.searchParams.get("studentId") || "").trim();
            if (!studentId) return { status: 400, jsonBody: { ok: false, error: "studentId مطلوب." } };
            return { status: 200, jsonBody: { ok: true, projectCode, classId, readOnly, ...(await examReview.teacherStudentForm(container, projectCode, classId, studentId)) } };
          } catch (e) {
            if (e && e.httpStatus) return { status: e.httpStatus, jsonBody: { ok: false, error: e.message, ...(e.code ? { code: e.code } : {}) } };
            throw e;
          }
        }

        // The class statistics of the form for the «الإحصائيات» charts: numbers only (no answer, no key, no mark). `stats` is
        // null for a project without a form and for a class whose form was never opened. A read only.
        if (resource === "exam-form-stats") {
          try {
            const classStudents = await svc.listClassStudentsForReadViews(container, classId);
            return { status: 200, jsonBody: { ok: true, projectCode, classId, readOnly, stats: await examStats.classFormStats(container, projectCode, classId, classStudents, now) } };
          } catch (e) {
            if (e && e.httpStatus) return { status: e.httpStatus, jsonBody: { ok: false, error: e.message, ...(e.code ? { code: e.code } : {}) } };
            throw e;
          }
        }

        const { config, view } = await svc.readClassView(container, projectCode, classroom);
        const workDef = svc.workingDefinition(projectCode, config);

        if (resource === "template") {
          return { status: 200, jsonBody: { ok: true, projectCode, template: config, tracks: definition.tracks, readOnly } };
        }

        // Single student: load just that user blob (no full-user scan).
        if (resource === "student") {
          const studentId = String(url.searchParams.get("studentId") || "").trim();
          if (!studentId) return { status: 400, jsonBody: { ok: false, error: "studentId مطلوب." } };
          // Membership check BEFORE reading any progress — no cross-class reads.
          const membership = await svc.requireStudentInClass(container, studentId, classId);
          if (!membership.ok) return { status: 404, jsonBody: { ok: false, error: "الطالب غير موجود في هذا الصف." } };
          const progress = await svc.loadStudentProgress(container, projectCode, classId, studentId, view);
          return { status: 200, jsonBody: studentDetailBody(projectCode, workDef, config, readOnly, membership.student, progress, now) };
        }
        // Phase G3 — the change history of ONE stage of ONE student («سجلّ التغييرات»): every stored event of that stage, newest
        // first, from the whole document (the profile's `history` is only the newest STUDENT_HISTORY_LIMIT). Same membership
        // gate as `student`; works on an archived class (a read). Who made a change is reported as the teacher who asks, another
        // teacher or the student — never another account's id.
        if (resource === "stage-history") {
          const studentId = String(url.searchParams.get("studentId") || "").trim();
          const stageId = String(url.searchParams.get("stageId") || "").trim();
          if (!studentId || !stageId) return { status: 400, jsonBody: { ok: false, error: "studentId وstageId مطلوبان." } };
          if (!(config.stages || []).some(s => s && s.stageId === stageId)) return { status: 400, jsonBody: { ok: false, error: "المرحلة غير موجودة." } };
          const membership = await svc.requireStudentInClass(container, studentId, classId);
          if (!membership.ok) return { status: 404, jsonBody: { ok: false, error: "الطالب غير موجود في هذا الصف." } };
          const progress = await svc.loadStudentProgress(container, projectCode, classId, studentId, view);
          return { status: 200, jsonBody: { ok: true, projectCode, classId, studentId, stageId, readOnly, events: stageHistoryEvents(progress, stageId, auth.user?.sub) } };
        }
        // Phase 9B — the evaluation of ONE student in ONE project (narrow read; same membership gate as `student`).
        if (resource === "evaluation") {
          const studentId = String(url.searchParams.get("studentId") || "").trim();
          if (!studentId) return { status: 400, jsonBody: { ok: false, error: "studentId مطلوب." } };
          const membership = await svc.requireStudentInClass(container, studentId, classId);
          if (!membership.ok) return { status: 404, jsonBody: { ok: false, error: "الطالب غير موجود في هذا الصف." } };
          const progress = await svc.loadStudentProgress(container, projectCode, classId, studentId, view);
          return { status: 200, jsonBody: { ok: true, projectCode, classId, readOnly, student: membership.student, evaluation: buildProjectEvaluation(workDef, progress) } };
        }

        const students = await svc.listClassStudentsForReadViews(container, classId);       // Phase P-2: shared ≤ 20 s scan

        if (resource === "summary") {
          const entries = await svc.loadProgressEntries(container, projectCode, classId, students, view);
          // The dashboard's «مكتملون» counts the form too (owner request 2026-12-17): `completedWithFormCount`, present only when
          // the class's form was opened. A failed form read leaves it out (the dashboard then shows the stages-only count).
          const handedIn = await examReview.handedInOrNull(container, projectCode, classId);
          const summary = analytics.buildClassSummary(workDef, entries, now, { handedIn });
          return { status: 200, jsonBody: { ok: true, projectCode, summary, tracks: definition.tracks, readOnly, className: classroom.name, schoolYear: classroom.schoolYear } };
        }
        if (resource === "students") {
          const entries = await svc.loadProgressEntries(container, projectCode, classId, students, view);
          const cards = entries.map(e => {
            const summary = core.buildStudentSummary(workDef, e.progress, now);
            const perf = performance.buildProjectPerformanceSummary(workDef, e.progress, now, summary);
            return { studentId: e.studentId, displayName: e.displayName, code: e.code, ...summary, grade: perf.grade, projectStrength: perf.projectStrength, projectTier: perf.tier };
          });
          return { status: 200, jsonBody: { ok: true, projectCode, students: cards, tracks: definition.tracks, config: config.config, readOnly } };
        }
        if (resource === "analytics") {
          const entries = await svc.loadProgressEntries(container, projectCode, classId, students, view);
          return { status: 200, jsonBody: { ok: true, projectCode, analytics: analytics.buildAnalytics(workDef, entries, now), tracks: definition.tracks, groups: config.groups, readOnly } };
        }
        if (resource === "board") {
          const entries = await svc.loadProgressEntries(container, projectCode, classId, students, view);
          return { status: 200, jsonBody: boardBody(projectCode, config, readOnly, entries, workDef, now, { title: definition.title, className: classroom.name, schoolYear: classroom.schoolYear }) };
        }
        return { status: 400, jsonBody: { ok: false, error: "resource غير معروف." } };
      }

      // ---- POST ----
      const action = String(body.action || "").trim().toLowerCase();
      const classId = String(body.classId || "").trim();
      if (!classId) return { status: 400, jsonBody: { ok: false, error: "classId مطلوب." } };
      const classroom = await svc.loadClassroom(container, classId);
      if (!ownClassroom(classroom)) return { status: 404, jsonBody: { ok: false, error: "الصف غير موجود." } };
      if (!classHasProject(classroom, projectCode)) return { status: 400, jsonBody: { ok: false, error: "الصف غير مسجَّل في هذا المشروع." } };

      // Every write is blocked on an archived class (read-only history preserved).
      if (normalizeClassStatus(classroom) === "archived") {
        return { status: 403, jsonBody: { ok: false, error: "الصف مؤرشف — المتابعة للقراءة فقط." } };
      }

      // Phase F2 — open / close the exam form for this class. The first open freezes the form's questions into the class; a
      // close keeps every saved answer and only stops student writes. Both are audited.
      if (action === "examform.open" || action === "examform.close") {
        const open = action === "examform.open";
        // Owner decision (2026-11-15): files are not uploaded to the site. A request to switch file answers on for a class —
        // from a page cached while that switch existed, or from a direct call — is refused outright and writes nothing.
        if (open && body.fileAnswers !== undefined) {
          return { status: 409, jsonBody: { ok: false, error: "رفع الملفات غير متاح في الموقع: تُسلَّم الملفات للمعلم مباشرة.", code: "FILES_NOT_OFFERED" } };
        }
        try {
          const r = open
            ? await examForms.openClassForm(container, projectCode, classId, { actor: auth.user?.sub, now, hiddenQuestionIds: body.hiddenQuestionIds, imageAnswers: body.imageAnswers })   // imageAnswers: Phase F4
            : await examForms.closeClassForm(container, projectCode, classId, { actor: auth.user?.sub, now });
          if (r.changed) {
            await rec(container, {
              actor: auth.user?.sub, action: open ? "project.exam_form.open" : "project.exam_form.close",
              targetType: "project-tracker", targetId: projectCode + "/" + classId, targetLabel: classroom.name || "",
              details: { projectCode, classId, formVersion: r.doc.formVersion, ...(open ? { firstOpen: r.first, hiddenQuestions: Array.isArray(r.doc.hiddenQuestionIds) ? r.doc.hiddenQuestionIds.length : 0 } : {}), ...(open && r.imagesSwitchedOn ? { imageAnswers: true } : {}) }
            });
          }
          return { status: 200, jsonBody: { ok: true, projectCode, classId, changed: r.changed, examForm: await examForms.classFormState(container, projectCode, classId) } };
        } catch (e) {
          if (e instanceof StorageConflictError) return { status: 503, jsonBody: { ok: false, error: "حدث تعارض مؤقت أثناء الحفظ. حاول مرة أخرى." } };
          if (e && e.httpStatus) return { status: e.httpStatus, jsonBody: { ok: false, error: e.message, ...(e.code ? { code: e.code } : {}) } };
          throw e;
        }
      }

      // Phase DG19 — the teacher's «نقطة البداية في محرّر المخططات»: for each image question of the class's form, the ready-made
      // template the student's diagram editor opens with. `starts` replaces the whole choice. Audited (a class setting).
      if (action === "examform.diagramstarts") {
        try {
          const r = await examForms.setDiagramStarts(container, projectCode, classId, { actor: auth.user?.sub, now, starts: body.starts });
          if (r.changed) {
            await rec(container, {
              actor: auth.user?.sub, action: "project.exam_form.diagram_starts",
              targetType: "project-tracker", targetId: projectCode + "/" + classId, targetLabel: classroom.name || "",
              details: { projectCode, classId, starts: r.starts }
            });
          }
          return { status: 200, jsonBody: { ok: true, projectCode, classId, changed: r.changed, examForm: await examForms.classFormState(container, projectCode, classId) } };
        } catch (e) {
          if (e instanceof StorageConflictError) return { status: 503, jsonBody: { ok: false, error: "حدث تعارض مؤقت أثناء الحفظ. حاول مرة أخرى." } };
          if (e && e.httpStatus) return { status: e.httpStatus, jsonBody: { ok: false, error: e.message, ...(e.code ? { code: e.code } : {}) } };
          throw e;
        }
      }

      // Phase F3 — the teacher's review of one student's form: rate sections, return it for correction, approve it (the mark
      // is computed then) or take an approval back. Return / approve / unapprove are audited; saving ratings is not (it is
      // the teacher's working draft until the approval).
      if (action === "examform.review" || action === "examform.return" || action === "examform.approve" || action === "examform.unapprove") {
        const studentId = String(body.studentId || "").trim();
        if (!studentId) return { status: 400, jsonBody: { ok: false, error: "studentId مطلوب." } };
        const input = { expectedRevision: body.expectedRevision, actor: auth.user?.sub, now };
        try {
          const r = action === "examform.review" ? await examReview.saveReview(container, projectCode, classId, studentId, { ...input, ratings: body.ratings, generalNote: body.generalNote })
            : action === "examform.return" ? await examReview.returnForm(container, projectCode, classId, studentId, { ...input, note: body.note })
              : action === "examform.approve" ? await examReview.approveForm(container, projectCode, classId, studentId, input)
                : await examReview.unapproveForm(container, projectCode, classId, studentId, input);
          if (r.changed && action !== "examform.review") {
            await rec(container, {
              actor: auth.user?.sub, action: "project.exam_form." + action.slice("examform.".length),
              targetType: "project-student", targetId: projectCode + "/" + classId + "/" + studentId, targetLabel: r.student.displayName || "",
              details: { projectCode, classId, formVersion: r.body.form.formVersion, ...(action === "examform.approve" ? { mark: r.body.result.mark } : {}) }
            });
          }
          // Phase PN1 — the approval completes the student's project: «مبارك! أنهيت مشروعك» with the form's and the project's marks, in
          // the bell and the conversation. Secondary (never fails the approval) and once per approval (its marker).
          if (r.changed && action === "examform.approve") {
            await (deps.notifyProjectCompleted || notices.notifyProjectCompleted)(container, { projectCode, classroom, studentId, result: r.body.result, approvedAt: r.body.approvedAt, nowMs: Date.parse(now) }, deps, obs);
          }
          return { status: 200, jsonBody: { ok: true, projectCode, classId, changed: r.changed, ...r.body } };
        } catch (e) {
          if (e instanceof StorageConflictError) return { status: 503, jsonBody: { ok: false, error: "حدث تعارض مؤقت أثناء الحفظ. حاول مرة أخرى." } };
          if (e && e.httpStatus) return { status: e.httpStatus, jsonBody: { ok: false, error: e.message, ...(e.code ? { code: e.code } : {}), ...(Array.isArray(e.missing) ? { missing: e.missing } : {}) } };
          throw e;
        }
      }

      // Phase PN1 — the teacher's «ذكّر»: a reminder (bell + an automatic message in the student's conversation) to `studentIds`, or to
      // every member of the class when absent. Each student gets it only when they still have work left, and at most once an hour.
      // Audited with counts only.
      if (action === "students.remind") {
        const ids = body.studentIds;
        if (ids !== undefined && (!Array.isArray(ids) || !ids.length || ids.length > notices.MAX_TEACHER_BATCH || ids.some(id => typeof id !== "string"))) {
          return { status: 400, jsonBody: { ok: false, error: "قائمة الطلاب غير صحيحة." } };
        }
        const r = await (deps.remindClassStudents || notices.remindClassStudents)(container, { projectCode, classroom, studentIds: ids, nowMs: Date.parse(now) }, deps, obs);
        if (r.sent) {
          await rec(container, {
            actor: auth.user?.sub, action: "project.reminder.send",
            targetType: "project-tracker", targetId: projectCode + "/" + classId, targetLabel: classroom.name || "",
            details: { projectCode, classId, sent: r.sent, messages: r.messages, ...(Array.isArray(ids) && ids.length === 1 ? { studentId: ids[0] } : {}) }
          });
        }
        return { status: 200, jsonBody: { ok: true, projectCode, classId, ...r } };
      }

      if (action === "program.activate") {
        const config = await svc.ensureClassConfig(container, projectCode, classroom);
        return { status: 200, jsonBody: { ok: true, projectCode, template: config } };
      }

      if (action === "project.reset") {
        // Wipes ONLY this project's data for this class (snapshot + all student progress under this
        // project's namespace). Class, students, assignments, exams and OTHER projects are untouched.
        const { deletedProgressCount } = await svc.resetProject(container, projectCode, classId);
        await rec(container, {
          actor: auth.user?.sub, action: "project.reset",
          targetType: "project-tracker", targetId: projectCode + "/" + classId, targetLabel: classroom.name || "",
          details: { projectCode, deletedProgressCount }
        });
        return { status: 200, jsonBody: { ok: true, projectCode, deletedProgressCount } };
      }

      if (action === "progress.update") {
        const studentId = String(body.studentId || "").trim();
        const stageId = String(body.stageId || "").trim();
        if (!studentId || !stageId) return { status: 400, jsonBody: { ok: false, error: "studentId وstageId مطلوبان." } };
        try {
          // Membership check BEFORE any mutate — an arbitrary/foreign studentId can never create a
          // ghost progress blob (shared pipeline: membership → snapshot → active stage → CAS mutation).
          const result = await svc.updateStudentProgress(container, projectCode, classroom, {
            studentId, stageId, status: body.status, note: body.note, score: body.score, actor: auth.user?.sub, now
          });
          if (!result.ok && result.reason === "not_member") return { status: 404, jsonBody: { ok: false, error: "الطالب غير موجود في هذا الصف." } };
          if (!result.ok) return { status: 400, jsonBody: { ok: false, error: "المرحلة غير موجودة أو غير مفعّلة." } };
          const { workDef, stage, written, previous, outcome } = result;
          const summary = core.buildStudentSummary(workDef, written, now);
          // Project milestones (project rank-up / completion) from the SAME before/after docs of this write — best-effort.
          await (deps.recordProjectMilestones || recordProjectMilestones)(container, { classId, student: { ...result.student, shareAchievements: result.shareAchievements }, projectCode: projectCode, projectTitle: definition.title, workDef, before: previous, after: written, now });
          if (outcome.statusChanged || outcome.verified) {
            await rec(container, {
              actor: auth.user?.sub,
              action: outcome.toStatus === "approved" ? "project.stage.approve" : "project.stage.status_change",
              targetType: "project-stage", targetId: projectCode + "/" + classId + "/" + studentId + "/" + stageId,
              targetLabel: stage.title, details: { projectCode, fromStatus: outcome.fromStatus, toStatus: outcome.toStatus, via: "progress.update", ...(outcome.verified ? { verifiedSelfReport: true } : {}) }
            });
          }
          if (outcome.noteChanged) {
            await rec(container, {
              actor: auth.user?.sub, action: "project.stage.note",
              targetType: "project-stage", targetId: projectCode + "/" + classId + "/" + studentId + "/" + stageId, targetLabel: stage.title, details: { projectCode, via: "progress.update" }
            });
          }
          if (outcome.scoreChanged) {
            await rec(container, {
              actor: auth.user?.sub, action: "project.stage.score",
              targetType: "project-stage", targetId: projectCode + "/" + classId + "/" + studentId + "/" + stageId, targetLabel: stage.title,
              details: { projectCode, classId, studentId, stageId, oldScore: outcome.fromScore, newScore: outcome.toScore, via: "progress.update" }
            });
          }
          return {
            status: 200,
            jsonBody: {
              ok: true, projectCode,
              summary,
              performance: performance.buildProjectPerformanceSummary(workDef, written, now, summary),
              evaluation: buildProjectEvaluation(workDef, written),
              stage: { stageId, ...written.stages[stageId] },
              nextStages: core.getNextStages(workDef, written),
              balance: core.getBalanceInsight(summary.trackProgress, workDef),
              history: (written.history || []).slice(-20)
            }
          };
        } catch (e) {
          if (e && e.code === "NO_CHANGE") return { status: 200, jsonBody: { ok: true, noChange: true } };
          if (e instanceof StorageConflictError) return { status: 503, jsonBody: { ok: false, error: CONFLICT_MESSAGE } };
          if (e && e.httpStatus) return { status: e.httpStatus, jsonBody: { ok: false, error: e.message } };
          throw e;
        }
      }

      if (SCORE_ACTIONS[action]) {
        const input = scoreActionInput(action, body);
        if (input.error) return { status: 400, jsonBody: { ok: false, error: input.error } };
        try {
          const result = await svc.updateStudentProgress(container, projectCode, classroom, { studentId: input.studentId, stageId: input.stageId, score: input.score, actor: auth.user?.sub, now });
          if (!result.ok && result.reason === "not_member") return { status: 404, jsonBody: { ok: false, error: "الطالب غير موجود في هذا الصف." } };
          if (!result.ok) return { status: 400, jsonBody: { ok: false, error: "المرحلة غير موجودة أو غير مفعّلة." } };
          const { workDef, stage, written, previous, outcome } = result;
          const summary = core.buildStudentSummary(workDef, written, now);
          // The SAME best-effort project-milestone hook progress.update already runs for a score change (a score
          // moves the existing project Strength); no new achievement event type is introduced here.
          await (deps.recordProjectMilestones || recordProjectMilestones)(container, { classId, student: { ...result.student, shareAchievements: result.shareAchievements }, projectCode, projectTitle: definition.title, workDef, before: previous, after: written, now });
          await rec(container, {
            actor: auth.user?.sub, action: "project.stage.score",
            targetType: "project-stage", targetId: projectCode + "/" + classId + "/" + input.studentId + "/" + input.stageId, targetLabel: stage.title,
            details: { projectCode, classId, studentId: input.studentId, stageId: input.stageId, oldScore: outcome.fromScore, newScore: outcome.toScore, via: action }
          });
          return {
            status: 200,
            jsonBody: {
              ok: true, projectCode, action,
              stage: { stageId: input.stageId, ...written.stages[input.stageId] },
              evaluation: buildProjectEvaluation(workDef, written),
              summary,
              performance: performance.buildProjectPerformanceSummary(workDef, written, now, summary),
              history: (written.history || []).slice(-20)
            }
          };
        } catch (e) {
          if (e && e.code === "NO_CHANGE") return { status: 200, jsonBody: { ok: true, noChange: true, action } };
          if (e instanceof StorageConflictError) return { status: 503, jsonBody: { ok: false, error: CONFLICT_MESSAGE } };
          if (e && e.httpStatus) return { status: e.httpStatus, jsonBody: { ok: false, error: e.message } };
          throw e;
        }
      }

      // The audit events of one applied write (one per change, as the single-pair routes record them), named by the route.
      const statusAuditsOf = via => ({ stage, outcome }, targetId) => (outcome.statusChanged || outcome.verified
        ? [{ actor: auth.user?.sub, action: outcome.toStatus === "approved" ? "project.stage.approve" : "project.stage.status_change", targetType: "project-stage", targetId, targetLabel: stage.title, details: { projectCode, fromStatus: outcome.fromStatus, toStatus: outcome.toStatus, via, ...(outcome.verified ? { verifiedSelfReport: true } : {}) } }]
        : []);
      const scoreAuditsOf = via => ({ stage, outcome }, targetId, { studentId, stageId }) => (outcome.scoreChanged
        ? [{ actor: auth.user?.sub, action: "project.stage.score", targetType: "project-stage", targetId, targetLabel: stage.title, details: { projectCode, classId, studentId, stageId, oldScore: outcome.fromScore, newScore: outcome.toScore, via } }]
        : []);
      // Phase P6 — confirming a student's own mark changes the teacher's attention counts (P2 self-reports) too.
      const touchesReady = ({ outcome }) => !!(outcome.statusChanged || outcome.verified);

      if (action === "progress.bulk") {
        const input = bulkInput(body);
        if (input.error) return { status: 400, jsonBody: { ok: false, error: input.error } };
        // Phase PF1 — the pairs of ONE student are applied in ONE CAS round of that student's blob (in the request's order);
        // different students run with bounded concurrency. Results keep the request order.
        let readyChanged = false;
        const results = await runBulkByStudent(input.items, {
          container, projectCode, classroom, actor: auth.user?.sub, now, obs, deps, rec, projectTitle: definition.title, logKey: "project.tracker.bulk.item",
          ops: () => [{
            update: { status: input.status, score: input.score },
            unchanged: () => ({ ok: true, changed: false }),
            audits: (applied, targetId, ids) => { if (touchesReady(applied)) readyChanged = true; return [...statusAuditsOf("progress.bulk")(applied, targetId), ...scoreAuditsOf("progress.bulk")(applied, targetId, ids)]; }
          }],
          combine: (_item, [r]) => r
        });
        const changed = results.filter(r => r.ok && r.changed).length, failed = results.filter(r => !r.ok).length;
        return { status: 200, jsonBody: { ok: true, projectCode, readyChanged, results, totals: { requested: results.length, changed, unchanged: results.length - changed - failed, failed } } };
      }

      if (action === "score.bulk") {
        const input = scoreBulkInput(body);
        if (input.error) return { status: 400, jsonBody: { ok: false, error: input.error } };
        // Same execution model as progress.bulk: one CAS round per student blob (pairs in order), students concurrently.
        const results = await runBulkByStudent(input.items, {
          container, projectCode, classroom, actor: auth.user?.sub, now, obs, deps, rec, projectTitle: definition.title, logKey: "project.tracker.score-bulk.item",
          ops: item => [{
            update: { score: item.score, expectedScore: item.expected },
            unchanged: () => ({ ok: true, changed: false, score: item.score }),
            audits: scoreAuditsOf("score.bulk")
          }],
          combine: (_item, [r]) => r
        });
        const changed = results.filter(r => r.ok && r.changed).length, failed = results.filter(r => !r.ok).length;
        return { status: 200, jsonBody: { ok: true, projectCode, results, totals: { requested: results.length, changed, unchanged: results.length - changed - failed, failed } } };
      }

      // Phase PF2 — the student profile's ONE save request: each stage's score (stale-guarded, exactly as score.bulk) and/or
      // workflow status (exactly as progress.bulk), in ONE CAS round per student. The score is written first and the status
      // only when the score was stored or unchanged (a refused score skips its stage's status: `skipped`), the same order and
      // rule the profile applied with two requests. The audit records name this route (`via: "changes.bulk"`).
      // Result per item: { studentId, stageId, ok, parts: { score?, status? } }, each part shaped like the score.bulk /
      // progress.bulk result of that write.
      if (action === "changes.bulk") {
        const input = changesBulkInput(body);
        if (input.error) return { status: 400, jsonBody: { ok: false, error: input.error } };
        let readyChanged = false;
        const strip = r => { const { studentId: _s, stageId: _t, ...part } = r; return part; };
        const results = await runBulkByStudent(input.items, {
          container, projectCode, classroom, actor: auth.user?.sub, now, obs, deps, rec, projectTitle: definition.title, logKey: "project.tracker.changes-bulk.item",
          ops: item => [
            ...(item.hasScore ? [{ kind: "score", update: { score: item.score, expectedScore: item.expected }, unchanged: () => ({ ok: true, changed: false, score: item.score }), audits: scoreAuditsOf("changes.bulk") }] : []),
            ...(item.status !== undefined ? [{
              kind: "status", update: { status: item.status }, unchanged: () => ({ ok: true, changed: false }),
              audits: (applied, targetId) => { if (touchesReady(applied)) readyChanged = true; return statusAuditsOf("changes.bulk")(applied, targetId); },
              ...(item.hasScore ? { dependsOn: 0 } : {})
            }] : [])
          ],
          combine: (item, parts) => {
            const out = { studentId: item.studentId, stageId: item.stageId, ok: parts.every(p => p.ok), parts: {} };
            let k = 0;
            if (item.hasScore) out.parts.score = strip(parts[k++]);
            if (item.status !== undefined) out.parts.status = strip(parts[k++]);
            return out;
          }
        });
        const count = kind => {
          const list = results.map(r => r.parts[kind]).filter(Boolean);
          const changed = list.filter(p => p.ok && p.changed).length, failed = list.filter(p => !p.ok).length;
          return { requested: list.length, changed, unchanged: list.length - changed - failed, failed };
        };
        return { status: 200, jsonBody: { ok: true, projectCode, readyChanged, results, totals: { requested: results.length, failed: results.filter(r => !r.ok).length, scores: count("score"), statuses: count("status") } } };
      }

      if (action === "template.update") {
        const patch = body.template && typeof body.template === "object" ? body.template : {};
        try {
          // Phase P-1 — the patch is validated against the class's current snapshot inside the CAS round (400, nothing written).
          // Phase P-9 — reads no longer persist a pending upgrade, so it is applied here first: the patch lands on the
          // upgraded snapshot and a later write can never upgrade over it.
          await svc.ensureClassConfig(container, projectCode, classroom);
          const written = await svc.updateTemplate(container, projectCode, classId, patch, now, { expectedRevision: body.expectedTemplateRevision, validate: (current, p) => validateTemplatePatch(current, p, definition.tracks.map(t => t.trackId)) });   // QA-7
          await rec(container, {
            actor: auth.user?.sub, action: "project.template.update",
            targetType: "project-template", targetId: projectCode + "/" + classId, targetLabel: classroom.name || "", details: { projectCode }
          });
          return { status: 200, jsonBody: { ok: true, projectCode, template: written } };
        } catch (e) {
          if (e instanceof StorageConflictError) return { status: 503, jsonBody: { ok: false, error: CONFLICT_MESSAGE } };
          if (e && e.httpStatus === 400) return { status: 400, jsonBody: { ok: false, error: e.message } };
          if (e && e.httpStatus === 409 && e.code === "TEMPLATE_STALE") return { status: 409, jsonBody: { ok: false, code: e.code, error: e.message } };
          throw e;
        }
      }

      return { status: 400, jsonBody: { ok: false, error: "إجراء غير معروف." } };
    } catch (e) {
      obs?.logError("project.tracker.error", e);
      return { status: 500, jsonBody: { ok: false, error: "تعذر تنفيذ عملية متابعة المشروع حاليًا." } };
    }
}

app.http("projectTracker", { methods: ["GET", "POST"], authLevel: "anonymous", route: "project-tracker", handler: withObservability("project-tracker", handler) });
module.exports = { handler };
