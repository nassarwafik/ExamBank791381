#!/usr/bin/env node
// BGR58 — «بجروتي+»: mutation proof for the learning materials of a student (design record docs/enterprise-bagrut-bgr-plan.md §69). What is mutated:
// what is suggested and for which paper; that what is not open to the class is never sent; who sends; that sending is recorded first and carries
// no free text; what the student and his notifications show and when they stop; and the screens' own promises.
// The engine (green baseline first, sha256-verified restore, ledger) is scripts/lib/bagrut-mutation-runner.mjs.
//
//   node scripts/mutate-bgr58.mjs             # the whole campaign
//   node scripts/mutate-bgr58.mjs BGR58-M1    # one mutant (no baseline run)

import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";

const TESTS = ["api/tests/bagrut-materials-bgr58.test.js", "src/bagrutScreens/bagrut.materials.bgr58.test.tsx"];
const LIB = "api/src/lib/bagrut/materials.js", STAFF = "api/src/functions/bagrut-materials.js", CARD = "api/src/functions/student-bagrut.js", BELL = "api/src/lib/notification-center.js", EVENTS = "api/src/lib/notification-events.js";
const FOLD = "src/bagrutScreens/BagrutMaterials.tsx", PAGE = "src/student/StudentBagrut.tsx", PORTAL = "src/StudentPortal.tsx";
const one = (id, what, file, find, replace) => ({ id: "BGR58-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "a grade below the pass mark is suggested for nothing", LIB, 'part.gradeMilli < card.passMark * 1000 ? "low" : null', 'part.gradeMilli < 0 ? "low" : null'),
  one(2, "the pass mark itself is too low", LIB, "part.gradeMilli < card.passMark * 1000", "part.gradeMilli <= card.passMark * 1000"),
  one(3, "the exam ahead does not come first", LIB, "a.date ? -1 : b.date ? 1 : 0", "a.date ? 1 : b.date ? -1 : 0"),
  one(4, "a course archived in the catalog is suggested", LIB, 'if (!decision.ok && decision.code !== "COURSE_NOT_ENTITLED") continue;', 'if (!decision.ok && decision.code === "COURSE_UNKNOWN") continue;'),
  one(5, "a course the class's teacher may not use counts as open", LIB, "const visible = decision.ok && serving ?", "const visible = serving ?"),
  one(6, "an access that cannot be read is «not open»", LIB, 'if (decision.code === "COURSE_ACCESS_UNAVAILABLE") throw new MaterialError(503, "ACCESS_UNAVAILABLE");', ""),
  one(7, "what is not open is sent when part of it is", LIB, "(ask.moduleIds.length && open.length !== ask.moduleIds.length)", "false"),
  one(8, "a course with nothing open is sent", LIB, "if (!open.length || (ask", "if ((ask"),
  one(9, "any course is sent for any paper", LIB, "if (!coursesOf(paper.codes).includes(ask.courseId)) throw", 'if (ask.courseId === "") throw'),
  one(10, "a unit that does not exist is dropped in silence", LIB, "if (known.length !== new Set(moduleIds).size) return null;", ""),
  one(11, "a long line is kept", LIB, "if (line.length > MAX_NOTE) return null;", ""),
  one(12, "the same again is sent again", LIB, 'before.moduleIds.join() === ask.moduleIds.join()) return', 'before.moduleIds.join() === "never") return'),
  one(13, "the first of the same course stays beside the second", LIB, "...doc.sent.filter(s => s !== before), {", "...doc.sent, {"),
  one(14, "sent although nobody could record it", LIB, 'catch { throw new MaterialError(503, "AUDIT_UNAVAILABLE"); }', "catch { /* unrecorded */ }"),
  one(15, "a lost race is not recorded as such", LIB, 'action: event.action + ".not-applied"', "action: event.action"),
  one(16, "a lost race overwrites", LIB, "next, etag); }", "next, (await storage.downloadJsonWithEtagOrNull(container, materialsName(doc.cohortId, doc.studentId))).etag); }"),
  one(17, "an unreadable document is «nothing sent»", LIB, "if (!validDoc(value, cohortId, studentId)) throw", "if (value === 7) throw"),
  one(18, "the audit event carries the teacher's line", LIB, "modules: ask.moduleIds.length, ...(before", "modules: ask.moduleIds.length, note: ask.note, ...(before"),
  one(19, "the student keeps the material after he passed", LIB, "if (!paper || !open.length) return [];", "if (!open.length) return [];\n    if (!paper) return [{ questionnaire: s.questionnaire }];"),
  one(20, "the student is shown what is not open to him", LIB, "if (!paper || !open.length) return [];", "if (!paper) return [];"),
  one(21, "a unit hidden again is still listed", LIB, "o.visible.filter(id => sent.moduleIds.includes(id))", "sent.moduleIds"),
  one(22, "the student reads who sent it", LIB, "note: s.note, sentAt: s.sentAt }];", "note: s.note, sentAt: s.sentAt, by: s.sentByName }];"),
  one(23, "the notification stays when the course is closed", BELL, "if (!serving || (ev.moduleIds.length && !ev.moduleIds.some(id => classCanSeeLearningModule(serving.classroom, ev.courseId, id)))) return null;", "if (!serving) return null;"),
  one(24, "the notification stays when it was taken back", EVENTS, " || doc.withdrawn === true) return null;", ") return null;"),
  one(25, "the notification follows a student who left the class", BELL, "if (stream.scope !== \"student\" || !ctx.openClasses.some(c => c.classId === ev.classId)) return null;", 'if (stream.scope !== "student") return null;'),
  one(26, "an archived layer sends", STAFF, "write: !reading });", "write: false });"),
  one(27, "a student of another class is read", STAFF, "if (!found) return refuse(404", "if (!studentId) return refuse(404"),
  one(28, "the caller's scope is not asked", STAFF, "if (!scope.ok) return scope.response;", "if (!scope.ok && scope.never) return scope.response;"),
  one(29, "a notification that failed is said to have arrived", STAFF, "Boolean(event && (event.recorded || event.duplicate))", "Boolean(event)"),
  one(30, "a list that could not be read is an empty one", CARD, "    return null;\n  }\n}\n\nasync function handler", "    return [];\n  }\n}\n\nasync function handler"),
  one(31, "the layer's deletion leaves what was sent", "api/src/lib/bagrut/cohort-delete.js", ', [materials, "materials"]]', "]"),
  one(32, "the owner's copy lacks what was sent", "api/src/lib/bagrut/export.js", "reviews, materials, students, unreadable", "reviews, students, unreadable"),
  one(33, "a home class that offers nothing hides the shared one", LIB, "servingClass({ open: openClasses }, offersCourse(courseId))", "servingClass({ open: openClasses.slice(0, 1) }, offersCourse(courseId))"),
  one(34, "a material taken back leaves nothing in the audit", LIB, 'action: "bagrut.material.withdrawn"', 'action: "bagrut.material.sent"'),
  one(35, "the replaced one's notification stays", STAFF, "if (done.replaced) await", "if (done.never) await"),
  one(36, "the notification of a course archived in the catalog stays", BELL, "if (!(await classCourseDecision(container, serving.classroom, ev.courseId, deps)).ok) return null;", ""),
  one(37, "another event is marked instead of the one taken back", EVENTS, "docs[i] && docs[i].dedupeKey === key", "docs[i] && docs[i].dedupeKey !== key"),
  one(38, "a notification of a material taken back meanwhile stays", STAFF, "if (!now.doc.sent.some(s => s.sendId === done.sendId)) {", "if (!now.doc) {"),
  one(39, "the same again never brings the missing notification", STAFF, "if (done.repeated && event && event.duplicate)", "if (done.repeated)"),
  one(40, "another layer sends what the student will never see", STAFF, "if (!place || place.cohort.cohortId !== cohortId)", "if (!place)"),
  one(41, "the notification stands on the archived class", STAFF, "classId: through ? through.classId : found.classId", "classId: found.classId"),
  one(42, "every reason is «not published»", LIB, 'return !offer ? "archived" : offer.state === "notEntitled" ? "notEntitled" : "closed";', 'return offer === 0 ? "archived" : "closed";'),
  one(51, "the list is read before it is opened", FOLD, "if (!open) return;", ""),
  one(52, "sending has no way through the second factor", FOLD, "const a = await run(action);", "const a = await action();"),
  one(53, "a closed unit can be chosen", FOLD, "disabled={!m.open && !here.moduleIds.includes(m.moduleId)} checked", "checked"),
  one(54, "a closed course has its button", FOLD, '{course.state === "open" && answer?.writable && !here && (', "{answer?.writable && !here && ("),
  one(55, "an archived layer has its buttons", FOLD, "{answer.writable && <button", "{<button"),
  one(56, "after a refusal the list is as it was", FOLD, "setRetry(n => n + 1);   // it changed meanwhile", "void 0;   // it changed meanwhile"),
  one(57, "after a refusal what was chosen is gone", FOLD, 'setProblem(errorText(e, "تعذّر تنفيذ الطلب."));', 'setProblem(errorText(e, "تعذّر تنفيذ الطلب.")); setPick(null);'),
  one(58, "a notification that failed is not said", FOLD, '(a.notified ? " ووصله إشعار."', '(a ? " ووصله إشعار."'),
  one(59, "a saved grade leaves the old list", FOLD, "studentId, rev, retry]", "studentId, retry]"),
  one(60, "it stands under every exam of the paper", PAGE, "exams.findIndex(x => x.questionnaire === e.questionnaire) === i", "i >= 0"),
  one(61, "a paper without a date ahead loses it", PAGE, "sent.filter(m => !dated.has(m.questionnaire))", "[]"),
  one(62, "a list that could not be read is not said", PAGE, "card.materials === null", 'card.materials === undefined && card.className === "never"'),
  one(63, "the link opens the book at its beginning", PORTAL, "atModule ? moduleId : undefined", "undefined"),
  one(65, "a chosen unit that was hidden cannot be unticked", FOLD, "disabled={!m.open && !here.moduleIds.includes(m.moduleId)} checked", "disabled={!m.open} checked"),
  one(66, "the focus is lost when the form is closed", FOLD, "cancelled.current = pickKey; ", ""),
  one(67, "a student without a plan is «nothing to suggest»", FOLD, "{answer.planned ?", "{answer ?"),
  one(68, "a refused link is said where nobody looks", PORTAL, "if (atModule) window.scrollTo", "if (!atModule) window.scrollTo"),
  one(64, "the notification leads nowhere", PORTAL, 'goView("bagrut", "eb-sbg-exams"); return;', "return;")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr58", title: "BGR58 learning materials for a student", tests: TESTS, mutants: MUTANTS });
