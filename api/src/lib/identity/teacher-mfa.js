const crypto = require("crypto");
const storage = require("../platform-storage");
const { sealSecret, openSecret } = require("./secret-box");
const { generateTotpSecret, verifyTotp, otpauthUri, base32Encode } = require("./totp");
const { generateRecoveryCodes, findUnusedRecoveryCode, remainingRecoveryCodes, normalizeRecoveryCode } = require("./recovery-codes");
const { ACCOUNT_ID_RE } = require("./teacher-token");
const { teacherSessionHash } = require("./teacher-accounts");

// BGR2 — «بجروتي+»: the second factor of a LAYER COORDINATOR (docs/enterprise-bagrut-bgr-plan.md §4.4; owner decision: a TOTP step
// before layer grades open, reusing the owner's mechanism).
//
// REUSED AS THEY ARE: identity/totp.js (RFC 6238, replay protection by `lastUsedStep`), identity/secret-box.js (AES-256-GCM, here with
// its own purpose "teacher-totp" and the account id as additional data, so a sealed secret opens for no other purpose or account) and
// identity/recovery-codes.js. NOT reused: identity/owner-mfa.js and owner-session.js, which are bound to the owner's account and
// session documents — the owner's files are not touched. The rule is the owner's: a code is verified AND consumed inside ONE
// compare-and-set write, against the freshest document, so two requests carrying the same code can never both succeed.
//
//   platform/accounts/teacher-mfa/<t_16hex>.json      (a document of its own: the teacher account keeps its exact shape)
//   { schemaVersion: 1, accountId,
//     enrolment: { codeHash, issuedAtMs, expiresAtMs } | null,   // the one-time code the OWNER issued; without it nobody enrols
//     pending:   { sealed, createdAtMs } | null,                  // a secret shown to the coordinator, not confirmed yet (15 minutes)
//     totp:      { sealed, lastUsedStep, enrolledAt } | null,
//     recoveryCodes: [{ hash, usedAt }],                          // ten, shown once, stored hashed
//     stepUps:   [{ sidHash, atMs }],                             // which SESSIONS passed the second factor, and when (at most 10)
//     failures:  { count, lockedUntilMs }, updatedAt }
//
// A step-up belongs to ONE session (the hash of its id): a new sign-in, a QR sign-in or another device starts without one.
// Fail closed: a missing or unreadable document, a secret that does not open (the root secret was rotated) or a storage error is
// never a passed second factor. Recovery: a recovery code passes once; with everything lost the OWNER resets it (owner-bagrut.js).

const MFA_PREFIX = "platform/accounts/teacher-mfa/";
const TOTP_PURPOSE = "teacher-totp";
const ENROLMENT_TTL_MS = 72 * 60 * 60 * 1000;     // like a teacher invitation
const PENDING_TTL_MS = 15 * 60 * 1000;
const STEP_UP_WINDOW_MS = 4 * 60 * 60 * 1000;     // owner decision 5: reading and entering layer grades
const SENSITIVE_WINDOW_MS = 10 * 60 * 1000;       // owner decision 5: delete, revert, import, publishing rules (the owner's own constant)
const MAX_STEP_UPS = 10;
const MAX_FAILURES = 5;
const LOCK_MS = 15 * 60 * 1000;

const mfaDocName = accountId => { if (!ACCOUNT_ID_RE.test(String(accountId))) throw new Error("Invalid teacher account id."); return MFA_PREFIX + accountId + ".json"; };
const enrolmentHash = code => crypto.createHash("sha256").update("ExamBank791381:teacher-mfa-enrolment:v1\n" + normalizeRecoveryCode(code)).digest("hex");
const validDoc = (doc, accountId) => Boolean(doc && typeof doc === "object" && doc.schemaVersion === 1 && doc.accountId === accountId);
const emptyDoc = accountId => ({ schemaVersion: 1, accountId, enrolment: null, pending: null, totp: null, recoveryCodes: [], stepUps: [], failures: { count: 0, lockedUntilMs: 0 } });
const sameHash = (a, b) => { const x = Buffer.from(String(a || ""), "hex"), y = Buffer.from(String(b || ""), "hex"); return x.length === 32 && x.length === y.length && crypto.timingSafeEqual(x, y); };

/** The document, or null when it does not exist or cannot be understood (never a passed factor). A storage error propagates. */
async function readTeacherMfa(container, accountId, deps = {}) {
  if (!ACCOUNT_ID_RE.test(String(accountId))) return null;
  const doc = await (deps.downloadJsonOrNull || storage.downloadJsonOrNull)(container, mfaDocName(accountId));
  return validDoc(doc, accountId) ? doc : null;
}

