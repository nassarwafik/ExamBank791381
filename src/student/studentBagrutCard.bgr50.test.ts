// BGR50 — «بجروتي+»: the pure part of the student's card (docs/enterprise-bagrut-bgr-plan.md §63): the days left, the development of the
// grades, and the calendar file.
import { describe, expect, it } from "vitest";
import { calendarFile, changeText, examsAhead, papersOf, retakesOf, type SbExam, type SbQuestionnaire, type SbSitting, type SbSubject, type StudentBagrutCard } from "./studentBagrutView";
import { daysBetween, inDays } from "../bagrutScreens/examDays";

const exam = (date: string, extra: Partial<SbExam> = {}): SbExam => ({ date, session: "شتاء 2027", questionnaire: "h.1", labels: { he: "היסטוריה 1" }, codes: ["791381"], magen: null, subjects: [], ...extra });
const paper = (key: string, state = "missing"): SbQuestionnaire => ({ kind: "questionnaire", key, labels: { he: key }, codes: [], weightPermille: 500, state, gradeMilli: null, flags: [], missingReason: null, pendingMagen: null, attempts: [] });
const subject = (subjectId: string, components: SbSubject["components"]): SbSubject => ({ subjectId, labels: { he: subjectId }, units: 5, standing: "open", state: "incomplete", final: null, passed: null, coveredWeightPermille: 0, required: { kind: "guaranteed" }, components });
const card = (over: Partial<StudentBagrutCard>): StudentBagrutCard => ({ cohort: { label: "", graduationYear: 2027 }, className: "", passMark: 55, track: null, certificate: { status: "missing", reasons: [], units: { earned: 0, reachable: 0, min: 0 }, fiveUnitSubjects: { earned: 0, reachable: 0, min: 0 } }, subjects: [], others: [], schoolItems: [], exams: [], ...over });
const sitting = (session: string, date: string | null, grades: [string, number][]): SbSitting => ({ session, date, grades: grades.map(([key, value]) => ({ key, labels: { he: key }, codes: [], status: "graded", exam: value, magen: null, counted: true })) });

describe("BGR50 — the days left", () => {
  it("whole calendar days, across a month, a year and the change of the clock; not a date is not a number", () => {
    expect([daysBetween("2026-12-24", "2026-12-24"), daysBetween("2026-12-24", "2027-01-20"), daysBetween("2027-03-25", "2027-03-28"), daysBetween("2027-01-02", "2027-01-01")]).toEqual([0, 27, 3, -1]);
    expect([daysBetween("", "2027-01-01"), daysBetween("2027-01-01", "20/01/2027")]).toEqual([NaN, NaN]);
  });
  it("said as Arabic says them", () => {
    expect([0, 1, 2, 3, 10, 11, 30, 100, 102, 103, 111].map(inDays)).toEqual(["اليوم", "غدًا", "بعد يومين", "بعد 3 أيام", "بعد 10 أيام", "بعد 11 يومًا", "بعد 30 يومًا", "بعد 100 يوم", "بعد 102 يوم", "بعد 103 أيام", "بعد 111 يومًا"]);
  });
  it("an exam of today is ahead; one of yesterday — a card read before midnight — is not", () => {
    const c = card({ exams: [exam("2027-01-19"), exam("2027-01-20"), exam("2027-01-22")] });
    expect(examsAhead(c, "2027-01-20").map(e => [e.date, e.days])).toEqual([["2027-01-20", 0], ["2027-01-22", 2]]);
  });
});

describe("BGR50 — the papers and the development of the grades", () => {
  it("every paper once, those of a source subject included, under the subject that lists it first", () => {
    const nested = { kind: "subject" as const, subjectId: "part", labels: { he: "part" }, weightPermille: 500, state: "missing", final: null, missingReason: null, components: [paper("b"), paper("c")] };
    expect(papersOf(card({ subjects: [subject("one", [paper("a"), nested]), subject("two", [paper("b"), paper("d")])] })).map(p => p.subject.subjectId + ":" + p.paper.key)).toEqual(["one:a", "one:b", "one:c", "two:d"]);
  });
  it("a paper sat twice shows its grades in order, and the change from the first to the last", () => {
    const list = retakesOf([sitting("أ", "2026-01-25", [["x", 60], ["y", 80]]), sitting("ب", "2026-06-20", [["x", 74], ["z", 50]]), sitting("ج", "2027-01-20", [["x", 71], ["y", 70]])]);
    expect(list.map(r => [r.key, r.steps.map(s => s.exam), r.change, changeText(r.change)])).toEqual([["x", [60, 74, 71], 11, "ارتفعت 11"], ["y", [80, 70], -10, "انخفضت 10"]]);
    expect(changeText(0)).toBe("بلا تغيير");
  });
  it("without a date for every sitting, or two in one sitting: the grades alone, never «rose» or «fell»", () => {
    expect(retakesOf([sitting("أ", "2026-01-25", [["x", 60]]), sitting("", null, [["x", 74]])]).map(r => [r.change, changeText(r.change)])).toEqual([[null, ""]]);
    expect(retakesOf([sitting("أ", "2026-01-25", [["x", 60], ["x", 74]])]).map(r => r.change)).toEqual([null]);
  });
});

