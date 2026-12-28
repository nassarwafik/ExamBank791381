// DR1 — the RESTORE VERIFIER (docs/enterprise-dr1-restore-verifier.md §3). It compares two local copies of the platform's storage — the
// ORIGINAL and the RESTORED one — document by document, and says whether anything was lost or changed: a missing document, an extra
// one, different content, an answer brought back at an older revision, a changed mark, a gradebook difference, a gap in the audit
// record, a truncated document, a document restored under the wrong name, a document no inventory entry classifies.
//
// READ-ONLY BY CONSTRUCTION: this module imports only lstat, readdir, readFile and realpath. It never writes, moves, renames, deletes
// or creates anything, in its inputs or anywhere else (the CLI writes the report, to a path outside both inputs). The guard test
// scripts/restore-verify.dr1.test.mjs reads this file and fails if a write API appears in it.
//
// NEVER PRODUCTION: it has no network code at all; it refuses a remote location or a connection string as an input, a snapshot whose
// manifest does not declare a synthetic or drill environment, and a process configured with a real storage account — unless the
// owner sets SMARTASSESS_ALLOW_PRODUCTION_RESTORE_VERIFY=I_UNDERSTAND in its environment (the load harness's pattern,
// runner/tests/load/lib/targets.js). An agent never sets that variable.
//
// A snapshot is a directory: <root>/restore-verify-snapshot.json (the manifest) and one folder per container (<root>/bank/…,
// <root>/assets/…, <root>/raw/…), each holding the blobs under their names (what `azcopy copy --recursive` of a container gives).
import { createHash } from "node:crypto";
import { lstat, readdir, readFile, realpath } from "node:fs/promises";
import path from "node:path";
import { INVENTORY, CONTAINERS, classify, regenerableEntries } from "./inventory.mjs";

export const MANIFEST_NAME = "restore-verify-snapshot.json";
export const SNAPSHOT_FORMAT = "tadris-restore-snapshot/1";
export const REPORT_FORMAT = "tadris-restore-verify-report/1";
export const SAFE_ENVIRONMENTS = Object.freeze(["synthetic", "drill"]);
export const PRODUCTION_ACK_ENV = "SMARTASSESS_ALLOW_PRODUCTION_RESTORE_VERIFY";
export const PRODUCTION_ACK_VALUE = "I_UNDERSTAND";
export const EXIT = Object.freeze({ NO_LOSS: 0, LOSS: 1, REFUSED: 2, ERROR: 3 });
const MAX_PATHS = 25;

// The finding types. Every one of them is a reason for a non-zero exit; the informational ones (etagOnly, formattingOnly) are not.
export const FINDING_TYPES = Object.freeze([
  "missing", "auditGap", "misplaced", "extra", "unclassified", "corrupt", "corruptOriginal", "olderVersion", "markChanged",
  "gradebookDiff", "auditAltered", "contentDiff", "binaryDiff", "unsupportedEntry",
]);
export const INFO_TYPES = Object.freeze(["etagOnly", "formattingOnly"]);

class Refusal extends Error {
  constructor(code, detail) { super(code + (detail ? ": " + detail : "")); this.code = code; this.detail = detail || ""; }
}
export { Refusal };

// ── safety ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const REMOTE = [/^[a-z][a-z0-9+.-]*:\/\//i, /blob\.core\.windows\.net/i, /AccountKey=/i, /SharedAccessSignature=/i, /DefaultEndpointsProtocol=/i, /[?&]sig=/i];
const DEV_STORAGE = /^\s*UseDevelopmentStorage=true;?\s*$/i;

