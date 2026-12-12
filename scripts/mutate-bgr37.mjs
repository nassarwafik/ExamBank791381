#!/usr/bin/env node
// BGR37 — «بجروتي+»: mutation proof for two-person activation (design record docs/enterprise-bagrut-bgr-plan.md §51). What is mutated:
// the request (activate on a two-person layer only asks; one open request), the approval (another coordinator, the open request, this
// set, before it expires, a fresh second factor), the cancel, the stored request read strictly, the cohort flag read strictly, the
// owner's switch (two coordinators, an archived layer) and the screens (no approval of one's own, no second request while one is open).
// The engine is scripts/lib/bagrut-mutation-runner.mjs.
//
//   node scripts/mutate-bgr37.mjs             # the whole campaign
//   node scripts/mutate-bgr37.mjs BGR37-M1    # chosen mutants (no baseline run)

import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";

const TESTS = ["api/tests/bagrut-two-person-bgr37.test.js", "src/bagrutScreens/bagrut.twoperson.bgr37.test.tsx"];
const LIB = "api/src/lib/bagrut/rulesets.js", ROUTE = "api/src/functions/bagrut-rules.js", OWNER = "api/src/functions/owner-bagrut.js", COHORTS = "api/src/lib/bagrut/cohorts.js";
const UI = "src/bagrutScreens/BagrutRules.tsx", CARD = "src/owner/OwnerBagrut.tsx";
const one = (id, what, file, find, replace) => ({ id: "BGR37-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "a two-person layer activates at once", ROUTE, "    if (twoPerson) {\n      const settings = await R.requestActivation(", "    if (false) {\n      const settings = await R.requestActivation("),
  one(2, "the one who asked approves his own request", LIB, "    if (p.requestedBy === actor) throw new RulesError(403, \"BAGRUT_SELF_APPROVAL\");\n", ""),
  one(3, "an expired request is approved", LIB, "    if (!pendingOpen(p, nowMs)) throw new RulesError(409, \"BAGRUT_PENDING_EXPIRED\", { rev: s.rev });\n", ""),
  one(4, "the request is still open at the 72nd hour", LIB, "pendingOpen = (p, nowMs) => Boolean(p) && nowMs < Date.parse(p.expiresAt);", "pendingOpen = (p, nowMs) => Boolean(p) && nowMs <= Date.parse(p.expiresAt);"),
  one(5, "the approval activates another set than the one asked", LIB, "    if (!p || p.ruleSetId !== ruleSetId) throw", "    if (!p) throw"),
  one(6, "the approval needs no fresh second factor", ROUTE, "const SENSITIVE = new Set([\"publish\", \"activate\", \"approve\"]);", "const SENSITIVE = new Set([\"publish\", \"activate\"]);"),
  one(7, "a second request replaces the open one", LIB, "    if (pendingOpen(s.pending, nowMs)) throw new RulesError(409, \"BAGRUT_ACTIVATION_PENDING\", { rev: s.rev });\n", ""),
  one(8, "an approval keeps the request", LIB, "    return { ...withoutPending(s), ruleSetId, rev: s.rev + 1, updatedAt: new Date(nowMs).toISOString() };\n  });\n}\n\n/** BGR37 — the request is withdrawn", "    return { ...s, ruleSetId, rev: s.rev + 1, updatedAt: new Date(nowMs).toISOString() };\n  });\n}\n\n/** BGR37 — the request is withdrawn"),
  one(9, "the request expires after 72 minutes instead of hours", LIB, "const PENDING_MS = 72 * 60 * 60 * 1000;", "const PENDING_MS = 72 * 60 * 1000;"),
  one(10, "a stored request that is not understood reads as none", LIB, "&& (doc.pending === undefined || validPending(doc.pending))", "&& (doc.pending === undefined || doc.pending === null || validPending(doc.pending))"),
  one(11, "a stored flag that is not a boolean reads as off", COHORTS, "  if (doc.twoPersonActivation !== undefined && typeof doc.twoPersonActivation !== \"boolean\") return false;", ""),
  one(12, "a homeroom teacher sees the request", ROUTE, "pending: layer ? pendingView(settings, scope.account, nowMs) : null", "pending: pendingView(settings, scope.account, nowMs)"),
  one(13, "the coordinators are told who asked", ROUTE, "mine: s.pending.requestedBy === account,", "mine: s.pending.requestedBy === account, requestedBy: s.pending.requestedBy,"),
  one(14, "the owner turns it on with one coordinator", OWNER, "if (on && cohort.coordinators.length < 2)", "if (on && cohort.coordinators.length < 1)"),
  one(15, "the owner turns it on for an archived layer", OWNER, "if (on && cohort.status !== \"active\")", "if (false && cohort.status !== \"active\")"),
  one(16, "the owner's switch takes anything for «on»", OWNER, "if (typeof body.on !== \"boolean\")", "if (body.on === undefined)"),
  one(17, "turned off, a waiting request is kept", LIB, "s => ({ ...withoutPending(s), ruleSetId, rev: s.rev + 1, updatedAt: new Date(nowMs).toISOString() }));", "s => ({ ...s, ruleSetId, rev: s.rev + 1, updatedAt: new Date(nowMs).toISOString() }));"),
  one(18, "the screen offers the asker his own approval", UI, "{pendingOpen && !pending.mine && <button", "{pendingOpen && <button"),
  one(19, "the screen offers a second request while one is open", UI, "!isActive && !pendingOpen && <button", "!isActive && <button"),
  one(20, "the owner's card offers «on» with one coordinator", CARD, "disabled={busy || cohort.coordinators.length < 2} onClick={() => onTwoPerson(true)}", "disabled={busy} onClick={() => onTwoPerson(true)}")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr37", title: "BGR37 two-person activation", tests: TESTS, mutants: MUTANTS });