describe("BGR50 — the calendar file", () => {
  const NOW = Date.UTC(2026, 11, 24, 7, 8, 9);
  const unfold = (s: string) => s.replace(/\r\n /g, "").split("\r\n");
  it("one whole day per exam, ending the next day (over a month's end too)", () => {
    const lines = unfold(calendarFile([exam("2027-01-20"), exam("2027-01-31", { questionnaire: "h.2", codes: [], session: "" })], NOW));
    expect(lines).toEqual(["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Tadris+//Bagrut//AR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
      "BEGIN:VEVENT", "UID:h.1-%D8%B4%D8%AA%D8%A7%D8%A1%202027-1@bagrut", "DTSTAMP:20261224T070809Z", "SEQUENCE:29968268", "DTSTART;VALUE=DATE:20270120", "DTEND;VALUE=DATE:20270121", "SUMMARY:امتحان بجروت: היסטוריה 1 (791381)", "DESCRIPTION:شتاء 2027", "TRANSP:TRANSPARENT", "END:VEVENT",
      "BEGIN:VEVENT", "UID:h.2--1@bagrut", "DTSTAMP:20261224T070809Z", "SEQUENCE:29968268", "DTSTART;VALUE=DATE:20270131", "DTEND;VALUE=DATE:20270201", "SUMMARY:امتحان بجروت: היסטוריה 1", "TRANSP:TRANSPARENT", "END:VEVENT", "END:VCALENDAR", ""]);
  });
  // Fail-first on 11814085 (independent review, finding 2): the identity held the date, so a moved exam stood twice in the calendar.
  it("an exam the school moved keeps its identity and is newer; two exams of one file never share one", () => {
    const uids = (f: string) => unfold(f).filter(l => l.startsWith("UID:")), seq = (f: string) => Number(unfold(f).find(l => l.startsWith("SEQUENCE:"))?.slice(9));
    const was = calendarFile([exam("2027-01-20")], NOW), now = calendarFile([exam("2027-01-27")], NOW + 86_400_000);
    expect([uids(now), seq(now) > seq(was), seq(now) < 2 ** 31]).toEqual([uids(was), true, true]);
    const both = uids(calendarFile([exam("2027-01-20"), exam("2027-01-20", { session: "خاص" }), exam("2027-01-20"), exam("2027-01-20", { questionnaire: "h.2" })], NOW));
    expect(new Set(both).size).toBe(4);
  });
  it("a name cannot add a line or a field, and no line is longer than 75 octets", () => {
    const file = calendarFile([exam("2027-01-20", { labels: { he: "אב, גד; ה\\ו\r\nATTACH:x " + "שלום ".repeat(30) }, session: "س\u0007\nEND:VEVENT" })], NOW);
    expect(unfold(file).filter(l => l.startsWith("ATTACH")).length).toBe(0);
    expect(unfold(file).filter(l => l === "END:VEVENT").length).toBe(1);
    expect(unfold(file).find(l => l.startsWith("SUMMARY"))).toContain("אב\\, גד\\; ה\\\\ו\\nATTACH:x");
    const sizes = file.split("\r\n").map(l => new TextEncoder().encode(l).length);
    expect([Math.max(...sizes) <= 75, Math.max(...sizes) > 70, file.includes("\ufffd"), file.includes("\u0007")]).toEqual([true, true, false, false]);
  });
  it("nothing of the student: no grade, no required grade; a day that is not a date is left out", () => {
    const file = calendarFile([exam("2027-01-20", { magen: 73, subjects: [{ subjectId: "s", labels: { he: "s" }, required: { kind: "required", grade: 68 } }] }), exam("قريبًا"), exam("2027-02-30")], NOW);
    expect(file).toBe(calendarFile([exam("2027-01-20")], NOW));   // the magen and the required grade change nothing in it
  });
});