/** Pure checks on the two input strings and the environment (no file access). → null | { code, detail } */
export function checkInputStrings({ original, restored, env = {} }) {
  for (const [side, value] of [["original", original], ["restored", restored]]) {
    if (typeof value !== "string" || !value.trim()) return { code: "INPUT_MISSING", detail: side };
    if (REMOTE.some(re => re.test(value))) return { code: "REMOTE_INPUT_REFUSED", detail: side + " must be a local directory, never a storage URL or a connection string" };
  }
  const cs = env.AZURE_STORAGE_CONNECTION_STRING;
  if (typeof cs === "string" && cs.trim() && !DEV_STORAGE.test(cs) && env[PRODUCTION_ACK_ENV] !== PRODUCTION_ACK_VALUE) {
    return { code: "PRODUCTION_CONTEXT_REFUSED", detail: "this process is configured with a real storage account (AZURE_STORAGE_CONNECTION_STRING); run the verifier where it is not set" };
  }
  return null;
}

/** The manifest's verdict. → null | { code, detail } */
export function checkManifest(side, manifest, env = {}) {
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) return { code: "SNAPSHOT_UNDECLARED", detail: side + ": no readable " + MANIFEST_NAME + " at the snapshot root" };
  if (manifest.format !== SNAPSHOT_FORMAT) return { code: "SNAPSHOT_UNDECLARED", detail: side + ": the manifest format must be " + SNAPSHOT_FORMAT };
  if (manifest.environment === "production") {
    if (env[PRODUCTION_ACK_ENV] !== PRODUCTION_ACK_VALUE) return { code: "PRODUCTION_SNAPSHOT_REFUSED", detail: side + ": the snapshot declares production; only the owner may compare it, by setting " + PRODUCTION_ACK_ENV + "=" + PRODUCTION_ACK_VALUE };
    return null;
  }
  if (!SAFE_ENVIRONMENTS.includes(manifest.environment)) return { code: "SNAPSHOT_UNDECLARED", detail: side + ": environment must be one of " + SAFE_ENVIRONMENTS.join(" | ") };
  return null;
}

const inside = (child, parent) => { const rel = path.relative(parent, child); return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel)); };

/** File-system checks: both are directories, distinct, not nested. → { originalReal, restoredReal } or throws Refusal. */
export async function resolveInputs({ original, restored, env = {} }) {
  const bad = checkInputStrings({ original, restored, env });
  if (bad) throw new Refusal(bad.code, bad.detail);
  const out = {};
  for (const [side, value] of [["original", original], ["restored", restored]]) {
    let st;
    try { st = await lstat(value); } catch { throw new Refusal("INPUT_NOT_FOUND", side); }
    if (st.isSymbolicLink()) throw new Refusal("INPUT_IS_LINK", side);
    if (!st.isDirectory()) throw new Refusal("INPUT_NOT_DIRECTORY", side);
    out[side] = await realpath(value);
  }
  if (out.original === out.restored) throw new Refusal("SAME_INPUT", "original and restored are the same directory");
  if (inside(out.original, out.restored) || inside(out.restored, out.original)) throw new Refusal("NESTED_INPUT", "one input lies inside the other");
  return { originalReal: out.original, restoredReal: out.restored };
}

// ── reading a snapshot (read-only) ──────────────────────────────────────────────────────────────────────────────────────────────
async function readManifest(root) {
  try { return JSON.parse((await readFile(path.join(root, MANIFEST_NAME))).toString("utf8")); } catch { return null; }
}

/** Lists a snapshot: → { files: Map<"container/name", absPath>, unsupported: [key], stray: [key] }. */
async function listSnapshot(root) {
  const files = new Map(), unsupported = [], stray = [];
  const top = await readdir(root, { withFileTypes: true });
  for (const d of top.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    if (d.name === MANIFEST_NAME && d.isFile()) continue;
    if (!d.isDirectory() || !CONTAINERS.includes(d.name)) { (d.isSymbolicLink() ? unsupported : stray).push(d.name); continue; }
    const container = d.name, base = path.join(root, container);
    const walk = async (dir, rel) => {
      const entries = await readdir(dir, { withFileTypes: true });
      for (const x of entries) {
        const r = rel ? rel + "/" + x.name : x.name, abs = path.join(dir, x.name);
        if (x.isDirectory()) await walk(abs, r);
        else if (x.isFile()) files.set(container + "/" + r, abs);
        else unsupported.push(container + "/" + r);   // a link or a device: never followed
      }
    };
    await walk(base, "");
  }
  return { files, unsupported, stray };
}

