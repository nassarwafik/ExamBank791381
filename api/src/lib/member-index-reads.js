"use strict";
// Phase H1-4 (docs/enterprise-h1-4-index-reads.md; PF-06, owner decision ق8) — the SEVEN TEACHER READS on the member index of H1-3
// (api/src/lib/member-index.js): shadow first, then authoritative, always with the full read as the fallback.
//
// THE SETTING. MEMBER_INDEX_READS is exactly "shadow" or "on"; any other value, or none, is "off". Switching it is the OWNER's action.
//   off     every read calls its own full read, exactly as before this phase: the call sites test `isOff(deps)` FIRST and then run their
//           original expression unchanged, so not one storage call differs (and this module is not entered at all).
//   shadow  the full read is SERVED, exactly as before. Then the index answer is computed too and compared with it, with the H1-2
//           comparator under the read's own population (member-index READ_POPULATIONS) and by the read's own predicate on the documents
//           themselves. A difference (unless it is a race, §6 of the record) or ANY throw is a violation. The shadow work is wrapped
//           so that nothing it does — a storage error, a malformed entry, a comparator throw — can change the answer, its status or
//           the request's success.
//   on      the documents are read through the index ONLY when every fallback condition is clear; otherwise the full read is served
//           and the reason counted. The index only NARROWS which documents are read: each read keeps its own per-document checks
//           (tenancy, archived flags, membership) on the documents it is given, exactly as on the full read.
//
// FALLBACK CONDITIONS (any one → the full read): maintenance is off now; the state document cannot be read or has the wrong shape;
// `lastRepair` is not SETTLED (complete is not enough) or predates this phase (no `scanStartedAt`); an UNMAINTAINED write was recorded
// after the settled repair's scan began (minus UNMAINTAINED_MARGIN_MS) — maintenance was off, or a key the index never holds was
// written, while the reads were shadow/on; a key that is not canonical; an entry that is quarantined, missing or malformed; a storage
// error anywhere on the index path; no tenant (single mode: every class is visible) or a tenant id the index cannot name.
// Never «fewer members»: when in doubt, the full read.
//
// THE SIGNAL. Counters per read (served, fallbacks by reason, shadow comparisons trusted/untrusted, equal/different/raced, throws,
// timeouts) are kept in memory per storage location and flushed (best effort, at most once a minute per process; at once after a
// violation, but at most once a minute per process for the same class) to platform/member-index/reads-signal.json, with at most
// RECENT_MAX recent violations and the last report of at most INSTANCES_MAX processes (a random id per process, its mode, when it last
// flushed: how the owner sees that no process still reads "shadow"/"on" before turning maintenance off). Counts and opaque, hashed keys
// only: never a name, an identity number, a user id, a teacher id or an error message (only an error code). The owner route's GET shows it.
//
// THE SHADOW'S BUDGET. The shadow's work (the index view, the comparison, the race re-check) is bounded by SHADOW_BUDGET_MS: past it the
// response goes out with the full read already computed, a "timeouts" count is kept, and whatever the abandoned work does later is ignored.
const crypto = require("node:crypto");
const storage = require("./platform-storage");
const MI = require("./member-index");
const { legacyDataOwner, CONSOLE_ACCOUNT_RE, filterAccessible } = require("./teacher-tenancy");
const comparator = require("./index-safety/membership-index-comparator");

const SIGNAL_NAME = "platform/member-index/reads-signal.json";
const SIGNAL_SCHEMA_VERSION = 1;
const FLUSH_INTERVAL_MS = 60 * 1000;
const RECENT_MAX = 20;
const FLUSH_ATTEMPTS = 3;
const INSTANCES_MAX = 20;
const SHADOW_BUDGET_MS = 5000;
/** A random id for this process (never derived from the host, a user or a key): its line in the signal's `instances`. */
const INSTANCE_ID = crypto.randomUUID();

