"use strict";
// Idempotent assignment creation — the same request-key pattern as class creation (manage-classrooms.js, D3) and tutoring lessons
// (tutoring-lessons.js lessonIdFor). A create request may carry the wizard's `requestKey` (one per submission, kept for a retry
// after a failure, renewed for a new submission). The assignment id is then derived from (teacher, class, key): the same submission
// always names the same assignment in a class, and the document is stored with a create-only write, so a repeat (a retry after a
// lost response, a double click) answers with that assignment instead of creating a second one. The class is part of the scope
// because one submission creates one copy per chosen class with the same key.
//
// What "the same request" means is the digest of the request's validated values (createRequestDigest below), stored on the
// document: the same key with other values is a different request and is refused (409), never answered with an assignment the
// teacher did not ask for (the bank's create pattern, bank-questions.js contentKey). Without a key (older clients) the id is random,
// as before.
const crypto = require("crypto");

const REQUEST_KEY = /^[A-Za-z0-9][A-Za-z0-9_-]{7,63}$/;

/** { ok:true, keyed:false, value:<random id> } without a key; { ok:true, keyed:true, value:<derived id> } for a valid key; { ok:false } otherwise. */
function assignmentIdFor(requestKey, tenant, classId) {
  if (requestKey === undefined || requestKey === null) return { ok: true, keyed: false, value: crypto.randomUUID() };
  if (typeof requestKey !== "string" || !REQUEST_KEY.test(requestKey)) return { ok: false };
  const h = crypto.createHash("sha256").update(String(tenant || "") + "\u0000" + String(classId) + "\u0000" + requestKey).digest("hex");
  // The shape of every other assignment id (8-4-4-4-12 hexadecimal), so no reader meets a new id format.
  return { ok: true, keyed: true, value: [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20, 32)].join("-") };
}

/** A value as JSON with every object's keys in order: the same content always gives the same text, whatever order it arrived in. */
function canonical(value) {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object") return "{" + Object.keys(value).sort().map(k => JSON.stringify(k) + ":" + canonical(value[k])).join(",") + "}";
  return JSON.stringify(value === undefined ? null : value);
}

/** The digest of what a create request asks for (its validated values and the content it names). */
function createRequestDigest(fields) {
  return crypto.createHash("sha256").update(canonical({ v: 1, ...fields }), "utf8").digest("hex");
}

module.exports = { assignmentIdFor, createRequestDigest, canonical, REQUEST_KEY };
