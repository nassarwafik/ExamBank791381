// @vitest-environment happy-dom
/// <reference types="node" />
// BGR14.1 — «بجروتي+»: the READY TRACK of the base weights, and «مسار الصف» (owner request 2026-12-07, design record §28.5).
//   • the seed carries one track: a requirement per compulsory subject (History, Civics, Hebrew, English, mathematics, Arabic) and the
//     major. A failed compulsory subject now stops the certificate («impossible» with the grades on record), where before it only cost
//     units and could leave the student «eligible»;
//   • «مواضيع الصف» puts the whole class on a track in one save; left «كما هو لكل طالب», each student keeps his own.
// Synthetic names and data only.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import { certificateStatus, compileRuleSet } from "../bagrut/engine";
import { SEED_RULE_SET } from "../bagrut/seedRuleSet";
import BagrutPage from "./BagrutPage";
import { classSaveItems } from "./bagrutView";
import type { BagrutStudent } from "./bagrutApi";
import { fx, request, routeFetch, storedRecord, type Json, type Platform } from "./testing/bagrutServer";

const SEED = compileRuleSet(SEED_RULE_SET);
// owner request 2026-12-09/10: physical education is a graded requirement of the ready track (1 unit)
const PLAN = ["history", "civics", "heritage", "hebrew", "english5", "math4", "arabic3", "ict", "ict.project", "physicalEducation"];
const ITEMS = SEED_RULE_SET.eligibility.schoolItems.map(i => i.itemId);
/** Every questionnaire of the plan graded `grade`, except those of `subject` (graded `other`, or left out when null). */
function grades(grade: number, subject?: string, other?: number | null) {
  const out: Record<string, { attemptId: string; status: "graded"; exam: number }[]> = {};
  for (const id of PLAN) for (const part of SEED.subject.get(id)!.components) {
    if (!("questionnaire" in part)) continue;
    const g = id === subject ? other : grade;
    if (g !== null && g !== undefined) out[part.questionnaire] = [{ attemptId: "a", status: "graded", exam: g }];
  }
  return out;
}

describe("BGR14.1 the ready track of the base weights", () => {
  it("everything passed → eligible; a failed History → impossible, named; History not taken → missing, named", () => {
    const status = (g: ReturnType<typeof grades>) => certificateStatus(SEED, { trackId: "main", subjects: PLAN, schoolItemsDone: ITEMS }, g);
    expect(status(grades(80)).status).toBe("eligible");
    const failed = status(grades(80, "history", 40));
    expect([failed.status, failed.reasons]).toEqual(["impossible", [{ kind: "slotUnreachable", slotId: "history", subjectIds: ["history"] }]]);
    const open = status(grades(80, "history", null));
    expect([open.status, open.reasons]).toEqual(["missing", [{ kind: "slotOpen", slotId: "history", subjectId: "history" }]]);
    // a failed subject OUTSIDE the requirements (the ICT project) still only costs its units
    const project = status(grades(80, "ict.project", 40));
    expect([project.status, project.units.earned]).toEqual(["eligible", 26]);                    // 2+2+1+3+5+4+3+5+1 (physical education), the project not counted
  });

  it("BGR17 — «מורשת ודת» is a requirement: failed → impossible, named; not taken → missing, named; passed → eligible", () => {
    const status = (g: ReturnType<typeof grades>) => certificateStatus(SEED, { trackId: "main", subjects: PLAN, schoolItemsDone: ITEMS }, g);
    const failed = status(grades(80, "heritage", 40));
    expect([failed.status, failed.reasons]).toEqual(["impossible", [{ kind: "slotUnreachable", slotId: "heritage", subjectIds: ["heritage"] }]]);
    const open = status(grades(80, "heritage", null));
    expect([open.status, open.reasons]).toEqual(["missing", [{ kind: "slotOpen", slotId: "heritage", subjectId: "heritage" }]]);
    expect(status(grades(80, "heritage", 60)).status).toBe("eligible");
  });

  it("the major is a 5-unit subject: Computer Science 3 alone leaves it unchosen; English and mathematics count at any level", () => {
    const plan = (subjects: string[]) => certificateStatus(SEED, { trackId: "main", subjects, schoolItemsDone: ITEMS }, {}).reasons.filter(r => r.kind === "slotNotChosen").map(r => (r as { slotId: string }).slotId);
    expect(plan(["history", "civics", "heritage", "hebrew", "english3", "math5", "arabic5", "cs", "physicalEducation"])).toEqual(["major"]);
    expect(plan(["history", "civics", "heritage", "hebrew", "english3", "math5", "arabic5", "cs5", "physicalEducation"])).toEqual([]);
    // BGR17: «מורשת ודת» is a requirement too — left out, it is the one requirement not chosen
    expect(plan(["history", "civics", "hebrew", "english3", "math5", "arabic5", "cs5", "physicalEducation"])).toEqual(["heritage"]);
    // owner request 2026-12-09: so is physical education
    expect(plan(["history", "civics", "heritage", "hebrew", "english3", "math5", "arabic5", "cs5"])).toEqual(["physicalEducation"]);
  });

  it("classSaveItems: a track for the whole class changes every student not on it; none given keeps each one's own", () => {
    const st = (userId: string, trackId: string | null, rev: number) => ({ userId, displayName: userId, record: { rev, plan: { trackId, subjects: ["history"], schoolItemsDone: ["x"] }, grades: {} } }) as unknown as BagrutStudent;
    const students = [st("s1", null, 3), st("s2", "main", 5)];
    expect(classSaveItems(SEED, students, {})).toEqual([]);
    expect(classSaveItems(SEED, students, {}, "main")).toEqual([{ studentId: "s1", expectedRev: 3, ops: [{ kind: "plan.set", trackId: "main", subjects: ["history"], schoolItemsDone: ["x"] }] }]);
    expect(classSaveItems(SEED, students, {}, null).map(i => [i.studentId, (i.ops[0] as { trackId: string | null }).trackId])).toEqual([["s2", null]]);
  });
});