// ── comparing ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const sha256 = buf => createHash("sha256").update(buf).digest("hex");
const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);

/** Canonical JSON: keys sorted at every level, so the order of keys never counts as a difference. */
export function canonical(value) {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (isObj(value)) return "{" + Object.keys(value).sort().map(k => JSON.stringify(k) + ":" + canonical(value[k])).join(",") + "}";
  return JSON.stringify(value);
}

/** The exact decimal value of a JSON number literal, normalised ("1", "1.0", "10e-1" → "1e0"), never rounded to a double. */
function exactNumber(literal) {
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(literal);
  const frac = m[3] || "";
  let digits = (m[2] + frac).replace(/^0+/, ""), exp = BigInt(m[4] || "0") - BigInt(frac.length);
  if (!digits) return m[1] + "0";
  const zeros = digits.length - digits.replace(/0+$/, "").length;
  digits = digits.slice(0, digits.length - zeros);
  exp += BigInt(zeros);
  return m[1] + digits + "e" + exp;
}

/**
 * The exact canonical text of a VALID JSON document: like canonical(), but a number keeps its exact decimal value (JSON.parse rounds
 * 12345678901234567891 and 0.10000000000000001) and an object keeps every member, a repeated key included (JSON.parse keeps only the
 * last). Used only when two documents differ in bytes but parse to equal values, so that a lost digit or a dropped duplicate key is
 * never «formatting only». → { text, duplicateKeys }
 */
export function exactCanonical(source) {
  const s = String(source);
  let i = 0, duplicateKeys = false;
  const ws = () => { while (s[i] === " " || s[i] === "\t" || s[i] === "\n" || s[i] === "\r") i++; };
  const str = () => { const start = i++; while (s[i] !== "\"") i += s[i] === "\\" ? 2 : 1; i++; return JSON.parse(s.slice(start, i)); };
  const NUMBER = /-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
  const value = () => {
    ws();
    const c = s[i];
    if (c === "{") {
      i++; ws();
      const members = [];
      if (s[i] === "}") { i++; return "{}"; }
      for (;;) { ws(); const k = str(); ws(); i++; members.push([k, value()]); ws(); if (s[i++] === "}") break; }
      if (new Set(members.map(([k]) => k)).size !== members.length) duplicateKeys = true;
      members.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));   // stable: repeated keys keep their order
      return "{" + members.map(([k, v]) => JSON.stringify(k) + ":" + v).join(",") + "}";
    }
    if (c === "[") {
      i++; ws();
      const items = [];
      if (s[i] === "]") { i++; return "[]"; }
      for (;;) { items.push(value()); ws(); if (s[i++] === "]") break; }
      return "[" + items.join(",") + "]";
    }
    if (c === "\"") return JSON.stringify(str());
    for (const word of ["true", "false", "null"]) if (s.startsWith(word, i)) { i += word.length; return word; }
    NUMBER.lastIndex = i;
    const m = NUMBER.exec(s);
    if (!m) throw new SyntaxError("not JSON at " + i);
    i = NUMBER.lastIndex;
    return exactNumber(m[0]);
  };
  return { text: value(), duplicateKeys };
}

/** Every JSON path where two values differ (paths only — never the values, so a report never carries an answer or a name). */
export function diffPaths(a, b, at = "$", out = []) {
  if (isObj(a) && isObj(b)) {
    for (const k of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
      if (!(k in a) || !(k in b)) out.push(at + "." + k);
      else diffPaths(a[k], b[k], at + "." + k, out);
    }
  } else if (Array.isArray(a) && Array.isArray(b)) {
    const n = Math.max(a.length, b.length);
    for (let i = 0; i < n; i++) { if (i >= a.length || i >= b.length) out.push(at + "[" + i + "]"); else diffPaths(a[i], b[i], at + "[" + i + "]", out); }
  } else if (canonical(a) !== canonical(b)) out.push(at);
  return out;
}

