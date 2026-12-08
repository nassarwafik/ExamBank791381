// @vitest-environment happy-dom
/// <reference types="node" />
// BGR18 — «بجروتي+»: a class's grades from a JSON file (owner request 2026-12-08, design record §32). The file only FILLS the sheet's
// unsaved cells; the save is the sheet's own. What cannot be applied is reported, never guessed. Synthetic names and data only.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import { compileRuleSet } from "../bagrut/engine";
import { SEED_RULE_SET } from "../bagrut/seedRuleSet";
import BagrutPage from "./BagrutPage";
import type { BagrutAttempt, BagrutStudent } from "./bagrutApi";
import { GRADES_JSON_MAX_BYTES, applyGradesJson, gradesTemplate, issueText, parseGradesJson, type JsonStudent } from "./bagrutJsonGrades";
import { draftKey } from "./bagrutView";
import { fx, request, routeFetch, storedRecord, type Json, type Platform } from "./testing/bagrutServer";

const C = compileRuleSet(SEED_RULE_SET);
const attempt = (exam: number | null, extra: Partial<BagrutAttempt> = {}): BagrutAttempt => ({ attemptId: "a" + Math.random().toString(36).slice(2), status: "graded", exam, magen: null, sessionId: null, ...extra });
const student = (userId: string, displayName: string, subjects: string[], grades: Record<string, BagrutAttempt[]> = {}): BagrutStudent => ({
  userId, displayName, classId: "cA", results: null,
  record: { rev: 1, plan: { trackId: null, subjects, schoolItemsDone: [] }, grades, estimate: null, staffNote: "" }
});
const parsed = (students: unknown[]): JsonStudent[] => {
  const r = parseGradesJson(JSON.stringify({ format: "bagrut-grades", version: 1, students }));
  if (!r.ok) throw new Error(r.error);
  return r.students;
};

describe("BGR18 reading the file", () => {
  it("refuses what is not a grades file, with the reason; accepts a bare list and a byte-order mark", () => {
    const err = (text: string) => { const r = parseGradesJson(text); return r.ok ? "" : r.error; };
    expect(err("{")).toBe("الملف ليس JSON صالحًا.");
    expect(err("{\"format\":\"other\",\"students\":[]}")).toBe("صيغة الملف ليست \"bagrut-grades\".");
    expect(err("{\"version\":2,\"students\":[]}")).toBe("إصدار الملف غير مدعوم (المدعوم: 1).");
    expect(err("{\"grades\":{}}")).toBe("الملف لا يحوي قائمة طلاب (\"students\").");
    expect(err("42")).toBe("الملف لا يحوي قائمة طلاب (\"students\").");
    expect(err("[{\"grades\":{}}]")).toBe("الطالب رقم 1 في الملف بلا اسم (\"name\") ولا معرّف (\"id\").");
    expect(err("[{\"name\":\"x\",\"grades\":[1]}]")).toBe("علامات الطالب رقم 1 ليست كائنًا (\"grades\").");
    expect(err("[7]")).toBe("الطالب رقم 1 في الملف ليس كائنًا.");
    expect(err(" ".repeat(GRADES_JSON_MAX_BYTES + 1))).toBe("الملف أكبر من الحد المسموح (1 ميغابايت).");
    const ok = parseGradesJson("﻿[{\"name\":\" سارة \",\"grades\":{\"23283\":78,\"cs.ext5\":{\"exam\":\"70\",\"magen\":85},\"x\":true}}]");
    expect(ok).toEqual({ ok: true, students: [{ id: null, name: "سارة", grades: [
      { ref: "23283", value: { exam: "78", magen: null } }, { ref: "cs.ext5", value: { exam: "70", magen: "85" } }, { ref: "x", value: { exam: "?", magen: null } }] }] });
  });
});

