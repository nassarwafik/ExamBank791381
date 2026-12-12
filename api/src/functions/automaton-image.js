const { app } = require("@azure/functions");
const { withAiRateLimit } = require("../lib/ai-rate-limit");   // D3: per-teacher AI rate limit at registration
const { withObservability } = require("../lib/observability");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");
const { callVisionJson } = require("../lib/import-ai-client");
const reading = require("../lib/automaton-image");

/*
 * AUTO-I1 (docs/enterprise-automata-image-i1.md; owner decision 2026-12-11: «رفع أوتومات من صورة فقط للمعلم متاح») —
 * POST /api/automaton-image: «آلة من صورة» of the book's automata lab.
 *
 * Contract: the request body is the picture itself (PNG or JPEG bytes, at most IMAGE_MAX_BYTES) →
 *   200 { ok: true, automaton, notes, layout?, review? }
 *                                          — a machine in the course's format (the lab opens it as a DRAFT to review) and this server's
 *                                            own notes on what was not read. AUTO-I2 (docs/enterprise-automata-image-i2.md): a finite
 *                                            automaton, a push-down automaton or a Turing machine; `layout`: the drawing's grid cells of
 *                                            every state, from their places in the picture; `review`: { states, arrows } to look at first;
 *   200 { ok: false, code: "NO_DIAGRAM", message }                     — no machine was read from the picture;
 *   400 IMAGE_REQUIRED | 401 | 403 CAPABILITY_DENIED | 413 IMAGE_TOO_LARGE | 415 IMAGE_TYPE | 429 RATE_LIMITED |
 *   502 AI_PROVIDER_FAILED / AI_RESPONSE_INVALID | 503 | 504 AI_TIMEOUT.
 *
 * Authority (AGENTS.md §10): a TEACHER's session only — no student route reaches this, and a student token is not a teacher session;
 * the capability learning.automatonImage.use, a PAID one held by no teaching preset (the owner grants it by name), asked at the
 * dispatch point BEFORE the body is read; the per-teacher rate limit at registration.
 *
 * NOTHING is written and nothing is graded: the picture is held in memory for the one provider call (the provider is asked not to
 * store it) and never reaches storage or a log; the answer is a draft for the teacher's own lab. The model's answer is untrusted data:
 * lib/automaton-image.js rebuilds the machine field by field and the course's strict reader has the last word.
 */
const AI_TIMEOUT_MS = 30000;
const NO_STORE = { "Cache-Control": "no-store" };
const reply = (status, body) => ({ status, headers: NO_STORE, jsonBody: body });
const isTimeout = e => !!e && (e.name === "APIConnectionTimeoutError" || e.name === "AbortError" || /timed? ?out/i.test(String(e.message || "")));
const megabytes = Math.round(reading.IMAGE_MAX_BYTES / (1024 * 1024));

async function handler(request, deps = {}, obs = null) {
  const log = (event, fields) => { try { obs?.logWarn?.(event, fields); } catch { /* logging never changes the answer */ } };
  try {
    const auth = await requireTeacherSession(request, deps);
    if (!auth.ok) return auth.response;
    const capabilityDenial = await requireCapability(auth, "automaton-image.js", "*", deps, obs);
    if (capabilityDenial) return capabilityDenial;

    const tooLarge = () => reply(413, { ok: false, code: "IMAGE_TOO_LARGE", error: "الصورة أكبر من الحد المسموح (" + megabytes + " ميغابايت)." });
    const declared = Number(request.headers.get("content-length"));
    if (Number.isFinite(declared) && declared > reading.IMAGE_MAX_BYTES) return tooLarge();
    let image;
    try { image = Buffer.from(await request.arrayBuffer()); } catch { image = Buffer.alloc(0); }
    if (image.length === 0) return reply(400, { ok: false, code: "IMAGE_REQUIRED", error: "لم تصل صورة." });
    if (image.length > reading.IMAGE_MAX_BYTES) return tooLarge();
    const contentType = reading.imageTypeOf(image);                 // by the picture's own bytes, never by what the request declares
    if (!contentType) return reply(415, { ok: false, code: "IMAGE_TYPE", error: "تُقرأ صورة PNG أو JPEG فقط." });

    let result;
    try {
      ({ result } = await (deps.callVisionJson || callVisionJson)({
        instructions: reading.READING_INSTRUCTIONS, prompt: reading.READING_PROMPT, schema: reading.READING_SCHEMA, schemaName: reading.READING_SCHEMA_NAME,
        imageBuffer: image, contentType, timeoutMs: AI_TIMEOUT_MS
      }));
    } catch (e) {
      const timeout = isTimeout(e);
      log("automaton.image.provider_failed", { reason: timeout ? "timeout" : (e && e.name ? String(e.name) : "error") });
      return timeout
        ? reply(504, { ok: false, code: "AI_TIMEOUT", error: "استغرقت قراءة الصورة وقتًا أطول من المسموح؛ أعد المحاولة أو جرّب صورة أصغر." })
        : reply(502, { ok: false, code: "AI_PROVIDER_FAILED", error: "تعذّر الوصول إلى خدمة الذكاء الاصطناعي حاليًا؛ أعد المحاولة لاحقًا." });
    }

    const made = reading.machineFromReading(result);
    if (!made.ok && made.code === "AI_RESPONSE_INVALID") {
      log("automaton.image.invalid", { code: made.code });
      return reply(502, { ok: false, code: "AI_RESPONSE_INVALID", error: "قراءة الصورة لم تُعطِ آلة سليمة؛ أعد المحاولة." });
    }
    if (!made.ok) { log("automaton.image.none", { code: made.code }); return reply(200, { ok: false, code: made.code, message: made.message }); }
    const marked = made.review ? made.review.states.length + made.review.arrows.length : 0;
    log("automaton.image.read", { kind: made.automaton.kind, ...made.counts, notes: made.notes.length, placed: !!made.layout, marked, bytes: image.length });
    return reply(200, { ok: true, automaton: made.automaton, notes: made.notes, ...(made.layout ? { layout: made.layout } : {}), ...(made.review ? { review: made.review } : {}) });
  } catch (e) {
    log("automaton.image.unavailable", { reason: e && e.code ? String(e.code) : "error" });
    return reply(503, { ok: false, code: "AUTOMATON_IMAGE_UNAVAILABLE", error: "تعذّرت قراءة الصورة الآن. أعد المحاولة بعد قليل." });
  }
}

app.http("automatonImage", {
  methods: ["POST"], authLevel: "anonymous", route: "automaton-image",
  handler: withObservability("automaton-image", withAiRateLimit("automaton-image", "ai-vision", (request, _azure, obs) => handler(request, {}, obs)))
});
module.exports = { handler };
