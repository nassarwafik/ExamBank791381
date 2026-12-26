#!/usr/bin/env node
// BGR50 — «بجروتي+»: mutation proof for the student's card (design record docs/enterprise-bagrut-bgr-plan.md §63). What is mutated: who the
// what-if answers for and that it refuses rather than guesses; that an assumption is the engine's own reading of one more attempt; that the
// student's own papers bound it; the order of the sittings; the days left; the calendar file; and the screen's own promises.
// The engine (green baseline first, sha256-verified restore, ledger) is scripts/lib/bagrut-mutation-runner.mjs.
//
//   node scripts/mutate-bgr50.mjs             # the whole campaign
//   node scripts/mutate-bgr50.mjs BGR50-M1    # chosen mutants (no baseline run)

import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";

const TESTS = ["api/tests/student-bagrut-what-if-bgr50.test.js", "src/student/studentBagrutCard.bgr50.test.ts", "src/student/StudentBagrutCard.bgr50.test.tsx"];
const ROUTE = "api/src/functions/student-bagrut-what-if.js", LIB = "api/src/lib/bagrut/student-what-if.js", CARD = "api/src/lib/bagrut/student-card.js";
const SHARED = "api/src/lib/shared-finalization/bagrut/engine/assumed.js";   // the copy the API runs (a drift test pins it to the source)
const PURE = "src/student/studentBagrutView.ts", VIEW = "src/student/StudentBagrutWhatIf.tsx", PAGE = "src/student/StudentBagrut.tsx", DAYS = "src/bagrutScreens/examDays.ts";
const one = (id, what, file, find, replace) => ({ id: "BGR50-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "the body names the student", ROUTE, 'const studentId = String(session.user.sub || "");', 'const studentId = String((body && body.studentId) || session.user.sub || "");'),
  one(2, "a request without a student session is answered on", ROUTE, "if (!session.ok) return", "if (!session.ok && session.never) return"),
  one(3, "a list the server cannot read is taken as an empty one", ROUTE, "const assumptions = readAssumptions(body);", "const assumptions = readAssumptions(body) || [];"),
  one(4, "any method is answered", ROUTE, '.toUpperCase() !== "POST"', '.toUpperCase() === "NONE"'),
  one(5, "a failure is answered as «no card»", ROUTE, "return { status: 503,", "return { status: 404,"),
  one(6, "the answer may be stored by a cache", ROUTE, '"Cache-Control": "no-store"', '"Cache-Control": "private"'),
  one(7, "a grade outside 0–100 or not whole is read", LIB, " || !engine.isGrade(a.grade)) return null;", ") return null;"),
  one(8, "one paper assumed twice is read", LIB, " || seen.has(questionnaire)", ""),
  one(9, "the list has no bound", LIB, " || list.length > engine.MAX_ASSUMPTIONS", ""),
  one(10, "a paper of no subject of the student is assumed", LIB, "assumptions.filter(a => own.has(a.questionnaire));", "assumptions;"),
  one(11, "an exempt paper is assumed over", LIB, 'else if (part.state === "counted" || part.state === "missing") out.add(part.key);', "else out.add(part.key);"),
  one(12, "a paper whose magen is not on record is refused", LIB, "asked, true);", "asked);"),
  // M13 («what the engine refused is not named») was shown EQUIVALENT and left out: the student's own papers are readable, in the rule set and
  // hold a whole grade 0–100, and `whole` accepts a missing magen, so the engine refuses none of them here. The line stays as a safeguard.
  one(14, "«after» is computed on the record as it is", LIB, "record: { grades, plan: record.plan }", "record: { grades: record.grades, plan: record.plan }"),
  one(15, "an assumption replaces the recorded attempts", SHARED, "const next = [...(before || []), attempt];", "const next = [attempt];"),
  one(16, "the recorded magen is dropped", SHARED, "kept ? kept.magen : null", "null"),
  one(17, "the sittings are listed newest first", CARD, "a.date.localeCompare(b.date) : a.date", "b.date.localeCompare(a.date) : a.date"),
  one(18, "an undated sitting comes first", CARD, ": a.date ? -1 : b.date ? 1 : 0", ": a.date ? 1 : b.date ? -1 : 0"),
  one(19, "a magen alone is listed as a sitting", CARD, "      if (a.exam === null) return;\n", ""),
  one(20, "a grade is dated by any paper of its session", CARD, "e.questionnaire === key && typeof e.date", "typeof e.date"),
  one(21, "the recorded grades outside the plan are left out of the sittings", CARD, "  others.forEach(walk);\n", ""),
  one(22, "an exam that passed is still ahead", PURE, ".filter(e => e.days >= 0);", ";"),
  one(23, "the exam of today is not ahead", PURE, "e.days >= 0", "e.days > 0"),
  one(24, "a rise is said without the dates", PURE, "d !== null && (i === 0 || (days[i - 1] as string) < d)", "true || i || d"),
  one(25, "two grades of one sitting are a rise", PURE, "(days[i - 1] as string) < d", "(days[i - 1] as string) <= d"),
  one(26, "one sitting is a retake", PURE, "r.steps.length > 1", "r.steps.length > 0"),
  one(27, "a name can add a line to the calendar file", PURE, '.replace(/\\r?\\n|\\r/g, "\\\\n")', ""),
  one(28, "a line of the calendar file is never folded", PURE, "if (used + n > 75)", "if (used + n > 75000)"),
  one(29, "the length counts characters, not octets", PURE, "new TextEncoder().encode(s).length", "s.length"),
  one(30, "an event ends on its own day", PURE, "icsDay(e.date, 1)", "icsDay(e.date)"),
  one(31, "a day that is not in the calendar is moved to another", PURE, " && icsDay(e.date) === e.date.replace(/-/g, \"\")", ""),
  one(32, "a paper two subjects count is counted twice", PURE, "else if (!seen.has(p.key))", "else if (p.key)"),
  one(33, "the days are off by one", DAYS, "/ DAY) : NaN", "/ DAY) + 1 : NaN"),
  one(34, "ten is said like eleven", DAYS, "days % 100 <= 10", "days % 100 < 10"),
  one(35, "a late answer stands under another assumption", VIEW, "if (!cancelled) setAnswer", "if (cancelled || !cancelled) setAnswer"),
  one(36, "a re-read card keeps the old «now»", VIEW, "&& answer.card === card ? answer", "? answer"),
  one(37, "the screen sends what is not a grade", "src/student/studentBagrutView.ts", "&& Number(t) <= 100", ""),
  one(38, "an assumption of the same paper is added, not replaced", VIEW, "assumed.filter(a => a.questionnaire !== questionnaire);", "assumed;"),
  one(39, "the answer is not marked unofficial", VIEW, "نتيجة افتراضية غير رسمية", "النتيجة"),
  one(40, "the form is there before the section is opened", VIEW, "{!open ? null : choices.length === 0", "{choices.length === 0"),
  one(41, "the calendar holds every exam the card was read with, not those ahead", PAGE, "calendarFile(examsAhead(card, schoolDay(Date.now())), Date.now())", "calendarFile(card.exams, Date.now())"),
  one(42, "an exam within the week is not marked", PAGE, 'next && next.days <= 7 ? "is-soon"', 'next && next.days < 0 ? "is-soon"'),
  one(43, "two sessions of one name are one sitting", CARD, "sessions.find(s => s.sessionId === sessionId)", "sessions.find(s => s.label === (sessions.find(x => x.sessionId === sessionId) || {}).label)"),
  one(44, "one of two recorded days is chosen", CARD, "days.size === 1", "days.size >= 1"),
  one(45, "a moved exam is another event", PURE, 'const base = e.questionnaire + "-"', 'const base = e.questionnaire + e.date + "-"'),
  one(46, "two exams of one file share an identity", PURE, "used.set(base, n);", ""),
  one(47, "an ended session offers to try again", VIEW, "shown.ended ? <p>", "shown.ended === \"-\" ? <p>")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr50", title: "BGR50 the student's card", tests: TESTS, mutants: MUTANTS });