/** The seven reads (and the sub-lookups of the two that also read the teacher's classes). */
const READS = Object.freeze({
  GRADEBOOK: "assignment-results.gradebook",
  REMIND: "assignment-results.remind",
  PROGRESS_CLASSES: "assignment-progress.classes",
  PROGRESS_MEMBERS: "assignment-progress.members",
  ROSTER_CLASSES: "manage-students.roster.classes",
  ROSTER_MEMBERS: "manage-students.roster.members",
  ITEM_ANALYSIS: "assignment-item-analysis",
  ARCHIVE_CHECK: "manage-classrooms.archive-check",
  RECONCILE: "manage-classrooms.reconcile-roster"
});
const READ_NAMES = Object.freeze(Object.values(READS));
const FALLBACK_REASONS = Object.freeze([
  "maintenanceOff", "stateUnavailable", "stateMalformed", "notSettled", "repairPredatesReads", "maintenanceWasOff",
  "nonCanonicalKey", "quarantined", "entryMissing", "entryMalformed", "storageError", "singleTenant", "nonCanonicalTenant"
]);

class Fallback extends Error { constructor(reason) { super(reason); this.name = "MemberIndexReadFallback"; this.reason = reason; } }
const isPlainObject = v => !!v && typeof v === "object" && !Array.isArray(v);
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const nowOf = deps => (deps && isPlainObject(deps.memberIndex) && typeof deps.memberIndex.now === "function" ? deps.memberIndex.now() : Date.now());
const keyHash = key => crypto.createHash("sha256").update(String(key), "utf8").digest("hex").slice(0, 12);
const errorCode = e => String((e && (e.reason || e.code || e.name)) || "Error").slice(0, 64);

const readsMode = deps => MI.readsModeOf(deps);
/** True when the reads are off: the call site then runs its ORIGINAL full read, unchanged. */
const isOff = deps => MI.readsModeOf(deps) === "off";

// ---------------------------------------------------------------------------------------------------------------------------- trust
/**
 * The reason the index cannot be trusted now, or null. `state` is the parsed state document; `maintenance` whether maintenance is on
 * in this request. A settled repair is trusted only when its scan began UNMAINTAINED_MARGIN_MS or more after the last recorded
 * unmaintained write (member-index recordUnmaintained).
 */
function trustReason(state, maintenance) {
  if (!maintenance) return "maintenanceOff";
  if (!isPlainObject(state)) return "stateMalformed";
  const last = state.lastRepair;
  if (!isPlainObject(last) || last.settled !== true || last.complete !== true) return "notSettled";
  if (!Number.isFinite(last.scanStartedAt)) return "repairPredatesReads";
  const mark = state.unmaintained;
  if (mark !== undefined && mark !== null) {
    if (!isPlainObject(mark) || !Number.isFinite(mark.lastAt)) return "stateMalformed";
    if (last.scanStartedAt < mark.lastAt + MI.UNMAINTAINED_MARGIN_MS) return "maintenanceWasOff";
  }
  return null;
}

async function loadState(container) {
  let value;
  try { ({ value } = await storage.downloadJsonWithEtagOrNull(container, MI.STATE_NAME)); }
  catch (e) { throw new Fallback(e instanceof SyntaxError ? "stateMalformed" : "stateUnavailable"); }
  try { return MI.parseState(value); } catch { throw new Fallback("stateMalformed"); }
}

/**
 * The index view of the entries `keys` of `spec`: the gate's first reason (or null), each entry's view in the comparator's candidate
 * shape, and — when `wantDocs` says so — the source documents the entries name, in blob-name order. `stopEarly` (mode on): stop at
 * the first reason (nothing more is read). Never throws.
 */
