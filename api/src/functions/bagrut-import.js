const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");
const { getContainer } = require("../lib/platform-storage");
const { resolveBagrutScope, readScopeRoster, NO_STORE } = require("../lib/bagrut/scope");
const { SENSITIVE_WINDOW_MS } = require("../lib/identity/teacher-mfa");
const { activeRules, RulesError } = require("../lib/bagrut/rulesets");
const { RecordError } = require("../lib/bagrut/records");
const { ImportError, previewImport, applyImport, approveImport, cancelImportRequest, readBatch, listBatches, batchSummary } = require("../lib/bagrut/import");
const { twoPersonImport } = require("../lib/bagrut/cohorts");

// BGR4 — «بجروتي+»: importing a class workbook from Excel (docs/enterprise-bagrut-bgr-plan.md §6, §7, §18). Route: /api/bagrut-import/{action?}
// The LAYER COORDINATOR only.
//
//   GET  ?cohortId=                    → the cohort's import batches and its homeroom classes (to say which sheet is which class)
//   GET  ?cohortId=&batchId=           → one batch: its state and how far its application went
//   POST preview { cohortId, grid, sheetClasses: { <sheet name>: <classId> } }
//                                      → the REPORT: what each sheet is, every defect of the workbook, every final it shows that is not
//                                        the engine's, and what each line would do. Nothing of a student is written
//   POST apply   { cohortId, batchId, reportDigest, acceptOtherClass?: [row keys], acceptConflicts?: ["<row key>:<questionnaire>"] }
//                                      → applies the report the coordinator saw (second factor of the last 10 minutes). Resumable;
//                                        applying it again changes nothing
//                                      BGR41: on a layer where the owner turned on TWO-PERSON import, «apply» on a previewed batch only
//                                        STORES A REQUEST (202 { requested: true, approval }) with these acceptances; nothing is written.
//                                        Once the batch is applying (approved), «apply» resumes it as before, for any coordinator
//   POST approve { cohortId, batchId, reportDigest }   BGR41 → ANOTHER coordinator (second factor of the last 10 minutes) approves the
//                                        open request; the batch applies its first slice with the request's acceptances (403
//                                        BAGRUT_SELF_APPROVAL for its author, 409 BAGRUT_NO_PENDING / BAGRUT_PENDING_EXPIRED)
//   POST cancel  { cohortId, batchId }   BGR41 → the request is withdrawn or declined (any coordinator of the layer)
//   GET carries { twoPersonImport } and, per batch, { approval: { requestedAt, expiresAt, mine, expired, reportDigest, students,
//                                        otherClass, conflicts } | null } — counts only, no row and no name
//
// The workbook file is never uploaded: `grid` is what the browser read from it. The report is computed HERE, with the cohort's
// active rule set. A line is matched by its identity number; the import never creates or enrols a student, and an account outside
// the cohort is answered exactly like no account.
const reply = (status, body) => ({ status, headers: NO_STORE, jsonBody: body });
const MESSAGES = {
  BAGRUT_IMPORT_WORKBOOK_INVALID: "تعذّر قراءة المصنّف.",
  BAGRUT_IMPORT_TOO_LARGE: "المصنّف أكبر من الحد المسموح للاستيراد.",
  BAGRUT_IMPORT_NOT_FOUND: "دفعة الاستيراد غير موجودة.",
  BAGRUT_IMPORT_REPORT_CHANGED: "هذا ليس التقرير الذي عُرض. أعد المعاينة.",
  BAGRUT_IMPORT_RULES_CHANGED: "تغيّرت قواعد الطبقة بعد المعاينة. أعد المعاينة.",
  BAGRUT_NO_RULESET: "لم تُفعَّل مجموعة قواعد لهذه الطبقة بعد.",
  BAGRUT_IMPORT_AWAITING_APPROVAL: "هذا الاستيراد ينتظر موافقة مركّز ثانٍ.",
  BAGRUT_NO_PENDING: "لا طلب تطبيق بانتظار الموافقة لهذا الاستيراد.",
  BAGRUT_PENDING_EXPIRED: "انتهت مدة طلب التطبيق (72 ساعة). اطلب التطبيق من جديد.",
  BAGRUT_SELF_APPROVAL: "لا يوافق المركّز على طلبه: يوافق عليه مركّز آخر.",
  AUDIT_UNAVAILABLE: "تعذّر تسجيل العملية، فلم تُنفَّذ. أعد المحاولة."
};

