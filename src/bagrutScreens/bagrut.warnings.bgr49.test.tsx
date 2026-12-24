// @vitest-environment happy-dom
/// <reference types="node" />
// BGR49 — «بجروتي+»: the early warning (design record §62): each rule on the real engine, what is missing is never a warning, the exam
// ahead, and the screen. Synthetic students only.
import { describe, it, expect, afterEach, vi } from "vitest";
import { act, render, cleanup, screen, waitFor, within, fireEvent } from "@testing-library/react";
import { useState } from "react";
import { certificateStatus, compileRuleSet, requiredGrade, subjectResult, type CompiledRules } from "../bagrut/engine";
import { SEED_RULE_SET } from "../bagrut/seedRuleSet";
import type { BagrutAttempt, BagrutHomeroom, BagrutIntervention, BagrutSession, BagrutStudent } from "./bagrutApi";
import BagrutPage from "./BagrutPage";
import BagrutWarnings from "./BagrutWarnings";
import { fx, routeFetch } from "./testing/bagrutServer";
import { dashboardRows } from "./bagrutView";
import { NO_WARNING_FILTER, missingData, nextExam, ruleText, warnedStudents, warningsOf } from "./bagrutWarnings";

// Small rules of their own, so every number below can be checked by hand: two subjects of two halves, one at two levels.
const RULES = {
  ...SEED_RULE_SET, passMark: 55, defaultMagenRatioPermille: 300,
  questionnaires: ["m1", "m2", "e1", "e2", "h1"].map(key => ({ key, labels: { ar: "استمارة " + key, he: key }, codes: [], kind: "external", magen: {} })),
  subjects: [["math3", "m1", "m2"], ["math5", "m1", "e2"], ["english", "e1", "e2"], ["history", "h1"]].map(([subjectId, ...keys]) => ({
    subjectId, labels: { ar: "مادة " + subjectId, he: subjectId }, units: 3, ...(subjectId.startsWith("math") ? { mainCode: "35" + subjectId[4] + "80" } : {}), components: keys.map(questionnaire => ({ questionnaire, weightPermille: 1000 / keys.length }))
  })),
  tracks: [{ trackId: "main", labels: { ar: "المسار", he: "m" }, slots: [{ slotId: "math", labels: { ar: "الرياضيات", he: "m" }, anyOf: ["math3", "math5"] }] }],
  eligibility: { minUnits: 0, minFiveUnitSubjects: 0, schoolItems: [], atRiskRequiredGrade: null as number | null }
};
const C = compileRuleSet(RULES as never);
const at = (atRiskRequiredGrade: number) => compileRuleSet({ ...RULES, eligibility: { ...RULES.eligibility, atRiskRequiredGrade } } as never);
const graded = (exam: number, magen: number | null = null) => ({ status: "graded", exam, magen });
const magen = (value: number) => ({ status: "not_taken", exam: null, magen: value });
const flagged = (status: string) => ({ status, exam: null, magen: null });
type Given = Record<string, object | object[]>;
const student = (id: string, subjects: string[], given: Given = {}, more: { trackId?: string | null; interventions?: Partial<BagrutIntervention>[]; c?: CompiledRules } = {}): BagrutStudent => {
  const c = more.c || C, plan = { trackId: more.trackId ?? null, subjects, schoolItemsDone: [] };
  const grades = Object.fromEntries(Object.entries(given).map(([key, list]) => [key, (Array.isArray(list) ? list : [list]).map((a, i) => ({ attemptId: "t" + i, ...a }) as BagrutAttempt)]));
  const result = certificateStatus(c, plan, grades);
  return { userId: id, displayName: "طالب " + id, classId: "cA", record: { rev: 1, plan, grades, estimate: null, staffNote: "", interventions: more.interventions }, results: { subjects: Object.fromEntries(result.subjects.map(s => { const own = subjectResult(c, s.subjectId, grades); return [s.subjectId, { standing: s.standing, state: own.state, final: own.final, passed: own.passed, missing: own.missing, required: requiredGrade(c, s.subjectId, grades) }]; })), certificate: result, estimateDisagrees: false } } as unknown as BagrutStudent;
};
const TODAY = "2026-05-01";
const sessions = (...exams: [string, string][]): BagrutSession[] => [{ sessionId: "s1", label: "الصيف", exams: exams.map(([questionnaire, date]) => ({ questionnaire, date })) }];
const said = (s: BagrutStudent, list: BagrutSession[] = [], c = C) => warningsOf(c, s, list, TODAY).map(w => [w.rule, w.text]);
const rows = (...students: BagrutStudent[]) => dashboardRows([{ classId: "cA", name: "يب 01", students } as BagrutHomeroom]);

afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe("BGR49 the rules", () => {
  it("a subject whose pass is out of reach, and a final below the pass mark", () => {
    expect(said(student("a", ["math3"], { m1: graded(5) }))).toEqual([["unreachable", "لا يبلغ النجاح ولو نال 100 في كل ما بقي (أقصى نهائي 53)"]]);
    expect(said(student("a", ["math3"], { m1: graded(50), m2: graded(50) }))).toEqual([["unreachable", "النهائي 50، والنجاح من 55"]]);
  });

  it("a required grade from 75, not from 74; the rule set's own threshold replaces it", () => {
    expect(said(student("a", ["math3"], { m1: graded(34) }))).toEqual([["highRequired", "يلزمه 75 في كل ما بقي كي ينجح"]]);
    expect(said(student("a", ["math3"], { m1: graded(35) }))).toEqual([]);
    expect(said(student("a", ["math3"], { m1: graded(34) }), [], at(90))).toEqual([]);
    expect(said(student("a", ["math3"], { m1: graded(60) }), [], at(40))).toHaveLength(1);
    expect([ruleText(C, "highRequired"), ruleText(at(90), "highRequired")]).toEqual([expect.stringContaining(" 75 "), expect.stringContaining(" 90 ")]);
  });

  it("nothing recorded is never a warning, whatever the threshold; a magen alone is a record", () => {
    expect(said(student("a", ["math3", "english", "history"]), [], at(10))).toEqual([]);
    expect(said(student("a", ["history"], { h1: magen(60) }), [], at(10))).toEqual([["highRequired", expect.stringContaining("يلزمه")]]);
  });

  it.each([["absent", "سُجّل غائبًا"], ["blocked", "علامته محجوبة"], ["suspected", "فيها اشتباه"]])("%s without a grade after it", (status, text) => {
    expect(said(student("a", ["history"], { h1: flagged(status) }))).toEqual([["flagged", "«استمارة h1»: " + text + "، ولا علامة فيها"]]);
    expect(said(student("a", ["math3"], { m1: [flagged(status), graded(80)] }))).toEqual([]);
  });

  it("a magen below the pass mark, while the exam is still ahead", () => {
    expect(said(student("a", ["history"], { h1: magen(54) }))).toEqual([["lowMagen", "«استمارة h1»: المجين 54، ولا علامة امتحان بعد"]]);
    expect(said(student("a", ["history"], { h1: magen(55) }))).toEqual([]);
    expect(said(student("a", ["math3"], { m1: graded(70, 54) }))).toEqual([]);
  });

  it("an exam 20 points below its magen, not 19, of the attempt that counts, while the subject is not passed", () => {
    expect(said(student("a", ["math3"], { m1: graded(60, 80) }))).toEqual([["magenDrop", "«استمارة m1»: الامتحان 60 والمجين 80 (أقل بـ20)"]]);
    expect(said(student("a", ["math3"], { m1: graded(61, 80) }))).toEqual([]);
    expect(said(student("a", ["math3"], { m1: [graded(60, 80), graded(75, 80)] }))).toEqual([]);
    expect(said(student("a", ["math3"], { m1: graded(60, 80), m2: graded(90) }))).toEqual([]);
    expect(said(student("a", ["english"], { e1: graded(60, 80), e2: graded(90) }))).toEqual([]);
  });

  it("another level of a subject he passed is no concern; a second major is", () => {
    const low = { m1: graded(20), m2: graded(100) };
    expect(said(student("a", ["math3", "math5"], low))).toEqual([]);
    expect(said(student("a", ["math5"], low))).toEqual([["highRequired", "يلزمه 89 في كل ما بقي كي ينجح"]]);   // the passed level is not in his plan
    // «math» is one requirement of the track; history is made a second way to fill it, as physics and biology fill «the major».
    const two = compileRuleSet({ ...RULES, tracks: [{ ...RULES.tracks[0], slots: [{ ...RULES.tracks[0].slots[0], anyOf: ["math3", "history"] }] }] } as never);
    expect(said(student("a", ["math3", "history"], { ...low, h1: magen(40) }, { trackId: "main", c: two }), [], two)).toContainEqual(["lowMagen", expect.stringContaining("المجين 40")]);
    expect(said(student("a", ["math3"], { m1: graded(5), m2: graded(100) }))).toEqual([["unreachable", expect.stringContaining("النهائي 53")]]);
  });

  it("two exams of one name are told apart by their numbers", () => {
    const seed = compileRuleSet(SEED_RULE_SET);
    const texts = said(student("a", ["math5"], { "math.35581": magen(20), "math.35582": magen(20) }, { c: seed }), [], seed).filter(w => w[0] === "lowMagen").map(w => w[1]);
    expect(texts).toHaveLength(2); expect(new Set(texts).size).toBe(2);
  });

  it("a questionnaire two subjects share is said once; a record the engine cannot read says nothing; no results, no warning", () => {
    expect(said(student("a", ["math5", "english"], { e2: flagged("absent") }))).toHaveLength(1);
    expect(said(student("a", ["math3"], { m1: { status: "graded", exam: null, magen: null }, m2: flagged("absent") }))).toEqual([]);
    expect(said({ ...student("a", ["math3"], { m1: graded(5) }), results: null })).toEqual([]);
  });
});