async function loadView(container, spec, keys, deps, { stopEarly, wantDocs }) {
  const out = { reason: null, views: [], docs: null, docsError: null };
  const fail = reason => { if (!out.reason) out.reason = reason; };
  let state = null;
  try { state = await loadState(container); } catch (e) { fail(e instanceof Fallback ? e.reason : "stateUnavailable"); }
  if (state) { const r = trustReason(state, MI.isMaintenanceEnabled(deps)); if (r) fail(r); }
  else if (!MI.isMaintenanceEnabled(deps)) fail("maintenanceOff");
  if (out.reason === "maintenanceOff") { try { await MI.recordUnmaintained(container, deps); } catch { /* the reader falls back anyway */ } }
  if (out.reason && stopEarly) return out;
  const isKey = spec === MI.SPECS.user ? MI.isCanonicalId : (k => k === MI.UNOWNED_KEY || MI.isTeacherAccountKey(k));
  const valid = [];
  for (const key of keys) {
    if (!isKey(key)) { fail("nonCanonicalKey"); out.views.push({ key: String(key), name: "", state: "unreadable", reason: "the key is not canonical" }); if (stopEarly) return out; continue; }
    valid.push(key);
  }
  const entryName = key => spec.entryPrefix + key + ".json";
  const loaded = await storage.mapConcurrent(valid, storage.getReadConcurrency(), async key => {
    try { return { key, value: (await storage.downloadJsonWithEtagOrNull(container, entryName(key))).value }; }
    catch (e) { return { key, error: e instanceof SyntaxError ? "entryMalformed" : "storageError" }; }
  });
  const ids = new Set();
  for (const { key, value, error } of loaded) {
    const name = entryName(key);
    if (state && isPlainObject(state.quarantine) && state.quarantine[name]) fail("quarantined");
    if (error) { fail(error); out.views.push({ key, name, state: "unreadable", reason: error }); continue; }
    if (value === null || value === undefined) { fail("entryMissing"); continue; }
    let parsed;
    try { parsed = MI.parseEntry(spec, key, value); } catch { fail("entryMalformed"); out.views.push({ key, name, state: "ok", doc: value }); continue; }
    out.views.push({ key, name, state: "ok", doc: value });
    for (const id of parsed.ids) ids.add(id);
  }
  if (out.reason && stopEarly) return out;
  if (!wantDocs) return out;
  try {
    const list = [...ids].map(id => ({ id, name: spec.sourcePrefix + id + ".json" })).sort((a, b) => cmp(a.name, b.name));
    const docs = await storage.mapConcurrent(list, storage.getReadConcurrency(), item => storage.downloadJsonOrNull(container, item.name));
    out.docs = docs.filter(d => d !== null && d !== undefined);
  } catch (e) { fail("storageError"); out.docsError = errorCode(e); }
  return out;
}

// ------------------------------------------------------------------------------------------------------------------------- signal
const SIGNALS_BY_URL = new Map();
const SIGNALS_BY_CLIENT = new WeakMap();
const emptyRead = () => ({ served: 0, fallback: {}, shadow: { trusted: { equal: 0, different: 0, raced: 0 }, untrusted: { equal: 0, different: 0, reasons: {} }, throws: 0, timeouts: 0 } });
function signalOf(container) {
  const url = container && typeof container.url === "string" && container.url ? container.url : null;
  let s = url ? SIGNALS_BY_URL.get(url) : (container && typeof container === "object" ? SIGNALS_BY_CLIENT.get(container) : undefined);
  if (!s) {
    s = { since: Date.now(), totals: {}, pending: {}, recent: [], lastFlushAt: null, forcedAt: new Map(), mode: "off" };
    if (url) SIGNALS_BY_URL.set(url, s); else if (container && typeof container === "object") SIGNALS_BY_CLIENT.set(container, s);
  }
  return s;
}
function bump(s, read, path, by = 1) {
  for (const target of [s.totals, s.pending]) {
    if (!target[read]) target[read] = emptyRead();
    let node = target[read];
    for (let i = 0; i < path.length - 1; i++) { if (!isPlainObject(node[path[i]])) node[path[i]] = {}; node = node[path[i]]; }
    const last = path[path.length - 1];
    node[last] = (Number(node[last]) || 0) + by;
  }
}
function mergeInto(target, delta) {
  for (const [k, v] of Object.entries(delta)) {
    if (isPlainObject(v)) { if (!isPlainObject(target[k])) target[k] = {}; mergeInto(target[k], v); }
    else if (Number.isFinite(v)) target[k] = (Number.isFinite(target[k]) ? target[k] : 0) + v;
  }
  return target;
}
const emptySignal = at => ({ schemaVersion: SIGNAL_SCHEMA_VERSION, kind: "member-index-reads-signal", since: new Date(at).toISOString(), updatedAt: new Date(at).toISOString(), reads: {}, recent: [] });
const validSignal = v => isPlainObject(v) && v.schemaVersion === SIGNAL_SCHEMA_VERSION && v.kind === "member-index-reads-signal" && isPlainObject(v.reads) && Array.isArray(v.recent);

