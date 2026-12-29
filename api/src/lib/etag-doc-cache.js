// Phase 21H.4 — READ COST of the live dashboard: an in-memory, per-container cache of JSON documents keyed by blob name AND the
// ETag the blob listing reports. The Today hub re-reads every class, user and submission document of the teacher's active
// assignments on every refresh (60 s, per open tab); almost none of them change between two refreshes.
//
// CORRECTNESS BY CONSTRUCTION (the same rule as the 21G.2 summary cache). A cached document is used only when its ETag equals
// the ETag the listing reports for that blob RIGHT NOW — so any change by any writer is downloaded again, and a blob listed
// without an ETag is always downloaded. The cache keeps the document TEXT and parses a fresh object on every hit, so no request
// can see another request's mutation. It is never an authority: an empty or evicted cache only means more downloads.
//
// Bounded: least-recently-used eviction above maxEntries documents or maxBytes per container. Phase S.2 — keyed by the
// container's storage URL: production builds a NEW container client for every request (BlobServiceClient.fromConnectionString
// …getContainerClient), so a cache keyed by the client object never hit across two requests. Two clients of the same storage
// share entries (still ETag-verified); another URL never does. A container without a URL (the in-memory test fixtures) keeps
// one slot per object (a WeakMap), so two fixtures never share entries.
//
// Phase MC1 (PF-19) — the bound is in BYTES. Each kept text is counted once, when it is stored, at the larger of its UTF-8 size
// and its size in memory (a JavaScript string holds one byte per character when every character is Latin-1, two otherwise —
// so an Arabic document with Latin keys takes two bytes for EVERY character, its keys included). The bound therefore holds
// for the memory the texts take and for their encoded size; it used to count characters, so Arabic text took up to twice the
// bound. The text itself is kept as a string, so a hit costs one JSON.parse, as before (Review Fix 1: keeping UTF-8 bytes and
// decoding them on every hit made warm hits 30–126 % slower). And one slot
// per container LOCATION (the URL without its query): a connection string with a shared access signature puts the signature
// in the URL's query, so each rotation used to open a new slot and leave the old one behind for the life of the process. Now
// the slot remembers only a SHA-256 of the query (the signature itself is never kept); a request with another query releases
// the old slot whole and starts an empty one, so documents are still never shared across two credentials — as before — and no
// old slot is left after a rotation. A miss drops the document's old copy BEFORE the download, so a failing download (the
// request fails, as it always did) never leaves an older copy behind either.
const crypto = require("node:crypto");
const storage = require("./platform-storage");

const DEFAULT_MAX_ENTRIES = 20000;
const DEFAULT_MAX_BYTES = 32 * 1024 * 1024;
const NOT_LATIN1 = /[\u0100-\uffff]/;               // any UTF-16 code unit above Latin-1 (surrogates included)

/** The bytes a kept text costs: the larger of its UTF-8 size and its size in memory (1 byte per character, 2 if any is not Latin-1). */
function sizeOf(text) {
  const utf8 = Buffer.byteLength(text, "utf8");
  const memory = NOT_LATIN1.test(text) ? 2 * text.length : text.length;
  return utf8 > memory ? utf8 : memory;
}

