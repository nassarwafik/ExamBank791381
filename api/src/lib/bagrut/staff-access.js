const { TEACHER_CAPABILITIES, capability } = require("../access/capabilities");
const { readAccessMode } = require("../access/access-mode");
const { resolveTeacherAccess } = require("../access/resolver");
const { readTeacherAccount } = require("../identity/teacher-accounts");

// BGR61 — «بجروتي+»: a role in a layer and the account's own access are two layers (design record §68). Naming a coordinator does not give
// his account the module's capabilities; with enforcement on he then meets «هذه الأداة غير مفعّلة لحسابك» with no word of what is missing.
// This module only TELLS it — to the owner beside each member of the staff, and to the coordinator himself. It grants nothing and refuses
// nothing: every route still asks its own capability (lib/access/require-capability.js).

const EVERY = Object.freeze(TEACHER_CAPABILITIES.filter(c => c.startsWith("bagrut.")));
/** What each role's screens ask for (lib/access/route-capabilities.js). The coordinator's screens reach every tool of the module. */
const ROLE_NEEDS = Object.freeze({
  coordinator: EVERY,
  homeroom: Object.freeze(["bagrut.grades.view", "bagrut.grades.edit", "bagrut.history.view", "bagrut.reports.view"]),
  subject: Object.freeze(["bagrut.grades.view", "bagrut.grades.edit"]),
  principal: Object.freeze(["bagrut.grades.view", "bagrut.reports.view"])   // his one page is a reading of the reports
});

const missingFrom = (capabilities, role) => ROLE_NEEDS[role].filter(c => !capabilities.includes(c)).map(id => ({ id, label: capability(id).label }));

/**
 * For the owner's list. → { mode: "legacy" | "observe" | "enforce" | null, told(accountId, role) }: `{ missingAccess: [{ id, label }] }`,
 * or {} when nothing is missing. In the legacy mode capabilities decide nothing, so nothing is told. `missingAccess: null` = the account's
 * access cannot be trusted or read (the mode's document too): never «nothing is missing», and never a reason to close the list. An account
 * that is not there has no access to speak of ({}).
 */
async function staffAccess(container, deps = {}) {
  let mode = null;
  try { mode = (await readAccessMode(container, deps)).mode; } catch { /* told as «cannot be checked», below */ }
  const held = new Map();   // an account is read once, whatever its roles
  const read = async accountId => {
    try {
      const account = await readTeacherAccount(container, accountId);
      if (!account) return undefined;
      return (await resolveTeacherAccess({ am: "managed", sub: accountId, accessRevisionId: account.accessRevisionId || null }, { ...deps, container })).capabilities;
    } catch { return null; }
  };
  return {
    mode,
    async told(accountId, role) {
      if (mode === "legacy" || !accountId) return {};
      if (mode === null) return { missingAccess: null };
      if (!held.has(accountId)) held.set(accountId, await read(accountId));
      const capabilities = held.get(accountId);
      if (capabilities === undefined) return {};
      const missing = capabilities === null ? null : missingFrom(capabilities, role);
      return missing === null || missing.length ? { missingAccess: missing } : {};
    }
  };
}

/**
 * For the coordinator's own screen: what his account lacks NOW (enforcement on), or []. A courtesy: when it cannot be told, nothing is
 * said and the screen opens as before — each route decides for itself.
 */
async function ownMissing(user, role, container, deps = {}) {
  try {
    if ((await readAccessMode(container, deps)).mode !== "enforce") return [];
    return missingFrom((await resolveTeacherAccess(user, { ...deps, container })).capabilities, role);
  } catch { return []; }
}

module.exports = { ROLE_NEEDS, staffAccess, ownMissing };