/** The signal's `instances` with this process's line (its mode, now), keeping the INSTANCES_MAX most recent; a malformed one restarts. */
function withInstance(instances, mode, at) {
  const lines = Object.entries(isPlainObject(instances) ? instances : {})
    .filter(([id, v]) => typeof id === "string" && id !== INSTANCE_ID && isPlainObject(v) && typeof v.mode === "string" && typeof v.lastSeenAt === "string");
  lines.push([INSTANCE_ID, { mode, lastSeenAt: new Date(at).toISOString() }]);
  lines.sort((a, b) => cmp(b[1].lastSeenAt, a[1].lastSeenAt) || cmp(a[0], b[0]));
  return Object.fromEntries(lines.slice(0, INSTANCES_MAX));
}
/**
 * Best effort: the pending counters and recent violations into the signal document (ETag CAS). Never throws. The batch is TAKEN first:
 * a count or a violation recorded while this flush is in flight goes to the next flush (never lost, never counted twice); a batch that
 * could not be written goes back into the pending one.
 */
async function flush(container, deps, s) {
  const at = nowOf(deps);
  s.lastFlushAt = at;
  if (!Object.keys(s.pending).length && !s.recent.length) return;
  const batch = s.pending, recent = s.recent;
  s.pending = {}; s.recent = [];
  try {
    for (let attempt = 0; attempt < FLUSH_ATTEMPTS; attempt++) {
      let value = null, etag = null;
      try { ({ value, etag } = await storage.downloadJsonWithEtagOrNull(container, SIGNAL_NAME)); } catch (e) { if (!(e instanceof SyntaxError)) throw e; value = null; etag = await storage.blobEtagOrNull(container, SIGNAL_NAME); }
      const next = validSignal(value) ? value : emptySignal(at);
      mergeInto(next.reads, batch);
      next.recent = [...next.recent, ...recent].slice(-RECENT_MAX);
      next.instances = withInstance(next.instances, s.mode, at);
      next.updatedAt = new Date(at).toISOString();
      try { await storage.uploadJsonConditional(container, SIGNAL_NAME, next, etag); return; }
      catch (e) { if (!storage.isConcurrencyConflict(e)) throw e; }
    }
  } catch { /* kept for the next flush (below) */ }
  mergeInto(s.pending, batch);
  s.recent = [...recent, ...s.recent].slice(-RECENT_MAX);
}
async function maybeFlush(container, deps, s, force) {
  const at = nowOf(deps);
  if (force || s.lastFlushAt === null || at - s.lastFlushAt >= FLUSH_INTERVAL_MS || at < s.lastFlushAt) await flush(container, deps, s);
}
function recordViolation(s, entry) {
  s.recent.push(entry);
  if (s.recent.length > RECENT_MAX) s.recent.splice(0, s.recent.length - RECENT_MAX);
}
/**
 * Whether a violation of `key` (a read and its first differing class) writes the signal at once: at most once per FLUSH_INTERVAL_MS per
 * process for the same key (a persistent fault on a busy class must not make every shadow read pay a signal write). A violation that does
 * not force a write stays counted and recorded, and goes out with the next flush.
 */
function forceFor(s, key, at) {
  const last = s.forcedAt.get(key);
  if (Number.isFinite(last) && at >= last && at - last < FLUSH_INTERVAL_MS) return false;
  if (s.forcedAt.size >= 256) for (const [k, t] of s.forcedAt) if (!(at >= t && at - t < FLUSH_INTERVAL_MS)) s.forcedAt.delete(k);
  s.forcedAt.set(key, at);
  return true;
}
const TIMED_OUT = Symbol("shadowTimedOut");
/** `work()` or TIMED_OUT once `ms` passed (the timer never keeps the process alive; a late failure of the abandoned work is ignored). */
function withinBudget(work, ms) {
  let timer = null;
  const run = Promise.resolve().then(work);
  run.catch(() => {});
  const timeout = new Promise(resolve => { timer = setTimeout(() => resolve(TIMED_OUT), ms); if (timer && typeof timer.unref === "function") timer.unref(); });
  return Promise.race([run, timeout]).finally(() => clearTimeout(timer));
}
const budgetOf = deps => (deps && isPlainObject(deps.memberIndexReads) && Number.isFinite(deps.memberIndexReads.shadowBudgetMs) ? deps.memberIndexReads.shadowBudgetMs : SHADOW_BUDGET_MS);

