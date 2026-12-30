"use strict";
// Hotfix H1-3 test cost — the candidate an adapter hands the oracle: every stored entry under its two index prefixes, keyed by WHERE it
// is stored, each parsed ONCE PER ETAG. An entry whose blob did not change since the last load is the very same object, so the
// scenario runner's checker can see that the candidate is unchanged without comparing its contents (createChecker, scenario-runner.js).
// The parse cache belongs to one store (a WeakMap keyed by the memory container), so two stores never share an entry. The in-memory
// container gives every write a fresh ETag and a fresh content buffer; an entry is parsed again when EITHER changes, so a test that
// overwrites stored bytes directly under the same ETag (H1-2 D7) is still seen.

/** → loadCandidate(memory) for the two prefixes; the result's shape is the comparator's candidate. */
function createCandidateLoader(classPrefix, teacherPrefix) {
  const caches = new WeakMap();                                   // memory → Map(name → { etag, entry })
  return function loadCandidate(memory) {
    let cache = caches.get(memory);
    if (!cache) { cache = new Map(); caches.set(memory, cache); }
    const out = { classMembers: [], teacherClasses: [] };
    for (const [name, stored] of memory.store) {
      const prefix = name.startsWith(classPrefix) ? classPrefix : name.startsWith(teacherPrefix) ? teacherPrefix : null;
      if (!prefix || !name.endsWith(".json")) continue;
      let kept = cache.get(name);
      if (!kept || kept.etag !== stored.etag || kept.content !== stored.content) {
        const key = name.slice(prefix.length, -".json".length);
        let entry;
        try { entry = { key, name, state: "ok", doc: JSON.parse(stored.content.toString("utf8")) }; } catch { entry = { key, name, state: "unreadable", reason: "unparseable JSON" }; }
        kept = { etag: stored.etag, content: stored.content, entry };
        cache.set(name, kept);
      }
      (prefix === classPrefix ? out.classMembers : out.teacherClasses).push(kept.entry);
    }
    return out;
  };
}

module.exports = { createCandidateLoader };