describe("BGR18 applying the file to a class", () => {
  const sara = student("u1", "سارة تجريبية", ["history", "cs5"]);
  const ahmad = student("u2", "أحمد تجريبي", ["history"], { "history.ext1": [attempt(60)] });

  it("a student by name (with or without hamza) or by id; a questionnaire by a number or its key; a status word; a magen", () => {
    const r = applyGradesJson(C, [sara, ahmad], parsed([
      { name: "احمد  تجريبي", grades: { "23283": 78, "history.ext2": "غائب" } },
      { id: "u1", grades: { "899271": { exam: 70, magen: 85 }, "cs.ext": 66, "history.ext1": null } }
    ]), {});
    expect(r.drafts).toEqual({
      [draftKey("u2", "history.alt")]: "78", [draftKey("u2", "history.ext2")]: "غائب",
      [draftKey("u1", "cs.ext5")]: "70", [draftKey("u1", "cs.ext5", "magen")]: "85", [draftKey("u1", "cs.ext")]: "66"
    });
    expect([r.cells, r.students, r.unchanged, r.issues]).toEqual([5, 2, 0, []]);
  });

  it("everything it cannot apply is reported, and nothing of it reaches the sheet", () => {
    const twice = student("u3", "سارة تجريبية", ["history"]);
    const several = student("u4", "ليلى تجريبية", ["history"], { "history.alt": [attempt(40), attempt(70)] });
    const r = applyGradesJson(C, [sara, ahmad, twice, several], parsed([
      { name: "غير موجود", grades: { "23283": 70 } },
      { name: "سارة تجريبية", grades: { "23283": 70 } },                       // two students of that name
      { id: "nobody", grades: {} },
      { name: "أحمد تجريبي", grades: { "99999": 70, "35381": 80, "history.alt": 101, "history.ext2": "abc", "history.ext1": { exam: 70, magen: 90 } } },
      { name: "أحمد تجريبي", grades: { "23283": 90 } },                         // the same student again
      { name: "ليلى تجريبية", grades: { "23283": 80 } },
      // the same cell by a number and by its key: neither is applied (JSON lists number keys first, whatever the file's order)
      { id: "u1", grades: { "cs.ext": 55.5, "23283": 70, "history.alt": 71, "cs.ext5": { exam: "غائب", magen: 80 } } }
    ]), {});
    expect(r.drafts).toEqual({});
    expect([r.cells, r.students]).toEqual([0, 0]);
    expect(r.issues).toEqual([
      { kind: "studentUnknown", student: "غير موجود" },
      { kind: "studentAmbiguous", student: "سارة تجريبية" },
      { kind: "studentUnknown", student: "nobody" },
      { kind: "notStudied", student: "أحمد تجريبي", ref: "35381" },
      { kind: "questionnaireUnknown", student: "أحمد تجريبي", ref: "99999" },
      { kind: "valueInvalid", student: "أحمد تجريبي", ref: "history.alt", value: "101" },
      { kind: "valueInvalid", student: "أحمد تجريبي", ref: "history.ext2", value: "abc" },
      { kind: "magenNotAllowed", student: "أحمد تجريبي", ref: "history.ext1" },
      { kind: "studentTwice", student: "أحمد تجريبي" },
      { kind: "severalAttempts", student: "ليلى تجريبية", ref: "23283" },
      { kind: "cellTwice", student: "سارة تجريبية", ref: "23283" },
      { kind: "valueInvalid", student: "سارة تجريبية", ref: "cs.ext", value: "55.5" },
      { kind: "cellTwice", student: "سارة تجريبية", ref: "history.alt" },
      { kind: "magenWithStatus", student: "سارة تجريبية", ref: "cs.ext5" }
    ]);
    expect(issueText(C, r.issues[3])).toBe("أحمد تجريبي · «35381» (מתמטיקה 3 יח\"ל (הערכה חיצונית)): ليست من مواضيع الطالب");
    expect(issueText(C, r.issues[1])).toContain("استعمل المعرّف");
    expect(issueText(C, r.issues[10])).toBe("سارة تجريبية · «23283» (היסטוריה (הערכה חלופית)): الاستمارة نفسها وردت أكثر من مرة للطالب نفسه؛ لم تُطبَّق");
  });

  it("a file of every level: each student takes the level he learns, the others are counted apart", () => {
    const three = student("u5", "طالب ثلاث", ["math3"]), five = student("u6", "طالب خمس", ["math5"]);
    const levels = { "35381": 70, "35382": 72, "35183": 74, "35481": 76, "35482": 78, "35581": 80, "35582": 82 };
    const r = applyGradesJson(C, [three, five], parsed([{ name: "طالب ثلاث", grades: levels }, { name: "طالب خمس", grades: levels }]), {});
    expect(Object.keys(r.drafts).sort()).toEqual([draftKey("u5", "math.35183"), draftKey("u5", "math.35381"), draftKey("u5", "math.35382"), draftKey("u6", "math.35581"), draftKey("u6", "math.35582")].sort());
    expect(r.issues.map(i => i.kind)).toEqual(Array(4 + 5).fill("notStudied"));
  });

  it("a number two questionnaires of the student share is refused, not guessed", () => {
    const c = compileRuleSet({ ...SEED_RULE_SET, questionnaires: SEED_RULE_SET.questionnaires.map(q => (q.key === "history.ext1" ? { ...q, codes: [...q.codes, "23283"] } : q)) });
    const r = applyGradesJson(c, [ahmad], parsed([{ name: "أحمد تجريبي", grades: { "23283": 70, "history.alt": 71 } }]), {});
    expect(r.issues).toEqual([{ kind: "questionnaireAmbiguous", student: "أحمد تجريبي", ref: "23283" }]);
    expect(r.drafts).toEqual({ [draftKey("u2", "history.alt")]: "71" });
  });

  it("the file's value wins over a typed cell; a value already stored puts nothing in the sheet (and takes back a typed one)", () => {
    const typed = { [draftKey("u2", "history.ext1")]: "99", [draftKey("u2", "history.ext2")]: "50", [draftKey("u1", "history.alt")]: "44" };
    const r = applyGradesJson(C, [sara, ahmad], parsed([{ name: "أحمد تجريبي", grades: { "history.ext1": 60, "history.ext2": 65 } }]), typed);
    expect(r.drafts).toEqual({ [draftKey("u2", "history.ext2")]: "65", [draftKey("u1", "history.alt")]: "44" });
    expect([r.cells, r.unchanged]).toEqual([1, 1]);
  });

  it("the template: the class's students with their ids and their subjects' questionnaires; read back unchanged, it changes nothing", () => {
    const ziad = student("u7", "زياد تجريبي", ["history", "cs5"], { "history.ext1": [attempt(60)], "history.ext2": [attempt(null, { status: "absent" })], "cs.ext5": [attempt(70, { magen: 85 })] });
    const t = gradesTemplate(C, "الثاني عشر 1", [ziad]) as { format: string; version: number; class: string; questionnaires: Record<string, string>; students: { id: string; name: string; grades: Record<string, unknown> }[] };
    expect([t.format, t.version, t.class]).toEqual(["bagrut-grades", 1, "الثاني عشر 1"]);
    expect(t.students).toEqual([{ id: "u7", name: "زياد تجريبي", grades: {
      "history.ext1": 60, "history.ext2": "غائب", "history.alt": null, "cs.ext": null, "cs.alt": null, "cs.ext5": { exam: 70, magen: 85 } } }]);
    expect(t.questionnaires["cs.ext5"]).toBe("מדעי המחשב 5 יח\"ל (הערכה חיצונית) · 899271 · مع مجين");
    expect(Object.keys(t.questionnaires).sort()).toEqual(["cs.alt", "cs.ext", "cs.ext5", "history.alt", "history.ext1", "history.ext2"]);
    const back = parseGradesJson(JSON.stringify(t));
    if (!back.ok) throw new Error(back.error);
    const r = applyGradesJson(C, [ziad], back.students, {});
    expect([r.drafts, r.cells, r.unchanged, r.issues]).toEqual([{}, 0, 4, []]);
  });
});

