// H7-3b (docs/enterprise-h7-ai-educational-assistant.md §4, §7 row H7-3; design record docs/enterprise-assistant-route-h73.md §13) —
// the student assistant's route: ONE question about a course book, answered from that book's passages by the platform's provider.
//     POST /api/student-assistant/ask  { courseId, question } (exactly) → 200 { ok, answered, answer, sources, requestId }
//
// ORDER (every request; each step refuses before the next one runs, and the provider is the LAST call):
//   1. an ACTIVE student session (requireActiveStudentSession: the persisted student document, never a token claim) → 401;
//   1b. H7-3b-2 (L2): ONE token of the student's own bucket (20 an hour), before ANY costly read → 429 ASSISTANT_LIMIT. A refusal here
//      costs one read and nothing else: no write, no counter, no class, consent, assignment or submission read; a storage error → 503;
//   2. the body: exactly { courseId, question }, a safe course id, a question of 2..500 characters → 400;
//   3. the class of the student that offers this book (the reader's own rule, classroomServing + offersCourse) — the class comes from
//      the student's document, never from the body → 403 ASSISTANT_BOOK_UNAVAILABLE;
//   4. the class gate (class-access.js), in EVERY access mode: the teacher's switch, the paid capability (enforce), the school's
//      recorded consent → 403 ASSISTANT_DISABLED / 403 ASSISTANT_CONSENT_MISSING / 503 ASSISTANT_UNAVAILABLE;
//   5. the EXAM LOCK (exam-lock.js) on the session's own student document → 403 ASSISTANT_EXAM_LOCK (a live attempt, an open exam
//      window, an open project exam form — or any state it cannot read: fail closed);
//   5b. H7-3b-2: the SIMILARITY CHECK (assignment-similarity.js): the question against the question text (never a solution or key) of the assignments
//      OPEN for this student in their classes → 403 ASSISTANT_SIMILAR_TO_ASSIGNMENT, naming no assignment; a state it cannot read →
//      503 (fail closed). It reads only what the exam lock read: both get the same request-scoped read cache;
//   6. the course entitlement of the class (classCourseDecision, as the reader) and the modules published to it → the search scope;
//   7. the per-class limit (ask-limits.js; the student's token was spent in 1b, never twice) → 429 ASSISTANT_LIMIT; a storage error → 503;
//   8. retrieval: searchPassages within that scope only (solutions are not in the index, AI1). No passage → 200 «لم أجد هذا في كتابك»
//      with no provider call;
//   9. the request to the provider, minimised (ask-prompt.js: the fixed instructions, the question and the passages — no name, id,
//      class or school);
//  10. the monthly cost cap: unusable cost settings → 503; the cost bound of THIS request reserved in the month's ledger, or 429
//      ASSISTANT_LIMIT (reason MONTHLY_CAP) when it would pass the cap; a storage error → 503 — all before the provider;
//  11. the provider call (provider-call.js, through the platform's existing client); a failure → 503, the reservation stays charged;
//  12. the answer check: it must cite at least one SENT passage, else «لم أجد هذا في كتابك» (ASSISTANT_NO_SOURCE); H7-3b-2b: display
//      controls are removed from the answer, and an answer that echoes the fixed instructions is WITHHELD — the student gets the same
//      «لم أجد هذا في كتابك», counted ASSISTANT_ANSWER_WITHHELD (docs/enterprise-assistant-adversarial-h73d.md);
//  13. the ledger settled to the reported usage; the outcome COUNTED (ask-usage.js: codes and cited book places, never text) —
//      both best-effort after the answer is known: a failure there never changes the answer and never under-counts the cost.
//
// NO TEXT IS STORED (owner decision H7-ق3): not the question, not the passages, not the answer. Telemetry carries outcome codes only.
// Every refusal carries a stable code and an Arabic message, and names no class, school, assignment or other student.
const { app } = require("@azure/functions");
const crypto = require("crypto");
const { withObservability } = require("../lib/observability");
const { requireActiveStudentSession } = require("../lib/student-auth");
const storage = require("../lib/platform-storage");
const { classroomServing, offersCourse } = require("../lib/student-classes");
const { getVisibleLearningModuleIds } = require("../lib/class-learning-materials");
const { classCourseDecision } = require("../lib/access/course-access");
const { decideClassAssistantAccess } = require("../lib/assistant/class-access");
const { decideAssistantExamLock } = require("../lib/assistant/exam-lock");
const { decideAssignmentSimilarity, SIMILAR_CODE } = require("../lib/assistant/assignment-similarity");
const { searchPassages, MAX_QUERY_CHARS } = require("../lib/assistant/retrieval-index");
const { spendAskToken, readCostSettings, reservationMicroUsd, costMicroUsd, reserveMonthlyCost, settleMonthlyCost, monthOf, MAX_OUTPUT_TOKENS } = require("../lib/assistant/ask-limits");
const { buildProviderRequest, checkAnswer, ANSWER_SCHEMA, SCHEMA_NAME, NO_SOURCE_ANSWER } = require("../lib/assistant/ask-prompt");
const { callAssistantProvider } = require("../lib/assistant/provider-call");
const { recordAskOutcome, REASONS } = require("../lib/assistant/ask-usage");