const MARK_KEYS = new Set(["score", "totalMarks", "percentage", "manualReviewMarks", "marks", "mark", "grade", "points", "finalized", "appliedScore", "percent", "earned", "earnedMarks", "maxMarks"]);
const lastKey = p => { const m = /\.([^.[\]]+)(?:\[\d+\])*$/.exec(p); return m ? m[1] : ""; };
const num = v => (typeof v === "number" && Number.isFinite(v) ? v : null);
const time = v => { if (typeof v !== "string" || !v) return null; const t = Date.parse(v); return Number.isFinite(t) ? t : null; };

/** Fields where the restored copy is BEHIND the original (a monotonic counter or time went backwards). */
export function olderFields(orig, rest, prefix = "") {
  const out = [];
  if (!isObj(orig) || !isObj(rest)) return out;
  for (const k of ["revision", "rev", "draftRevision"]) { const a = num(orig[k]), b = num(rest[k]); if (a !== null && (b === null || b < a)) out.push(prefix + k); }
  for (const k of ["updatedAt", "draftSavedAt", "submittedAt"]) { const a = time(orig[k]), b = time(rest[k]); if (a !== null && (b === null || b < a)) out.push(prefix + k); }
  return out;
}

function submissionCategories(orig, rest, paths) {
  const types = new Set(), older = olderFields(orig, rest);
  const oa = Array.isArray(orig.attempts) ? orig.attempts : [], ra = Array.isArray(rest.attempts) ? rest.attempts : [];
  if (ra.length < oa.length) older.push("attempts.length");
  for (let i = 0; i < Math.min(oa.length, ra.length); i++) {
    older.push(...olderFields(oa[i], ra[i], "attempts[" + i + "]."));
    const ot = isObj(oa[i]?.codingGrading?.targets) ? oa[i].codingGrading.targets : {}, rt = isObj(ra[i]?.codingGrading?.targets) ? ra[i].codingGrading.targets : {};
    for (const q of Object.keys(ot)) older.push(...olderFields(ot[q], rt[q] || {}, "attempts[" + i + "].codingGrading.targets." + q + "."));
  }
  if (older.length) types.add("olderVersion");
  if (paths.some(p => /^\$\.attempts\[\d+\]\.(codingGrading|questionResults|results|answersGraded)/.test(p) || MARK_KEYS.has(lastKey(p)))) types.add("markChanged");
  return { types, older };
}

/** The finding types of a JSON document present on both sides with different canonical content. */
export function jsonCategories(entry, orig, rest) {
  const paths = diffPaths(orig, rest);
  let types = new Set(), older = [];
  if (entry.kind === "submission" && isObj(orig) && isObj(rest)) ({ types, older } = submissionCategories(orig, rest, paths));
  else {
    older = olderFields(orig, rest);
    if (older.length) types.add("olderVersion");
    if (paths.some(p => MARK_KEYS.has(lastKey(p)))) types.add("markChanged");
  }
  if (entry.kind === "gradebook") types.add("gradebookDiff");
  if (entry.kind === "audit") types.add("auditAltered");
  if (!types.size) types.add("contentDiff");
  return { types: [...types], older, paths: paths.slice(0, MAX_PATHS), pathCount: paths.length };
}

const ORDER = ["auditGap", "missing", "misplaced", "corrupt", "olderVersion", "markChanged", "gradebookDiff", "auditAltered", "contentDiff", "binaryDiff", "extra", "unclassified", "corruptOriginal", "unsupportedEntry"];
const primary = types => ORDER.find(t => types.includes(t)) || types[0];
const where = (key, entry) => ({ key, container: key.split("/")[0], name: key.slice(key.indexOf("/") + 1), prefix: entry ? entry.pattern : null, class: entry ? entry.class : null, criticality: entry ? entry.criticality : null });
const finding = (types, key, entry, detail = {}) => ({ type: primary(types), types, ...where(key, entry), ...(Object.keys(detail).length ? { detail } : {}) });