// --------------------------------------------------------------------------------------------------------------------- comparisons
const restrict = (population, wanted) => ({
  memberPredicate: (user, classId) => wanted.has(classId) && population.memberPredicate(user, classId),
  candidateClassIds: user => population.candidateClassIds(user).filter(classId => wanted.has(classId))
});
const userRecords = docs => docs.filter(d => isPlainObject(d) && d.role === "student").map(d => ({ name: MI.USER_PREFIX + String(d.userId) + ".json", id: typeof d.userId === "string" ? d.userId : "", doc: d }));
const idsWhere = (docs, keep) => new Set(docs.filter(d => isPlainObject(d) && keep(d)).map(d => String(d.userId)));
const candidateOf = (view, field) => ({ classMembers: [], teacherClasses: [], [field]: view.views.map(v => (v.state === "ok" ? { key: v.key, name: v.name, state: "ok", doc: v.doc } : { key: v.key, name: v.name, state: "unreadable", reason: v.reason })) });
const byField = (docs, field) => { const m = new Map(); for (const d of docs) if (isPlainObject(d) && typeof d[field] === "string" && !m.has(d[field])) m.set(d[field], d); return m; };

/**
 * The shadow comparison of a class-member read: for each population the read uses, the H1-2 comparator verdict of the class entries
 * against the full read (restricted to the read's classes), and the read's own predicate on the documents of both sides.
 * → { equal, structural, falseNegatives, missing, extra, suspects: [id], keyHash }. Throws on anything odd (a shadow throw).
 */
function compareMembers(fullDocs, view, classIds, populations) {
  const wanted = new Set(classIds);
  const candidate = candidateOf(view, "classMembers");
  const indexDocs = Array.isArray(view.docs) ? view.docs : [];
  const suspects = new Set();
  let falseNegatives = 0, structural = 0, missing = 0, extra = 0, worst = null;
  for (const name of populations) {
    const population = MI.READ_POPULATIONS[name];
    if (!population) throw new Error("unknown read population");
    const verdict = comparator.compareMembershipIndex(comparator.computeMembershipTruth({ users: userRecords(fullDocs), classes: [] }, restrict(population, wanted)), candidate);
    structural += verdict.counts.violations + verdict.counts.truthIssues;
    for (const fn of verdict.indexes.classMembers.falseNegatives) { falseNegatives += fn.ids.length; fn.ids.forEach(id => suspects.add(id)); if (!worst) worst = fn.key; }
    for (const classId of classIds) {
      const full = idsWhere(fullDocs, u => population.memberPredicate(u, classId)), idx = idsWhere(indexDocs, u => population.memberPredicate(u, classId));
      for (const id of full) if (!idx.has(id)) { missing++; suspects.add(id); if (!worst) worst = classId; }
      for (const id of idx) if (!full.has(id)) { extra++; suspects.add(id); if (!worst) worst = classId; }
    }
  }
  const equal = !structural && !suspects.size && view.docsError === null;
  return { equal, structural, falseNegatives, missing, extra, suspects: [...suspects].sort(cmp), keyHash: worst ? keyHash(worst) : null };
}

