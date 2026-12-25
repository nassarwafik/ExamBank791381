// BGR52 — what «المهام والمواعيد» lists, and how the number on the button is said (design record §64). Pure.
import { describe, it, expect } from "vitest";
import type { BagrutHomeroom, BagrutIntervention, TaskStaff } from "./bagrutApi";
import { alertsText } from "./bagrutEntry";
import { canEditTask, openByState, recentOutcomes, responsibleName, responsibleOf, staffOf, taskDayText, taskRows } from "./bagrutTasks";
import { changeValueText } from "./bagrutText";

const TODAY = "2026-12-24";
let n = 0;
const task = (extra: Partial<BagrutIntervention> = {}): BagrutIntervention => ({ interventionId: "iv_" + ++n, type: "meeting", date: "2026-12-01", followUp: TODAY, status: "open", createdAt: "", createdBy: "me", ...extra });
const room = (classId: string, ...students: [string, BagrutIntervention[]][]): BagrutHomeroom => ({ classId, name: "صف " + classId, students: students.map(([userId, interventions]) => ({ userId, displayName: "طالب " + userId, classId, results: null, record: { rev: 3, plan: { trackId: null, subjects: [], schoolItemsDone: [] }, grades: {}, estimate: null, staffNote: "", interventions } })) });

describe("BGR52 the tasks listed", () => {
  it("by late, today, ahead and undated; the high priority first, then the nearest day, then the name; a finished one is not open", () => {
    const rows = taskRows([room("a", ["b", [task({ followUp: "2026-12-20" }), task({ followUp: null }), task({ status: "done" })]], ["a", [task({ followUp: "2026-12-20" }), task({ followUp: "2026-12-10" }), task({ followUp: "2026-12-23", priority: "high" }), task(), task({ followUp: "2026-12-25" })]])]);
    expect(openByState(rows, TODAY).map(g => [g.state, g.rows.map(r => r.studentId + " " + r.task.followUp)])).toEqual([
      ["late", ["a 2026-12-23", "a 2026-12-10", "a 2026-12-20", "b 2026-12-20"]], ["today", ["a " + TODAY]], ["ahead", ["a 2026-12-25"]], ["undated", ["b null"]]]);
    expect(rows[0]).toMatchObject({ rev: 3, className: "صف a", classIds: ["a"] });
  });
  it("a student in two classes of the layer has each task once", () => {
    const shared = [task(), task()];
    expect(taskRows([room("a", ["s", shared]), room("b", ["s", shared], ["t", [task()]])]).map(r => [r.studentId, r.classIds, r.className])).toEqual([["s", ["a", "b"], "صف a، صف b"], ["s", ["a", "b"], "صف a، صف b"], ["t", ["b"], "صف b"]]);
  });
  it("the day in words", () => {
    expect([null, TODAY, "2026-12-25", "2026-12-29", "2026-12-23", "2026-12-22", "2026-12-19", "2026-12-04"].map(followUp => taskDayText(task({ followUp }), TODAY)))
      .toEqual(["بلا موعد", "اليوم", "غدًا", "بعد 5 أيام", "متأخّرة يومًا واحدًا", "متأخّرة يومين", "متأخّرة 5 أيام", "متأخّرة 20 يومًا"]);
  });
  it("the outcomes of the last thirty days, by the school's day; one closed without an outcome is counted apart", () => {
    const done = (closedAt: string, outcome?: BagrutIntervention["outcome"]) => task({ status: "done", closedAt, outcome });
    const rows = taskRows([room("a", ["s", [done("2026-12-24T08:00:00Z", "improved"), done("2026-11-25T08:00:00Z", "improved"), done("2026-11-24T22:30:00Z", "more"), done("2026-11-24T08:00:00Z", "more"), done("2026-12-01T08:00:00Z", null), task()]])]);
    expect(recentOutcomes(rows, TODAY)).toEqual({ total: 4, by: { improved: 2, unchanged: 0, more: 1, notDone: 0 }, unsaid: 1 });
  });
});

describe("BGR52 who", () => {
  const staff: TaskStaff[] = [{ accountId: "c", displayName: "المركّز", coordinator: true, classIds: [] }, { accountId: "me", displayName: "المربّية", coordinator: false, classIds: ["a"] }, { accountId: "o", displayName: "آخر", coordinator: false, classIds: ["b"] }];
  it("a class's own teacher and the coordinators; «أنت»; whoever left is said to have left; an old task is its author's", () => {
    expect(staffOf(staff, ["a"]).map(s => s.accountId)).toEqual(["c", "me"]);
    expect(staffOf(staff, ["a", "b"]).map(s => s.accountId)).toEqual(["c", "me", "o"]);   // a student in two classes of the layer
    expect([task({ assignee: "c" }), task({ assignee: "me" }), task(), task({ assignee: "o" })].map(t => responsibleName(responsibleOf(t), "me", staffOf(staff, ["a"]), "layer"))).toEqual(["المركّز", "أنت", "أنت", "لم يعد مسؤولًا هنا"]);
    expect(responsibleName("o", "me", staffOf(staff, ["a"]), "homeroom")).toBe("مسؤول من خارج هذا الصف");   // a class's view reads no other class's names
  });
  it("the coordinator changes any open task, a homeroom teacher only her own that she recorded", () => {
    expect([canEditTask(task({ createdBy: "x" }), "layer", "me"), canEditTask(task({ status: "done" }), "layer", "me"), canEditTask(task(), "homeroom", "me"), canEditTask(task({ createdBy: "c", assignee: "me" }), "homeroom", "me"), canEditTask(task({ assignee: "c" }), "homeroom", "me"), canEditTask(task({ createdBy: "" }), "homeroom", "")]).toEqual([true, false, true, false, false, false]);
  });
});

describe("BGR52 in words", () => {
  it("the number on the button", () => {
    const say = (due: number, exams: number) => alertsText({ due, exams }, 7);
    expect([say(0, 0), say(1, 0), say(2, 1), say(3, 2), say(11, 3), say(0, 12), say(102, 0), say(103, 0)]).toEqual(["", "مهمة واحدة حان موعدها", "مهمتان حان موعدهما، وامتحان واحد خلال 7 أيام", "3 مهام حان موعدها، وامتحانان خلال 7 أيام", "11 مهمة حان موعدها، و3 امتحانات خلال 7 أيام", "12 امتحانًا خلال 7 أيام", "102 مهمة حان موعدها", "103 مهام حان موعدها"]);
  });
  it("a change of a task in the change log", () => {
    expect(changeValueText({ kind: "intervention.update" }, task({ priority: "high" }))).toBe("لقاء مع الطالب 01/12/2026، موعدها 24/12/2026، أولوية عالية");
    expect(changeValueText({ kind: "intervention.close" }, task({ assignee: "x", status: "done", outcome: "more" }), id => "<" + id + ">")).toBe("لقاء مع الطالب 01/12/2026، موعدها 24/12/2026، المسؤول: <x> (أُنجز: يحتاج متابعة أخرى)");
  });
});