/** Resolves the explicit ignore list: --ignore-regenerable and --ignore <pattern>. A source of truth can never be ignored. */
export function resolveIgnores({ ignoreRegenerable = false, ignore = [] } = {}, inventory = INVENTORY) {
  const chosen = new Map();
  if (ignoreRegenerable) for (const entry of regenerableEntries(inventory)) chosen.set(entry.container + "/" + entry.pattern, entry);
  for (const p of ignore) {
    const matches = inventory.filter(entry => entry.pattern === p || entry.container + "/" + entry.pattern === p);
    if (!matches.length) throw new Refusal("IGNORE_UNKNOWN", "no inventory entry has the pattern " + JSON.stringify(p));
    for (const entry of matches) {
      if (entry.class === "sourceOfTruth") throw new Refusal("IGNORE_SOURCE_OF_TRUTH", JSON.stringify(entry.pattern) + " is a source of truth and is always compared");
      chosen.set(entry.container + "/" + entry.pattern, entry);
    }
  }
  return [...chosen.values()];
}

/**
 * Compares two snapshot directories. → the report (see REPORT_FORMAT). Throws Refusal when a safety rule refuses the run.
 * options: { original, restored, env, ignoreRegenerable, ignore: [pattern], inventory }
 */
export async function verifyRestore({ original, restored, env = {}, ignoreRegenerable = false, ignore = [], inventory = INVENTORY } = {}) {
  const { originalReal, restoredReal } = await resolveInputs({ original, restored, env });
  const [mo, mr] = await Promise.all([readManifest(originalReal), readManifest(restoredReal)]);
  for (const [side, m] of [["original", mo], ["restored", mr]]) { const bad = checkManifest(side, m, env); if (bad) throw new Refusal(bad.code, bad.detail); }
  const ignored = resolveIgnores({ ignoreRegenerable, ignore }, inventory);
  const ignoredSet = new Set(ignored);
  const [so, sr] = await Promise.all([listSnapshot(originalReal), listSnapshot(restoredReal)]);

  const findings = [], info = [];
  const counts = { originalDocuments: so.files.size, restoredDocuments: sr.files.size, compared: 0, identical: 0 };
  const ignoredCounts = new Map(ignored.map(entry => [entry, { original: 0, restored: 0 }]));
  const perPrefix = new Map();
  const bump = (entry, side) => { const k = entry ? entry.container + "/" + entry.pattern : "(unclassified)"; const v = perPrefix.get(k) || { prefix: k, original: 0, restored: 0 }; v[side]++; perPrefix.set(k, v); };

  for (const [side, s] of [["original", so], ["restored", sr]]) {
    for (const key of s.unsupported) findings.push(finding(["unsupportedEntry"], key, null, { side }));
    for (const key of s.stray) findings.push(finding(["unclassified"], key, null, { side, reason: "not a known container" }));
  }

  const missing = [], extra = [];
  const etagO = isObj(mo.etags) ? mo.etags : {}, etagR = isObj(mr.etags) ? mr.etags : {};
  const keys = [...new Set([...so.files.keys(), ...sr.files.keys()])].sort();
  for (const key of keys) {
    const container = key.split("/")[0], name = key.slice(container.length + 1);
    const entry = classify(container, name, inventory);
    const inO = so.files.has(key), inR = sr.files.has(key);
    if (inO) bump(entry, "original");
    if (inR) bump(entry, "restored");
    if (entry && ignoredSet.has(entry)) { const c = ignoredCounts.get(entry); if (inO) c.original++; if (inR) c.restored++; continue; }
    if (!entry) {
      // unknown to the inventory: never judged equal, never silently skipped (the inventory is incomplete, or the restore brought back
      // something that does not belong)
      const side = inO && inR ? "both" : inO ? "original" : "restored";
      if (inO && !inR) missing.push({ key, entry, hash: sha256(await readFile(so.files.get(key))), unclassified: true });
      else if (!inO && inR) extra.push({ key, entry, hash: sha256(await readFile(sr.files.get(key))), unclassified: true });
      else findings.push(finding(["unclassified"], key, null, { side }));
      continue;
    }
    if (inO && !inR) { missing.push({ key, entry, hash: sha256(await readFile(so.files.get(key))) }); continue; }
    if (!inO && inR) { extra.push({ key, entry, hash: sha256(await readFile(sr.files.get(key))) }); continue; }
    counts.compared++;
    const [bo, br] = await Promise.all([readFile(so.files.get(key)), readFile(sr.files.get(key))]);
    if (bo.equals(br)) {
      counts.identical++;
      if (etagO[key] !== undefined && etagR[key] !== undefined && etagO[key] !== etagR[key]) info.push({ type: "etagOnly", key });
      continue;
    }
    if (entry.kind === "binary" || !name.endsWith(".json")) { findings.push(finding(["binaryDiff"], key, entry, { originalBytes: bo.length, restoredBytes: br.length })); continue; }
    let jo, jr;
    try { jo = JSON.parse(bo.toString("utf8")); } catch { findings.push(finding(["corruptOriginal"], key, entry)); continue; }
    try { jr = JSON.parse(br.toString("utf8")); } catch { findings.push(finding(["corrupt"], key, entry, { originalBytes: bo.length, restoredBytes: br.length })); continue; }
    if (canonical(jo) === canonical(jr)) {
      // equal once parsed: formatting only — unless parsing lost something (a digit beyond a double, a repeated key)
      const xo = exactCanonical(bo.toString("utf8")), xr = exactCanonical(br.toString("utf8"));
      if (xo.text === xr.text) { counts.identical++; info.push({ type: "formattingOnly", key }); continue; }
      findings.push(finding(["contentDiff"], key, entry, { reason: xo.duplicateKeys || xr.duplicateKeys ? "duplicateKeys" : "numberPrecision" }));
      continue;
    }
    const c = jsonCategories(entry, jo, jr);
    findings.push(finding(c.types, key, entry, { paths: c.paths, pathCount: c.pathCount, ...(c.older.length ? { olderFields: c.older } : {}) }));
  }

  // a document that vanished from its name and reappeared, byte for byte, under another name: restored to the wrong place
  const extraByHash = new Map();
  for (const x of extra) { if (!extraByHash.has(x.hash)) extraByHash.set(x.hash, []); extraByHash.get(x.hash).push(x); }
  const moved = new Set();
  for (const m of missing) {
    const twin = (extraByHash.get(m.hash) || []).find(x => !moved.has(x));
    if (twin) { moved.add(twin); findings.push(finding(["misplaced"], m.key, m.entry, { restoredAs: twin.key })); continue; }
    if (m.unclassified) findings.push(finding(["unclassified"], m.key, null, { side: "original" }));
    else findings.push(finding([m.entry.kind === "audit" ? "auditGap" : "missing"], m.key, m.entry));
  }
  for (const x of extra) if (!moved.has(x)) findings.push(x.unclassified ? finding(["unclassified"], x.key, null, { side: "restored" }) : finding(["extra"], x.key, x.entry));

  findings.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : ORDER.indexOf(a.type) - ORDER.indexOf(b.type)));
  const byType = Object.fromEntries(FINDING_TYPES.map(t => [t, findings.filter(f => f.type === t).length]).filter(([, n]) => n));
  const infoByType = Object.fromEntries(INFO_TYPES.map(t => [t, info.filter(f => f.type === t).length]).filter(([, n]) => n));
  return {
    format: REPORT_FORMAT,
    ok: findings.length === 0,
    verdict: findings.length === 0 ? "NO_LOSS" : "LOSS_OR_DIFFERENCE",
    inputs: {
      original: { label: String(mo.label || ""), environment: mo.environment, documents: so.files.size },
      restored: { label: String(mr.label || ""), environment: mr.environment, documents: sr.files.size },
    },
    ignored: ignored.map(entry => ({ container: entry.container, prefix: entry.pattern, class: entry.class, ...ignoredCounts.get(entry) })),
    counts: { ...counts, findings: findings.length, byType, informational: infoByType },
    perPrefix: [...perPrefix.values()].sort((a, b) => (a.prefix < b.prefix ? -1 : 1)),
    findings,
    informational: info,
  };
}

