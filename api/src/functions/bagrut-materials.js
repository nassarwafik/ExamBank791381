const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");
const storage = require("../lib/platform-storage");
const { resolveBagrutScope, readScopeStudent, resolveStudentBagrut, NO_STORE } = require("../lib/bagrut/scope");
const { activeRules, readSettings } = require("../lib/bagrut/rulesets");
const { readRecord } = require("../lib/bagrut/records");
const { studentCardView } = require("../lib/bagrut/student-card");
const { schoolToday } = require("../lib/bagrut/clock");
const { studentClasses } = require("../lib/student-classes");
const { recordEventSafely, withdrawEventSafely } = require("../lib/notification-events");
const { MaterialError, readMaterials, courseOffers, coursesAsked, readAsk, sendMaterial, withdrawMaterial, staffMaterials } = require("../lib/bagrut/materials");

// BGR58 — «بجروتي+»: learning materials for what a student misses, for the staff (docs/enterprise-bagrut-bgr-plan.md §69).
//
//   GET  /api/bagrut-materials?cohortId=&scope=&classId=&studentId=   → { planned, papers, sent, writable }
//   POST /api/bagrut-materials/send      { cohortId, scope, classId, studentId, questionnaire, courseId, moduleIds, note } → the same, and `notified`
//   POST /api/bagrut-materials/withdraw  { cohortId, scope, classId, studentId, sendId } → the same
//
// The class's own teacher or the layer's coordinator (after his second factor); a subject teacher and a principal get the 404 of a stranger.
// Nothing is ever opened for a class here: a course that is not open to the student's class is refused (409), not published. A storage error
// is a 503, never «no materials».
const reply = (status, body) => ({ status, headers: NO_STORE, jsonBody: body });
const refuse = (status, code, error) => reply(status, { ok: false, code, error });
const noticeKey = sendId => "bagrut-material:" + sendId;
const MESSAGES = {
  BAGRUT_MATERIAL_INVALID: "المادة المختارة غير صالحة لهذه الاستمارة.",
  BAGRUT_MATERIAL_NOT_NEEDED: "لم تعد هذه الاستمارة ناقصة في بطاقة الطالب. حُدّثت القائمة.",
  BAGRUT_MATERIAL_CLOSED: "لم تُرسل: هذه المادة أو بعض فصولها غير منشورة لصف الطالب الآن.",
  BAGRUT_MATERIAL_SENT: "أُرسلت هذه المادة إلى الطالب من قبل كما هي.",
  BAGRUT_MATERIAL_ELSEWHERE: "لم تُرسل: بطاقة هذا الطالب في «بجروتي+» تتبع طبقة أخرى، فلن تظهر له المادة من هنا.",
  BAGRUT_NOT_FOUND: "غير موجود.",
  BAGRUT_STALE: "تغيّرت مواد الطالب الآن. أعد المحاولة."
};