const { ALIA } = fx;
const HOMEROOM = { scope: "homeroom", classId: "cA" };
let p: Platform, cohortId: string;
const plan = (studentId: string) => (storedRecord(p, cohortId, studentId) as Json & { plan: { trackId: string | null; subjects: string[]; schoolItemsDone: string[] } }).plan;
const setPlan = (studentId: string, subjects: string[], trackId: string | null) =>
  request(p, p.token[ALIA], "/api/bagrut-records/save", { cohortId, ...HOMEROOM, students: [{ studentId, expectedRev: 0, ops: [{ kind: "plan.set", trackId, subjects, schoolItemsDone: ["socialInvolvement"] }] }] });
const openClassSubjects = async () => {
  render(<BagrutPage token={p.token[ALIA]} />);
  fireEvent.change(await screen.findByLabelText("العرض"), { target: { value: "_class-subjects" } });
  return screen.findByRole("region", { name: /^مواضيع الصف/ });
};

beforeEach(async () => {
  p = fx.platform();
  ({ cohortId } = await fx.cohortWithCoordinator(p));
  // the base weights as the coordinator publishes them: WITH their ready track
  await fx.activateSeedRules(p, cohortId, rules => ({ ...rules, tracks: SEED_RULE_SET.tracks }));
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  routeFetch(() => p);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("BGR14.1 «مسار الصف»: the whole class on a track in one save", () => {
  it("shows how many are on each track; one choice puts every student on it; subjects and school items are kept", async () => {
    await setPlan("s101", ["history", "cs5"], null);
    await setPlan("s102", ["history"], null);
    const panel = await openClassSubjects();
    const select = within(panel).getByLabelText("مسار الصف") as HTMLSelectElement;
    expect(select.value).toBe("_keep");
    expect(panel.textContent).toContain("المواضيع الإلزامية والتخصّص: 0");
    expect(panel.textContent).toContain("بلا مسار: 2");
    fireEvent.change(select, { target: { value: "main" } });
    fireEvent.click(within(panel).getByRole("button", { name: "حفظ مواضيع الصف (2 طلاب)" }));
    expect(await screen.findByText("حُفظت مواضيع 2 طلاب.")).toBeTruthy();
    expect([plan("s101"), plan("s102")]).toEqual([
      { trackId: "main", subjects: ["history", "cs5"], schoolItemsDone: ["socialInvolvement"] },
      { trackId: "main", subjects: ["history"], schoolItemsDone: ["socialInvolvement"] }]);
    expect(storedRecord(p, cohortId, "s201")).toBeFalsy();                                     // another class
    const again = await screen.findByRole("region", { name: /^مواضيع الصف/ });
    expect(again.textContent).toContain("المواضيع الإلزامية والتخصّص: 2");
    expect((within(again).getByLabelText("مسار الصف") as HTMLSelectElement).value).toBe("_keep");
  });

  it("«كما هو لكل طالب» changes no track; «تراجع» forgets the choice", async () => {
    await setPlan("s101", ["history"], "main");
    await setPlan("s102", ["history"], null);
    const panel = await openClassSubjects();
    const select = within(panel).getByLabelText("مسار الصف") as HTMLSelectElement;
    fireEvent.change(select, { target: { value: "_none" } });
    expect(within(panel).getByRole("button", { name: "حفظ مواضيع الصف (1 طالب)" })).toBeTruthy();    // s101 only: s102 is on none already
    fireEvent.click(within(panel).getByRole("button", { name: "تراجع" }));
    expect(select.value).toBe("_keep");
    expect((within(panel).getByRole("button", { name: /^حفظ مواضيع الصف/ }) as HTMLButtonElement).disabled).toBe(true);
    expect([plan("s101").trackId, plan("s102").trackId]).toEqual(["main", null]);
  });
});