/** The shadow comparison of a teacher-classes read: the comparator on the teacher entries, and canAccessDocument on both sides. */
function compareClasses(fullDocs, view, tenant, keys, env) {
  const keySet = new Set(keys);
  const records = fullDocs.filter(d => isPlainObject(d) && keySet.has(MI.ownerKeyOf(d))).map(d => ({ name: MI.CLASS_PREFIX + String(d.classId) + ".json", id: typeof d.classId === "string" ? d.classId : "", doc: d }));
  const verdict = comparator.compareMembershipIndex(comparator.computeMembershipTruth({ users: [], classes: records }, {}), candidateOf(view, "teacherClasses"));
  const indexDocs = Array.isArray(view.docs) ? view.docs : [];
  const accessible = docs => new Set(filterAccessible(docs.filter(isPlainObject), tenant, env).map(c => String(c.classId)));
  const full = accessible(fullDocs), idx = accessible(indexDocs);
  const suspects = new Set();
  let falseNegatives = 0, missing = 0, extra = 0;
  for (const fn of verdict.indexes.teacherClasses.falseNegatives) { falseNegatives += fn.ids.length; fn.ids.forEach(id => suspects.add(id)); }
  for (const id of full) if (!idx.has(id)) { missing++; suspects.add(id); }
  for (const id of idx) if (!full.has(id)) { extra++; suspects.add(id); }
  const structural = verdict.counts.violations + verdict.counts.truthIssues;
  const equal = !structural && !suspects.size && view.docsError === null;
  return { equal, structural, falseNegatives, missing, extra, suspects: [...suspects].sort(cmp), keyHash: null };
}

/** At most this many differing documents are read again to tell a race from a difference (more: a difference). */
const RACE_RECHECK_MAX = 50;
/**
 * The fields a read's membership depends on — every field the read populations (member-index READ_POPULATIONS, classReferences), the
 * teacher key (ownerKeyOf) and the tenancy check (canAccessDocument) look at. A change to any OTHER field (a sign-in stamp, a name) can
 * never explain a membership difference, so it never makes one a race.
 */
const RACE_FIELDS = Object.freeze({
  userId: Object.freeze(["userId", "role", "archived", "classId", "sharedClasses", "transferHistory", "sharedHistory"]),
  classId: Object.freeze(["classId", "ownerId"])
});
const project = (doc, fields) => (isPlainObject(doc) ? Object.fromEntries(fields.map(f => [f, doc[f] === undefined ? null : doc[f]])) : null);
/**
 * A difference the shadow sees may be a RACE, not an index fault: a writer changed a document between the full read and the index read.
 * Each differing document is read once more; when EVERY one of them now differs, IN A FIELD ITS MEMBERSHIP DEPENDS ON (RACE_FIELDS), from
 * the copy the full read or the index read saw, the comparison is counted as raced (not a violation). Any document unchanged in those
 * fields on both sides keeps it a difference. A persistent fault shows again on the next read of that class, when nothing is being written.
 */
async function isRace(container, spec, field, result, fullDocs, indexDocs) {
  if (result.structural || !result.suspects.length || result.suspects.length > RACE_RECHECK_MAX) return false;
  const full = byField(fullDocs, field), idx = byField(indexDocs, field);
  const fields = RACE_FIELDS[field];
  const changed = (a, b) => JSON.stringify(project(a, fields)) !== JSON.stringify(project(b, fields));
  const now = await storage.mapConcurrent(result.suspects, storage.getReadConcurrency(), id => storage.downloadJsonOrNull(container, spec.sourcePrefix + id + ".json"));
  return result.suspects.every((id, i) => changed(now[i], full.get(id)) || (idx.has(id) && changed(now[i], idx.get(id))));
}

