const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");
const { getContainer } = require("../lib/platform-storage");
const { recordAuditEventStrict } = require("../lib/audit-log");
const { resolveBagrutScope, readScopeRoster, NO_STORE } = require("../lib/bagrut/scope");
const { SENSITIVE_WINDOW_MS } = require("../lib/identity/teacher-mfa");
const { activeRules, readSettings, RulesError } = require("../lib/bagrut/rulesets");
const { RecordError, readRosterRecords } = require("../lib/bagrut/records");
const { scopeReport, summaryOf, logReportMeasure } = require("../lib/bagrut/report");
const { suppressSummary, suppressTrendDays } = require("../lib/bagrut/small-counts");
const { schoolToday } = require("../lib/bagrut/clock");
const { snapshotOf, saveSnapshot, readTrend, weekDue, weekBefore } = require("../lib/bagrut/snapshots");

// BGR7 — «بجروتي+»: the reports of a layer or of one homeroom class (docs/enterprise-bagrut-bgr-plan.md §7, §8, §21).
// Route: /api/bagrut-reports/{action?}
//
//   GET  ?cohortId=&scope=layer | scope=homeroom&classId=       → { report } — every student of the scope with the certificate status,
//        [&onlyClass=<classId>] [&cards=1]                         its reasons and each subject's standing; counts by status, class and
//                                                                  subject; the exams ahead. `onlyClass` narrows a layer to one of its
//                                                                  classes; `cards` adds each student's own card (for printing — exactly
//                                                                  what the student sees). No identity number.
//   GET  ?cohortId=&scope=principal [&view=trend]                → BGR35 { summary } — a PRINCIPAL of the layer (owner-assigned, second
//                                                                  factor): the counts only (lib/bagrut/report.js summaryOf) — no student,
//                                                                  name or grade; `onlyClass` and `cards` are «not found». Only this
//                                                                  reading asks the scope authority for `summary`; elsewhere it is a 404.
//                                                                  BGR39: a group of fewer than 5 students shows its size only (byStatus /
//                                                                  byStanding null, `suppressed`), with complementary suppression of
//                                                                  classes; the trend is totals only (lib/bagrut/small-counts.js)
//   GET  ?cohortId=&scope=…&view=trend                           → BGR31 { days, unreadable } — the layer's KEPT snapshots, oldest day first:
//                                                                  counts by status, for the layer and per class. A homeroom teacher
//                                                                  reads her class only (and a total of her class only).
//                                                                  BGR53: what holds back how many, the exams ahead, and `previous`: the
//                                                                  totals of the latest snapshot at least a week old, all suppressed
//   (scope=layer, the whole of it, not archived: `snapshotDue` — no snapshot in the last seven days)
//   POST snapshot { cohortId, weekly?: true }                   → BGR31 { snapshot } — the LAYER COORDINATOR keeps today's counts (the
//                                                                  school's day; again the same day replaces it). Counts only: no student,
//                                                                  no name, no grade. A write: an archived layer takes none (409). `weekly` (BGR53):
//                                                                  only when this week's is due, otherwise { snapshot: null }.
//   POST export { cohortId }                                    → the layer's report WITH the students' identity numbers (owner decision 4:
//                                                                  the coordinator's export carries them). The LAYER COORDINATOR only,
//                                                                  with a second-factor check of the last 10 minutes; recorded in the
//                                                                  audit log BEFORE anything is read — it cannot be recorded → 503, no data.
//
// The server decides: capability, then the module's ONE scope authority — before a student is read. A homeroom teacher gets her class;
// asking for the export, she is not a coordinator: the same 404 as anyone else. No student record is written by this route; the one
// thing it writes is a snapshot of counts (BGR31).
// Every number is the engine's (lib/bagrut/report.js); a cohort without an active rule set answers `report: null`.
// BGR8: each report served leaves one operational line, `bagrut.report.measured` — counts and a duration, no id, name or grade.
const reply = (status, body) => ({ status, headers: NO_STORE, jsonBody: body });
const NOT_FOUND = () => reply(404, { ok: false, code: "BAGRUT_NOT_FOUND", error: "غير موجود." });

