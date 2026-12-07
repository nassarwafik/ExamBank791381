// @vitest-environment happy-dom
/// <reference types="node" />
// BGR12 — «بجروتي+»: a subject for SOME students of a class, and one level per student of a subject learnt at several levels (owner
// decision 2026-12-06, design record §26). The pure helpers, the seed's Computer Science levels, and the REAL page against the REAL
// handlers on the in-memory store (synthetic names and synthetic data only):
//   • levels are found from the Ministry main numbers (35380 / 35480 / 35580); a project (899589) or a thesis is not a level;
//   • «اختيار الطلاب» gives a subject to the students ticked and to no one else;
//   • a level is chosen for the whole class or student by student; choosing one drops the student's other levels of that subject;
//   • a record from before with two levels says so, and choosing one level repairs it;
//   • Computer Science: 3 units = the brief's 70 % + 30 %; 5 units = 899371 30 % + 899373 30 % + 899271 40 % (BGR14, the school's
//     corrected table — before it, 60 % of the 3-unit grade + 40 % of 899271).
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, waitFor } from "@testing-library/react";
import { compileRuleSet, subjectResult, type RuleSet } from "../bagrut/engine";
import { SEED_RULE_SET } from "../bagrut/seedRuleSet";
import BagrutPage from "./BagrutPage";
import { changeLevel, changeSubject, classSaveItems, levelFamilies } from "./bagrutView";
import type { BagrutStudent } from "./bagrutApi";
import { fx, request, routeFetch, storedRecord, type Json, type Platform } from "./testing/bagrutServer";

const SEED = compileRuleSet(SEED_RULE_SET);
const graded = (exam: number) => [{ attemptId: "a", status: "graded" as const, exam }];

describe("BGR12 levels of a subject, from the Ministry main numbers", () => {
  it("the seed's levels: Arabic, English, mathematics and Computer Science — never a project or a thesis", () => {
    expect(levelFamilies(SEED).map(f => [f.name, f.members])).toEqual([
      ["ערבית", ["arabic3", "arabic5"]],
      ["אנגלית", ["english3", "english4", "english5"]],
      ["מתמטיקה", ["math3", "math4", "math5"]],
      ["מדעי המחשב", ["cs", "cs5"]]
    ]);
    const all = levelFamilies(SEED).flatMap(f => f.members);
    for (const id of ["cs.project", "health", "health.project", "agriculture", "agriculture.thesis", "hebrew", "history"]) expect(all).not.toContain(id);
    // BGR14 moved the Computer Science project to 883589; a project numbered on its subject's root (899589, as before) is still no level
    const old = compileRuleSet({ ...SEED_RULE_SET, subjects: SEED_RULE_SET.subjects.map(sub => (sub.subjectId === "cs.project" ? { ...sub, mainCode: "899589" } : sub)) });
    expect(levelFamilies(old).find(f => f.name === "מדעי המחשב")?.members).toEqual(["cs", "cs5"]);
  });

  it("two subjects with the same main number, or none at all, are never guessed into levels", () => {
    const rules = (patch: (s: RuleSet["subjects"][number]) => RuleSet["subjects"][number]): RuleSet => ({ ...SEED_RULE_SET, subjects: SEED_RULE_SET.subjects.map(patch) });
    expect(levelFamilies(compileRuleSet(rules(s => (s.subjectId === "math4" ? { ...s, mainCode: "35380" } : s)))).map(f => f.name)).not.toContain("מתמטיקה");
    expect(levelFamilies(compileRuleSet(rules(s => { const { mainCode: _drop, ...rest } = s; return rest; })))).toEqual([]);
  });

  it("taking a level drops the student's other levels; «none» drops them all; a subject alone touches nothing else", () => {
    const families = levelFamilies(SEED), math = families.find(f => f.name === "מתמטיקה")!;
    let changes = changeSubject({}, ["s1"], "math5", true, families);
    expect(changes).toEqual({ s1: { math5: true, math3: false, math4: false } });
    changes = changeLevel(changes, ["s1", "s2"], math, null);
    expect(changes).toEqual({ s1: { math3: false, math4: false, math5: false }, s2: { math3: false, math4: false, math5: false } });
    expect(changeSubject({}, ["s1"], "history", true, families)).toEqual({ s1: { history: true } });
  });

  it("the save: only the students whose plan changes, in the rule set's order, the track and school items kept, the revision sent", () => {
    const families = levelFamilies(SEED), math = families.find(f => f.name === "מתמטיקה")!;
    const st = (userId: string, subjects: string[], rev: number): BagrutStudent => ({ userId, displayName: userId, record: { rev, plan: { trackId: "t1", subjects, schoolItemsDone: ["pe"] }, grades: {} } } as unknown as BagrutStudent);
    const students = [st("s1", ["history", "math3"], 4), st("s2", ["math4", "history"], 7)];
    const items = classSaveItems(SEED, students, changeLevel({}, ["s1", "s2"], math, "math4"));
    expect(items).toEqual([{ studentId: "s1", expectedRev: 4, ops: [{ kind: "plan.set", trackId: "t1", subjects: ["history", "math4"], schoolItemsDone: ["pe"] }] }]);
  });

  it("Computer Science: 3 units is 70 % + 30 %; 5 units is 30 % + 30 % + 40 % of 899271 (BGR14)", () => {
    const grades = { "cs.ext": graded(80), "cs.alt": graded(90), "cs.ext5": graded(70) };
    expect(subjectResult(SEED, "cs", grades).final).toBe(83);                                    // 56 + 27
    expect(subjectResult(SEED, "cs5", grades).final).toBe(79);                                   // 24 + 27 + 28
    expect(subjectResult(SEED, "cs5", { "cs.ext": graded(80), "cs.alt": graded(90) }).state).toBe("incomplete");
    expect([SEED.subject.get("cs")!.units, SEED.subject.get("cs5")!.units]).toEqual([3, 5]);
  });
});

