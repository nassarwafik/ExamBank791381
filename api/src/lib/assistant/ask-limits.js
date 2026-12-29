"use strict";
// H7-3b (docs/enterprise-assistant-route-h73.md §13) — the student assistant's LIMITS and its MONTHLY COST CAP (owner decision H7-ق4),
// asked by the student route before any provider call:
//
//   1. a per-student and a per-class token bucket (the D3 pattern of ai-rate-limit.js: a small JSON document mutated with the platform's
//      ETag compare-and-set helper, its name a SHA-256 of the policy and the identity, so no identity is in a blob name). Exhausted →
//      the route answers 429 ASSISTANT_LIMIT with the real time to the next token. H7-3b-2 (L2): the student's bucket is spent FIRST,
//      right after the session and before any costly read, and a refusal costs one read and no write (spendAskToken);
//   2. the platform's monthly cost ledger, platform/assistant/cost/<YYYY-MM>.json (UTC month): BEFORE the provider call the route
//      RESERVES the most the call can cost (an upper bound of its input tokens, the output-token ceiling, the configured prices); the
//      reservation is refused when the month's charge plus it would pass the cap. AFTER the call it is SETTLED to the provider's reported
//      usage (refunded, or charged further if the provider reports more). A missing usage, a failed call or a failed settlement leaves
//      the reservation charged: the ledger can over-count, never under-count, and no reservation is granted past the cap, under any
//      number of parallel requests (every change is one compare-and-set).
//
// The settings (owner decision H7-ق4: a small monthly cap, a setting with a default of 20 USD; "if the cost cannot be computed or
// stored, fail closed"):
//   ASSISTANT_MONTHLY_CAP_USD             the cap in US dollars (default 20; anything else that is not a number ≥ 0 → unusable)
//   ASSISTANT_PRICE_INPUT_USD_PER_MTOK    the provider's price per million input tokens (REQUIRED, > 0: no default price is assumed)
//   ASSISTANT_PRICE_OUTPUT_USD_PER_MTOK   the provider's price per million output tokens (REQUIRED, > 0)
// Unusable settings → the route answers 503 and never calls the provider.
//
// Nothing here stores text: the buckets hold a token count and a time, the ledger holds integers (micro-dollars and a request count).
// It writes only these three kinds of document, each with mutateJsonWithRetry.
const crypto = require("crypto");
const storage = require("../platform-storage");

/** The per-identity budgets: far above what one student or one class asks by hand, low enough to stop a runaway loop. */
const ASK_POLICIES = Object.freeze({
  student: Object.freeze({ budget: 20, windowSeconds: 3600 }),
  class: Object.freeze({ budget: 200, windowSeconds: 3600 })
});
const BUCKET_PREFIX = "platform/throttle/assistant-";
const COST_PREFIX = "platform/assistant/cost/";
const DEFAULT_MONTHLY_CAP_USD = 20;
/** The output-token ceiling sent with every call (max_output_tokens): a short answer from the book. */
const MAX_OUTPUT_TOKENS = 700;
/** Tokens added to the input bound for the provider's own message framing. */
const INPUT_FRAMING_TOKENS = 64;
const MICRO = 1e6;

const isDoc = v => !!v && typeof v === "object" && !Array.isArray(v);
const bucketName = (policy, id) => BUCKET_PREFIX + policy + "-" + crypto.createHash("sha256").update("assistant-ask|" + policy + "|" + String(id)).digest("hex") + ".json";
const monthOf = nowMs => new Date(nowMs).toISOString().slice(0, 7);
const costDocName = month => COST_PREFIX + month + ".json";
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** PURE: the next bucket state and the decision for one request at nowMs. */
function evaluateBucket(policyName, current, nowMs) {
  const p = ASK_POLICIES[policyName];
  if (!p) throw new Error("unknown assistant policy");
  const ratePerMs = p.budget / (p.windowSeconds * 1000);
  let tokens = p.budget;
  if (isDoc(current) && Number.isFinite(current.tokens) && Number.isFinite(current.updatedAt)) {
    tokens = Math.min(p.budget, Math.max(0, current.tokens) + Math.max(0, nowMs - current.updatedAt) * ratePerMs);
  }
  if (tokens >= 1) return { allowed: true, retryAfterSeconds: 0, next: { schemaVersion: 1, tokens: tokens - 1, updatedAt: nowMs } };
  return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((1 - tokens) / ratePerMs / 1000)), next: { schemaVersion: 1, tokens, updatedAt: nowMs } };
}

