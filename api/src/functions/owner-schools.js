const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { recordOwnerAuditEventStrict, recordOwnerChange, recordOwnerChangeAtWrite } = require("../lib/audit-log");   // Tadris+ P10-L
const { requireOwnerSession, stepUpDenial, NO_STORE } = require("../lib/identity/owner-session");
const { isTeacherAccountId } = require("../lib/identity/teacher-token");
const { readTeacherAccount, listTeacherAccounts, mutateTeacherAccount } = require("../lib/identity/teacher-accounts");
const { ProfileImageError, normalizeLogoImage } = require("../lib/profile-image");
const { publishProfilePhoto, removeProfilePhoto, photoResponse, photoRecord } = require("../lib/profile-photo-store");
const {
  isSchoolId, schoolDocName, logoPrefix, normalizeSchoolName, readSchool, listSchools, createSchool, mutateSchool, publicSchool
} = require("../lib/schools");
const {
  MODES: ISOLATION_MODES, readSchoolIsolationMode, writeSchoolIsolationMode, listSchoolIsolationObservations, SchoolIsolationError
} = require("../lib/school-isolation");   // Tadris+ SK2
const { listSchoolConsents, readSchoolConsent, writeSchoolConsent } = require("../lib/assistant/school-consent");   // H7-3a

// Tadris+ P4-C — the owner manages school identities. Route: /api/owner-schools/{action?}   (owner session only)
//
//   GET                         → { schools: [{ schoolId, name, logo, teachers }] }   (teachers = how many accounts link to it)
//   GET logo?schoolId=          → that school's logo (image/webp) for the owner's own preview
//   POST create      { name }                        → 201 { school }
//   POST rename      { schoolId, name }
//   POST logo        { schoolId, dataUrl }           → the SAME safe image pipeline as profile photos (≤ 3 MB, the real bytes
//                                                      must be JPEG / PNG / WebP — never SVG —, decoded, metadata stripped,
//                                                      re-encoded to WebP), fitted inside 512 × 512 (never cropped)
//   POST remove-logo { schoolId }
//   POST link        { accountId, schoolId | null }  → the teacher's school (null = none). The school must exist.
//   GET isolation                → Tadris+ SK2 (H8-3): { mode: "off" | "observe", state, updatedAt, observations } — the school-isolation
//                                  mode and what the observe mode recorded (owner-only opaque ids, joined here with display names)
//   POST isolation-mode { mode: "off" | "observe" } → recorded strictly in the owner audit BEFORE it is written; nothing else is
//                                  settable (there is no "enforce" in SK2: H8-5 is a later phase and the owner's switch)
//   POST assistant-consent { schoolId, granted: boolean, parentsInformed: boolean } → H7-3a (owner decision H7-ق5): the school's consent
//                                  to the student assistant, recorded strictly in the owner audit BEFORE it is written. A consent needs
//                                  parentsInformed true; withdrawing never does. The GET list carries each school's `assistantConsent`
//                                  ({ state: "granted" | "withdrawn" | "absent" | "invalid" | "damaged", recordedAt }; "damaged" — a
//                                  record that does not parse, which only the operator can repair: this action answers 503 for it,
//                                  H7-3b N1). Without a counting consent a
//                                  teacher cannot switch the assistant on for a class of that school, and it serves none of its students.
//
// Every POST needs a recent second-factor check (step-up) and is written to the owner audit log. A school is presentation only:
// it grants nothing and changes no data; what teachers and students see changes on their next sign-in / page load.

const reply = (status, body, extra = {}) => ({ status, headers: { ...NO_STORE, ...extra }, jsonBody: body });
const bad = (code, error) => reply(400, { ok: false, code, error });
const NAME_INVALID = () => bad("SCHOOL_NAME_INVALID", "اسم المدرسة مطلوب (حتى 120 حرفًا).");
const NOT_FOUND = () => reply(404, { ok: false, code: "SCHOOL_NOT_FOUND", error: "المدرسة غير موجودة." });
const TEACHER_NOT_FOUND = () => reply(404, { ok: false, code: "TEACHER_NOT_FOUND", error: "حساب المعلم غير موجود." });

