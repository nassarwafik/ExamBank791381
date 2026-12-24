// BGR57 — «بجروتي+»: the student's grade review requests (docs/enterprise-bagrut-bgr-plan.md §65).
//
//   GET  /api/student-bagrut-review                                       → { ok, writable, magen, reviews } — the student's own requests and answers
//   POST /api/student-bagrut-review   { questionnaire, reason, expected } → the same, with the new request
//
// WHO is never in the request (requirement R8): as in student-bagrut.js the student is the verified subject of the hardened student session,
// the cohort comes from that student's own classes. The body names a questionnaire OF THE STUDENT'S OWN CARD, a reason of a fixed list and
// at most one grade; nothing else of it is read. It writes the student's requests document and NOTHING of the grades' record. The answer
// never says who answered (requirement R9). An archived layer is read, and takes no request.
const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { requireActiveStudentSession } = require("../lib/student-auth");
const { resolveStudentBagrut } = require("../lib/bagrut/scope");
const { readSettings, activeRules } = require("../lib/bagrut/rulesets");
const { readRecord } = require("../lib/bagrut/records");
const { ReviewError, readReviews, readAsk, askReview, studentReviews, magenKeys } = require("../lib/bagrut/reviews");
const { schoolToday } = require("../lib/bagrut/clock");

const NO_STORE = { "Cache-Control": "no-store", "Pragma": "no-cache" };
const reply = (status, body) => ({ status, headers: NO_STORE, jsonBody: body });
const refuse = (status, code, error, extra = {}) => reply(status, { ok: false, code, error, ...extra });
const noCard = () => refuse(404, "BAGRUT_NO_CARD", "لا بطاقة بجروت لك الآن.");
const MESSAGES = {
  BAGRUT_REVIEW_INVALID: "الطلب غير صالح. اختر الاستمارة والسبب من جديد.",
  BAGRUT_REVIEW_OPEN: "لك طلب مفتوح لهذه الاستمارة. انتظر الردّ عليه.",
  BAGRUT_REVIEW_LIMIT: "لك خمسة طلبات مفتوحة. انتظر الردّ على أحدها ثم أرسل غيره.",
  BAGRUT_REVIEW_WAIT: "رُدّ على طلبك لهذه الاستمارة قبل أقل من 14 يومًا، ولم تتغيّر علامتها. راجع مربّي صفك.",
  BAGRUT_STALE: "تغيّرت طلباتك الآن. أعد المحاولة."
};

async function handler(request, deps = {}, obs = null) {
  try {
    const session = await (deps.requireActiveStudentSession || requireActiveStudentSession)(request, deps);
    if (!session.ok) return { ...session.response, headers: { ...(session.response.headers || {}), ...NO_STORE } };
    const method = String(request.method || "GET").toUpperCase();
    if (method !== "GET" && method !== "POST") return refuse(405, "METHOD_NOT_ALLOWED", "طريقة غير مدعومة.");
    const container = session.container, student = session.student;
    const studentId = String(session.user.sub || "");
    if (!studentId || String(student.userId || "") !== studentId) return noCard();
    const place = await resolveStudentBagrut(student, { container, deps });
    if (!place) return noCard();
    const cohortId = place.cohort.cohortId, writable = place.cohort.status === "active";
    const rules = await activeRules(container, cohortId, deps);
    if (!rules) return noCard();
    if (method === "GET") return reply(200, { ok: true, writable, magen: magenKeys(rules.compiled), reviews: studentReviews((await readReviews(container, cohortId, studentId)).doc.reviews, rules.compiled) });

    if (!writable) return refuse(409, "BAGRUT_COHORT_ARCHIVED", "طبقتك مؤرشفة: لا تُرسل فيها طلبات.");
    const ask = readAsk(await request.json().catch(() => null));
    if (!ask) return refuse(400, "BAGRUT_REVIEW_INVALID", MESSAGES.BAGRUT_REVIEW_INVALID);
    const settings = await readSettings(container, cohortId, deps);
    const { record } = await readRecord(container, cohortId, studentId);
    const nowMs = deps.now ? Number(deps.now()) : Date.now();
    const reviews = await askReview(container, { cohortId, studentId, ask, student: { compiled: rules.compiled, settings, record, today: schoolToday(nowMs) }, nowMs, deps });
    return reply(200, { ok: true, writable, magen: magenKeys(rules.compiled), reviews: studentReviews(reviews, rules.compiled) });
  } catch (e) {
    if (e instanceof ReviewError && MESSAGES[e.code]) return refuse(e.status, e.code, MESSAGES[e.code], e.extra);
    obs?.logWarn?.("student.bagrut.review.unavailable", { reason: e && e.code ? String(e.code) : "error" });
    return { status: 503, headers: { ...NO_STORE, "Retry-After": "5" }, jsonBody: { ok: false, code: "BAGRUT_UNAVAILABLE", error: "تعذّر تنفيذ الطلب الآن. أعد المحاولة بعد قليل." } };
  }
}

app.http("studentBagrutReview", { methods: ["GET", "POST"], authLevel: "anonymous", route: "student-bagrut-review", handler: withObservability("student-bagrut-review", handler) });
module.exports = { handler };