export const exitCodeFor = report => (report && report.ok ? EXIT.NO_LOSS : EXIT.LOSS);

// ── the Arabic summary ────────────────────────────────────────────────────────────────────────────────────────────────────────
const TYPE_AR = Object.freeze({
  missing: "مستند مفقود", auditGap: "فجوة في سجل التدقيق", misplaced: "مستند استُعيد باسم آخر", extra: "مستند زائد",
  unclassified: "مستند غير مصنّف في الجرد", corrupt: "مستند تالف أو مبتور", corruptOriginal: "مستند تالف في الأصل",
  olderVersion: "نسخة أقدم من الأصل", markChanged: "علامة تغيّرت", gradebookDiff: "فرق في دفتر العلامات", auditAltered: "سجل تدقيق تغيّر",
  contentDiff: "محتوى مختلف", binaryDiff: "ملف ثنائي مختلف", unsupportedEntry: "مدخل غير مدعوم (رابط أو جهاز)",
  etagOnly: "اختلاف الوسم فقط والمحتوى مطابق", formattingOnly: "اختلاف التنسيق فقط والمحتوى مطابق",
});
export const typeLabel = t => TYPE_AR[t] || t;

// A blob name is data: a control character (a line break could forge a line of the summary) or a bidirectional override in it is
// printed escaped (\uXXXX), never as is. The JSON report keeps the exact name.
const unsafeInName = n => n < 0x20 || (n >= 0x7f && n <= 0x9f) || n === 0x2028 || n === 0x2029 || (n >= 0x202a && n <= 0x202e) || (n >= 0x2066 && n <= 0x2069);
export const printableName = name => Array.from(String(name), c => (unsafeInName(c.charCodeAt(0)) ? "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0") : c)).join("");