function queryParam(request, name) {
  try { if (request.query && typeof request.query.get === "function") return request.query.get(name) || ""; } catch { /* fall through */ }
  try { return new URL(String(request.url || ""), "http://localhost").searchParams.get(name) || ""; } catch { return ""; }
}

async function handler(request, deps = {}, obs = null) {
  const nowMs = deps.now ? deps.now() : Date.now();
  const iso = new Date(nowMs).toISOString();
  const write = deps.recordOwnerAuditEvent || recordOwnerAuditEventStrict;   // Tadris+ P10-L: every change is recorded BEFORE it happens
  const method = String(request.method || "GET").toUpperCase();
  const action = String(request.params?.action || "").toLowerCase();

  const auth = await requireOwnerSession(request, deps);
  if (!auth.ok) return auth.response;
  const { owner, session, container } = auth;
  const actor = "owner:" + owner.accountId;

  try {
    if (method === "GET" && !action) {
      const [schools, teachers, consents] = await Promise.all([listSchools(container), listTeacherAccounts(container), listSchoolConsents(container)]);
      const counts = new Map();
      for (const t of teachers) if (isSchoolId(t.schoolId)) counts.set(t.schoolId, (counts.get(t.schoolId) || 0) + 1);
      const consentOf = id => { const c = consents.get(id); return c ? { state: c.state, recordedAt: c.recordedAt } : { state: "absent", recordedAt: "" }; };
      const out = schools.map(s => ({ ...publicSchool(s), teachers: counts.get(s.schoolId) || 0, assistantConsent: consentOf(s.schoolId) })).sort((a, b) => a.name.localeCompare(b.name, "ar"));
      return reply(200, { ok: true, schools: out });
    }
    if (method === "GET" && action === "logo") {
      const schoolId = queryParam(request, "schoolId");
      if (!isSchoolId(schoolId)) return bad("SCHOOL_ID_INVALID", "معرّف المدرسة غير صالح.");
      const school = await readSchool(container, schoolId);
      if (!school) return NOT_FOUND();
      const r = await photoResponse(container, photoRecord(school), logoPrefix(schoolId), deps, obs);
      if (r.status !== 200) return reply(404, { ok: false, code: "NO_SCHOOL_LOGO", error: "لا يوجد شعار." });
      return { ...r, headers: { ...r.headers, "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox", "Cross-Origin-Resource-Policy": "same-origin" } };
    }
    if (method === "GET" && action === "isolation") {   // Tadris+ SK2 — read only
      const m = await readSchoolIsolationMode(container, {}, obs);
      const [rows, schools, teachers] = await Promise.all([listSchoolIsolationObservations(container), listSchools(container), listTeacherAccounts(container)]);
      const schoolName = new Map(schools.map(s => [s.schoolId, s.name]));
      const teacherName = new Map(teachers.map(t => [t.accountId, String(t.displayName || t.username || "")]));
      const observations = rows.map(r => ({
        ...r,
        fromTeacherName: teacherName.get(r.fromTeacher) || "", toTeacherName: teacherName.get(r.toTeacher) || "",
        fromSchoolName: schoolName.get(r.fromSchool) || "", toSchoolName: schoolName.get(r.toSchool) || ""
      }));
      return reply(200, { ok: true, mode: m.mode, state: m.state, updatedAt: m.updatedAt, observations });
    }
    if (method !== "POST") return reply(404, { ok: false, code: "NOT_FOUND", error: "غير موجود." });
    const denial = stepUpDenial(session, nowMs);
    if (denial) return denial;
    let body = {};
    try { const b = await request.json(); body = b && typeof b === "object" ? b : {}; } catch { body = {}; }

    if (action === "create") {
      const name = normalizeSchoolName(body.name);
      if (!name) return NAME_INVALID();
      // the school's id is chosen by createSchool: the record names it at the school's (first) write
      return await recordOwnerChangeAtWrite(container, ({ json }) => ({ actor, action: "owner.school.created", targetType: "school", targetId: String(json && json.schoolId || ""), targetLabel: name }), async guarded => {
        const school = await createSchool(guarded, { name, createdBy: actor, nowMs });
        if (!school) return reply(409, { ok: false, code: "SCHOOL_EXISTS", error: "تعذر إنشاء المدرسة. حاول مرة أخرى." });
        return reply(201, { ok: true, school: { ...publicSchool(school), teachers: 0 } });
      }, { write });
    }

    // Tadris+ SK2 — the school-isolation mode: the owner's switch alone (owner session + recent step-up above), recorded before it
    // happens (no record → 503 and nothing changes). "off" and "observe" only: neither refuses anything.
    if (action === "isolation-mode") {
      const wanted = String(body.mode || "");
      if (!ISOLATION_MODES.includes(wanted)) return reply(409, { ok: false, code: "SCHOOL_ISOLATION_MODE_NOT_SETTABLE", error: "هذا الوضع غير متاح." });
      const from = (await readSchoolIsolationMode(container, {}, obs)).mode;   // an unreadable document is replaced like an absent one
      return await recordOwnerChange(container, { actor, action: "owner.school-isolation.mode", targetType: "platform", targetId: "school-isolation", details: { from, to: wanted } }, async () => {
        try {
          const r = await writeSchoolIsolationMode(container, wanted, actor, nowMs);
          return reply(200, { ok: true, mode: r.mode, updatedAt: r.updatedAt });
        } catch (e) {
          if (e instanceof SchoolIsolationError) return reply(409, { ok: false, code: e.code, error: "هذا الوضع غير متاح." });
          throw e;
        }
      }, { write });
    }

    if (action === "link") {
      const accountId = String(body.accountId || "");
      if (!isTeacherAccountId(accountId)) return bad("ACCOUNT_ID_INVALID", "معرّف الحساب غير صالح.");
      const wanted = body.schoolId === null || body.schoolId === "" ? null : String(body.schoolId || "");
      if (wanted !== null && !isSchoolId(wanted)) return bad("SCHOOL_ID_INVALID", "معرّف المدرسة غير صالح.");
      const account = await readTeacherAccount(container, accountId);
      if (!account) return TEACHER_NOT_FOUND();
      if (wanted !== null && !(await readSchool(container, wanted))) return NOT_FOUND();
      const previous = isSchoolId(account.schoolId) ? account.schoolId : null;
      return await recordOwnerChange(container, { actor, action: "owner.school.linked", targetType: "teacher-account", targetId: accountId, targetLabel: account.username, details: { from: previous, to: wanted } }, async () => {
        await mutateTeacherAccount(container, accountId, a => ({ ...a, schoolId: wanted, updatedAt: iso }));
        return reply(200, { ok: true, accountId, schoolId: wanted });
      }, { write });
    }

    const schoolId = String(body.schoolId || "");
    if (!isSchoolId(schoolId)) return bad("SCHOOL_ID_INVALID", "معرّف المدرسة غير صالح.");
    const school = await readSchool(container, schoolId);
    if (!school) return NOT_FOUND();

    if (action === "rename") {
      const name = normalizeSchoolName(body.name);
      if (!name) return NAME_INVALID();
      return await recordOwnerChange(container, { actor, action: "owner.school.renamed", targetType: "school", targetId: schoolId, targetLabel: name, details: { from: String(school.name || ""), to: name } }, async () => {
        const doc = await mutateSchool(container, schoolId, s => ({ ...s, name, updatedAt: iso }));
        return reply(200, { ok: true, school: publicSchool(doc) });
      }, { write });
    }

    if (action === "logo") {
      // recorded at the first write: an image refused while it is decoded and normalised writes, and records, nothing
      const prevPhoto = photoRecord(school), seq = Number(school.profilePhotoSeq);
      const version = Math.max(Number.isFinite(seq) && seq > 0 ? seq : 0, prevPhoto ? prevPhoto.version : 0) + 1;
      return await recordOwnerChangeAtWrite(container, { actor, action: "owner.school.logo-updated", targetType: "school", targetId: schoolId, targetLabel: String(school.name || ""), details: { version } }, async guarded => {
      let published;
      try {
        published = await publishProfilePhoto(guarded, {
          ownerPrefix: logoPrefix(schoolId), docName: schoolDocName(schoolId), dataUrl: body.dataUrl, now: iso,
          prepareDoc: current => {
            if (!current || current.schoolId !== schoolId) { const e = new Error("SCHOOL_NOT_FOUND"); e.code = "SCHOOL_NOT_FOUND"; throw e; }
            return { ...current, updatedAt: iso };
          }
        }, { ...deps, normalizeProfileImage: deps.normalizeLogoImage || normalizeLogoImage }, obs);
      } catch (e) {
        if (e instanceof ProfileImageError) return reply(e.httpStatus || 400, { ok: false, code: "LOGO_" + e.code, error: e.message });
        throw e;
      }
      return reply(200, { ok: true, school: publicSchool(published.doc) });
      }, { write });
    }

    // H7-3a — the school's consent to the student assistant (owner decision H7-ق5): the owner's own recorded step (owner session +
    // recent step-up above), recorded strictly BEFORE it is written (no record → 503, nothing changes). A repeat of the current state
    // writes and records nothing.
    if (action === "assistant-consent") {
      if (typeof body.granted !== "boolean") return bad("ASSISTANT_CONSENT_INVALID", "قرار الموافقة غير صالح.");
      if (body.parentsInformed !== undefined && typeof body.parentsInformed !== "boolean") return bad("ASSISTANT_CONSENT_INVALID", "قرار الموافقة غير صالح.");
      const parentsInformed = body.parentsInformed === true;
      if (body.granted && !parentsInformed) return bad("ASSISTANT_PARENTS_NOT_INFORMED", "تُسجَّل موافقة المدرسة فقط بعد إبلاغ الأهل.");
      const previous = await readSchoolConsent(container, schoolId);
      const to = body.granted ? "granted" : "withdrawn";
      if (previous.state === to) return reply(200, { ok: true, schoolId, assistantConsent: { state: previous.state, recordedAt: previous.recordedAt }, unchanged: true });
      return await recordOwnerChange(container, { actor, action: "owner.school.assistant-consent", targetType: "school", targetId: schoolId, targetLabel: String(school.name || ""), details: { from: previous.state, to, parentsInformed } }, async () => {
        const doc = await writeSchoolConsent(container, schoolId, { granted: body.granted, parentsInformed, actor, nowMs });
        return reply(200, { ok: true, schoolId, assistantConsent: { state: doc.state, recordedAt: doc.recordedAt } });
      }, { write });
    }

    if (action === "remove-logo") {
      return await recordOwnerChangeAtWrite(container, { actor, action: "owner.school.logo-removed", targetType: "school", targetId: schoolId, targetLabel: String(school.name || "") }, async guarded => {
      const r = await removeProfilePhoto(guarded, {
        ownerPrefix: logoPrefix(schoolId), docName: schoolDocName(schoolId),
        prepareDoc: current => {
          if (!current || current.schoolId !== schoolId) { const e = new Error("SCHOOL_NOT_FOUND"); e.code = "SCHOOL_NOT_FOUND"; throw e; }
          return { ...current, updatedAt: iso };
        }
      }, deps, obs);
      return reply(200, { ok: true, school: publicSchool(r.doc) });
      }, { write });
    }

    return reply(404, { ok: false, code: "NOT_FOUND", error: "غير موجود." });
  } catch (e) {
    if (e?.code === "SCHOOL_NOT_FOUND") return NOT_FOUND();
    if (e?.code === "TEACHER_NOT_FOUND") return TEACHER_NOT_FOUND();
    obs?.logError("owner.schools.error", e, { action });
    return reply(503, { ok: false, code: "OWNER_SCHOOLS_UNAVAILABLE", error: "تعذر تنفيذ الطلب حاليًا. حاول مرة أخرى." }, { "Retry-After": "5" });
  }
}

app.http("ownerSchools", { methods: ["GET", "POST"], authLevel: "anonymous", route: "owner-schools/{action?}", handler: withObservability("owner-schools", handler) });
module.exports = { handler };
