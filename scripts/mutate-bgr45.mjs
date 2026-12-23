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
const TRANSFER = "api/src/lib/teacher-transfer.js";
const STUDENTS = "api/src/functions/manage-students.js", MISSING = "src/bagrutScreens/BagrutBuildMissing.tsx";
const PAGE = "src/bagrutScreens/BagrutPage.tsx", BUILD = "src/bagrutScreens/BagrutBuild.tsx", LAYER = "src/bagrutScreens/BagrutLayerImport.tsx";
const one = (id, what, file, find, replace) => ({ id: "BGR45-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "a link for a teacher whose access the owner changed", ROUTE, " && a.createdForCohort.revisionId === a.accessRevisionId\n      && a.accessPreset && a.accessPreset.id === TEACHER_PRESET.id && !a.accessGrants && !a.accessDenies\n", "\n"),
  one(2, "a link after the owner issued his own", ROUTE, "      && a.invitation && a.invitation.issuedForCohort === cohortId);", "      );"),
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
  one(27, "a number written in two classes is created in both", LAYER, "(classesOf.get(r.identityNumber)?.size || 0) > 1", "false"),
  one(28, "a link for a teacher who leads a layer", ROUTE, "has(c.coordinators) || has(principalsOf(c)) || (c.cohortId", "(c.cohortId"),
  one(29, "an import that cannot ask loses the passwords it made", STUDENTS, "stopped = await proceed().then(go => !go, e => { obs?.logError?.(\"student.import.stopped\", e); return true; });", "stopped = !(await proceed());"),
  one(30, "an unrecorded look-up withholds the students it created", ROUTE, "    if (told === answer || !answer.jsonBody.imported) return told;", "    return told;"),
  one(31, "a cancel refused at its last step leaves the class archived", ROUTE, "          if (archivedNow) await restore()", "          if (false) await restore()"),
  one(32, "a full account is told apart", ROUTE, "e.code === \"SHARED_LIMIT\" || e.code === \"STUDENT_ARCHIVED\" ? NOT_FROM_HERE : e.error", "e.error"),
  one(33, "a move writes old names back", ROUTE, "obs, moveOnly: true }", "obs }"),
  one(34, "a move that happened is told as failed", ROUTE, "if (!e || e.onlyLedgerFailed !== true) throw e;", "throw e;"),
  one(35, "a class taken out keeps the mark that brings it back", OWNER, "if (marked && marked.value && marked.value.bagrutBuild)", "if (false)"),
  one(36, "a refused creation takes the claim of its finished repeat", ROUTE, "            if (gone && pointed) await", "            if (pointed) await"),
  one(37, "a request cancelled meanwhile still brings its class in", OWNER, "late = Boolean(requestId) && !answers(c);", "late = false;"),
  one(38, "«عرض آخر التغييرات» drops what is shown once", PAGE, "onClick={() => void selectTab(\"changes\")}", "onClick={() => { setFresh(null); setTab(\"changes\"); }}"),
  one(39, "a student counted twice is not named", MISSING, "...twice.map(", "...[].map("),
  one(41, "a link for an account that opens more than this layer", ROUTE, "if (!canReinvite(account) || await opensMore()) return", "if (!canReinvite(account)) return"),
  one(42, "what it opens is not looked at again before the write", ROUTE, "        if (await opensMore()) throw changed();\n", ""),
  one(43, "a link for a teacher of another layer", ROUTE, "a.createdForCohort.cohortId === cohortId && a.createdForCohort", "a.createdForCohort"),
  one(44, "a link for an account already used once", ROUTE, " && a.authVersion === 1\n", "\n"),
  one(45, "a move whose checks did not finish is told as done", ROUTE, "if (!e || e.onlyLedgerFailed !== true) throw e;", ""),
  one(46, "a move that could not be checked again stays", TRANSFER, "catch (e) { await withdraw().catch(x => deps.obs?.logError?.(\"transfer.withdraw.error\", x)); throw e; }", "catch (e) { throw e; }"),
  one(47, "a cancelled approval takes a claim it did not write", OWNER, "const now = pointed ? await readCohort(container, cohortId) : null;", "const now = await readCohort(container, cohortId);"),
  one(48, "a cancelled class keeps the mark that brings it back", ROUTE, "const { bagrutBuild: _built, ...rest } = c; return { ...rest, bagrutCancelled: { cohortId } };", "return { ...c, bagrutCancelled: { cohortId } };"),
  one(49, "a finished move of one teacher is told as failed", ROUTE, "if (!now || !isStudentClassMember(now, to.classId)) throw e;", "throw e;"),
  one(50, "a move does not look at the class he leaves again", ROUTE, "[classId, to.classId]);", "to.classId);"),
  one(51, "a class taken back from here blocks its teacher's link", ROUTE, " && !cancelledHere(c));", ");"),
  one(52, "a refused creation whose layer cannot be read is told as a failure", ROUTE, "const now = await readCohort(container, cohortId).catch(() => null);", "const now = await readCohort(container, cohortId);"),
  one(53, "a student in an archived class is told to be removed by the coordinator", MISSING, "t.classes.every(c => rooms.some(r => r.classId === c.classId)) ?", "true ?"),
  one(40, "the finished classes of a stopped import are not shown", LAYER, "finished.current.size > before) onChanged();", "false) onChanged();")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr45", title: "BGR45 completing the coordinator's building", tests: TESTS, mutants: MUTANTS });