async function handler(request, deps = {}, obs = null) {
  try {
    const auth = await requireTeacherSession(request, deps);
    if (!auth.ok) return auth.response;
    const method = String(request.method || "GET").toUpperCase(), action = String((request.params && request.params.action) || "");
    const capabilityDenial = await requireCapability(auth, "bagrut-materials.js", method === "GET" ? "GET" : action, deps, obs);
    if (capabilityDenial) return capabilityDenial;
    const reading = method === "GET" && !action;
    if (!reading && !(method === "POST" && ["send", "withdraw"].includes(action))) return refuse(404, "NOT_FOUND", "غير موجود.");
    const container = deps.container || (deps.getContainer || storage.getContainer)();
    const nowMs = deps.now ? Number(deps.now()) : Date.now();

    let body;
    if (reading) body = Object.fromEntries((request.query && typeof request.query.get === "function" ? request.query : new URL(request.url).searchParams).entries());
    else { const parsed = await request.json().catch(() => null); body = parsed && typeof parsed === "object" ? parsed : {}; }
    const cohortId = String(body.cohortId || "").trim(), studentId = String(body.studentId || "");
    const scope = await resolveBagrutScope(auth.user, { cohortId, scope: String(body.scope || ""), classId: String(body.classId || "").trim() }, { container, nowMs, deps, write: !reading });
    if (!scope.ok) return scope.response;
    const found = await readScopeStudent(container, scope, studentId, deps);
    if (!found) return refuse(404, "BAGRUT_NOT_FOUND", MESSAGES.BAGRUT_NOT_FOUND);

    const writable = scope.cohort.status === "active";
    const rules = await activeRules(container, cohortId, deps);
    if (!rules) return reading ? reply(200, { ok: true, planned: false, papers: [], sent: [], writable: false }) : refuse(409, "BAGRUT_MATERIAL_NOT_NEEDED", MESSAGES.BAGRUT_MATERIAL_NOT_NEEDED);
    const { record } = await readRecord(container, cohortId, studentId);
    const card = studentCardView({ compiled: rules.compiled, settings: await readSettings(container, cohortId, deps), record, today: schoolToday(nowMs) });
    const classes = await studentClasses(found.student, name => (deps.downloadJsonOrNull || storage.downloadJsonOrNull)(container, name));
    let { doc } = await readMaterials(container, cohortId, studentId);
    const offers = await courseOffers(container, classes.open, found.classId, coursesAsked(card, doc), deps);

    let notified;
    if (action === "send") {
      const ask = readAsk(body);
      if (!ask) return refuse(400, "BAGRUT_MATERIAL_INVALID", MESSAGES.BAGRUT_MATERIAL_INVALID);
      // The student's own card is of ONE layer (his first homeroom): what another layer sends would never be seen.
      const place = await resolveStudentBagrut(found.student, { container, deps });
      if (!place || place.cohort.cohortId !== cohortId) return refuse(409, "BAGRUT_MATERIAL_ELSEWHERE", MESSAGES.BAGRUT_MATERIAL_ELSEWHERE);
      const through = classes.open.find(c => c.classId === found.classId) || classes.open[0];
      const done = await sendMaterial(container, { cohortId, studentId, ask, card, offers, actor: scope.account, actorName: auth.user.displayName, nowMs, deps });
      // The student's notification inside the platform. It is secondary: when it cannot be recorded the material is still in the card, and the teacher is told.
      // The same again writes nothing, but brings a notification that was never recorded (the first answer was lost).
      const event = await recordEventSafely(container, { scope: "student", studentId, type: "bagrut_material", dedupeKey: noticeKey(done.sendId), data: { classId: through ? through.classId : found.classId, courseId: ask.courseId, moduleIds: ask.moduleIds } }, deps, obs);
      if (done.replaced) await withdrawEventSafely(container, { studentId, dedupeKey: noticeKey(done.replaced) }, deps, obs);
      notified = Boolean(event && (event.recorded || event.duplicate));
      // Taken back or replaced by another between the write and the event: whoever did it found no event to withdraw, so it is withdrawn here.
      const now = await readMaterials(container, cohortId, studentId);
      if (!now.doc.sent.some(s => s.sendId === done.sendId)) {
        await withdrawEventSafely(container, { studentId, dedupeKey: noticeKey(done.sendId) }, deps, obs);
        return refuse(409, "BAGRUT_STALE", MESSAGES.BAGRUT_STALE);
      }
      doc = now.doc;
      if (done.repeated && event && event.duplicate) return refuse(409, "BAGRUT_MATERIAL_SENT", MESSAGES.BAGRUT_MATERIAL_SENT);
    }
    if (action === "withdraw") {
      const sendId = String(body.sendId || "");
      doc = await withdrawMaterial(container, { cohortId, studentId, sendId, actor: scope.account, nowMs, deps });
      await withdrawEventSafely(container, { studentId, dedupeKey: noticeKey(sendId) }, deps, obs);
    }
    return reply(200, { ok: true, ...staffMaterials(card, doc, offers), writable, ...(notified === undefined ? {} : { notified }) });
  } catch (e) {
    if (e instanceof MaterialError && MESSAGES[e.code]) return refuse(e.status, e.code, MESSAGES[e.code]);
    obs?.logError?.("bagrut.materials.error", e);
    return { status: 503, headers: { ...NO_STORE, "Retry-After": "5" }, jsonBody: { ok: false, code: "BAGRUT_UNAVAILABLE", error: "تعذّر تنفيذ الطلب الآن. أعد المحاولة بعد قليل." } };
  }
}

app.http("bagrutMaterials", { methods: ["GET", "POST"], authLevel: "anonymous", route: "bagrut-materials/{action?}", handler: withObservability("bagrut-materials", handler) });
module.exports = { handler };