const { ALIA } = fx;
const HOMEROOM = { scope: "homeroom", classId: "cA" };
let p: Platform, cohortId: string;
const save = (studentId: string, expectedRev: number, ops: Json[]) =>
  request(p, p.token[ALIA], "/api/bagrut-records/save", { cohortId, ...HOMEROOM, students: [{ studentId, expectedRev, ops }] });
const plan = (subjects: string[]) => ({ kind: "plan.set", trackId: null, subjects, schoolItemsDone: [] });
type Stored = Json & { grades: Record<string, { status: string; exam: number | null; magen: number | null }[]> };
const jsonFile = (body: unknown, name = "علامات.json") => new File([JSON.stringify(body)], name, { type: "application/json" });

beforeEach(async () => {
  p = fx.platform();
  ({ cohortId } = await fx.cohortWithCoordinator(p));
  await fx.activateSeedRules(p, cohortId);
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  routeFetch(() => p);
  await save("s101", 0, [plan(["history", "cs5"])]);
  await save("s102", 0, [plan(["history"])]);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("BGR18 the class sheet reads a JSON file", () => {
  it("the file fills the cells (nothing is saved yet); the report lists what it could not; the save bar saves them", async () => {
    render(<BagrutPage token={p.token[ALIA]} />);
    const sheet = await screen.findByRole("region", { name: /^إدخال علامات كل المواد: / });
    const before = p.mem.getJson("platform/bagrut/data/" + cohortId + "/students/s101.json");
    fireEvent.change(screen.getByLabelText("إدخال علامات الصف من ملف JSON"), { target: { files: [jsonFile({ format: "bagrut-grades", version: 1, students: [
      { name: "طالب تجريبي 101", grades: { "23283": 78, "899271": { exam: 70, magen: 85 }, "35381": 60 } },
      { name: "طالب تجريبي 102", grades: { "history.ext1": "غائب", "history.ext2": 150 } },
      { name: "طالب غير موجود", grades: { "23283": 70 } }
    ] })] } });
    const report = await screen.findByRole("region", { name: "نتيجة ملف JSON" });
    expect(within(report).getByRole("status").textContent).toBe("من الملف علامات.json: 4 خانة لـ2 طلاب في الجدول، غير محفوظة بعد: راجعها ثم اضغط «حفظ العلامات».");
    expect(within(report).getByText("لم يُطبَّق (2)")).toBeTruthy();
    expect(within(report).getByText("«طالب غير موجود»: لا يوجد طالب بهذا الاسم أو المعرّف في هذا الصف")).toBeTruthy();
    expect(within(report).getByText("طالب تجريبي 102 · «history.ext2» (היסטוריה (הערכה חיצונית) 2): «150» ليست علامة 0–100 ولا كلمة حالة")).toBeTruthy();
    expect(within(report).getByText("1 علامة لمواضيع لا يدرسها الطالب لم تُطبَّق")).toBeTruthy();
    // in the sheet, as typed cells — and nothing stored yet
    const cell = (who: string, q: string) => within(sheet).getByLabelText("علامة " + who + " في «" + q + "»") as HTMLInputElement;
    expect([cell("طالب تجريبي 101", "היסטוריה (הערכה חלופית)").value, cell("طالب تجريبي 101", "מדעי המחשב 5 יח\"ל (הערכה חיצונית)").value, cell("طالب تجريبي 102", "היסטוריה (הערכה חיצונית) 1").value]).toEqual(["78", "70", "غائب"]);
    expect((cell("طالب تجريبي 101", "מדעי המחשב 5 יח\"ל (הערכה חיצונית)").closest("td") as HTMLElement).textContent).toContain("مجين 85");
    expect(p.mem.getJson("platform/bagrut/data/" + cohortId + "/students/s101.json")).toEqual(before);
    fireEvent.click(screen.getByRole("button", { name: "حفظ العلامات (3)" }));   // exam and magen of one questionnaire are one save
    expect(await screen.findByText("حُفظت علامات 2 طلاب.")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "نتيجة ملف JSON" })).toBeNull();
    const r101 = storedRecord(p, cohortId, "s101") as Stored, r102 = storedRecord(p, cohortId, "s102") as Stored;
    expect([r101.grades["history.alt"][0].exam, r101.grades["cs.ext5"][0].exam, r101.grades["cs.ext5"][0].magen, r102.grades["history.ext1"][0].status]).toEqual([78, 70, 85, "absent"]);
    expect(r101.grades["math.35381"]).toBeUndefined();
  });

  it("a file that is not a grades file is refused with its reason and changes nothing", async () => {
    render(<BagrutPage token={p.token[ALIA]} />);
    await screen.findByRole("region", { name: /^إدخال علامات كل المواد: / });
    fireEvent.change(screen.getByLabelText("إدخال علامات الصف من ملف JSON"), { target: { files: [new File(["not json"], "x.json")] } });
    expect((await screen.findByRole("alert")).textContent).toBe("الملف ليس JSON صالحًا.");
    expect(screen.queryByRole("region", { name: "حفظ العلامات" })).toBeNull();
  });

  it("«تنزيل قالب JSON» gives the class as a grades file", async () => {
    await save("s102", 1, [{ kind: "grade.set", questionnaire: "history.ext1", status: "graded", exam: 64, magen: null, sessionId: null }]);
    const blobs: Blob[] = [];
    vi.spyOn(URL, "createObjectURL").mockImplementation(b => { blobs.push(b as Blob); return "blob:x"; });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    const clicked: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { clicked.push(this.download); });
    render(<BagrutPage token={p.token[ALIA]} />);
    await screen.findByRole("region", { name: /^إدخال علامات كل المواد: / });
    fireEvent.click(screen.getByRole("button", { name: "تنزيل قالب JSON" }));
    expect(clicked).toHaveLength(1);
    expect(clicked[0]).toMatch(/^علامات .+\.json$/);
    const t = JSON.parse(await blobs[0].text()) as { format: string; students: { id: string; name: string; grades: Record<string, unknown> }[] };
    expect(t.format).toBe("bagrut-grades");
    expect(t.students.map(s => [s.id, s.name, Object.keys(s.grades).length])).toEqual([["s101", "طالب تجريبي 101", 6], ["s102", "طالب تجريبي 102", 3]]);
    expect(t.students[1].grades["history.ext1"]).toBe(64);
  });
});