describe("BGR49 the exam ahead, the order and what is missing", () => {
  it("the nearest exam still ahead, today included, of what the student waits for", () => {
    const list = sessions(["m1", "2026-04-30"], ["m2", "2026-06-10"], ["m2", "2026-05-31"], ["h1", "2026-05-01"]);
    expect([nextExam(list, ["m1"], TODAY), nextExam(list, ["m1", "m2"], TODAY), nextExam(list, ["h1"], TODAY)]).toEqual([null, { date: "2026-05-31", days: 30 }, { date: "2026-05-01", days: 0 }]);
    // m1 is graded: its next session is not what he waits for.
    expect(warningsOf(C, student("a", ["math3"], { m1: graded(34) }), sessions(["m1", "2026-05-03"], ["m2", "2026-06-10"]), TODAY)[0].exam).toEqual({ date: "2026-06-10", days: 40 });
    // everything is graded and the final is a fail: the next session of any of them is the way to better it.
    expect(warningsOf(C, student("a", ["math3"], { m1: graded(5), m2: graded(5) }), sessions(["m1", "2026-05-03"]), TODAY)[0].exam?.days).toBe(2);
  });

  it("the urgent come first (30 days, not 31), then the heaviest rule, then the highest grade needed", () => {
    const people = [
      student("magen", ["history"], { h1: magen(50) }), student("low", ["math3"], { m1: graded(30) }), student("high", ["math3"], { m1: graded(20) }),
      student("out", ["math3"], { m1: graded(5) }), student("fine", ["math3"], { m1: graded(80) })
    ];
    const order = (h1: string) => warnedStudents(C, rows(...people), sessions(["h1", h1]), TODAY).map(w => [w.student.userId, w.urgent?.days ?? null]);
    expect(order("2026-05-31")).toEqual([["magen", 30], ["out", null], ["high", null], ["low", null]]);
    expect(order("2026-06-01")).toEqual([["out", null], ["high", null], ["low", null], ["magen", null]]);
  });

  it("missing data is apart: nothing to judge by, and an exam whose day passed without a result", () => {
    const people = [student("none", ["math3"]), student("noplan", []), student("absent", ["math3"], { m1: flagged("absent") }), student("done", ["math3"], { m1: graded(80), m2: graded(80) }), student("magen", ["math3"], { m1: magen(80) })];
    const m = missingData(C, rows(...people), sessions(["m1", "2026-04-30"], ["m1", "2026-01-10"], ["m1", "2026-07-01"], ["m2", "2026-05-01"]), TODAY);
    expect(m.unjudged.map(r => r.student.userId)).toEqual(["none", "noplan"]);
    expect(m.past.map(p => [p.questionnaire, p.date, p.next?.date, p.students.map(r => r.student.userId)])).toEqual([["m1", "2026-04-30", "2026-07-01", ["none", "magen"]]]);
  });
});

