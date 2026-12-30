"use strict";
// Phase H1-2 (docs/enterprise-h1-2-index-safety-framework.md; groundwork for PF-06, owner decision ق8) — the EQUIVALENCE COMPARATOR
// of a membership index against the full scan. Pure functions: no storage access, no clock, no randomness. Nothing in a route calls
// this module yet; H1-3 proves its member index with it, and H1-4 may use it for its shadow comparison.
//
//   computeMembershipTruth(scan)            the GROUND TRUTH from the full scan of the user and class documents:
//                                             class → members  (class-membership.js: isStudentInClass, home and shared classes)
//                                             teacher → classes (the class document's stamped ownerId; no owner → UNOWNED_KEY)
//                                           plus every truth issue (a scan that is not a list of users and a list of classes, an
//                                           unreadable document, a record with no identity from its blob, an identity that disagrees
//                                           with its blob, a duplicated identity, a non-canonical id). A truth with an issue cannot
//                                           prove anything: the verdict fails closed — a malformed scan is never an empty truth.
//   compareMembershipIndex(truth, cand)     the verdict of a candidate index, per key:
//                                             false negative  a member (or class) the full scan finds and the index omits — CRITICAL
//                                             false positive  an extra entry the full scan does not find — allowed, but counted
//                                             violation       an unreadable, malformed, duplicated or non-canonical entry, or a key
//                                                             that only resembles a truth key (case / whitespace) — fails closed
//   formatComparatorReport(report)          the report as deterministic JSON (sorted keys, sorted lists, no clock).
//
// LISTING COMPLETENESS (H1-3, coordinator recommendation 3): a listing that fails, or is not a list, is a truth issue; but a listing that
// ends EARLY and is still a well-formed list (a page lost by the service with no continuation token) cannot be detected here — it looks
// exactly like a smaller school. The CALLER must prove the listing complete: it follows every continuation token until the service
// says the listing ended (api/src/lib/member-index.js listAllNames) and passes `scan.complete === true` with the option
// `requireCompleteListing: true`; without that proof the verdict fails closed (scanMalformed).
// OPTIONS are checked, never ignored (H1-3, recommendation 2): an unknown option, a memberPredicate or candidateClassIds that is not a
// function, or a requireCompleteListing that is not a boolean is a truth issue (optionMalformed).
//
// THE INVARIANT («لا نتائج سلبية خاطئة»): `ok` is true only when there is no false negative, no violation and no truth issue. `exact`
// is true when, in addition, there is no false positive (the index equals the truth). A missing entry for a key whose truth is EMPTY
// omits nothing and is only counted (emptyNotIndexed). An entry that cannot be trusted never satisfies its key: its members are
// counted as unverified and its violation fails the verdict, so an unreadable entry is never read as an empty one.
const { isStudentInClass, studentClassIds } = require("../class-membership");

const REPORT_SCHEMA_VERSION = 1;
const ENTRY_SCHEMA_VERSION = 1;
/** User and class ids: the repository's safe-id convention (class-membership SAFE_CLASS_ID, class-assignment-index isSafeId). */
const SAFE_ID = /^[A-Za-z0-9_-]{1,128}$/;
/** Teacher ids: the account-id convention of builder-users.js (managed ids t_<hex> match it too). */
const TEACHER_ID = /^[A-Za-z0-9][A-Za-z0-9._@-]{0,127}$/;
/** The teacher-index key of the classes WITHOUT an owner. It starts with «@», so it never equals an account id. */
const UNOWNED_KEY = "@unowned";

const INDEX_SPECS = Object.freeze({
  classMembers: Object.freeze({ kind: "class-members", keyField: "classId", idsField: "memberIds", isKey: v => typeof v === "string" && SAFE_ID.test(v), isId: v => typeof v === "string" && SAFE_ID.test(v) }),
  teacherClasses: Object.freeze({ kind: "teacher-classes", keyField: "teacherId", idsField: "classIds", isKey: v => v === UNOWNED_KEY || (typeof v === "string" && TEACHER_ID.test(v)), isId: v => typeof v === "string" && SAFE_ID.test(v) })
});
const INDEX_NAMES = Object.freeze(Object.keys(INDEX_SPECS));