function createDocCache({ maxEntries = DEFAULT_MAX_ENTRIES, maxBytes = DEFAULT_MAX_BYTES } = {}) {
  return { maxEntries, maxBytes, byContainer: new WeakMap(), byUrl: new Map() };
}
/** The storage URL as { location, credential }: the URL up to its query or fragment, and a SHA-256 of the rest ("" when none). */
function urlParts(url) {
  const cut = url.search(/[?#]/);
  if (cut < 0) return { location: url, credential: "" };
  return { location: url.slice(0, cut), credential: crypto.createHash("sha256").update(url.slice(cut)).digest("hex") };
}
function slot(cache, container) {
  const url = container && typeof container.url === "string" && container.url ? container.url : "";
  if (!url) {
    let s = cache.byContainer.get(container);
    if (!s) { s = { map: new Map(), bytes: 0, evictions: 0, credential: "" }; cache.byContainer.set(container, s); }
    return s;
  }
  const { location, credential } = urlParts(url);
  let s = cache.byUrl.get(location);
  if (s && s.credential !== credential) { cache.byUrl.delete(location); s = null; }   // a rotation: the old slot is released
  if (!s) { s = { map: new Map(), bytes: 0, evictions: 0, credential }; cache.byUrl.set(location, s); }
  return s;
}
// Phase S.2 — one ETag value may be reported quoted ("0x8D…", the HTTP form a download returns) or bare (0x8D…) depending on the
// API that reports it; the comparison is on the value, so a listing and a download of the same version always match.
const tagOf = etag => (typeof etag === "string" && etag ? etag.replace(/^"(.*)"$/, "$1") : null);
function forget(s, name) {
  const old = s.map.get(name);
  if (old) { s.bytes -= old.bytes; s.map.delete(name); }
}
function remember(cache, s, name, etag, text) {
  forget(s, name);
  if (text.length > cache.maxBytes) return;                 // a text never costs fewer bytes than its length: skip the count
  const bytes = sizeOf(text);
  if (bytes > cache.maxBytes) return;
  s.map.set(name, { etag, text, bytes });
  s.bytes += bytes;
  while (s.map.size > cache.maxEntries || s.bytes > cache.maxBytes) {
    const [oldest, entry] = s.map.entries().next().value;
    s.map.delete(oldest); s.bytes -= entry.bytes; s.evictions++;
  }
}

/**
 * What the cache holds in its URL slots (the in-memory fixtures' per-object slots cannot be counted): { slots, entries, bytes,
 * storedBytes, evictions } — `bytes` is the running count the bound uses, `storedBytes` the kept texts' sizes counted again
 * from the texts themselves, `evictions` the entries the bound has pushed out of the current slots.
 */
function docCacheUsage(cache) {
  let entries = 0, bytes = 0, storedBytes = 0, evictions = 0;
  for (const s of cache.byUrl.values()) {
    entries += s.map.size; bytes += s.bytes; evictions += s.evictions;
    for (const e of s.map.values()) storedBytes += sizeOf(e.text);
  }
  return { slots: cache.byUrl.size, entries, bytes, storedBytes, evictions };
}

/** Every .json blob under `prefix` with the ETag the listing reports (null when the service gives none). */
async function listEntries(container, prefix) {
  const out = [];
  for await (const blob of container.listBlobsFlat({ prefix })) {
    if (blob && typeof blob.name === "string" && blob.name.endsWith(".json")) out.push({ name: blob.name, etag: blob.properties && typeof blob.properties.etag === "string" && blob.properties.etag ? blob.properties.etag : null });
  }
  return out;
}

/**
 * The parsed documents of the given listing ENTRIES ({ name, etag }), aligned with them: null for a blob deleted between the
 * listing and its download. Phase S.2 — lets a caller that selects blobs from a listing by NAME (a student's submissions, a
 * roster's) download only those, through the same ETag check. deps as loadJsonDocs (without listEntries).
 * Returns { docs, stats: { listed, cached, downloaded } }.
 */
async function loadJsonEntries(container, entries, cache, deps = {}) {
  const dl = deps.downloadJsonWithEtagOrNull || storage.downloadJsonWithEtagOrNull;
  const mc = deps.mapConcurrent || storage.mapConcurrent;
  const limit = deps.readConcurrency || storage.getReadConcurrency();
  const s = cache ? slot(cache, container) : null;
  let cached = 0, downloaded = 0;
  const docs = await mc(entries, limit, async ({ name, etag }) => {
    const hit = s && tagOf(etag) ? s.map.get(name) : null;
    if (hit && hit.etag === tagOf(etag)) {
      s.map.delete(name); s.map.set(name, hit);                               // most recently used
      cached++;
      return JSON.parse(hit.text);
    }
    if (s) forget(s, name);                   // MC1: the kept copy is not the version listed now — dropped before the download
    const got = await dl(container, name);
    downloaded++;
    if (got.value === null || got.value === undefined) return null;
    if (s && tagOf(got.etag)) remember(cache, s, name, tagOf(got.etag), JSON.stringify(got.value));
    return got.value;
  });
  return { docs, stats: { listed: entries.length, cached, downloaded } };
}

/**
 * The parsed documents under `prefix`, in listing order (a blob deleted between the listing and its download is skipped, as
 * listJson skips it). `cache` null → plain listing + download of everything (the pre-21H.4 behaviour).
 * deps: { listEntries, downloadJsonWithEtagOrNull, mapConcurrent, readConcurrency }.
 * Returns { docs, stats: { listed, cached, downloaded } }.
 */
async function loadJsonDocs(container, prefix, cache, deps = {}) {
  const list = deps.listEntries || listEntries;
  const r = await loadJsonEntries(container, await list(container, prefix), cache, deps);
  return { docs: r.docs.filter(d => d !== null && d !== undefined), stats: r.stats };
}

module.exports = { createDocCache, loadJsonDocs, loadJsonEntries, listEntries, docCacheUsage, DEFAULT_MAX_ENTRIES, DEFAULT_MAX_BYTES };