const isEnrolled = doc => Boolean(doc && doc.totp && doc.totp.sealed);

/** Whether session `sid` passed the second factor within `windowMs` (the session's own step-up; never another session's). */
function hasStepUp(doc, sid, nowMs, windowMs = STEP_UP_WINDOW_MS) {
  if (!isEnrolled(doc) || !sid || !Array.isArray(doc.stepUps) || !Number.isFinite(nowMs)) return false;
  const hash = teacherSessionHash(sid);
  return doc.stepUps.some(s => s && s.sidHash === hash && Number.isFinite(Number(s.atMs)) && Number(s.atMs) <= nowMs && nowMs - Number(s.atMs) < windowMs);
}

/** What the coordinator's own screen needs. Never a secret, a hash or another session's state. */
function mfaStatus(doc, sid, nowMs) {
  const stepped = hasStepUp(doc, sid, nowMs);
  const mine = stepped ? doc.stepUps.filter(s => s.sidHash === teacherSessionHash(sid)).map(s => Number(s.atMs)).sort((a, b) => b - a)[0] : 0;
  return {
    enrolled: isEnrolled(doc),
    enrolmentOpen: Boolean(doc && !isEnrolled(doc) && doc.enrolment && Number(doc.enrolment.expiresAtMs) > nowMs),
    steppedUp: stepped,
    stepUpUntil: stepped ? new Date(mine + STEP_UP_WINDOW_MS).toISOString() : "",
    recoveryCodesLeft: doc ? remainingRecoveryCodes(doc.recoveryCodes) : 0,
    locked: Boolean(doc && doc.failures && Number(doc.failures.lockedUntilMs) > nowMs)
  };
}

class MfaRefused extends Error { constructor(code) { super(code); this.name = "MfaRefused"; this.code = code; } }

/**
 * One guarded attempt: `check(current)` returns the next document (success) or null (a wrong code). A wrong code is COUNTED in the
 * same compare-and-set write; five in a row lock the factor for 15 minutes. → { ok: true, doc } | { ok: false, code }.
 */
async function attempt(container, accountId, nowMs, check) {
  let outcome = null;
  try {
    const doc = await storage.mutateJsonWithRetry(container, mfaDocName(accountId), current => {
      outcome = null;
      if (!validDoc(current, accountId)) throw new MfaRefused("MFA_NOT_AVAILABLE");
      const failures = current.failures && typeof current.failures === "object" ? current.failures : { count: 0, lockedUntilMs: 0 };
      if (Number(failures.lockedUntilMs) > nowMs) throw new MfaRefused("MFA_LOCKED");
      const next = check(current);
      if (next) { outcome = "ok"; return { ...next, failures: { count: 0, lockedUntilMs: 0 }, updatedAt: new Date(nowMs).toISOString() }; }
      outcome = "wrong";
      const count = (Number(failures.count) || 0) + 1;
      return { ...current, failures: count >= MAX_FAILURES ? { count: 0, lockedUntilMs: nowMs + LOCK_MS } : { count, lockedUntilMs: 0 }, updatedAt: new Date(nowMs).toISOString() };
    });
    return outcome === "ok" ? { ok: true, doc } : { ok: false, code: "MFA_CODE_REJECTED" };
  } catch (e) {
    if (e instanceof MfaRefused) return { ok: false, code: e.code };
    throw e;
  }
}

const withStepUp = (doc, sid, nowMs) => {
  const hash = teacherSessionHash(sid);
  const kept = (Array.isArray(doc.stepUps) ? doc.stepUps : []).filter(s => s && s.sidHash !== hash && nowMs - Number(s.atMs) < STEP_UP_WINDOW_MS);
  return [...kept, { sidHash: hash, atMs: nowMs }].slice(-MAX_STEP_UPS);
};

// ── the owner's side ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Issues a fresh one-time enrolment code (shown ONCE to the owner; only its hash is stored). `reset: true` also removes the
 * enrolled factor, the recovery codes and every step-up — the recovery path when the coordinator lost everything.
 * An already enrolled account gets no code unless it is reset (→ { code: null }).
 */
async function issueEnrolment(container, accountId, nowMs, { reset = false } = {}) {
  let code = null;
  await storage.mutateJsonWithRetry(container, mfaDocName(accountId), current => {
    const base = validDoc(current, accountId) && !reset ? current : emptyDoc(accountId);
    if (isEnrolled(base)) { code = null; return base; }
    code = generateRecoveryCodes(1).codes[0];
    return { ...base, enrolment: { codeHash: enrolmentHash(code), issuedAtMs: nowMs, expiresAtMs: nowMs + ENROLMENT_TTL_MS }, pending: null, updatedAt: new Date(nowMs).toISOString() };
  });
  return { code };
}