const isPlainObject = v => !!v && typeof v === "object" && !Array.isArray(v);
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const sortStrings = list => [...list].sort(cmp);
/** The folded form used ONLY to recognise a near-miss key (never to match one): trimmed and lower-case. */
const fold = v => String(v ?? "").trim().toLowerCase();

function addTo(map, key, id) {
  let set = map.get(key);
  if (!set) { set = new Set(); map.set(key, set); }
  if (id !== undefined) set.add(id);
}

/**
 * The ground truth from a full scan. `scan` = { users: [record], classes: [record] }, a record being
 * { name, id, doc } (id = the identity its blob name gives; required) or { name, id, unreadable: "reason" } (a document that could not be
 * read).
 * `options.memberPredicate(user, classId)` defaults to isStudentInClass; `options.candidateClassIds(user)` (the classes the predicate is
 * asked about) defaults to studentClassIds. Both are replaceable so that a READ whose population is wider than membership — archived
 * students listed in their home class, students who moved out of a class (transferHistory / sharedHistory) — is proven against its
 * own population, never against canonical membership (design record §2, §13).
 */
const OPTION_NAMES = Object.freeze(["memberPredicate", "candidateClassIds", "requireCompleteListing"]);
function computeMembershipTruth(scan, options = {}) {
  const classMembers = new Map(), teacherClasses = new Map(), issues = [];
  const issue = (kind, name, detail) => issues.push({ kind, name: String(name ?? ""), detail: String(detail ?? "") });
  // Options are checked, never ignored: a caller that misspells one, or passes a list where a function belongs, would otherwise be
  // proven against canonical membership instead of its own population.
  const opts = isPlainObject(options) ? options : {};
  if (!isPlainObject(options)) issue("optionMalformed", "", "the options are not an object");
  for (const key of Object.keys(opts)) if (!OPTION_NAMES.includes(key)) issue("optionMalformed", key, "unknown option " + JSON.stringify(key));
  for (const key of ["memberPredicate", "candidateClassIds"]) if (opts[key] !== undefined && typeof opts[key] !== "function") issue("optionMalformed", key, key + " is not a function");
  if (opts.requireCompleteListing !== undefined && typeof opts.requireCompleteListing !== "boolean") issue("optionMalformed", "requireCompleteListing", "requireCompleteListing is not a boolean");
  const memberPredicate = typeof opts.memberPredicate === "function" ? opts.memberPredicate : isStudentInClass;
  const candidateClassIds = typeof opts.candidateClassIds === "function" ? opts.candidateClassIds : studentClassIds;
  if (opts.requireCompleteListing === true && !(isPlainObject(scan) && scan.complete === true)) issue("scanMalformed", "complete", "the listing is not proven complete");
  // A scan that is not a list of users and a list of classes (a failed or truncated listing) is never read as an empty school.
  if (!isPlainObject(scan)) issue("scanMalformed", "", "the scan is not an object");
  else for (const field of ["users", "classes"]) if (!Array.isArray(scan[field])) issue("scanMalformed", field, field + " is not a list");
  const users = isPlainObject(scan) && Array.isArray(scan.users) ? scan.users : [];
  const classes = isPlainObject(scan) && Array.isArray(scan.classes) ? scan.classes : [];
  const hasIdentity = rec => typeof rec.id === "string" && rec.id !== "";

  const seenUsers = new Map();
  for (const rec of users) {
    const name = rec && rec.name;
    if (!rec || rec.unreadable !== undefined || !isPlainObject(rec.doc)) { issue("unreadableUser", name, rec && rec.unreadable !== undefined ? rec.unreadable : "not a JSON object"); continue; }
    const doc = rec.doc;
    const userId = doc.userId;
    if (!hasIdentity(rec)) { issue("missingIdentity", name, "the record names no identity from its blob"); continue; }
    if (userId !== rec.id) { issue("identityMismatch", name, "userId " + JSON.stringify(userId) + " in the blob of " + JSON.stringify(rec.id)); continue; }
    if (typeof userId === "string" && seenUsers.has(userId)) { issue("duplicateIdentity", name, "userId " + JSON.stringify(userId) + " is also " + seenUsers.get(userId)); continue; }
    if (typeof userId === "string") seenUsers.set(userId, String(name ?? ""));
    if (doc.role !== "student") continue;                       // only a student is a member of a class
    const candidates = candidateClassIds(doc);
    if (!Array.isArray(candidates)) { issue("nonCanonicalClassId", name, "the candidate classes are not a list"); continue; }
    // a candidate that is not a string (null, a number) is never coerced into a key such as "null" (H1-2 re-review rec 3)
    if (candidates.some(c => typeof c !== "string")) { issue("nonCanonicalClassId", name, "a candidate class is not a string"); continue; }
    const memberOf = [...new Set(candidates)].filter(classId => memberPredicate(doc, classId));
    if (!memberOf.length) continue;
    if (!(typeof userId === "string" && SAFE_ID.test(userId))) { issue("nonCanonicalUserId", name, "userId " + JSON.stringify(userId)); continue; }
    for (const classId of memberOf) {
      if (!SAFE_ID.test(classId)) { issue("nonCanonicalClassId", name, "classId " + JSON.stringify(classId)); continue; }
      addTo(classMembers, classId, userId);
    }
  }

  const seenClasses = new Map();
  for (const rec of classes) {
    const name = rec && rec.name;
    if (!rec || rec.unreadable !== undefined || !isPlainObject(rec.doc)) { issue("unreadableClass", name, rec && rec.unreadable !== undefined ? rec.unreadable : "not a JSON object"); continue; }
    const doc = rec.doc;
    const classId = doc.classId;
    if (!hasIdentity(rec)) { issue("missingIdentity", name, "the record names no identity from its blob"); continue; }
    if (classId !== rec.id) { issue("identityMismatch", name, "classId " + JSON.stringify(classId) + " in the blob of " + JSON.stringify(rec.id)); continue; }
    if (!(typeof classId === "string" && SAFE_ID.test(classId))) { issue("nonCanonicalClassId", name, "classId " + JSON.stringify(classId)); continue; }
    if (seenClasses.has(classId)) { issue("duplicateIdentity", name, "classId " + JSON.stringify(classId) + " is also " + seenClasses.get(classId)); continue; }
    seenClasses.set(classId, String(name ?? ""));
    addTo(classMembers, classId);                                // a class with no member is a key too
    const owner = typeof doc.ownerId === "string" && doc.ownerId ? doc.ownerId : null;
    if (owner !== null && !TEACHER_ID.test(owner)) { issue("nonCanonicalOwner", name, "ownerId " + JSON.stringify(owner)); continue; }
    addTo(teacherClasses, owner === null ? UNOWNED_KEY : owner, classId);
  }
  return { classMembers, teacherClasses, issues };
}

