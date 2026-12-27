// DR1 — the SCANNER behind the inventory guard (scripts/storage-inventory.dr1.test.mjs): it reads the API's source (api/src, tests and
// bundled data excluded) and lists every text that names a blob location, so that a new storage prefix cannot appear without an entry
// in scripts/lib/restore-verify/inventory.mjs. It reads only; it is a static scan, not a proof (a name assembled at run time from
// parts that never appear as text escapes it — a limitation stated in the design record).
//
// What counts as a storage fragment:
//   1. any string or template text that starts with "platform/" (up to its end or its first "${");
//   2. a constant named …PREFIX / …BLOB / …NAME / …FOLDER / …ROOT / …DIR / …DOC whose text starts with "<segment>/";
//   3. a "<segment>/…/" text followed directly by "${" or ending in a stored file's extension (.json .html .lock .bin .glb .png .webp);
//   4. CONST + "text" where CONST resolves, in the same file, to a fragment of 1–3 (repeated until nothing new resolves).
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { INVENTORY, NOT_STORAGE_FRAGMENTS, patternRegex } from "./inventory.mjs";

/** The API source files the scan reads: api/src/**\/*.js, without tests, node_modules and the bundled data (api/src/data). */
export function apiSourceFiles(repo) {
  const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(d => {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) return d.name === "node_modules" || d.name.startsWith(".") || p === path.join(repo, "api", "src", "data") ? [] : walk(p);
    return /\.(c|m)?js$/.test(d.name) && !/\.test\.(c|m)?js$/.test(d.name) ? [p] : [];
  });
  return walk(path.join(repo, "api", "src")).sort();
}

const PLATFORM_TEXT = /["'`](platform\/[^"'`$\n]*)/g;
const NAMED_CONST = /const\s+([A-Z][A-Z0-9_]*)\s*=\s*["'`]([a-z][a-z0-9_-]*\/[^"'`$\n]*)["'`]/g;
const STORED_TEXT = /["'`]([a-z][a-z0-9_-]*\/(?:[A-Za-z0-9_.-]+\/)*)(?:\$\{|[A-Za-z0-9_-]*\.(?:json|html|lock|bin|glb|png|webp)["'`])/g;
const CONCAT = /\b([A-Z][A-Z0-9_]*)\s*\+\s*["'`]([A-Za-z0-9_.-]+\/?)["'`]/g;
const STORAGE_CONST_NAME = /(^|_)(PREFIX|BLOB|NAME|FOLDER|ROOT|DIR|DOC)$/;

/** The storage fragments of one source text. → [fragment] (sorted, unique) */
export function fragmentsOf(text) {
  const out = new Set(), consts = new Map();
  for (const m of text.matchAll(PLATFORM_TEXT)) out.add(m[1]);
  for (const m of text.matchAll(NAMED_CONST)) {
    if (m[2].startsWith("platform/") || STORAGE_CONST_NAME.test(m[1])) { consts.set(m[1], m[2]); if (STORAGE_CONST_NAME.test(m[1])) out.add(m[2]); }
  }
  for (const m of text.matchAll(STORED_TEXT)) out.add(m[1]);
  // CONST + "more": resolve in the same file until nothing new appears (VOLUNTEER_PREFIX + "centers/" → platform/volunteer/centers/)
  const assigned = new Map();
  for (const m of text.matchAll(/const\s+([A-Z][A-Z0-9_]*)\s*=\s*([A-Z][A-Z0-9_]*)\s*\+\s*["'`]([A-Za-z0-9_.-]+\/?)["'`]/g)) assigned.set(m[1], [m[2], m[3]]);
  for (let changed = true; changed;) {
    changed = false;
    for (const [name, [base, tail]] of assigned) if (!consts.has(name) && consts.has(base)) { consts.set(name, consts.get(base) + tail); changed = true; }
  }
  for (const m of text.matchAll(CONCAT)) if (consts.has(m[1])) out.add(consts.get(m[1]) + m[2]);
  return [...out].filter(f => f.length > 0).sort();
}

/** Every fragment in the API source. → Map<fragment, [relative file]> */
export function scanApiStorageFragments(repo) {
  const found = new Map();
  for (const file of apiSourceFiles(repo)) {
    for (const f of fragmentsOf(readFileSync(file, "utf8"))) {
      if (!found.has(f)) found.set(f, []);
      found.get(f).push(path.relative(repo, file).split(path.sep).join("/"));
    }
  }
  return found;
}

/**
 * Is a fragment classified? Yes when an entry's pattern covers it (the fragment lies under the entry), when it is a folder ("…/")
 * holding classified entries, or when it is listed as not storage.
 */
export function isCovered(fragment, inventory = INVENTORY, notStorage = NOT_STORAGE_FRAGMENTS) {
  if (notStorage.some(n => n.fragment === fragment)) return true;
  for (const entry of inventory) {
    if (entry.pattern === "") continue;   // a whole-container entry never covers a fragment of another container's text
    if (patternRegex(entry.pattern).test(fragment)) return true;
    if (fragment.endsWith("/") && entry.pattern.startsWith(fragment)) return true;
  }
  return false;
}

/** The fragments no entry classifies. → [{ fragment, files }] */
export function unclassifiedFragments(found, inventory = INVENTORY, notStorage = NOT_STORAGE_FRAGMENTS) {
  return [...found].filter(([f]) => !isCovered(f, inventory, notStorage)).map(([fragment, files]) => ({ fragment, files }));
}