const { ALIA } = fx;
const HOMEROOM = { scope: "homeroom", classId: "cA" };
const S101 = "طالب تجريبي 101", S102 = "طالب تجريبي 102";
let p: Platform, cohortId: string;
const record = (studentId: string) => storedRecord(p, cohortId, studentId) as Json & { rev: number; plan: { trackId: string | null; subjects: string[] } };
const setPlan = (studentId: string, expectedRev: number, subjects: string[], trackId: string | null = null) =>
  request(p, p.token[ALIA], "/api/bagrut-records/save", { cohortId, ...HOMEROOM, students: [{ studentId, expectedRev, ops: [{ kind: "plan.set", trackId, subjects, schoolItemsDone: [] }] }] });
const openClassSubjects = async () => {
  render(<BagrutPage token={p.token[ALIA]} />);
  fireEvent.change(await screen.findByLabelText("العرض"), { target: { value: "_class-subjects" } });
  return screen.findByRole("region", { name: /^مواضيع الصف/ });
};

beforeEach(async () => {
  p = fx.platform();
  ({ cohortId } = await fx.cohortWithCoordinator(p));
  await fx.activateSeedRules(p, cohortId);
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  routeFetch(() => p);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("BGR12 the subjects of a class: some students, one level each", () => {
  it("«اختيار الطلاب»: the subject goes to the students ticked and to no one else; the others keep their own", async () => {
    await setPlan("s101", 0, ["history"], "ict");
    await setPlan("s102", 0, ["history", "heritage"]);
    const panel = await openClassSubjects();
    fireEvent.click(within(panel).getByRole("button", { name: /^اختيار طلاب «פרויקט מדעי המחשב» \(0 من 2\)/ }));
    const pick = within(panel).getByRole("group", { name: "طلاب «פרויקט מדעי המחשב»" });
    fireEvent.click(within(pick).getByLabelText("«פרויקט מדעי המחשב» — " + S101));
    expect(within(pick).getByText(/1 من 2/)).toBeTruthy();
    expect(within(panel).getByRole("button", { name: /^اختيار طلاب «פרויקט מדעי המחשב» \(1 من 2 \(تغيّر\)\)/ })).toBeTruthy();
    fireEvent.click(within(panel).getByRole("button", { name: "حفظ مواضيع الصف (1 طالب)" }));
    expect(await screen.findByText("حُفظت مواضيع 1 طالب.")).toBeTruthy();
    expect(record("s101").plan).toMatchObject({ trackId: "ict", subjects: ["history", "cs.project"] });
    expect(record("s102").plan.subjects).toEqual(["history", "heritage"]);                       // untouched
    expect(record("s201")).toBeFalsy();                                                          // another class
  });

  it("levels: one level for the whole class, then student by student; the other levels of that subject are dropped", async () => {
    await setPlan("s101", 0, ["history", "math3"]);
    await setPlan("s102", 0, ["english3"]);
    const panel = await openClassSubjects();
    // the subjects with levels are one row each, not a tick per level
    expect(within(panel).queryByLabelText("«מתמטיקה 4 יח\"ל» لكل طلاب الصف")).toBeNull();
    fireEvent.change(within(panel).getByLabelText("مستوى «מתמטיקה» لكل طلاب الصف"), { target: { value: "math4" } });
    fireEvent.click(within(panel).getByRole("button", { name: "توزيع طلاب «מתמטיקה» على المستويات" }));
    const levels = within(panel).getByRole("group", { name: "مستويات «מתמטיקה»" });
    const of = (name: string) => within(levels).getByLabelText("مستوى «מתמטיקה» — " + name) as HTMLSelectElement;
    expect([of(S101).value, of(S102).value]).toEqual(["math4", "math4"]);
    fireEvent.change(of(S101), { target: { value: "math5" } });
    // Computer Science at 5 units for one student only
    fireEvent.click(within(panel).getByRole("button", { name: "توزيع طلاب «מדעי המחשב» على المستويات" }));
    fireEvent.change(within(panel).getByLabelText("مستوى «מדעי המחשב» — " + S102), { target: { value: "cs5" } });
    fireEvent.click(within(panel).getByRole("button", { name: "حفظ مواضيع الصف (2 طلاب)" }));
    expect(await screen.findByText("حُفظت مواضيع 2 طلاب.")).toBeTruthy();
    expect(record("s101").plan.subjects).toEqual(["history", "math5"]);                           // math3 dropped, math5 taken
    expect(record("s102").plan.subjects).toEqual(["english3", "math4", "cs5"]);                   // English kept
  });

  it("a record from before with two levels says so; choosing one level keeps that one alone; «—» takes the subject away", async () => {
    await setPlan("s101", 0, ["math3", "math5"]);
    await setPlan("s102", 0, ["arabic3"]);
    const panel = await openClassSubjects();
    fireEvent.click(within(panel).getByRole("button", { name: "توزيع طلاب «מתמטיקה» على المستويات" }));
    const math = within(panel).getByLabelText("مستوى «מתמטיקה» — " + S101) as HTMLSelectElement;
    expect(math.value).toBe("_mixed");
    expect(math.selectedOptions[0].textContent).toBe("أكثر من مستوى");
    fireEvent.change(math, { target: { value: "math5" } });
    fireEvent.click(within(panel).getByRole("button", { name: "توزيع طلاب «ערבית» على المستويات" }));
    fireEvent.change(within(panel).getByLabelText("مستوى «ערבית» — " + S102), { target: { value: "_none" } });
    fireEvent.click(within(panel).getByRole("button", { name: "حفظ مواضيع الصف (2 طلاب)" }));
    expect(await screen.findByText("حُفظت مواضيع 2 طلاب.")).toBeTruthy();
    expect(record("s101").plan.subjects).toEqual(["math5"]);
    expect(record("s102").plan.subjects).toEqual([]);
    await waitFor(() => expect(within(panel).getByRole("button", { name: /^حفظ مواضيع الصف/ }).hasAttribute("disabled")).toBe(true));
  });
});