async function handler(request, deps = {}, obs = null) {
  const method = String(request.method || "GET").toUpperCase();
  const action = String(request.params?.action || "").toLowerCase();
  try {
    const auth = await requireTeacherSession(request, deps);
    if (!auth.ok) return auth.response;
    const capabilityDenial = await requireCapability(auth, "bagrut-import.js", method === "GET" ? "GET" : action, deps, obs);
    if (capabilityDenial) return capabilityDenial;
    const container = deps.container || (deps.getContainer || getContainer)();
    const nowMs = deps.now ? Number(deps.now()) : Date.now();
    let body = {};
    if (method === "POST") { try { const b = await request.json(); body = b && typeof b === "object" ? b : {}; } catch { body = {}; } }
    const q = request.query && typeof request.query.get === "function" ? request.query : new URL(request.url).searchParams;
    const cohortId = method === "GET" ? String(q.get("cohortId") || "").trim() : String(body.cohortId || "");
    if (method !== "GET" && !(method === "POST" && (action === "preview" || action === "apply" || action === "approve" || action === "cancel"))) return reply(404, { ok: false, code: "NOT_FOUND", error: "غير موجود." });
    if (method === "GET" && action) return reply(404, { ok: false, code: "NOT_FOUND", error: "غير موجود." });

    const scope = await resolveBagrutScope(auth.user, { cohortId, scope: "layer" }, { container, nowMs, deps, ...(action === "apply" || action === "approve" ? { window: SENSITIVE_WINDOW_MS } : {}), write: method === "POST" });
    if (!scope.ok) return scope.response;

    if (method === "GET") {
      const batchId = String(q.get("batchId") || "").trim();
      if (batchId) {
        const batch = await readBatch(container, cohortId, batchId);
        return batch ? reply(200, { ok: true, batch: batchSummary(batch, scope.account, nowMs) }) : reply(404, { ok: false, code: "BAGRUT_IMPORT_NOT_FOUND", error: MESSAGES.BAGRUT_IMPORT_NOT_FOUND });
      }
      const homerooms = (await readScopeRoster(container, scope, deps)).map(room => ({ classId: room.classId, name: room.name, students: room.students.length }));
      return reply(200, { ok: true, batches: await listBatches(container, cohortId, scope.account, nowMs), homerooms, twoPersonImport: twoPersonImport(scope.cohort) });
    }
    const rules = await activeRules(container, cohortId, deps);
    if (!rules) return reply(409, { ok: false, code: "BAGRUT_NO_RULESET", error: MESSAGES.BAGRUT_NO_RULESET });
    const ctx = { scope, compiled: rules.compiled, ruleSetId: rules.ruleSetId, actor: scope.account, actorName: String(auth.user.displayName || ""), nowMs, deps, twoPerson: twoPersonImport(scope.cohort) };
    if (action === "preview") return reply(200, { ok: true, ...(await previewImport(container, { grid: body.grid, sheetClasses: body.sheetClasses }, ctx)) });
    if (action === "approve") return reply(200, { ok: true, ...(await approveImport(container, { batchId: body.batchId, reportDigest: body.reportDigest }, ctx)) });
    if (action === "cancel") return reply(200, { ok: true, ...(await cancelImportRequest(container, { batchId: body.batchId }, ctx)) });
    const applied = await applyImport(container, { batchId: body.batchId, reportDigest: body.reportDigest, acceptOtherClass: body.acceptOtherClass, acceptConflicts: body.acceptConflicts }, ctx);
    return reply(applied.requested ? 202 : 200, { ok: true, ...applied });
  } catch (e) {
    if (e instanceof ImportError || e instanceof RulesError || e instanceof RecordError) return reply(e.status, { ok: false, code: e.code, error: MESSAGES[e.code] || "تعذّر تنفيذ الطلب.", ...(e.extra && e.extra.problems ? { problems: e.extra.problems } : {}) });
    obs?.logError?.("bagrut.import.error", e, { action });
    return { status: 503, headers: { ...NO_STORE, "Retry-After": "5" }, jsonBody: { ok: false, code: "BAGRUT_UNAVAILABLE", error: "تعذّر تنفيذ الطلب الآن. أعد المحاولة بعد قليل." } };
  }
}

app.http("bagrutImport", { methods: ["GET", "POST"], authLevel: "anonymous", route: "bagrut-import/{action?}", handler: withObservability("bagrut-import", handler) });
module.exports = { handler };