// ── the coordinator's side ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** Step 1 of enrolment: the owner's one-time code → a new secret to scan. → { ok, otpauthUri, secret } | { ok: false, code }. */
async function beginEnrolment(container, accountId, enrolmentCode, { nowMs, label, env = process.env }) {
  let secret = null;
  const r = await attempt(container, accountId, nowMs, current => {
    if (isEnrolled(current)) throw new MfaRefused("MFA_ALREADY_ENROLLED");
    const e = current.enrolment;
    if (!e || !(Number(e.expiresAtMs) > nowMs)) throw new MfaRefused("MFA_ENROLMENT_NOT_OPEN");
    if (!sameHash(e.codeHash, enrolmentHash(enrolmentCode))) return null;
    secret = generateTotpSecret();
    return { ...current, pending: { sealed: sealSecret(secret, { purpose: TOTP_PURPOSE, aad: accountId, env }), createdAtMs: nowMs } };
  });
  if (!r.ok) return r;
  return { ok: true, otpauthUri: otpauthUri({ issuer: "Tadris+ بجروتي+", account: String(label || accountId), secret }), secret: base32Encode(secret) };
}

/** Step 2: a code from the authenticator confirms the secret. → { ok, recoveryCodes } (shown once) and this session is stepped up. */
async function confirmEnrolment(container, accountId, sid, code, { nowMs, env = process.env }) {
  let recovery = null;
  const r = await attempt(container, accountId, nowMs, current => {
    if (isEnrolled(current)) throw new MfaRefused("MFA_ALREADY_ENROLLED");
    const p = current.pending;
    if (!p || !(nowMs - Number(p.createdAtMs) < PENDING_TTL_MS)) throw new MfaRefused("MFA_ENROLMENT_NOT_OPEN");
    const secret = openSecret(p.sealed, { purpose: TOTP_PURPOSE, aad: accountId, env });
    if (!secret) throw new MfaRefused("MFA_NOT_AVAILABLE");
    const verified = verifyTotp(secret, code, { nowMs, lastUsedStep: null });
    if (!verified.ok) return null;
    recovery = generateRecoveryCodes();
    return { ...current, totp: { sealed: p.sealed, lastUsedStep: verified.step, enrolledAt: new Date(nowMs).toISOString() }, recoveryCodes: recovery.records, enrolment: null, pending: null, stepUps: withStepUp(current, sid, nowMs) };
  });
  return r.ok ? { ok: true, recoveryCodes: recovery.codes } : r;
}

/** The step-up: a TOTP code, or a recovery code (once). Verified and consumed in one write. → { ok, method } | { ok: false, code }. */
async function stepUp(container, accountId, sid, { code, recoveryCode } = {}, { nowMs, env = process.env }) {
  const useRecovery = !code && Boolean(recoveryCode);
  if (!sid || (!code && !useRecovery)) return { ok: false, code: "MFA_CODE_REJECTED" };
  const r = await attempt(container, accountId, nowMs, current => {
    if (!isEnrolled(current)) throw new MfaRefused("MFA_NOT_ENROLLED");
    if (useRecovery) {
      const records = Array.isArray(current.recoveryCodes) ? current.recoveryCodes : [];
      const index = findUnusedRecoveryCode(records, recoveryCode);
      if (index < 0) return null;
      return { ...current, recoveryCodes: records.map((rec, i) => (i === index ? { ...rec, usedAt: new Date(nowMs).toISOString() } : rec)), stepUps: withStepUp(current, sid, nowMs) };
    }
    const secret = openSecret(current.totp.sealed, { purpose: TOTP_PURPOSE, aad: accountId, env });
    if (!secret) throw new MfaRefused("MFA_NOT_AVAILABLE");
    const last = Number.isInteger(current.totp.lastUsedStep) ? current.totp.lastUsedStep : null;
    const verified = verifyTotp(secret, code, { nowMs, lastUsedStep: last });
    if (!verified.ok) return null;
    return { ...current, totp: { ...current.totp, lastUsedStep: verified.step }, stepUps: withStepUp(current, sid, nowMs) };
  });
  return r.ok ? { ok: true, method: useRecovery ? "recovery" : "totp" } : r;
}

module.exports = {
  MFA_PREFIX, TOTP_PURPOSE, ENROLMENT_TTL_MS, PENDING_TTL_MS, STEP_UP_WINDOW_MS, SENSITIVE_WINDOW_MS, MAX_FAILURES, LOCK_MS,
  mfaDocName, readTeacherMfa, isEnrolled, hasStepUp, mfaStatus, issueEnrolment, beginEnrolment, confirmEnrolment, stepUp
};