// ------------------------------------------------------------------------------------------------------------------------- shadow
async function shadow(container, read, deps, obs, compute) {
  const s = signalOf(container);
  s.mode = "shadow";
  let force = false;
  try {
    const outcome = await withinBudget(async () => {
      const { view, result, race } = await compute();
      const trusted = view.reason === null;
      let verdict = result.equal ? "equal" : "different";
      if (verdict === "different" && trusted && (await race())) verdict = "raced";
      return { view, result, trusted, verdict };
    }, budgetOf(deps));
    if (outcome === TIMED_OUT) {
      bump(s, read, ["shadow", "timeouts"]);
      obs?.logWarn?.("memberIndex.reads.shadowTimeout", { read });
      try { await maybeFlush(container, deps, s, false); } catch { /* the shadow never fails the request */ }
      return;
    }
    const { view, result, trusted, verdict } = outcome;
    bump(s, read, ["shadow", trusted ? "trusted" : "untrusted", verdict]);
    if (!trusted) bump(s, read, ["shadow", "untrusted", "reasons", view.reason]);
    if (trusted && verdict === "different") {
      force = forceFor(s, read + ":" + (result.keyHash || ""), nowOf(deps));
      const facts = { falseNegatives: result.falseNegatives, structural: result.structural, missing: result.missing, extra: result.extra };
      recordViolation(s, { at: new Date(nowOf(deps)).toISOString(), read, kind: "difference", keyHash: result.keyHash, ...facts });
      obs?.logWarn?.("memberIndex.reads.shadowDifference", { read, keyHash: result.keyHash, ...facts });
    }
  } catch (e) {
    try {
      force = forceFor(s, read + ":throw", nowOf(deps));
      bump(s, read, ["shadow", "throws"]);
      recordViolation(s, { at: new Date(nowOf(deps)).toISOString(), read, kind: "throw", code: errorCode(e) });
      obs?.logWarn?.("memberIndex.reads.shadowThrow", { read, code: errorCode(e) });
    } catch { /* the shadow never fails the request */ }
  }
  try { await maybeFlush(container, deps, s, force); } catch { /* the shadow never fails the request */ }
}

async function servedOrFallback(container, read, deps, view) {
  const s = signalOf(container);
  s.mode = "on";
  const served = view.reason === null && Array.isArray(view.docs);
  if (served) bump(s, read, ["served"]);
  else bump(s, read, ["fallback", view.reason || "storageError"]);
  try { await maybeFlush(container, deps, s, false); } catch { /* the signal never fails the request */ }
  return served ? view.docs : null;
}

// ---------------------------------------------------------------------------------------------------------------------- the reads
/**
 * The USER documents a class read needs. `fullScan()` is the read's own full read (it is what off returns, what shadow serves, and
 * what on falls back to). `classIds`: the classes the read is about; `populations`: the READ_POPULATIONS names the read's predicate
 * uses (shadow proves each). On: the documents every entry names, in blob-name order — the read applies its own predicate to them.
 */
async function classUserDocs(container, { read, classIds, populations, fullScan, deps = {}, obs = null }) {
  const mode = MI.readsModeOf(deps);
  if (mode === "off") return fullScan();
  const keys = [...new Set((Array.isArray(classIds) ? classIds : []).map(String))].sort(cmp);
  if (mode === "shadow") {
    const docs = await fullScan();
    await shadow(container, read, deps, obs, async () => {
      const view = await loadView(container, MI.SPECS.user, keys, deps, { stopEarly: false, wantDocs: true });
      const full = Array.isArray(docs) ? docs : [];
      const result = compareMembers(full, view, keys, populations);
      return { view, result, race: () => isRace(container, MI.SPECS.user, "userId", result, full, view.docs || []) };
    });
    return docs;
  }
  let view;
  try { view = await loadView(container, MI.SPECS.user, keys, deps, { stopEarly: true, wantDocs: true }); } catch { view = { reason: "storageError", docs: null }; }
  const docs = await servedOrFallback(container, read, deps, view);
  return docs !== null ? docs : fullScan();
}

/** The teacher keys of `tenant`: its own account, plus «@unowned» when unowned classes are visible to it (teacher-tenancy rules). */
function tenantKeys(tenant, env = process.env) {
  if (!tenant) return { reason: "singleTenant" };
  if (!MI.isTeacherAccountKey(tenant)) return { reason: "nonCanonicalTenant" };
  const legacy = legacyDataOwner(env);
  const keys = [tenant];
  if (legacy === tenant || (legacy === null && !CONSOLE_ACCOUNT_RE.test(tenant))) keys.push(MI.UNOWNED_KEY);
  return { keys };
}

/**
 * The CLASS documents of a teacher read (`fullScan()` = the read's own listing of every class). On: the classes of the tenant's entry
 * (and of «@unowned» when the tenant may see unowned classes), in blob-name order — the read keeps its own canAccessDocument filter.
 */