async function handler(request, deps = {}, obs = null) {
  const method = String(request.method || "GET").toUpperCase();
  const action = String(request.params?.action || "").toLowerCase();
  try {
    const auth = await requireTeacherSession(request, deps);
    if (!auth.ok) return auth.response;
    const capabilityDenial = await requireCapability(auth, "bagrut-reports.js", method === "GET" ? "GET" : action, deps, obs);
    if (capabilityDenial) return capabilityDenial;
    const exporting = method === "POST" && action === "export";
    const snapshotting = method === "POST" && action === "snapshot";
    if (!exporting && !snapshotting && !(method === "GET" && !action)) return reply(404, { ok: false, code: "NOT_FOUND", error: "غير موجود." });
    const container = deps.container || (deps.getContainer || getContainer)();
    const nowMs = deps.now ? Number(deps.now()) : Date.now();
    const today = schoolToday(nowMs);   // BGR23: the school's calendar day, never the UTC one

    let cohortId, wanted, onlyClass = "", cards = false, trend = false, weekly = false;
    if (exporting || snapshotting) {
      let body = {};
      try { const b = await request.json(); body = b && typeof b === "object" ? b : {}; } catch { body = {}; }
      cohortId = String(body.cohortId || "");
      weekly = snapshotting && body.weekly === true;
      wanted = { cohortId, scope: "layer" };
    } else {
      const q = request.query && typeof request.query.get === "function" ? request.query : new URL(request.url).searchParams;
      cohortId = String(q.get("cohortId") || "").trim();
      wanted = { cohortId, scope: String(q.get("scope") || ""), classId: String(q.get("classId") || "").trim() };
      onlyClass = String(q.get("onlyClass") || "").trim();
      cards = q.get("cards") === "1";
      trend = q.get("view") === "trend";
    }
    const scope = await resolveBagrutScope(auth.user, wanted, { container, nowMs, deps, ...(exporting ? { window: SENSITIVE_WINDOW_MS } : {}), write: snapshotting, summary: !exporting && !snapshotting });
    if (!scope.ok) return scope.response;
    const principal = scope.via === "principal";   // BGR35: counts only, from here to the answer
    if (principal && (onlyClass || cards)) return NOT_FOUND();
    // BGR31 — the trend: the scope's own classes only (a homeroom teacher never reads another class's numbers).
    if (trend) {
      if (onlyClass) return NOT_FOUND();
      const { days, unreadable } = await readTrend(container, cohortId, scope.via === "layer" ? null : scope.classIds);
      // BGR39: the principal's days are totals only, and a small layer's breakdown is hidden.
      return reply(200, { ok: true, via: scope.via, cohort: { cohortId, label: scope.cohort.label, graduationYear: scope.cohort.graduationYear }, days: principal ? suppressTrendDays(days) : days, unreadable });
    }
    // A class to narrow to must be one of the scope's own: anything else is «does not exist».
    if (onlyClass && !scope.classIds.includes(onlyClass)) return NOT_FOUND();
    const read = onlyClass ? { ...scope, classIds: [onlyClass] } : scope;

    if (weekly && !(await weekDue(container, cohortId, today))) return reply(200, { ok: true, snapshot: null });
    // The snapshots are an addition to a reading: when they cannot be read, the report is still answered, without them.
    const optional = (read, without) => read.catch(e => { obs?.logError?.("bagrut.reports.snapshots.error", e, { action }); return without; });
    const cohort = { cohortId, label: scope.cohort.label, graduationYear: scope.cohort.graduationYear };
    const rules = await activeRules(container, cohortId, deps);
    if (!rules) return snapshotting ? reply(409, { ok: false, code: "BAGRUT_NO_RULESET", error: "لم تُفعَّل مجموعة قواعد لهذه الطبقة بعد." }) : reply(200, { ok: true, via: scope.via, ruleSetId: null, cohort, ...(principal ? { summary: null } : { report: null }) });
    if (exporting) {
      // Recorded before a student is read: who took the layer's identity numbers out, and when. No value in the event.
      try { await (deps.recordAuditEventStrict || recordAuditEventStrict)(container, { actor: scope.account, action: "bagrut.report.exported", targetType: "bagrut-cohort", targetId: cohortId, targetLabel: scope.cohort.label, details: { classes: scope.classIds.length, identity: true } }); }
      catch { return { status: 503, headers: { ...NO_STORE, "Retry-After": "5" }, jsonBody: { ok: false, code: "AUDIT_UNAVAILABLE", error: "تعذّر تسجيل العملية، فلم تُنفَّذ. أعد المحاولة." } }; }
    }
    const settings = await readSettings(container, cohortId, deps);
    const homerooms = await readRosterRecords(container, cohortId, await readScopeRoster(container, read, deps, { identity: exporting }));
    const report = scopeReport({ compiled: rules.compiled, settings, homerooms, today }, { identity: exporting, cards: cards && !exporting, holds: principal });
    if (weekly && !report.totals.students) return reply(200, { ok: true, snapshot: null });   // an empty layer says nothing
    if (snapshotting) {
      const kept = snapshotOf(report, { cohortId, day: today, iso: new Date(nowMs).toISOString(), actor: scope.account, ruleSetId: rules.ruleSetId });
      await saveSnapshot(container, kept);
      return reply(200, { ok: true, snapshot: { day: kept.day, takenAt: kept.takenAt, totals: kept.totals } });
    }
    logReportMeasure(obs, { via: scope.via, exported: exporting, cards: cards && !exporting, classes: read.classIds.length, report });
    if (principal) {
      const before = await optional(weekBefore(container, cohortId, today), null);
      const [previous = null] = before ? suppressTrendDays([before]) : [];
      return reply(200, { ok: true, via: scope.via, ruleSetId: rules.ruleSetId, cohort, previous: previous && previous.totals.byStatus ? { day: previous.day, totals: previous.totals } : null, summary: suppressSummary(summaryOf(report)) });   // BGR39
    }
    const snapshotDue = !exporting && !onlyClass && !cards && scope.via === "layer" && scope.cohort.status === "active" && report.totals.students > 0 && await optional(weekDue(container, cohortId, today), false);
    return reply(200, { ok: true, via: scope.via, ruleSetId: rules.ruleSetId, cohort, report, ...(snapshotDue ? { snapshotDue } : {}) });
  } catch (e) {
    if (!(e instanceof RecordError) && !(e instanceof RulesError)) obs?.logError?.("bagrut.reports.error", e, { action });
    return { status: 503, headers: { ...NO_STORE, "Retry-After": "5" }, jsonBody: { ok: false, code: "BAGRUT_UNAVAILABLE", error: "تعذّر تحميل التقرير الآن. أعد المحاولة بعد قليل." } };
  }
}

app.http("bagrutReports", { methods: ["GET", "POST"], authLevel: "anonymous", route: "bagrut-reports/{action?}", handler: withObservability("bagrut-reports", handler) });
module.exports = { handler };