/** The claimed key of a candidate entry: where it is stored (its location key) — the document must agree with it. */
function entryKey(entry) {
  return entry && typeof entry.key === "string" ? entry.key : String(entry && entry.key !== undefined ? entry.key : "");
}

/** One index against its truth map → { counts, falseNegatives, falsePositives, violations }. */
function compareOne(indexName, truthMap, entries) {
  const spec = INDEX_SPECS[indexName];
  const violations = [], falseNegatives = [], falsePositives = [];
  const violation = (kind, key, name, detail) => violations.push({ kind, key, name: String(name ?? ""), detail: String(detail ?? "") });
  // A candidate index that is not a list of entries (a failed or truncated listing) is never read as an empty index.
  if (!Array.isArray(entries)) violation("indexMalformed", "", indexName, "the candidate index is not a list of entries");
  const usable = new Map();                                      // key → Set of canonical ids
  const untrusted = new Set();                                   // keys with an entry that cannot be trusted

  // Every key an entry claims: its location key, and the key its document names when it names another one.
  const claims = new Map();
  const claim = (key, entry) => { const list = claims.get(key) || []; list.push(entry); claims.set(key, list); };
  for (const entry of Array.isArray(entries) ? entries : []) {
    const key = entryKey(entry);
    claim(key, entry);
    const named = entry && entry.state === "ok" && isPlainObject(entry.doc) ? entry.doc[spec.keyField] : undefined;
    if (typeof named === "string" && named !== key) claim(named, entry);
  }

  for (const [key, list] of claims) {
    if (list.length > 1) {
      violation("duplicateKey", key, sortStrings(list.map(e => String(e && e.name !== undefined ? e.name : ""))).join(","), list.length + " entries claim this key");
      untrusted.add(key);
    }
  }

  for (const entry of Array.isArray(entries) ? entries : []) {
    const key = entryKey(entry), name = entry && entry.name;
    if (!spec.isKey(key)) { violation("nonCanonicalKey", key, name, "the key is not a canonical id"); untrusted.add(key); continue; }
    if (!entry || entry.state !== "ok") { violation("unreadable", key, name, entry && entry.reason !== undefined ? entry.reason : "the entry could not be read"); untrusted.add(key); continue; }
    const doc = entry.doc;
    if (!isPlainObject(doc)) { violation("unreadable", key, name, "the entry is not a JSON object"); untrusted.add(key); continue; }
    if (doc.schemaVersion !== ENTRY_SCHEMA_VERSION) { violation("malformed", key, name, "unsupported schemaVersion " + JSON.stringify(doc.schemaVersion)); untrusted.add(key); continue; }
    if (doc.kind !== spec.kind) { violation("malformed", key, name, "kind " + JSON.stringify(doc.kind) + " is not " + spec.kind); untrusted.add(key); continue; }
    if (doc[spec.keyField] !== key) { violation("keyMismatch", key, name, spec.keyField + " " + JSON.stringify(doc[spec.keyField]) + " is stored under " + JSON.stringify(key)); untrusted.add(key); continue; }
    const ids = doc[spec.idsField];
    if (!Array.isArray(ids)) { violation("malformed", key, name, spec.idsField + " is not a list"); untrusted.add(key); continue; }
    if (ids.some(id => typeof id !== "string")) { violation("malformed", key, name, spec.idsField + " holds a value that is not a string"); untrusted.add(key); continue; }
    const set = new Set();
    for (const id of ids) {
      if (!spec.isId(id)) { violation("nonCanonicalId", key, name, "id " + JSON.stringify(id) + " is not canonical"); continue; }
      if (set.has(id)) { violation("duplicateId", key, name, "id " + JSON.stringify(id) + " appears more than once"); continue; }
      set.add(id);
    }
    usable.set(key, set);
  }
  // The ONE place an untrusted key leaves the usable entries (a duplicated key's entries each pass their own checks above): an entry
  // that cannot be trusted never satisfies its key and is never counted as an orphan.
  for (const key of untrusted) usable.delete(key);

  // A key of the index that is not a truth key but folds onto one (case, surrounding whitespace) is a near miss: the writer and the
  // reader disagree on the key, so the reader of the true key would miss its entry.
  const truthByFold = new Map();
  for (const key of truthMap.keys()) { const list = truthByFold.get(fold(key)) || []; list.push(key); truthByFold.set(fold(key), list); }
  for (const key of claims.keys()) {
    if (truthMap.has(key)) continue;
    const near = (truthByFold.get(fold(key)) || []).filter(k => k !== key);
    if (near.length) violation("keyMismatch", key, "", "resembles the truth key " + sortStrings(near).map(k => JSON.stringify(k)).join(", "));
  }

  let unverified = 0, emptyNotIndexed = 0, orphanEntries = 0;
  for (const [key, truthSet] of truthMap) {
    if (untrusted.has(key)) { unverified += truthSet.size; continue; }
    const indexed = usable.get(key);
    if (!indexed) {
      if (truthSet.size) falseNegatives.push({ key, entry: "missing", ids: sortStrings(truthSet) });
      else emptyNotIndexed++;
      continue;
    }
    const missing = [...truthSet].filter(id => !indexed.has(id));
    const extra = [...indexed].filter(id => !truthSet.has(id));
    if (missing.length) falseNegatives.push({ key, entry: "present", ids: sortStrings(missing) });
    if (extra.length) falsePositives.push({ key, entry: "present", ids: sortStrings(extra) });
  }
  for (const [key, indexed] of usable) {
    if (truthMap.has(key)) continue;
    orphanEntries++;
    if (indexed.size) falsePositives.push({ key, entry: "orphan", ids: sortStrings(indexed) });
  }

  falseNegatives.sort((a, b) => cmp(a.key, b.key));
  falsePositives.sort((a, b) => cmp(a.key, b.key) || cmp(a.entry, b.entry));
  violations.sort((a, b) => cmp(a.key, b.key) || cmp(a.kind, b.kind) || cmp(a.name, b.name) || cmp(a.detail, b.detail));
  const sum = list => list.reduce((n, x) => n + x.ids.length, 0);
  const counts = {
    truthKeys: truthMap.size,
    entries: Array.isArray(entries) ? entries.length : 0,
    falseNegatives: sum(falseNegatives),
    falsePositives: sum(falsePositives),
    violations: violations.length,
    unverified,
    emptyNotIndexed,
    orphanEntries
  };
  return { counts, falseNegatives, falsePositives, violations };
}