describe("BGR49 a damaged record", () => {
  it.each([[{ m1: [null] }], [{ m1: {} }]])("%j takes nobody else off the page", grades => {
    const damaged = student("bad", ["math3"]), row = { ...damaged, record: { ...damaged.record, grades } } as unknown as BagrutStudent;
    const people = rows(row, student("none", ["math3"]), student("out", ["math3"], { m1: graded(5) }));
    expect(missingData(C, people, sessions(["m1", "2026-04-30"]), TODAY).unjudged.map(r => r.student.userId)).toEqual(["none"]);
    expect(warnedStudents(C, people, [], TODAY).map(w => w.student.userId)).toEqual(["out"]);
  });
});

describe("BGR49 the screen", () => {
  const A = { classId: "cA", name: "يب 01", students: [student("a1", ["math3"], { m1: graded(5) }), student("a2", ["history"], { h1: magen(50) }, { interventions: [{ interventionId: "i", type: "tutoring", date: "2026-04-01", followUp: null, status: "open" }] }), student("a3", ["math3"])] } as BagrutHomeroom;
  const B = { classId: "cB", name: "يب 02", students: [student("b1", ["math3"], { m1: graded(20, 60) }, { interventions: [{ interventionId: "j", type: "meeting", date: "2026-04-01", followUp: null, status: "done" }] })] } as BagrutHomeroom;
  function Shown({ compiled = C, rooms = [A, B], open = () => {} }: { compiled?: CompiledRules | null; rooms?: BagrutHomeroom[]; open?: (id: string) => void }) {
    const [filter, setFilter] = useState(NO_WARNING_FILTER);
    return <BagrutWarnings compiled={compiled} homerooms={rooms} sessions={sessions(["h1", "2026-05-02"], ["m2", "2026-04-20"])} filter={filter} onFilter={setFilter} onOpenStudent={open} />;
  }
  const people = () => (screen.queryByRole("list", { name: "الطلاب الذين عليهم إنذار" }) ? [...document.querySelectorAll(".eb-bg-warned .eb-bg-student")].map(b => b.textContent) : []);
  const chips = () => within(screen.getByRole("list", { name: "الطلاب بحسب سبب الإنذار" })).getAllByRole("button").map(b => b.textContent);
  const today = () => { vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] }); vi.setSystemTime(new Date(TODAY + "T09:00:00Z")); };

  it("says who, why, when, and what is being done; the exam's day follows the clock", () => {
    today();
    const opened: string[] = [];
    render(<Shown open={id => opened.push(id)} />);
    expect(people()).toEqual(["طالب a2", "طالب a1", "طالب b1"]);
    const [first, second, third] = [...document.querySelectorAll(".eb-bg-warned")].map(li => li.textContent || "");
    expect(first).toContain("عاجل: الامتحان غدًا"); expect(first).toContain("المجين 50"); expect(first).toContain("تدخّل مفتوح: "); expect(first).not.toContain("لا تدخّل");
    expect(second).not.toContain("عاجل"); expect(second).toContain("لا تدخّل مفتوح"); expect(third).toContain("لا تدخّل مفتوح");
    expect(screen.getByRole("status").textContent).toBe("المعروض: 3 من 4 · عاجل: 1");
    fireEvent.click(document.querySelectorAll(".eb-bg-warned .eb-bg-student")[1]);
    expect(opened).toEqual(["a1"]);
    vi.setSystemTime(new Date("2026-05-02T09:00:00Z")); act(() => { vi.advanceTimersByTime(60_000); });
    expect(document.querySelector(".eb-bg-warned")?.textContent).toContain("عاجل: الامتحان اليوم");
  });

  it.each([["2026-05-04", "بعد 3 أيام"], ["2026-05-12", "بعد 11 يومًا"], ["2026-08-09", "بعد 100 يوم ("], ["2026-08-12", "بعد 103 أيام"], ["2026-08-20", "بعد 111 يومًا"]])("the days to %s in correct Arabic", (day, text) => {
    today();
    render(<BagrutWarnings compiled={C} homerooms={[A]} sessions={sessions(["h1", day])} filter={NO_WARNING_FILTER} onFilter={() => {}} onOpenStudent={() => {}} />);
    expect(document.querySelector(".eb-bg-warned-list")?.textContent).toContain(text);
  });

  it("each number is what its button shows, with the class and «no open intervention» already in it", () => {
    today();
    render(<Shown />);
    expect(chips()).toEqual(["3كل الإنذارات", "1لا يبلغ النجاح", "1علامة مطلوبة عالية", "0غياب أو حجب أو اشتباه", "1مجين تحت النجاح", "1هبوط عن المجين"]);
    const low = screen.getByRole("button", { name: "1 مجين تحت النجاح" });
    fireEvent.click(low);
    expect(people()).toEqual(["طالب a2"]);
    fireEvent.click(screen.getByRole("checkbox"));   // he is the one with an open intervention: nobody, never someone else
    expect(people()).toEqual([]);
    expect(chips()[4]).toBe("0مجين تحت النجاح");
    expect(document.body.textContent).toContain("لا طالب بهذا الاختيار الآن.");
    fireEvent.click(screen.getByRole("button", { name: "عرض كل الإنذارات" }));
    expect(document.activeElement?.textContent).toBe("3كل الإنذارات");   // the button pressed is gone: the keyboard is not lost with it
    expect(people()).toHaveLength(3);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "cB" } });
    expect(people()).toEqual(["طالب b1"]);
    expect(chips()[0]).toBe("1كل الإنذارات");
    expect(screen.getByRole("status").textContent).toBe("المعروض: 1 من 1");
  });

  it("missing data is under its own heading and is no warning; without active rules nothing is said", () => {
    today();
    const { rerender } = render(<Shown />);
    const missing = screen.getByRole("region", { name: "بيانات ناقصة (ليست إنذارًا)" });
    expect(missing.textContent).toContain("لا شيء مسجَّل يُحكم به: 1"); expect(within(missing).getAllByText("طالب a3")).toHaveLength(2);
    expect(missing.textContent).toContain("وعلامته غير مسجَّلة: 3");
    rerender(<Shown compiled={null} />);
    expect(screen.getByRole("status").textContent).toContain("لم تُفعَّل قواعد");
    expect(people()).toEqual([]);
    rerender(<Shown rooms={[{ ...A, students: [student("ok", ["math3"], { m1: graded(80), m2: graded(80) })] }]} />);
    expect(document.body.textContent).toContain("لا إنذار الآن بحسب ما هو مسجَّل.");
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("in the page: a tab with its own address, the choice kept while a card is open and dropped with the scope", async () => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    const p = fx.platform();
    p.mem.setJson("platform/classes/cB.json", { ...p.mem.getJson("platform/classes/cB.json"), ownerId: fx.ALIA });
    const { cohortId } = await fx.cohortWithCoordinator(p);
    await fx.activateSeedRules(p, cohortId);
    routeFetch(() => p);
    window.history.replaceState(null, "", "#/bagrut/" + cohortId + "/class/cA/warnings");
    render(<BagrutPage token={p.token[fx.ALIA]} />);
    expect((await screen.findByRole("tab", { name: "الإنذار المبكر" })).getAttribute("aria-selected")).toBe("true");
    const alone = () => (screen.getByRole("checkbox", { name: "من لا تدخّل مفتوح لهم فقط" }) as HTMLInputElement);
    fireEvent.click(alone());
    fireEvent.click(document.querySelector(".eb-bg-warn-names button") as HTMLElement);
    await waitFor(() => expect(document.querySelector(".eb-bg-dashboard")).toBeNull());
    fireEvent.click(await screen.findByRole("button", { name: /رجوع|العودة/ }));
    await waitFor(() => expect(alone().checked).toBe(true));
    const door = screen.getByLabelText("النطاق") as HTMLSelectElement;
    fireEvent.change(door, { target: { value: [...door.options].find(o => !o.selected)!.value } });
    fireEvent.click(await screen.findByRole("tab", { name: "الإنذار المبكر" }));
    expect(alone().checked).toBe(false);
  });
});
