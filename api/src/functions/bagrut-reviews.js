const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");
const { getContainer } = require("../lib/platform-storage");
const { resolveBagrutScope, readScopeRoster, readScopeStudent, NO_STORE } = require("../lib/bagrut/scope");
const { activeRules } = require("../lib/bagrut/rulesets");
const { readRecord, readRosterRecords } = require("../lib/bagrut/records");
const { ReviewError, readReviewsOf, answerReview, staffReviews } = require("../lib/bagrut/reviews");

// BGR57 — «بجروتي+»: the students' grade review requests, for the staff (docs/enterprise-bagrut-bgr-plan.md §65).
//
//   GET  /api/bagrut-reviews?cohortId=&scope=&classId=    → { open, answered, days } — the open requests, and those answered lately
//   POST /api/bagrut-reviews/answer   { cohortId, scope, classId, studentId, reviewId, answer, seen } → { ok }
//
// The class's own teacher or the layer's coordinator (after his second factor); whoever answers first closes the request. A subject teacher
// and a principal get the 404 of a stranger. An answer changes NO grade: a grade is corrected through bagrut-records.js, recorded as always,
// and «corrected» is refused until it was. A storage error is a 503, never «no requests».
const reply = (status, body) => ({ status, headers: NO_STORE, jsonBody: body });
const refuse = (status, code, error) => reply(status, { ok: false, code, error });
const MESSAGES = {
  BAGRUT_REVIEW_INVALID: "الردّ غير صالح.",
  BAGRUT_NOT_FOUND: "غير موجود.",
  BAGRUT_REVIEW_ANSWERED: "رُدّ على هذا الطلب قبلك. حُدّثت القائمة.",
  BAGRUT_REVIEW_UNCHANGED: "لم تتغيّر العلامة منذ الطلب. صحّحها في بطاقة الطالب أولًا، ثم اختر «صُحّحت العلامة».",
  BAGRUT_REVIEW_MOVED: "تغيّرت علامة هذه الاستمارة منذ فُتحت القائمة. حُدّثت: راجعها ثم أعد الردّ.",
  BAGRUT_STALE: "تغيّرت طلبات الطالب الآن. أعد المحاولة."
};

async function handler(request, deps = {}, obs = null) {
  try {
    const auth = await requireTeacherSession(request, deps);
    if (!auth.ok) return auth.response;
    const method = String(request.method || "GET").toUpperCase(), action = String((request.params && request.params.action) || "");
    const capabilityDenial = await requireCapability(auth, "bagrut-reviews.js", method === "GET" ? "GET" : action, deps, obs);
    if (capabilityDenial) return capabilityDenial;
    const container = deps.container || (deps.getContainer || getContainer)();
    const nowMs = deps.now ? Number(deps.now()) : Date.now();
    if (method === "GET" && !action) {
      const q = request.query && typeof request.query.get === "function" ? request.query : new URL(request.url).searchParams;
      const cohortId = String(q.get("cohortId") || "").trim();
      const scope = await resolveBagrutScope(auth.user, { cohortId, scope: String(q.get("scope") || ""), classId: String(q.get("classId") || "").trim() }, { container, nowMs, deps });
      if (!scope.ok) return scope.response;
      const homerooms = await readScopeRoster(container, scope, deps);
      const asked = await readReviewsOf(container, cohortId, homerooms.flatMap(h => h.students.map(s => s.userId)));
      const ids = new Set(asked.map(a => a.studentId));   // only the records of those who asked are read
      const rooms = await readRosterRecords(container, cohortId, homerooms.map(h => ({ ...h, students: h.students.filter(s => ids.has(s.userId)) })));
      const rules = await activeRules(container, cohortId, deps);
      return reply(200, { ok: true, ...staffReviews(rooms, asked, rules ? rules.compiled : null, nowMs) });
    }
    if (method !== "POST" || action !== "answer") return refuse(404, "NOT_FOUND", "غير موجود.");

    const parsed = await request.json().catch(() => null), body = parsed && typeof parsed === "object" ? parsed : {};
    const cohortId = String(body.cohortId || ""), studentId = String(body.studentId || "");
    const scope = await resolveBagrutScope(auth.user, { cohortId, scope: String(body.scope || ""), classId: String(body.classId || "") }, { container, nowMs, deps, write: true });
    if (!scope.ok) return scope.response;
    if (!(await readScopeStudent(container, scope, studentId, deps))) return refuse(404, "BAGRUT_NOT_FOUND", MESSAGES.BAGRUT_NOT_FOUND);
    const { record } = await readRecord(container, cohortId, studentId);
    await answerReview(container, { cohortId, studentId, reviewId: String(body.reviewId || ""), answer: body.answer, seen: body.seen, record, actor: scope.account, actorName: String(auth.user.displayName || ""), nowMs, deps });
    return reply(200, { ok: true });
  } catch (e) {
    if (e instanceof ReviewError && MESSAGES[e.code]) return refuse(e.status, e.code, MESSAGES[e.code]);
    obs?.logError?.("bagrut.reviews.error", e);
    return { status: 503, headers: { ...NO_STORE, "Retry-After": "5" }, jsonBody: { ok: false, code: "BAGRUT_UNAVAILABLE", error: "تعذّر تنفيذ الطلب الآن. أعد المحاولة بعد قليل." } };
  }
}

app.http("bagrutReviews", { methods: ["GET", "POST"], authLevel: "anonymous", route: "bagrut-reviews/{action?}", handler: withObservability("bagrut-reviews", handler) });
module.exports = { handler };
