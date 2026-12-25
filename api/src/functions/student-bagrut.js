// BGR6 — «بجروتي+»: «بطاقتي في البجروت», what a student may see of their own Bagrut record (docs/enterprise-bagrut-bgr-plan.md §7, §8, §20).
//
//   GET /api/student-bagrut      → { ok, card }: the student's certificate status and what is missing, each planned subject with
//                                   its components and the student's own grades, the lowest grade still needed, and the dated
//                                   exams still ahead — or { ok, card: null } for a student of no Bagrut cohort (nothing is shown)
//
// BGR58 — beside the card, `materials`: what the teacher sent for a paper the student still needs and is open to him now; null when it could
// not be read. It is no part of the card: the staff's own reading of the card (the reports) has none.
//
// THE STUDENT NAMES NOTHING (requirement R8). The route reads no query, no body and no route parameter: the student is the verified
// subject of the hardened student session (an archived / disabled account or a revoked session is 401), the cohort is found from that
// student's own classes by the module's one scope authority (lib/bagrut/scope.js resolveStudentBagrut), and the record's path is built
// from those two verified identifiers. A teacher's or an owner's token is not a student token: 401.
//
// The answer is ONE fixed projection (lib/bagrut/student-card.js): never the manual estimate, the staff note, or who entered a grade
// (requirement R9). Every number is the engine's, computed here with the cohort's active rule set — the same computation as the
// coordinator's card. A cohort without an active rule set has nothing to show yet: { card: null }.
// A storage error or an unreadable document is a 503 — never «no card», never an empty card.
const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { requireActiveStudentSession } = require("../lib/student-auth");
const { resolveStudentBagrut } = require("../lib/bagrut/scope");
const { readSettings, activeRules } = require("../lib/bagrut/rulesets");
const { readRecord } = require("../lib/bagrut/records");
const { studentCardView } = require("../lib/bagrut/student-card");
const { schoolToday } = require("../lib/bagrut/clock");
const { studentClasses } = require("../lib/student-classes");
const { downloadJsonOrNull } = require("../lib/platform-storage");
const { readMaterials, courseOffers, studentMaterials } = require("../lib/bagrut/materials");

const NO_STORE = { "Cache-Control": "no-store", "Pragma": "no-cache" };
const reply = (status, body) => ({ status, headers: NO_STORE, jsonBody: body });
const unavailable = () => ({ status: 503, headers: { ...NO_STORE, "Retry-After": "5" }, jsonBody: { ok: false, code: "BAGRUT_UNAVAILABLE", error: "تعذّر قراءة بطاقتك الآن. أعد المحاولة بعد قليل." } });

/** BGR58 — what the teacher sent of the learning materials and is open to the student now; null when it could not be read (the page says so: the grades never wait for it). */
async function ownMaterials({ container, student, cohortId, studentId, classId, card, deps, obs }) {
  try {
    const { doc } = await readMaterials(container, cohortId, studentId);
    if (!doc.sent.length) return [];
    const classes = await studentClasses(student, name => (deps.downloadJsonOrNull || downloadJsonOrNull)(container, name));
    return studentMaterials(card, doc, await courseOffers(container, classes.open, classId, doc.sent.map(s => s.courseId), deps));
  } catch (e) {
    obs?.logWarn?.("student.bagrut.materials.unavailable", { reason: e && e.code ? String(e.code) : "error" });
    return null;
  }
}

async function handler(request, deps = {}, obs = null) {
  try {
    const session = await (deps.requireActiveStudentSession || requireActiveStudentSession)(request, deps);
    if (!session.ok) return { ...session.response, headers: { ...(session.response.headers || {}), ...NO_STORE } };
    if (String(request.method || "GET").toUpperCase() !== "GET") return reply(405, { ok: false, code: "METHOD_NOT_ALLOWED", error: "طريقة غير مدعومة." });
    const container = session.container, student = session.student;
    // The one identifier of this request: the session's verified subject, and the document that subject's session was checked against.
    const studentId = String(session.user.sub || "");
    if (!studentId || String(student.userId || "") !== studentId) return reply(200, { ok: true, card: null });
    const place = await resolveStudentBagrut(student, { container, deps });
    if (!place) return reply(200, { ok: true, card: null });
    const cohortId = place.cohort.cohortId;
    const rules = await activeRules(container, cohortId, deps);
    if (!rules) return reply(200, { ok: true, card: null });
    const settings = await readSettings(container, cohortId, deps);
    const { record } = await readRecord(container, cohortId, studentId);
    const nowMs = deps.now ? Number(deps.now()) : Date.now();
    const card = studentCardView({ compiled: rules.compiled, settings, record, today: schoolToday(nowMs) });   // BGR23: the school's calendar day
    const materials = await ownMaterials({ container, student, cohortId, studentId, classId: place.classId, card, deps, obs });
    return reply(200, { ok: true, card: { cohort: { label: String(place.cohort.label || ""), graduationYear: place.cohort.graduationYear }, className: place.className, ...card }, materials });
  } catch (e) {
    obs?.logWarn?.("student.bagrut.unavailable", { reason: e && e.code ? String(e.code) : "error" });
    return unavailable();
  }
}

app.http("studentBagrut", { methods: ["GET"], authLevel: "anonymous", route: "student-bagrut", handler: withObservability("student-bagrut", handler) });
module.exports = { handler };