const COURSE_ID = /^[A-Za-z0-9_-]{1,64}$/;
const BODY_KEYS = ["courseId", "question"];
const MIN_QUESTION_CHARS = 2;
const MAX_QUESTION_CHARS = MAX_QUERY_CHARS;   // 500: what the retrieval reads
const PASSAGES_K = 3;
const NO_STORE = { "Cache-Control": "no-store" };
const MESSAGES = Object.freeze({
  REQUEST_INVALID: "طلب غير صالح.",
  QUESTION_EMPTY: "اكتب سؤالك أولًا.",
  QUESTION_TOO_LONG: "السؤال أطول من الحد المسموح (500 حرف).",
  ASSISTANT_BOOK_UNAVAILABLE: "هذا الكتاب غير متاح لصفك.",
  ASSISTANT_DISABLED: "المساعد التعليمي غير مفعّل لصفك.",
  ASSISTANT_CONSENT_MISSING: "المساعد التعليمي غير متاح لمدرستك بعد.",
  ASSISTANT_UNAVAILABLE: "المساعد التعليمي غير متاح حاليًا. حاول مرة أخرى بعد قليل.",
  ASSISTANT_EXAM_LOCK: "المساعد التعليمي مغلق الآن: لديك امتحان مفتوح، أو تعذّر التأكد من ذلك.",
  ASSISTANT_SIMILAR_TO_ASSIGNMENT: "سؤالك قريب جدًا من سؤال في واجب ما زال مفتوحًا لك، فلا يجيب عنه المساعد. ارجع إلى كتابك، أو اسأل معلمك.",
  ASSISTANT_LIMIT: "سألت كثيرًا في وقت قصير. انتظر قليلًا ثم اسأل مرة أخرى.",
  ASSISTANT_MONTHLY_CAP: "بلغ المساعد التعليمي حدّه لهذا الشهر، فهو مغلق حتى بداية الشهر القادم.",
  COURSE_NOT_AVAILABLE: "هذا الكتاب غير متاح حاليًا."
});

const reply = (status, body, headers = {}) => ({ status, headers: { ...NO_STORE, ...headers }, jsonBody: body });
const refuse = (status, code, extra = {}, headers = {}) => reply(status, { ok: false, code, error: MESSAGES[code] || MESSAGES.ASSISTANT_UNAVAILABLE, ...extra }, headers);
const unavailable = () => refuse(503, "ASSISTANT_UNAVAILABLE", { retryable: true }, { "Retry-After": "5" });
const isDoc = v => !!v && typeof v === "object" && !Array.isArray(v);
/** The book place of a passage, as the student sees it: ids and titles of the book only. */
const placeOf = p => ({ courseId: p.courseId, moduleId: p.moduleId, lessonId: p.lessonId, pageId: p.pageId, blockId: p.blockId, moduleTitle: p.moduleTitle, lessonTitle: p.lessonTitle, pageTitle: p.pageTitle });
const secondsToNextMonth = nowMs => { const d = new Date(nowMs); return Math.max(1, Math.ceil((Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) - nowMs) / 1000)); };