/**
 * The verdict of a candidate index. `candidate` = { classMembers: [entry], teacherClasses: [entry] }, an entry being
 * { key, name, state: "ok", doc } or { key, name, state: "unreadable", reason } — the key is the one the entry is STORED under.
 * The document of an entry: { schemaVersion: 1, kind: "class-members", classId, memberIds: [userId] } or
 * { schemaVersion: 1, kind: "teacher-classes", teacherId, classIds: [classId] }.
 */
function compareMembershipIndex(truth, candidate) {
  const indexes = {};
  // A truth without its two maps or its issue list cannot prove anything: it is a truth issue, never an empty truth.
  const malformed = [];
  if (!isPlainObject(truth)) malformed.push({ kind: "scanMalformed", name: "", detail: "the truth is not an object" });
  else {
    for (const indexName of INDEX_NAMES) if (!(truth[indexName] instanceof Map)) malformed.push({ kind: "scanMalformed", name: indexName, detail: indexName + " is not a map" });
    // a map whose values are not sets (a list, a string, an object) is never read: its sizes and members would mean nothing (rec 1)
    for (const indexName of INDEX_NAMES) {
      if (!(truth[indexName] instanceof Map)) continue;
      for (const [key, value] of truth[indexName]) if (!(value instanceof Set)) malformed.push({ kind: "scanMalformed", name: indexName, detail: "the value of " + JSON.stringify(String(key)) + " is not a set" });
    }
    if (!Array.isArray(truth.issues)) malformed.push({ kind: "scanMalformed", name: "issues", detail: "issues is not a list" });
  }
  for (const indexName of INDEX_NAMES) {
    const truthMap = isPlainObject(truth) && truth[indexName] instanceof Map && [...truth[indexName].values()].every(v => v instanceof Set) ? truth[indexName] : new Map();
    indexes[indexName] = compareOne(indexName, truthMap, isPlainObject(candidate) ? candidate[indexName] : undefined);
  }
  const truthIssues = [...malformed, ...(isPlainObject(truth) && Array.isArray(truth.issues) ? truth.issues : [])]
    .map(i => (isPlainObject(i) ? { kind: String(i.kind), name: String(i.name), detail: String(i.detail) } : { kind: "scanMalformed", name: "issues", detail: "an issue that is not an object" }))
    .sort((a, b) => cmp(a.name, b.name) || cmp(a.kind, b.kind) || cmp(a.detail, b.detail));
  const total = field => INDEX_NAMES.reduce((n, name) => n + indexes[name].counts[field], 0);
  const counts = { falseNegatives: total("falseNegatives"), falsePositives: total("falsePositives"), violations: total("violations"), unverified: total("unverified"), truthIssues: truthIssues.length };
  const ok = counts.falseNegatives === 0 && counts.violations === 0 && counts.truthIssues === 0;
  const exact = ok && counts.falsePositives === 0;
  return { schemaVersion: REPORT_SCHEMA_VERSION, verdict: exact ? "EQUIVALENT" : ok ? "SAFE_WITH_EXTRAS" : "VIOLATION", ok, exact, counts, indexes, truthIssues };
}

/** The full scan and the comparison in one call. */
function compareMembership(scan, candidate, options) {
  return compareMembershipIndex(computeMembershipTruth(scan, options), candidate);
}

/** JSON with the keys of every object sorted, so two equal reports are equal bytes. */
function stableJson(value) {
  if (Array.isArray(value)) return "[" + value.map(stableJson).join(",") + "]";
  if (isPlainObject(value)) return "{" + Object.keys(value).sort(cmp).map(k => JSON.stringify(k) + ":" + stableJson(value[k])).join(",") + "}";
  return JSON.stringify(value === undefined ? null : value);
}
function formatComparatorReport(report) { return stableJson(report) + "\n"; }

module.exports = {
  REPORT_SCHEMA_VERSION, ENTRY_SCHEMA_VERSION, UNOWNED_KEY, INDEX_SPECS, INDEX_NAMES,
  computeMembershipTruth, compareMembershipIndex, compareMembership, formatComparatorReport, stableJson
};
