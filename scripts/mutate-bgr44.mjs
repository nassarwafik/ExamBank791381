#!/usr/bin/env node
// BGR44 — «بجروتي+»: mutation proof for the coordinator's building of the layer (design record docs/enterprise-bagrut-bgr-plan.md §58).
// What is mutated: the owner's switch, the fresh second factor, the active layer, the layer's own classes, the record before the change,
// the fixed access of a new teacher, what a look-up tells, and the screen's guard of what is shown once. The engine is
// scripts/lib/bagrut-mutation-runner.mjs.
//
//   node scripts/mutate-bgr44.mjs             # the whole campaign
//   node scripts/mutate-bgr44.mjs BGR44-M1    # chosen mutants (no baseline run)

import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";

const TESTS = ["api/tests/bagrut-build-bgr44.test.js", "src/bagrutScreens/bagrut.build.bgr44.test.tsx"];
const ROUTE = "api/src/functions/bagrut-build.js", COHORTS = "api/src/lib/bagrut/cohorts.js", OWNER = "api/src/functions/owner-bagrut.js", PAGE = "src/bagrutScreens/BagrutPage.tsx";
const one = (id, what, file, find, replace) => ({ id: "BGR44-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "the owner's switch is ignored", ROUTE, "    if (!coordinatorBuild(scope.cohort)) return buildOff();\n", ""),
  one(2, "a layer is open unless it was closed", COHORTS, "cohort.coordinatorBuild === true;", "cohort.coordinatorBuild !== false;"),
  one(3, "a stored switch not understood is accepted", COHORTS, "  if (doc.coordinatorBuild !== undefined && typeof doc.coordinatorBuild !== \"boolean\") return false;", ""),
  one(4, "a change without a fresh second factor", ROUTE, "...(reading ? {} : { window: SENSITIVE_WINDOW_MS }), ", ""),
  one(5, "an archived layer is built", ROUTE, "SENSITIVE_WINDOW_MS }), write: true });", "SENSITIVE_WINDOW_MS }), write: false });"),
  one(6, "a class outside the layer is reached", ROUTE, "      if (!scope.classIds.includes(classId)) return null;\n", ""),
  one(7, "the switch is not read again at the write", ROUTE, "const mayBuild = (c, account) => c.status === \"active\" && coordinatorBuild(c) && isCoordinatorOf(c, account);", "const mayBuild = () => true;"),
  one(8, "a change is recorded at best effort", ROUTE, "const write = deps.recordOwnerAuditEvent || recordOwnerAuditEventStrict;", "const write = async (c, ev) => { try { await (deps.recordOwnerAuditEvent || recordOwnerAuditEventStrict)(c, ev); } catch { /* lost */ } };"),
  one(9, "the request chooses the new teacher's access", ROUTE, "presetId: TEACHER_PRESET.id, presetVersion: TEACHER_PRESET.version,", "presetId: body.presetId || TEACHER_PRESET.id, presetVersion: body.presetVersion || TEACHER_PRESET.version,"),
  one(10, "a class is created for a suspended teacher", ROUTE, " && a.status !== \"suspended\"", ""),
  one(11, "the preview tells the student's teacher, class and id", ROUTE, "preview = rows.map(coordinatorRow);", "preview = rows;"),
  one(12, "naming an existing account is not recorded", ROUTE, "(Object.values(counts).some(Boolean) ? recordOwnerChange(", "(Object.values(counts).some(n => n < 0) ? recordOwnerChange("),
  one(13, "adding a student names who holds the number", ROUTE, "identityNumber: body.identityNumber }, { visible: async () => false,", "identityNumber: body.identityNumber }, { visible: null,"),
  one(14, "an import names who holds the number", ROUTE, "{ importId: body.importId, visible: async () => false,", "{ importId: body.importId, visible: null,"),
  one(15, "a class in another layer is taken", ROUTE, "(await dl(homeroomPointerName(classId)))?.cohortId !== cohortId)", "false)"),
  one(16, "the owner opens an archived layer", OWNER, "      if (cohort.status !== \"active\" && on) return reply(409, { ok: false, code: \"BAGRUT_COHORT_ARCHIVED\", error: \"هذه الطبقة مؤرشفة: أعِدها إلى النشاط أولًا.\" });\n      return await recordOwnerChange(container, event(\"coordinator-build-", "      return await recordOwnerChange(container, event(\"coordinator-build-"),
  one(17, "the tab is offered on every layer", PAGE, "build: e.layer.build === true }", "build: true }"),
  one(18, "what is shown once is left without a question", PAGE, "    if (secretsShown.current && (t === selected || !(await leaveSecrets()))) return;   // nothing shown: the tab changes at once\n", ""),
  one(19, "the page leaves the building after the first class", PAGE, "onChanged={here => { if (here) setTab(\"build\"); void reload(); }}", "onChanged={() => void reload()}")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr44", title: "BGR44 the coordinator builds the layer", tests: TESTS, mutants: MUTANTS });
