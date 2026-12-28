#!/usr/bin/env node
// BGR57 — «بجروتي+»: mutation proof for the grade review requests (design record docs/enterprise-bagrut-bgr-plan.md §65). What is mutated: whose
// request it is and on what; the fixed lists; one open, five in all, 14 days; who answers; «corrected» only after a correction; that a request
// or an answer is recorded first and touches no grade; what the student reads; the number; and the screens' own promises.
// The engine (green baseline first, sha256-verified restore, ledger) is scripts/lib/bagrut-mutation-runner.mjs.
//
//   node scripts/mutate-bgr57.mjs             # the whole campaign
//   node scripts/mutate-bgr57.mjs BGR57-M1    # one mutant (no baseline run)

import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";

const TESTS = ["api/tests/bagrut-reviews-bgr57.test.js", "src/bagrutScreens/bagrut.reviews.bgr57.test.tsx"];
const LIB = "api/src/lib/bagrut/reviews.js", STUDENT = "api/src/functions/student-bagrut-review.js", STAFF = "api/src/functions/bagrut-reviews.js", TASKS = "api/src/lib/bagrut/tasks.js";
const FORM = "src/student/StudentBagrutReviews.tsx", TAB = "src/bagrutScreens/BagrutReviews.tsx", ENTRY = "src/bagrutScreens/bagrutEntry.ts";
const one = (id, what, file, find, replace) => ({ id: "BGR57-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "a paper that is not on the card is asked about", LIB, "if (!ownQuestionnaires(studentCardView(student)).has(ask.questionnaire)) throw", "if (ask.questionnaire === \"\") throw"),
  one(2, "a grade outside the plan cannot be asked about", LIB, "  card.others.forEach(walk);\n", ""),
  one(3, "any reason is kept", LIB, "b.questionnaire.length > 64 || !REASONS.includes(b.reason)) return null", "b.questionnaire.length > 64 || !b.reason) return null"),
  one(4, "any expected grade is kept", LIB, 'b.reason === "status" || !engine.isGrade(expected)', 'b.reason === "status"'),
  one(5, "a status is disputed with a number", LIB, 'b.reason === "status" || !engine.isGrade(expected)', "!engine.isGrade(expected)"),
  one(6, "an exam grade that is not there is disputed", LIB, '(ask.reason === "exam" && !was.some(m => m.exam !== null)) || ', ""),
  one(7, "a status that is not there is disputed", LIB, ' || (ask.reason === "status" && !was.some(m => m.status !== "graded"))', ""),
  one(8, "two open requests for one paper", LIB, 'if (same.some(r => r.status === "open")) throw', 'if (same.some(r => r.status === "never")) throw'),
  one(9, "six open requests", LIB, ".length >= MAX_OPEN", ".length > MAX_OPEN"),
  one(10, "again on the fourteenth day only after it ended", LIB, "nowMs < again &&", "nowMs <= again &&"),
  one(11, "again at once", LIB, "if (last && nowMs < again && !changed(last.then, was)) throw", "if (last && nowMs < again && false) throw"),
  one(12, "a changed grade waits too", LIB, "nowMs < again && !changed(last.then, was)", "nowMs < again"),
  one(13, "the marks are compared with those of the request, not of the answer", LIB, "!changed(last.then, was)", "!changed(last.was, was)"),
  one(14, "«corrected» without a correction", LIB, 'if (answer === "corrected" && !changed(review.was, then)) throw', 'if (answer === "never") throw'),
  one(15, "any answer is kept", LIB, "if (!ANSWERS.includes(answer)) throw", 'if (answer === "never") throw'),
  one(16, "a second answer replaces the first", LIB, 'if (review.status !== "open") throw', 'if (review.status === "never") throw'),
  one(17, "a request nobody could record", LIB, 'catch { throw new ReviewError(503, "AUDIT_UNAVAILABLE"); }', "catch { /* unrecorded */ }"),
  one(18, "a lost race is not recorded as such", LIB, 'action: event.action + ".not-applied"', "action: event.action"),
  one(19, "a lost race overwrites", LIB, "reviews: next }, etag); }", "reviews: next }, (await storage.downloadJsonWithEtagOrNull(container, reviewsName(doc.cohortId, doc.studentId))).etag); }"),
  one(20, "an unreadable document is «no requests»", LIB, 'if (!validDoc(value, cohortId, studentId)) throw new ReviewError(503, "BAGRUT_REVIEWS_UNREADABLE");', "if (!validDoc(value, cohortId, studentId)) return { doc: { schemaVersion: 1, cohortId, studentId, rev: 0, reviews: [] }, etag };"),
  one(21, "a moved session is a correction", LIB, ".map(a => ({ status: String(a.status || \"\"), exam", ".map(a => ({ status: String(a.status || \"\") + (a.sessionId || \"\"), exam"),
  one(22, "the student reads who answered", LIB, "answeredAt: r.status === \"answered\" ? r.answeredAt : null\n", "answeredAt: r.status === \"answered\" ? r.answeredAt : null, by: r.answeredByName\n"),
  one(23, "the newest request is first for the staff", LIB, "a.askedAt.localeCompare(b.askedAt)", "b.askedAt.localeCompare(a.askedAt)"),
  one(24, "every answer ever given is listed", LIB, "> nowMs - ANSWERED_DAYS * DAY_MS", "> 0"),
  one(25, "the audit event carries the grade", LIB, "reason: ask.reason } };", "reason: ask.reason, expected: ask.expected } };"),
  one(26, "an archived layer takes requests", STUDENT, 'if (!writable) return refuse(409, "BAGRUT_COHORT_ARCHIVED"', 'if (writable === null) return refuse(409, "BAGRUT_COHORT_ARCHIVED"'),
  one(27, "an archived layer takes answers", STAFF, "nowMs, deps, write: true });", "nowMs, deps });"),
  one(28, "a student of another class is answered", STAFF, "if (!(await readScopeStudent(container, scope, studentId, deps))) return", "if (!studentId) return"),
  one(29, "the reading resolves no scope", STAFF, "if (!scope.ok) return scope.response;\n      const homerooms", "if (!scope.ok && scope.never) return scope.response;\n      const homerooms"),
  one(30, "the number counts what was answered", TASKS, 'a.reviews.filter(r => r.status === "open").map', "a.reviews.map"),
  one(31, "a class's number is the layer's", TASKS, "read.asked.filter(a => here.has(a.studentId))", "read.asked"),
  one(32, "the layer's deletion leaves the requests", "api/src/lib/bagrut/cohort-delete.js", ', [reviews, "reviews"]', ""),
  // the findings of the independent review of 4263c7cd (§65.6)
  one(33, "a request held by two of his scopes counts twice", TASKS, "reviews: reviews.size,", "reviews: out.reduce((n, s) => n + s.reviews, 0),"),
  one(34, "a first request made meanwhile is overwritten", LIB, "reviews: next }, etag); }", "reviews: next }, etag || (await storage.downloadJsonWithEtagOrNull(container, reviewsName(doc.cohortId, doc.studentId))).etag); }"),
  one(35, "what was answered is listed oldest first", LIB, "b.answeredAt.localeCompare(a.answeredAt)", "a.answeredAt.localeCompare(b.answeredAt)"),
  one(36, "the student's oldest request is first", LIB, "[...reviews].reverse().slice(", "[...reviews].slice("),
  one(37, "a write of unknown outcome is said not to have happened", LIB, "if (!storage.isConcurrencyConflict(e)) throw e;", "if (e === null) throw e;"),
  one(38, "an answer about other marks than those on the screen", LIB, "if (!Array.isArray(seen) || changed(seen, then)) throw", "if (seen === 7) throw"),
  one(39, "a magen the rules do not have is disputed", LIB, "&& !student.compiled.questionnaire.get(ask.questionnaire).magen && ", "&& ask.questionnaire === \"\" && "),
  one(51, "the list has no way through the second factor", TAB, "await run(() => bagrutApi.answerReview(token, scopeRef, { studentId: r.studentId, reviewId: r.reviewId, answer, seen: r.now }));", "await bagrutApi.answerReview(token, scopeRef, { studentId: r.studentId, reviewId: r.reviewId, answer, seen: r.now });"),
  one(52, "the form opens out of sight", FORM, "if (picked) { box.current?.scrollIntoView", "if (picked && !box.current) { (box.current as HTMLElement | null)?.scrollIntoView"),
  one(53, "after a lost reply the list is as it was", FORM, "setRetry(n => n + 1); }   // it may", "}   // it may"),
  one(54, "a typed grade moves to another paper", FORM, "setQuestionnaire(e.target.value); setReason(\"\"); setExpected(\"\");", "setQuestionnaire(e.target.value); setReason(\"\");"),
  one(55, "an archived layer offers a request beside every grade", "src/student/StudentBagrut.tsx", "const review = asking ?", "const review = asking !== null ?"),
  // a pick made before the list was read (T3): the form's first field takes the focus as the form appears, unless the student moved on
  one(56, "a pick before the list is read never waits for its form", FORM, "waits.current = first.current ? null : picked;", "waits.current = null;"),
  one(57, "the form's arrival is not watched", FORM, "}, [formShown, picked]);", "}, [picked]);"),
  one(58, "the focus moves in a later task, after the form is on screen", FORM, "useLayoutEffect(() => {\n    if (!picked || waits", "useEffect(() => {\n    if (!picked || waits"),
  one(59, "the focus is taken from where the student moved it", FORM, 'if (!at || at === document.body || at === box.current?.querySelector("summary")) first.current.focus', "if (at !== first.current) first.current.focus"),
  one(60, "closing the box keeps the waiting pick", FORM, "; if (!e.currentTarget.open) waits.current = null;", ";"),
  one(61, "the form takes the focus with no pick waiting", FORM, "if (!picked || waits.current !== picked || !first.current) return;", "if (!picked || !first.current) return;"),
  // the screens
  one(40, "the form opens on no paper", FORM, "setQuestionnaire(picked.key);", 'setQuestionnaire("");'),
  one(41, "every reason is offered", FORM, "{paper && reasonsFor(paper, read.magen).map(", "{paper && Object.keys(REVIEW_REASON).map("),
  one(42, "a grade that is no grade is sent as none", FORM, 'if (expected.trim() && reason !== "status" && value === null) {', 'if (reason === "never") {'),
  one(43, "a failed reading is an empty list", FORM, "Array.isArray(j.reviews) ? (j.reviews as Review[]) : null", "Array.isArray(j.reviews) ? (j.reviews as Review[]) : []"),
  one(44, "an archived layer offers the form", FORM, "{list && read.writable && (papers", "{list && (papers"),
  one(45, "«corrected» is offered before a correction", TAB, 'disabled={busy || (a === "corrected" && !r.changed)}', "disabled={busy}"),
  one(46, "the button's number is not asked for again", TAB, "      onAnswered?.();\n", ""),
  one(47, "a request answered meanwhile stays", TAB, "if (e instanceof TeacherHttpError && (e.status === 409 || e.status === 404)) await again();", ""),
  one(48, "an archived layer offers an answer", TAB, "{!archived && (\n", "{(\n"),
  one(49, "the button's words leave the requests out", ENTRY, 'a.reviews ? plural(', 'a.reviews === -1 ? plural('),
  one(50, "the button's sum leaves the requests out", ENTRY, "a.due + (a.reviews || 0) + a.exams", "a.due + a.exams")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr57", title: "BGR57 grade review requests", tests: TESTS, mutants: MUTANTS });