/** A short Arabic summary of a report (document names on their own lines). */
export function arabicSummary(report, { maxLines = 40 } = {}) {
  const c = report.counts, lines = [];
  lines.push(report.ok ? "النتيجة: لا فقد. النسخة المستعادة تطابق الأصل في كل ما قورن." : "النتيجة: يوجد فقد أو اختلاف. لا تعتمد النسخة المستعادة قبل فحص البنود أدناه.");
  lines.push("مستندات الأصل: " + c.originalDocuments + "، ومستندات النسخة المستعادة: " + c.restoredDocuments + ".");
  lines.push("قورن " + c.compared + " مستندًا، منها " + c.identical + " مطابق.");
  if (report.ignored.length) {
    lines.push("مسارات تُركت عمدًا لأنها تُعاد بناؤها أو تشغيلية فقط (" + report.ignored.length + "):");
    for (const g of report.ignored) lines.push("  " + g.container + "/" + g.prefix + "  (الأصل " + g.original + "، المستعادة " + g.restored + ")");
  } else lines.push("لم يُترك أي مسار: قورن كل ما في الجرد.");
  for (const [t, n] of Object.entries(c.informational || {})) lines.push(typeLabel(t) + ": " + n + " (لا يُعد فقدًا).");
  if (!report.ok) {
    lines.push("البنود (" + c.findings + "):");
    for (const [t, n] of Object.entries(c.byType)) lines.push("  " + typeLabel(t) + ": " + n);
    lines.push("أول البنود:");
    for (const f of report.findings.slice(0, maxLines)) lines.push("  " + typeLabel(f.type) + ":\n    " + printableName(f.key) + (f.detail && f.detail.restoredAs ? "\n    ← " + printableName(f.detail.restoredAs) : ""));
    if (report.findings.length > maxLines) lines.push("  و" + (report.findings.length - maxLines) + " بندًا آخر في التقرير الآلي.");
  }
  return lines.join("\n");
}
