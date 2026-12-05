const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");
const { getContainer } = require("../lib/platform-storage");
const { recordAuditEvent } = require("../lib/audit-log");
const { volunteerAccountOf, NO_STORE } = require("../lib/volunteer/scope");
const { readTeacherMfa, mfaStatus, beginEnrolment, confirmEnrolment, stepUp } = require("../lib/identity/teacher-mfa");

// TV1 — «تطوعي+»: the volunteer officer's OWN second factor (docs/enterprise-volunteer-tv-plan.md §5.3). Route: /api/volunteer-mfa/{action?}
// The factor is the teacher's one factor (lib/identity/teacher-mfa.js), shared with «بجروتي+»: an account enrolled there is enrolled here.
//
//   GET                                   → { enrolled, enrolmentOpen, steppedUp, stepUpUntil, recoveryCodesLeft, locked } of the caller
//   POST enrol-start   { enrolmentCode }  → { otpauthUri, secret }   the one-time code the OWNER issued opens the enrolment
//   POST enrol-confirm { code }           → { recoveryCodes }        shown ONCE; this session is stepped up
//   POST stepup        { code } | { recoveryCode }                   this SESSION passes the second factor (4 hours)
//
// The account is always the verified session subject (String(auth.user.sub)); no parameter selects another account. Only a
// console-issued managed account has a factor. A code is verified and consumed in one compare-and-set write, wrong codes are
// counted there, and five in a row lock the factor for 15 minutes. Never returned: a sealed secret, a hash, another session's state.
const reply = (status, body) => ({ status, headers: NO_STORE, jsonBody: body });
const REFUSALS = {
  MFA_CODE_REJECTED: [401, "الرمز غير صحيح."],
  MFA_LOCKED: [429, "محاولات كثيرة خاطئة. حاول بعد ربع ساعة."],
  MFA_NOT_ENROLLED: [409, "لم يُفعَّل التحقق بخطوتين لهذا الحساب بعد."],
  MFA_ALREADY_ENROLLED: [409, "التحقق بخطوتين مفعَّل لهذا الحساب."],
  MFA_ENROLMENT_NOT_OPEN: [409, "لا يوجد رمز تسجيل صالح. اطلب رمزًا جديدًا من مالك المنصة."],
  MFA_NOT_AVAILABLE: [409, "التحقق بخطوتين غير متاح لهذا الحساب. تواصل مع مالك المنصة."]
};
const refused = code => { const [status, error] = REFUSALS[code] || [409, "تعذّر تنفيذ الطلب."]; return reply(status, { ok: false, code, error }); };

async function handler(request, deps = {}, obs = null) {
  const method = String(request.method || "GET").toUpperCase();
  const action = String(request.params?.action || "").toLowerCase();
  try {
    const auth = await requireTeacherSession(request, deps);
    if (!auth.ok) return auth.response;
    const capabilityDenial = await requireCapability(auth, "volunteer-mfa.js", method === "GET" ? "GET" : action, deps, obs);
    if (capabilityDenial) return capabilityDenial;
    const account = volunteerAccountOf(auth.user);
    if (!account || account !== String(auth.user.sub)) return reply(403, { ok: false, code: "VOLUNTEER_ACCOUNT_REQUIRED", error: "هذا القسم متاح لحسابات المعلّمين التي أنشأها مالك المنصة فقط." });
    const sid = String(auth.user.sid || "");
    const container = deps.container || (deps.getContainer || getContainer)();
    const nowMs = deps.now ? Number(deps.now()) : Date.now();
    const audit = deps.recordAuditEvent || recordAuditEvent;

    if (method === "GET" && !action) return reply(200, { ok: true, ...mfaStatus(await readTeacherMfa(container, account, deps), sid, nowMs) });
    if (method !== "POST") return reply(404, { ok: false, code: "NOT_FOUND", error: "غير موجود." });
    let body = {};
    try { const b = await request.json(); body = b && typeof b === "object" ? b : {}; } catch { body = {}; }

    if (action === "enrol-start") {
      const r = await beginEnrolment(container, account, String(body.enrolmentCode || ""), { nowMs, label: String(auth.user.displayName || "") || account, env: deps.env || process.env });
      if (!r.ok) { await audit(container, { actor: account, action: "volunteer.mfa.enrol-refused", targetType: "teacher-account", targetId: account, details: { reason: r.code } }); return refused(r.code); }
      return reply(200, { ok: true, otpauthUri: r.otpauthUri, secret: r.secret });
    }
    if (action === "enrol-confirm") {
      const r = await confirmEnrolment(container, account, sid, String(body.code || ""), { nowMs, env: deps.env || process.env });
      await audit(container, { actor: account, action: r.ok ? "volunteer.mfa.enrolled" : "volunteer.mfa.enrol-refused", targetType: "teacher-account", targetId: account, details: r.ok ? {} : { reason: r.code } });
      return r.ok ? reply(200, { ok: true, recoveryCodes: r.recoveryCodes, ...mfaStatus(await readTeacherMfa(container, account, deps), sid, nowMs) }) : refused(r.code);
    }
    if (action === "stepup") {
      const r = await stepUp(container, account, sid, { code: String(body.code || ""), recoveryCode: String(body.recoveryCode || "") }, { nowMs, env: deps.env || process.env });
      await audit(container, { actor: account, action: r.ok ? "volunteer.mfa.step-up" : "volunteer.mfa.step-up-refused", targetType: "teacher-account", targetId: account, details: r.ok ? { method: r.method } : { reason: r.code } });
      return r.ok ? reply(200, { ok: true, ...mfaStatus(await readTeacherMfa(container, account, deps), sid, nowMs) }) : refused(r.code);
    }
    return reply(404, { ok: false, code: "NOT_FOUND", error: "غير موجود." });
  } catch (e) {
    obs?.logError?.("volunteer.mfa.error", e, { action });
    return { status: 503, headers: { ...NO_STORE, "Retry-After": "5" }, jsonBody: { ok: false, code: "VOLUNTEER_UNAVAILABLE", error: "تعذّر التحقق الآن. أعد المحاولة بعد قليل." } };
  }
}

app.http("volunteerMfa", { methods: ["GET", "POST"], authLevel: "anonymous", route: "volunteer-mfa/{action?}", handler: withObservability("volunteer-mfa", handler) });
module.exports = { handler };
