const crypto = require("crypto");
const storage = require("../platform-storage");
const { centerDataPrefix } = require("./centers");
const { readSettings, mutateSettings, emptyVersioned } = require("./settings");

// TV4 — «تطوعي+»: ONE draft-and-publish mechanism for the hour policy and the evaluation forms (docs/enterprise-volunteer-tv-plan.md §5.4).
//
// The draft lives in the center's settings under `slot` (settings.policy, settings.forms[kind]) with a revision number `rev`; every save
// names the revision it saw (a stale screen gets 409, never a silent overwrite). Publishing:
//   1. the draft the caller saw (by `rev`) is written as a NEW create-only document <folder>/<id>.json — it never changes again;
//   2. the settings' pointer moves to it in one conditional write, only if the draft is still that revision.
// If step 2 loses a race, the document of step 1 is never pointed at: an orphan that nothing reads (the readers follow the pointer).
// A published version is therefore immutable by construction, and «which version is in force» has exactly one answer.

class VersionedRefused extends Error { constructor(code, status = 409) { super(code); this.code = code; this.status = status; } }
const slotOf = (settings, path) => (path.length === 1 ? settings[path[0]] : (settings[path[0]] || {})[path[1]]) || emptyVersioned();
const withSlot = (settings, path, slot) => (path.length === 1 ? { ...settings, [path[0]]: slot } : { ...settings, [path[0]]: { ...(settings[path[0]] || {}), [path[1]]: slot } });
const docName = (centerId, folder, id) => centerDataPrefix(centerId) + folder + "/" + id + ".json";

/** Starts a draft (from `content`) when there is none. → the slot. Throws VersionedRefused("VOLUNTEER_DRAFT_EXISTS"). */
async function createDraft(container, centerId, path, content, { at, by }) {
  let slot = null;
  await mutateSettings(container, centerId, s => {
    const current = slotOf(s, path);
    if (current.draft) throw new VersionedRefused("VOLUNTEER_DRAFT_EXISTS");
    slot = { ...current, draft: { ...content, rev: 1, basedOn: current.publishedId, updatedAt: at, updatedBy: by } };
    return { ...withSlot(s, path, slot), updatedAt: at };
  });
  return slot;
}

/** Replaces the draft's content when the caller saw revision `rev`. → the slot. */
async function saveDraft(container, centerId, path, rev, content, { at, by }) {
  let slot = null;
  await mutateSettings(container, centerId, s => {
    const current = slotOf(s, path);
    if (!current.draft) throw new VersionedRefused("VOLUNTEER_NO_DRAFT", 404);
    if (current.draft.rev !== rev) throw new VersionedRefused("VOLUNTEER_STALE");
    slot = { ...current, draft: { ...content, rev: rev + 1, basedOn: current.draft.basedOn, updatedAt: at, updatedBy: by } };
    return { ...withSlot(s, path, slot), updatedAt: at };
  });
  return slot;
}

async function discardDraft(container, centerId, path, rev, { at }) {
  await mutateSettings(container, centerId, s => {
    const current = slotOf(s, path);
    if (!current.draft) throw new VersionedRefused("VOLUNTEER_NO_DRAFT", 404);
    if (current.draft.rev !== rev) throw new VersionedRefused("VOLUNTEER_STALE");
    return { ...withSlot(s, path, { ...current, draft: null }), updatedAt: at };
  });
}

/**
 * Publishes revision `rev` of the draft. `check(draft)` validates the content (throws VersionedRefused); `build(draft, version, id)` is
 * the immutable document. → { id, version, document }.
 */
async function publishDraft(container, centerId, path, rev, { folder, idPrefix, check, build, at, by }) {
  const settings = await readSettings(container, centerId);
  const current = slotOf(settings, path);
  if (!current.draft) throw new VersionedRefused("VOLUNTEER_NO_DRAFT", 404);
  if (current.draft.rev !== rev) throw new VersionedRefused("VOLUNTEER_STALE");
  check(current.draft);
  const id = idPrefix + crypto.randomBytes(6).toString("hex");
  const version = current.version + 1;
  const document = { ...build(current.draft, version, id), publishedAt: at, publishedBy: by };
  await storage.uploadJsonConditional(container, docName(centerId, folder, id), document, null);   // create-only: never changes
  await mutateSettings(container, centerId, s => {
    const now = slotOf(s, path);
    if (!now.draft || now.draft.rev !== rev || now.version !== current.version) throw new VersionedRefused("VOLUNTEER_STALE");
    const history = [...(now.history || []), { id, version, publishedAt: at, publishedBy: by }].slice(-50);
    return { ...withSlot(s, path, { publishedId: id, version, draft: null, history }), updatedAt: at };
  });
  return { id, version, document };
}

/** The published document the pointer names, or null when nothing is published. An unreadable pointed document is a 503 (thrown). */
async function readPublished(container, centerId, settings, path, folder, valid, deps = {}) {
  const slot = slotOf(settings, path);
  if (!slot.publishedId) return null;
  const doc = await (deps.downloadJsonOrNull || storage.downloadJsonOrNull)(container, docName(centerId, folder, slot.publishedId));
  if (!doc || !valid(doc, slot.publishedId)) { const e = new Error("VOLUNTEER_PUBLISHED_UNREADABLE"); e.code = "VOLUNTEER_PUBLISHED_UNREADABLE"; throw e; }
  return doc;
}

module.exports = { VersionedRefused, slotOf, createDraft, saveDraft, discardDraft, publishDraft, readPublished };
