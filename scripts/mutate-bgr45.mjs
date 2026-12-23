#!/usr/bin/env node
// BGR45 — «بجروتي+»: mutation proof for what completes the coordinator's building (design record docs/enterprise-bagrut-bgr-plan.md §59).
// Each mutant removes one guarantee; a test must fail for it. Files are restored byte for byte. Sequential; never run it beside another
// test run on the same files.
//
//   node scripts/mutate-bgr45.mjs              # the whole campaign, with a baseline run
//   node scripts/mutate-bgr45.mjs BGR45-M1    # chosen mutants (no baseline run)
import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";

const TESTS = ["api/tests/bagrut-build-bgr45.test.js", "src/bagrutScreens/bagrut.build.bgr45.test.tsx"];
const ROUTE = "api/src/functions/bagrut-build.js", COHORTS = "api/src/lib/bagrut/cohorts.js", OWNER = "api/src/functions/owner-bagrut.js";
const PAGE = "src/bagrutScreens/BagrutPage.tsx", BUILD = "src/bagrutScreens/BagrutBuild.tsx", LAYER = "src/bagrutScreens/BagrutLayerImport.tsx";
const one = (id, what, file, find, replace) => ({ id: "BGR45-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "a link for a teacher who already has a password", ROUTE, "a.status === \"invited\" && !a.credential && madeHere(a)", "madeHere(a)"),
  one(2, "a link for a teacher of another layer", ROUTE, "a.createdForCohort === cohortId || (a.createdForCohort === undefined && a.createdBy === actor)", "true"),
  one(3, "a class joins without its request naming its teacher", OWNER, " && r.accountId === classroom.ownerId);", ");"),
  one(4, "a declined request can still be approved", OWNER, "r.requestId === requestId && !r.declinedAt && r.accountId", "r.requestId === requestId && r.accountId"),
  one(5, "an approved request stays", OWNER, "const next = requestId ? { ...c, classRequests: classRequestsOf(c).filter(r => r.requestId !== requestId) } : c;", "const next = c;"),
  one(6, "requests without a bound", ROUTE, "if (added && list.length >= MAX_CLASS_REQUESTS)", "if (added && list.length >= 1000)"),
  one(7, "a stored request not understood is accepted", COHORTS, "    if (!requests.every(id => typeof id === \"string\" && CLASS_REQUEST_ID_RE.test(id)) || new Set(requests).size !== requests.length) return false;\n    if (!doc.classRequests.every(r => isCoordinatorAccountId(r.accountId) && typeof r.className === \"string\" && r.className)) return false;\n", ""),
  one(8, "a class he did not create is taken out", ROUTE, "      if (entryOf(classId)?.addedBy !== actor) return", "      if (false) return"),
  one(9, "a class with students is taken out", ROUTE, "      if (await occupied()) return notEmpty();\n", ""),
  one(10, "a student who arrives meanwhile is not looked for", ROUTE, "        if (await occupied()) {\n", "        if (false) {\n"),
  one(11, "a student who only joined the class is moved or renamed", ROUTE, "isStudentClassMember(doc, classroom.classId) && ownerOfStudent(doc, classroom) === classroom.ownerId ? doc", "isStudentInClass(doc, classroom.classId) ? doc"),
  one(12, "the correction takes an identity number too", ROUTE, "const input = { firstName: body.firstName,", "const input = { identityNumber: body.identityNumber, firstName: body.firstName,"),
  one(13, "a name without the version that was read", ROUTE, "Number.isInteger(body.expectedProfileRevision) ? body.expectedProfileRevision : -1", "undefined"),
  one(14, "a move into an archived class", ROUTE, "      if (normalizeClassStatus(to) === \"archived\") return", "      if (false) return"),
  one(15, "the class id is the one a teacher's form derives", ROUTE, "\"bagrut-build|\" + cohortId + \"|\" + accountId", "accountId"),
  one(16, "a class the owner took out comes back", ROUTE, "(doc.bagrutBuild?.cohortId !== cohortId && !cohort.homerooms.some(h => h.classId === classId))", "false"),
  one(17, "the switch is not read again before the first write", ROUTE, "async () => { await demand(); const r", "async () => { const r"),
  one(18, "nor before a student is written", ROUTE, "(checked = checked || demand(classId)", "(checked = checked || Promise.resolve()"),
  one(19, "an import goes on after the switch is off", ROUTE, "visible: async () => false, record, obs, proceed })", "visible: async () => false, record, obs })"),
  one(20, "a refused class is left behind", ROUTE, "if (e instanceof BuildRefusal && created) {", "if (false) {"),
  one(21, "a teacher exists without a link", ROUTE, "        await writeInvitationPointer(container, inv.token, accountId);\n        if (!(await createTeacherAccount(container, account)).ok) { await deleteInvitationPointer(container, inv.token); return taken(); }\n", "        if (!(await createTeacherAccount(container, account)).ok) return taken();\n        await writeInvitationPointer(container, inv.token, accountId);\n"),
  one(22, "a student of the layer is added to a second class", ROUTE, "classes.some(id => scope.classIds.includes(id)) ?", "false ?"),
  one(23, "a number found in use is not recorded", ROUTE, "return answer.status === 409 ? await lookedUp({ existing: 1 }, () => answer) : answer;", "return answer;"),
  one(24, "leaving while the request runs asks nothing", BUILD, "guarded = secrets || awaited;", "guarded = secrets;"),
  one(25, "the browser's Back drops what is shown once", PAGE, "if (!secretsShown.current) { go(); return; }", "go(); return;"),
  one(26, "a changed class form keeps its key", BUILD, "if (classKey.current.form !== form) classKey", "if (!classKey.current.key) classKey"),
  one(27, "a number written in two classes is created in both", LAYER, "(classesOf.get(r.identityNumber)?.size || 0) > 1", "false")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr45", title: "BGR45 completing the coordinator's building", tests: TESTS, mutants: MUTANTS });