/**
 * H7-3b-2 — the request's READ CACHE: every document and listing is read from storage at most once per request, and each caller gets its
 * own copy. The exam lock and the similarity check read the same class documents, assignments and own submissions: through this cache
 * the similarity check adds no storage operation to the request. A failed read stays failed for the rest of the request (fail closed
 * twice, never a retry that could read a different state).
 */
function requestReadCache(base) {
  const docs = new Map(), lists = new Map();
  const copy = v => (v === null || v === undefined ? v : structuredClone(v));
  const once = (map, key, read) => { if (!map.has(key)) map.set(key, Promise.resolve().then(read)); return map.get(key).then(copy); };
  return {
    downloadJsonOrNull: (container, name) => once(docs, String(name), () => base.downloadJsonOrNull(container, name)),
    listJson: (container, prefix) => once(lists, String(prefix), () => base.listJson(container, prefix)),
    mapConcurrent: base.mapConcurrent, getReadConcurrency: base.getReadConcurrency
  };
}

async function readBody(request) {
  let body;
  try { body = await request.json(); } catch { return { error: "REQUEST_INVALID" }; }
  if (!isDoc(body) || Object.keys(body).some(k => !BODY_KEYS.includes(k))) return { error: "REQUEST_INVALID" };
  if (typeof body.courseId !== "string" || !COURSE_ID.test(body.courseId) || typeof body.question !== "string") return { error: "REQUEST_INVALID" };
  const question = body.question.trim();
  if (question.length < MIN_QUESTION_CHARS) return { error: "QUESTION_EMPTY" };
  if (question.length > MAX_QUESTION_CHARS) return { error: "QUESTION_TOO_LONG" };
  return { courseId: body.courseId, question };
}

/**
 * deps (tests only): { requireActiveStudentSession, downloadJsonOrNull, listJson, mapConcurrent, getReadConcurrency, mutateJsonWithRetry,
 *                      now, env, courseIndex, callAssistantProvider, randomId }
 */
