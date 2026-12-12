#!/usr/bin/env node
// BGR41 — «بجروتي+»: mutation proof for two-person import (design record docs/enterprise-bagrut-bgr-plan.md §55). What is mutated: the
// request instead of an application (nothing written, recorded before, one open request), the approval's guards (another coordinator,
// open, the same report, a fresh second factor, checked again in the compare-and-set), the request's acceptances, a stored request
// read strictly, the owner's switch (two coordinators, a value understood) and the screen. The engine is
// scripts/lib/bagrut-mutation-runner.mjs.
//
//   node scripts/mutate-bgr41.mjs             # the whole campaign
//   node scripts/mutate-bgr41.mjs BGR41-M1    # chosen mutants (no baseline run)

import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";

const TESTS = ["api/tests/bagrut-import-two-person-bgr41.test.js", "src/bagrutScreens/bagrut.importtwoperson.bgr41.test.tsx"];
const LIB = "api/src/lib/bagrut/import.js", ROUTE = "api/src/functions/bagrut-import.js", OWNER = "api/src/functions/owner-bagrut.js", COHORTS = "api/src/lib/bagrut/cohorts.js";
const one = (id, what, file, find, replace) => ({ id: "BGR41-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "the layer's switch is ignored: «apply» applies at once", ROUTE, "deps, twoPerson: twoPersonImport(scope.cohort) };", "deps, twoPerson: false };"),
  one(2, "an open request is asked again (and recorded again)", LIB, "    if (approvalOpen(batch.approval, ctx.nowMs)) throw new ImportError(409, \"BAGRUT_IMPORT_AWAITING_APPROVAL\");\n", ""),
  one(3, "the request is stored without being recorded", LIB, "    catch { throw new ImportError(503, \"AUDIT_UNAVAILABLE\"); }\n    const iso = new Date(ctx.nowMs).toISOString();\n    let raced", "    catch { /* not recorded */ }\n    const iso = new Date(ctx.nowMs).toISOString();\n    let raced"),
  // M4, M5: the check is made twice (before the record, and again inside the compare-and-set): both are removed, or the mutant is
  // equivalent — removing one alone leaves the other refusing the same request.
  { id: "BGR41-M4", what: "the author approves his own request", edits: [
    { file: LIB, find: "  if (a.requestedBy === ctx.actor) throw new ImportError(403, \"BAGRUT_SELF_APPROVAL\");\n", replace: "" },
    { file: LIB, find: "    if (c.requestedBy === ctx.actor) { refused = [\"BAGRUT_SELF_APPROVAL\", 403]; return current; }\n", replace: "" }] },
  { id: "BGR41-M5", what: "an expired request is approved", edits: [
    { file: LIB, find: "  if (!approvalOpen(a, ctx.nowMs)) throw new ImportError(409, \"BAGRUT_PENDING_EXPIRED\");\n", replace: "" },
    { file: LIB, find: "    if (!approvalOpen(c, ctx.nowMs)) { refused = [\"BAGRUT_PENDING_EXPIRED\", 409]; return current; }\n", replace: "" }] },
  one(6, "another report is approved", LIB, "  if (a.reportDigest !== input.reportDigest || batch.reportDigest !== input.reportDigest) throw new ImportError(409, \"BAGRUT_IMPORT_REPORT_CHANGED\");\n", ""),
  one(7, "approved without a fresh second factor", ROUTE, "...(action === \"apply\" || action === \"approve\" ? { window: SENSITIVE_WINDOW_MS } : {})", "...(action === \"apply\" ? { window: SENSITIVE_WINDOW_MS } : {})"),
  one(8, "the approval is applied without being recorded", LIB, "  catch { throw new ImportError(503, \"AUDIT_UNAVAILABLE\"); }\n  let refused = null;", "  catch { /* not recorded */ }\n  let refused = null;"),
  one(9, "the batch applies without the request's acceptances", LIB, "accepted: { otherClass: [...approval.accepted.otherClass], conflicts: [...approval.accepted.conflicts] }", "accepted: { otherClass: [], conflicts: [] }"),
  one(10, "a stored request not understood reads as none", LIB, "  && (doc.approval === undefined || validApproval(doc.approval)));", ");"),
  one(11, "a declined request stays", LIB, "    return withoutApproval(current);\n  });\n  if (none)", "    return current;\n  });\n  if (none)"),
  one(12, "turned off meanwhile, the batch keeps its request", LIB, "? { ...withoutApproval(current), status: \"applying\"", "? { ...current, status: \"applying\""),
  one(13, "the owner turns it on with one coordinator (the switches share the condition)", OWNER, "if (on && cohort.coordinators.length < 2)", "if (on && cohort.coordinators.length < 1)"),
  one(14, "a stored switch not understood reads as off", COHORTS, "  if (doc.twoPersonImport !== undefined && typeof doc.twoPersonImport !== \"boolean\") return false;", ""),
  one(15, "the screen offers the author «وافق وطبّق»", "src/bagrutScreens/BagrutImport.tsx", "{b.approval && !b.approval.expired && !b.approval.mine && <button", "{b.approval && !b.approval.expired && <button"),
  one(16, "the screen hides the approver's button", "src/bagrutScreens/BagrutImport.tsx", "{b.approval && !b.approval.expired && !b.approval.mine && <button", "{b.approval && false && <button")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr41", title: "BGR41 two-person import", tests: TESTS, mutants: MUTANTS });
