// BGR50 — «بجروتي+»: the student's «ماذا لو؟» (docs/enterprise-bagrut-bgr-plan.md §63).
//
//   POST /api/student-bagrut-what-if   { assume: [{ questionnaire, grade }] }  → { ok, before, after, refused }
//
// WHO is never in the request (requirement R8): as in student-bagrut.js the student is the verified subject of the hardened student
// session, the cohort comes from that student's own classes, and the record's path from those two. The body names questionnaires and grades
// and nothing else of it is read. NOTHING IS WRITTEN: no record, no log of what was assumed; the answer is computed and forgotten. It is a
// POST only because a list does not belong in a URL. The answer is the student card's own projection (requirement R9).
const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { requireActiveStudentSession } = require("../lib/student-auth");
const { resolveStudentBagrut } = require("../lib/bagrut/scope");
const { readSettings, activeRules } = require("../lib/bagrut/rulesets");
const { readRecord } = require("../lib/bagrut/records");
const { readAssumptions, studentWhatIf } = require("../lib/bagrut/student-what-if");
const { schoolToday } = require("../lib/bagrut/clock");

const NO_STORE = { "Cache-Control": "no-store", "Pragma": "no-cache" };
const reply = (status, body) => ({ status, headers: NO_STORE, jsonBody: body });
const noCard = () => reply(404, { ok: false, code: "BAGRUT_NO_CARD", error: "لا بطاقة بجروت لك الآن." });

async function handler(request, deps = {}, obs = null) {
  try {
    const session = await (deps.requireActiveStudentSession || requireActiveStudentSession)(request, deps);
    if (!session.ok) return { ...session.response, headers: { ...(session.response.headers || {}), ...NO_STORE } };
    if (String(request.method || "").toUpperCase() !== "POST") return reply(405, { ok: false, code: "METHOD_NOT_ALLOWED", error: "طريقة غير مدعومة." });
    const body = await request.json().catch(() => null);
    const assumptions = readAssumptions(body);
    if (!assumptions) return reply(400, { ok: false, code: "BAGRUT_WHAT_IF_INVALID", error: "الافتراضات غير صالحة." });
    const container = session.container, student = session.student;
    const studentId = String(session.user.sub || "");
    if (!studentId || String(student.userId || "") !== studentId) return noCard();
    const place = await resolveStudentBagrut(student, { container, deps });
    if (!place) return noCard();
    const cohortId = place.cohort.cohortId;
    const rules = await activeRules(container, cohortId, deps);
    if (!rules) return noCard();
    const settings = await readSettings(container, cohortId, deps);
    const { record } = await readRecord(container, cohortId, studentId);
    const nowMs = deps.now ? Number(deps.now()) : Date.now();
    return reply(200, { ok: true, ...studentWhatIf({ compiled: rules.compiled, settings, record, today: schoolToday(nowMs) }, assumptions) });
  } catch (e) {
    obs?.logWarn?.("student.bagrut.what-if.unavailable", { reason: e && e.code ? String(e.code) : "error" });
    return { status: 503, headers: { ...NO_STORE, "Retry-After": "5" }, jsonBody: { ok: false, code: "BAGRUT_UNAVAILABLE", error: "تعذّر الحساب الآن. أعد المحاولة بعد قليل." } };
  }
}

app.http("studentBagrutWhatIf", { methods: ["POST"], authLevel: "anonymous", route: "student-bagrut-what-if", handler: withObservability("student-bagrut-what-if", handler) });
module.exports = { handler };