async function handler(request, deps = {}, obs = null) {
  const d = isDoc(deps) ? deps : {};
  const log = (event, fields) => { try { if (obs && typeof obs.logInfo === "function") obs.logInfo(event, fields); } catch { /* logging never changes the answer */ } };
  const now = () => (d.now ? d.now() : Date.now());
  const readers = requestReadCache({
    downloadJsonOrNull: d.downloadJsonOrNull || storage.downloadJsonOrNull, listJson: d.listJson || storage.listJson,
    mapConcurrent: d.mapConcurrent || storage.mapConcurrent, getReadConcurrency: d.getReadConcurrency || storage.getReadConcurrency
  });
  const writers = { mutateJsonWithRetry: d.mutateJsonWithRetry || storage.mutateJsonWithRetry, now };
  const env = d.env || process.env;

  // 1. the student
  const sess = await (d.requireActiveStudentSession || requireActiveStudentSession)(request, d);
  if (!sess.ok) return sess.response || refuse(401, "REQUEST_INVALID");
  const container = sess.container;
  const student = sess.student;

  // 1b. L2: the student's own token, before any costly read. A refusal is not counted (counting is a write to the month's shared counters).
  let first;
  try { first = await spendAskToken(container, "student", String(student.userId || ""), writers); } catch { log("assistant.refused", { outcome: "ASSISTANT_UNAVAILABLE", counted: false }); return unavailable(); }
  if (!first.allowed) {
    const retryAfterSeconds = Math.max(1, Number(first.retryAfterSeconds) || 1);
    log("assistant.refused", { outcome: "ASSISTANT_LIMIT", counted: false });
    return refuse(429, "ASSISTANT_LIMIT", { reason: "STUDENT", retryAfterSeconds }, { "Retry-After": String(retryAfterSeconds) });
  }

  // 2. the body
  const parsed = await readBody(request);
  if (parsed.error) return refuse(400, parsed.error);
  const { courseId, question } = parsed;

  // From here every answer is counted (codes only, best-effort).
  const month = monthOf(now());
  const count = async (outcome, sources = [], reasons = []) => {
    try { await recordAskOutcome(container, { month, outcome, sources, reasons }, writers); } catch { log("assistant.usage.unrecorded", { outcome }); }
  };
  // RF1: a refusal may carry fixed reason codes (the similarity check's basis or its unknown reason): counted and logged, never text
  const refuseCounted = async (outcome, response, reasons = []) => {
    await count(outcome, [], reasons);
    log("assistant.refused", reasons.length ? { outcome, reasons } : { outcome });
    return response;
  };

  // 3. the class that offers this book to the student (from the student's own document)
  let classroom;
  try { classroom = await classroomServing(student, name => readers.downloadJsonOrNull(container, name), offersCourse(courseId)); } catch { return refuseCounted("ASSISTANT_UNAVAILABLE", unavailable()); }
  if (!isDoc(classroom) || typeof classroom.classId !== "string" || !offersCourse(courseId)(classroom)) return refuseCounted("ASSISTANT_BOOK_UNAVAILABLE", refuse(403, "ASSISTANT_BOOK_UNAVAILABLE"));

  // 4. the class gate: switch, paid capability (enforce), school consent — in every access mode
  const gate = await decideClassAssistantAccess({ container, classId: classroom.classId }, { ...readers, env });
  if (!gate.open) {
    if (gate.code === "ASSISTANT_UNAVAILABLE") return refuseCounted("ASSISTANT_UNAVAILABLE", unavailable());
    return refuseCounted(gate.code, refuse(403, gate.code));
  }

  // 5. the exam lock, on the session's own student document
  const lock = await decideAssistantExamLock({ container, student, nowMs: now() }, readers);
  if (!lock || lock.locked !== false) return refuseCounted("ASSISTANT_EXAM_LOCK", refuse(403, "ASSISTANT_EXAM_LOCK"));

  // 5b. the similarity check against the assignments open for this student (the same reads as the lock, from the request's cache)
  const similarity = await decideAssignmentSimilarity({ container, student, question, nowMs: now() }, readers);
  if (!similarity || similarity.open !== true) {
    if (similarity && similarity.code === SIMILAR_CODE) return refuseCounted("ASSISTANT_SIMILAR_TO_ASSIGNMENT", refuse(403, "ASSISTANT_SIMILAR_TO_ASSIGNMENT"), Array.isArray(similarity.basis) ? [...similarity.basis] : []);
    const why = "SIMILARITY_" + String(similarity && similarity.reason || "STORAGE_ERROR");
    return refuseCounted("ASSISTANT_SIMILARITY_UNKNOWN", unavailable(), REASONS.includes(why) ? [why] : ["SIMILARITY_STORAGE_ERROR"]);
  }

  // 6. the class's entitlement to the course, and the modules published to it: the ONLY search scope
  const course = await classCourseDecision(container, classroom, courseId, readers, env);
  if (!course || !course.ok) {
    if (course && course.code === "COURSE_ACCESS_UNAVAILABLE") return refuseCounted("ASSISTANT_UNAVAILABLE", unavailable());
    return refuseCounted("ASSISTANT_BOOK_UNAVAILABLE", refuse(403, "ASSISTANT_BOOK_UNAVAILABLE"));
  }
  const moduleIds = getVisibleLearningModuleIds(classroom, courseId);
  if (!moduleIds.length) return refuseCounted("ASSISTANT_BOOK_UNAVAILABLE", refuse(403, "ASSISTANT_BOOK_UNAVAILABLE"));

  // 7. the per-class limit (the student's token was spent in 1b)
  let limits;
  try { limits = await spendAskToken(container, "class", classroom.classId, writers); } catch { return refuseCounted("ASSISTANT_UNAVAILABLE", unavailable()); }
  if (!limits.allowed) {
    const retryAfterSeconds = Math.max(1, Number(limits.retryAfterSeconds) || 1);
    return refuseCounted("ASSISTANT_LIMIT", refuse(429, "ASSISTANT_LIMIT", { reason: "CLASS", retryAfterSeconds }, { "Retry-After": String(retryAfterSeconds) }));
  }

  const requestId = (d.randomId || crypto.randomUUID)();
  const noSource = async (outcome = "ASSISTANT_NO_SOURCE") => {
    await count(outcome);
    return reply(200, { ok: true, answered: false, code: "ASSISTANT_NO_SOURCE", answer: NO_SOURCE_ANSWER, sources: [], requestId });
  };

  // 8. retrieval, within the class's published modules of this book only
  let passages;
  try { passages = searchPassages(question, [{ courseId, moduleIds }], { k: PASSAGES_K, ...(d.courseIndex ? { courseIndex: d.courseIndex } : {}) }); } catch { return refuseCounted("ASSISTANT_UNAVAILABLE", unavailable()); }
  if (!Array.isArray(passages) || !passages.length) return noSource();

  // 9. the minimised request
  const req = buildProviderRequest(question, passages);

  // 10. the monthly cap: the bound of this request reserved before the provider
  const settings = readCostSettings(env);
  if (!settings.ok) return refuseCounted("ASSISTANT_UNAVAILABLE", unavailable());
  // everything the provider reads as input: the instructions, the data message, and the output schema and its name (RF1 I2)
  const reserved = reservationMicroUsd(settings, [req.instructions, req.input, JSON.stringify(ANSWER_SCHEMA), SCHEMA_NAME]);
  let reservation;
  try { reservation = await reserveMonthlyCost(container, settings, reserved, writers); } catch { return refuseCounted("ASSISTANT_UNAVAILABLE", unavailable()); }
  if (!reservation.allowed) {
    const retryAfterSeconds = secondsToNextMonth(now());
    return refuseCounted("ASSISTANT_MONTHLY_CAP", refuse(429, "ASSISTANT_LIMIT", { reason: "MONTHLY_CAP", error: MESSAGES.ASSISTANT_MONTHLY_CAP, retryAfterSeconds }, { "Retry-After": String(retryAfterSeconds) }));
  }

  // 11. the provider
  let out;
  try {
    out = await (d.callAssistantProvider || callAssistantProvider)({ instructions: req.instructions, input: req.input, schema: ANSWER_SCHEMA, schemaName: SCHEMA_NAME, maxOutputTokens: MAX_OUTPUT_TOKENS });
  } catch {
    return refuseCounted("ASSISTANT_PROVIDER_ERROR", unavailable());   // the reservation stays charged (an over-count, never an under-count)
  }

  // 13a. the cost settled to the reported usage (no usage → the reservation stays charged)
  if (out && out.usage) {
    try { await settleMonthlyCost(container, reservation.month, reserved, costMicroUsd(settings, out.usage.inputTokens, out.usage.outputTokens), writers); } catch { log("assistant.cost.unsettled", { outcome: "kept_reservation" }); }
  }

  // 12. the answer must cite a sent passage
  const checked = checkAnswer(out && out.result, req.labels);
  if (!checked.ok) {
    if (checked.reason !== "INSTRUCTION_ECHO") return noSource();
    log("assistant.withheld", { outcome: "ASSISTANT_ANSWER_WITHHELD" });
    return noSource("ASSISTANT_ANSWER_WITHHELD");   // the same answer as «not found»: it names no check
  }
  const sources = checked.cited.map(placeOf);
  // 13b. counted: the outcome and the cited places (book ids only)
  await count("ANSWERED", sources);
  log("assistant.answered", { outcome: "ANSWERED", sources: sources.length });
  return reply(200, { ok: true, answered: true, answer: checked.answer, sources, requestId });
}

app.http("studentAssistantAsk", { methods: ["POST"], authLevel: "anonymous", route: "student-assistant/ask", handler: withObservability("student-assistant", handler) });

module.exports = { handler, MESSAGES, MAX_QUESTION_CHARS };