async function tenantClassDocs(container, { read, tenant, fullScan, deps = {}, obs = null, env = process.env }) {
  const mode = MI.readsModeOf(deps);
  if (mode === "off") return fullScan();
  const t = tenantKeys(tenant, env);
  if (mode === "shadow") {
    const docs = await fullScan();
    await shadow(container, read, deps, obs, async () => {
      if (t.reason) return { view: { reason: t.reason, views: [], docs: null, docsError: null }, result: { equal: true }, race: async () => false };
      const view = await loadView(container, MI.SPECS.class, t.keys, deps, { stopEarly: false, wantDocs: true });
      const full = Array.isArray(docs) ? docs : [];
      const result = compareClasses(full, view, tenant, t.keys, env);
      return { view, result, race: () => isRace(container, MI.SPECS.class, "classId", result, full, view.docs || []) };
    });
    return docs;
  }
  let view;
  if (t.reason) view = { reason: t.reason, docs: null };
  else { try { view = await loadView(container, MI.SPECS.class, t.keys, deps, { stopEarly: true, wantDocs: true }); } catch { view = { reason: "storageError", docs: null }; } }
  const docs = await servedOrFallback(container, read, deps, view);
  return docs !== null ? docs : fullScan();
}

// -------------------------------------------------------------------------------------------------------------------- owner status
const clone = v => JSON.parse(JSON.stringify(v));
/** The well-formed lines of a stored `instances` (mode and time only), at most INSTANCES_MAX. */
const withInstanceLines = instances => Object.fromEntries(Object.entries(isPlainObject(instances) ? instances : {})
  .filter(([, v]) => isPlainObject(v) && typeof v.mode === "string" && typeof v.lastSeenAt === "string")
  .map(([id, v]) => [String(id).slice(0, 64), { mode: v.mode.slice(0, 16), lastSeenAt: v.lastSeenAt.slice(0, 32) }])
  .slice(0, INSTANCES_MAX));
/** This process's counters for the storage location (since its start). */
function instanceCounters(container) {
  const s = signalOf(container);
  return { id: INSTANCE_ID, since: new Date(s.since).toISOString(), reads: clone(s.totals) };
}
/**
 * The read-only status for the owner route's GET: the setting, whether the index can be trusted now and why not, the last recorded
 * unmaintained write, this instance's counters and the stored signal (counts and hashed keys only). Reads; writes nothing.
 */
async function readsStatus(container, deps = {}, state = undefined) {
  const mode = MI.readsModeOf(deps);
  const maintenance = MI.isMaintenanceEnabled(deps);
  let st = state, reason;
  if (st === undefined) { try { st = await loadState(container); } catch (e) { reason = e instanceof Fallback ? e.reason : "stateUnavailable"; st = null; } }
  if (reason === undefined) reason = trustReason(st, maintenance);
  const mark = st && isPlainObject(st.unmaintained) && Number.isFinite(st.unmaintained.lastAt) ? st.unmaintained.lastAt : null;
  let signal = null;
  try {
    const value = await storage.downloadJsonOrNull(container, SIGNAL_NAME);
    if (value === null) signal = null;
    else if (!validSignal(value)) signal = { malformed: true };
    else {
      const instances = withInstanceLines(value.instances);
      const notOff = Object.values(instances).filter(v => v.mode !== "off").map(v => v.lastSeenAt).sort(cmp);
      signal = { since: String(value.since || ""), updatedAt: String(value.updatedAt || ""), reads: value.reads, recent: value.recent.slice(-RECENT_MAX), instances, lastShadowOrOnSeenAt: notOff.length ? notOff[notOff.length - 1] : null };
    }
  } catch { signal = { unavailable: true }; }
  return {
    setting: MI.READS_SETTING, mode,
    trusted: reason === null, reason,
    unmaintainedLastAt: mark === null ? null : new Date(mark).toISOString(),
    trustedRepairNotBefore: mark === null ? null : new Date(mark + MI.UNMAINTAINED_MARGIN_MS).toISOString(),
    instance: instanceCounters(container),
    signal
  };
}

module.exports = {
  READS, READ_NAMES, FALLBACK_REASONS, SIGNAL_NAME, RECENT_MAX, FLUSH_INTERVAL_MS, INSTANCES_MAX, SHADOW_BUDGET_MS, RACE_FIELDS,
  readsMode, isOff, trustReason, tenantKeys, classUserDocs, tenantClassDocs, readsStatus, instanceCounters
};