/** Thrown inside the bucket's mutator when no token is left, so that a refusal writes NOTHING (H7-3b-2, L2). */
class BucketEmpty extends Error {
  constructor(decision) { super("assistant bucket empty"); this.decision = decision; }
}

/**
 * H7-3b-2 (L2) — spends ONE token of ONE bucket ("student" or "class"). → { allowed: true, scope } or { allowed: false, scope,
 * retryAfterSeconds }. Rejects on a storage failure (the route answers 503).
 * Cost: an allowed request is one read and one compare-and-set write; a REFUSED request is ONE READ and no write. The refill is a pure
 * function of the stored { tokens, updatedAt } and the time, and a refused bucket holds less than one token (never the budget), so not
 * writing the refilled state on a refusal gives exactly the same next decision as writing it.
 * The route spends the STUDENT token as its first step after the session — before any costly read — and the CLASS token later, once
 * the class is known; each request spends each bucket at most once (no double charge).
 */
async function spendAskToken(container, scope, id, deps = {}) {
  if (!ASK_POLICIES[scope]) throw new Error("unknown assistant policy");
  if (typeof id !== "string" || !id) throw new Error("assistant limits: missing identity");
  const mut = deps.mutateJsonWithRetry || storage.mutateJsonWithRetry;
  const nowMs = deps.now ? deps.now() : Date.now();
  try {
    await mut(container, bucketName(scope, id), current => {
      const r = evaluateBucket(scope, current, nowMs);
      if (!r.allowed) throw new BucketEmpty(r);
      return r.next;
    });
  } catch (e) {
    if (e instanceof BucketEmpty) return { allowed: false, scope, retryAfterSeconds: e.decision.retryAfterSeconds };
    throw e;
  }
  return { allowed: true, scope };
}

const amountOf = (raw, min) => {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const v = Number(raw.trim());
  return Number.isFinite(v) && v >= min && v < 1e4 ? v : null;
};
/** A price must be MORE than zero (RF1 I1: a zero price would make every reservation free and the cap would limit nothing). */
const priceOf = raw => { const v = amountOf(raw, 0); return v !== null && v > 0 ? v : null; };
/** A cap may be zero (the assistant then stays closed). */
const capOf = raw => amountOf(raw, 0);

/** The cost settings from the environment: { ok: true, capMicroUsd, inputMicroUsdPerToken, outputMicroUsdPerToken } or { ok: false }. */
function readCostSettings(env = process.env) {
  const rawCap = env.ASSISTANT_MONTHLY_CAP_USD;
  const cap = rawCap === undefined || rawCap === "" ? DEFAULT_MONTHLY_CAP_USD : capOf(rawCap);
  const input = priceOf(env.ASSISTANT_PRICE_INPUT_USD_PER_MTOK);
  const output = priceOf(env.ASSISTANT_PRICE_OUTPUT_USD_PER_MTOK);
  if (cap === null || input === null || output === null) return { ok: false };
  // A price per million tokens in dollars is exactly a price per token in micro-dollars.
  return { ok: true, capMicroUsd: Math.round(cap * MICRO), inputMicroUsdPerToken: input, outputMicroUsdPerToken: output };
}

/** The micro-dollars of a call with these token counts (rounded up: the ledger never under-counts). */
function costMicroUsd(settings, inputTokens, outputTokens) {
  return Math.ceil(inputTokens * settings.inputMicroUsdPerToken + outputTokens * settings.outputMicroUsdPerToken);
}

