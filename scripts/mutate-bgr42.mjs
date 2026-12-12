#!/usr/bin/env node
// BGR42 — «بجروتي+»: mutation proof for reverting a whole import batch (design record docs/enterprise-bagrut-bgr-plan.md §56). What is
// mutated: what may be reverted (an applied batch only), what a revert puts back (only the batch's own changes, only a value still as
// the import left it — a value changed since is KEPT), recorded before, a student who left untouched, the ledger's change keys and
// the legacy window, the slice and its end, a reverted batch never applied again, the second coordinator (the switch, the fresh
// second factor, the approval's checks, a declined request) and the screen (a confirmation first; the author offered no approval).
// The engine is scripts/lib/bagrut-mutation-runner.mjs.
//
//   node scripts/mutate-bgr42.mjs             # the whole campaign
//   node scripts/mutate-bgr42.mjs BGR42-M1    # chosen mutants (no baseline run)

import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";

const TESTS = ["api/tests/bagrut-import-revert-bgr42.test.js", "src/bagrutScreens/bagrut.importrevert.bgr42.test.tsx"];
const LIB = "api/src/lib/bagrut/import.js", ROUTE = "api/src/functions/bagrut-import.js", UI = "src/bagrutScreens/BagrutImport.tsx";
const one = (id, what, file, find, replace) => ({ id: "BGR42-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "a batch not applied is reverted", LIB, "  if (!batch.revert && batch.status !== \"applied\") throw new ImportError(409, \"BAGRUT_IMPORT_NOT_APPLIED\");\n", ""),
  one(2, "a value changed since the import is overwritten", LIB, "    else kept++;\n  }\n  return { ops, already, kept };", "    else ops.push(op);\n  }\n  return { ops, already, kept };"),
  one(3, "another batch's (or a manual) change is reverted too", LIB, "docs.filter(d => d && d.source === \"import:\" + batch.batchId && d.studentId === record.studentId)", "docs.filter(d => d && d.studentId === record.studentId)"),
  one(4, "the revert runs without being recorded", LIB, "    catch { throw new ImportError(503, \"AUDIT_UNAVAILABLE\"); }\n  };\n  const students", "    catch { /* not recorded */ }\n  };\n  const students"),
  one(5, "a student who left the layer is reverted anyway", LIB, "if (!(await readScopeStudent(container, scope, userId, deps))) { done[userId]", "if (false) { done[userId]"),
  one(6, "the ledger does not name the changes it wrote", LIB, ", ...(result.changed ? { keys: result.changeKeys || [] } : {}) };", " };"),
  one(7, "a batch applied before BGR42 finds none of its changes", LIB, "keys = record.changeKeys.filter(k => changeKeyMs(k) >= since);", "keys = [];"),
  one(8, "a revert slice ignores its student count", LIB, "if (visited >= maxStudents || clock() - sliceStart >= budgetMs)", "if (clock() - sliceStart >= budgetMs)"),
  one(9, "the revert is marked done while students remain", LIB, "if (batch.revert.status !== \"reverted\" && pending === 0 && remaining === 0) {", "if (batch.revert.status !== \"reverted\" && pending === 0) {"),
  one(10, "a reverted batch applies again", LIB, "  if (batch.revert) throw new ImportError(409, \"BAGRUT_IMPORT_REVERTED\");", ""),
  one(11, "a reverted batch still reads as «applied before»", LIB, "b.status === \"applied\" && !b.revert && b.contentHash", "b.status === \"applied\" && b.contentHash"),
  one(12, "the layer's switch is ignored: «revert» reverts at once", LIB, "  if (!batch.revert && ctx.twoPerson) {", "  if (false) {"),
  one(13, "a revert without a fresh second factor", ROUTE, "\"approve\", \"revert\", \"revert-approve\"]", "\"approve\", \"revert-approve\"]"),
  one(14, "an approval of a revert without a fresh second factor", ROUTE, "\"approve\", \"revert\", \"revert-approve\"]", "\"approve\", \"revert\"]"),
  // M15: the approval's checks are asked before the record and again in the compare-and-set: both are removed (one alone is equivalent).
  { id: "BGR42-M15", what: "the author (or anyone, once expired) approves a revert", edits: [
    { file: LIB, find: "  const a = !batch.revert ? batch.revertApproval : null;\n  if (!a) throw new ImportError(409, \"BAGRUT_NO_PENDING\");\n  const why = approvalRefusal(a, ctx);\n  if (why) throw new ImportError(why[1], why[0]);\n",
      replace: "  const a = !batch.revert ? batch.revertApproval : null;\n  if (!a) throw new ImportError(409, \"BAGRUT_NO_PENDING\");\n" },
    { file: LIB, find: "    refused = approvalRefusal(c, ctx);\n    if (refused) return current;\n    return { ...withoutRevertApproval(current)", replace: "    return { ...withoutRevertApproval(current)" }] },
  one(16, "the approver is recorded as the one who asked", LIB, "revert: { status: \"reverting\", by: c.requestedBy, approvedBy: ctx.actor", "revert: { status: \"reverting\", by: ctx.actor, approvedBy: ctx.actor"),
  one(17, "a declined request to revert stays", LIB, "    return withoutRevertApproval(current);\n  });\n  if (none)", "    return current;\n  });\n  if (none)"),
  one(18, "a stored revert not understood reads as none", LIB, "  && (doc.revert === undefined || validRevert(doc.revert)) && ", "  && "),
  one(19, "the screen reverts without asking first", UI, "onClick={() => setConfirmRevert(b.batchId)}>تراجع عن هذا الاستيراد</button>", "onClick={() => void revertSlices(() => bagrutApi.importRevert(token, cohortId, b.batchId), b.batchId, \"\")}>تراجع عن هذا الاستيراد</button>"),
  one(20, "the screen offers the author «وافق وتراجع»", UI, "{b.revertApproval && !b.revertApproval.expired && !b.revertApproval.mine && <button", "{b.revertApproval && !b.revertApproval.expired && <button")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr42", title: "BGR42 import revert", tests: TESTS, mutants: MUTANTS });