/**
 * The most one call can cost: its input can hold no more tokens than its UTF-8 bytes (a byte-level tokenizer never makes a token of
 * less than one byte), plus the framing allowance; its output no more than MAX_OUTPUT_TOKENS.
 */
function reservationMicroUsd(settings, sentTexts) {
  const bytes = sentTexts.reduce((n, t) => n + Buffer.byteLength(String(t), "utf8"), 0);
  return costMicroUsd(settings, bytes + INPUT_FRAMING_TOKENS, MAX_OUTPUT_TOKENS);
}

/** The ledger read strictly: a document of another shape is not trusted (the reservation is refused as unavailable). */
function ledgerOf(current, month) {
  if (current === null || current === undefined) return { schemaVersion: 1, month, chargedMicroUsd: 0, requests: 0 };
  if (!isDoc(current) || current.month !== month || !Number.isSafeInteger(current.chargedMicroUsd) || current.chargedMicroUsd < 0 || !Number.isSafeInteger(current.requests) || current.requests < 0) {
    throw new Error("assistant cost ledger unreadable");
  }
  return { schemaVersion: 1, month, chargedMicroUsd: current.chargedMicroUsd, requests: current.requests };
}

/**
 * Reserves `microUsd` in this month's ledger, or refuses when the month's charge plus it would pass the cap.
 * → { allowed: true, month } or { allowed: false, month }. Rejects on a storage failure or an unreadable ledger (the route: 503).
 */
async function reserveMonthlyCost(container, settings, microUsd, deps = {}) {
  if (!Number.isSafeInteger(microUsd) || microUsd < 0) throw new Error("assistant cost: invalid reservation");
  const mut = deps.mutateJsonWithRetry || storage.mutateJsonWithRetry;
  const month = monthOf(deps.now ? deps.now() : Date.now());
  let allowed = false;
  await mut(container, costDocName(month), current => {
    const ledger = ledgerOf(current, month);
    allowed = ledger.chargedMicroUsd + microUsd <= settings.capMicroUsd;
    // a refused reservation rewrites the same values (the helper always writes): nothing is charged
    return allowed ? { ...ledger, chargedMicroUsd: ledger.chargedMicroUsd + microUsd, requests: ledger.requests + 1 } : ledger;
  });
  return { allowed, month };
}

/**
 * Settles a reservation to the actual cost: the difference is refunded, or charged when the provider reports more than the bound
 * (the ledger follows the reported usage both ways). Rejects on a storage failure; the caller then leaves the reservation charged.
 */
async function settleMonthlyCost(container, month, reservedMicroUsd, actualMicroUsd, deps = {}) {
  if (!MONTH.test(String(month))) throw new Error("assistant cost: invalid month");
  // RF1 I3 — the ledger trusts no caller's usage: a reported cost that is negative or not a finite number keeps the reservation
  // charged in full (never a refund that would lower the ledger below what was reserved).
  if (typeof actualMicroUsd !== "number" || !Number.isFinite(actualMicroUsd) || actualMicroUsd < 0) return;
  const delta = Math.ceil(actualMicroUsd) - reservedMicroUsd;
  if (!Number.isSafeInteger(delta)) throw new Error("assistant cost: invalid settlement");
  if (delta === 0) return;
  const mut = deps.mutateJsonWithRetry || storage.mutateJsonWithRetry;
  await mut(container, costDocName(month), current => {
    const ledger = ledgerOf(current, month);
    return { ...ledger, chargedMicroUsd: Math.max(0, ledger.chargedMicroUsd + delta) };
  });
}

module.exports = {
  ASK_POLICIES, BUCKET_PREFIX, COST_PREFIX, DEFAULT_MONTHLY_CAP_USD, MAX_OUTPUT_TOKENS, INPUT_FRAMING_TOKENS,
  bucketName, monthOf, costDocName, evaluateBucket, spendAskToken, readCostSettings, costMicroUsd, reservationMicroUsd,
  reserveMonthlyCost, settleMonthlyCost
};
