import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";

// Review fix 4 (#963, RF4-963-1) — the REAL teacher review route tells the teacher's read-only text view what it needs to know
// whether the STUDENT card draws the table written in a question's text: the stored type version (only when one is stored, never
// invented) and a structured-grid PRESENCE flag (never the grid's content). Fail-first on a483cd4c: neither fact was sent, so the
// teacher's view could not tell a cliFill / structured tableFill (no text table for the student) from an ordinary question.
// All data is synthetic.
const require_ = createRequire(import.meta.url);
const F = require_("./fixtures/coding-17c.js");
const review = () => require_("../src/functions/assignment-review.js");
const submission = () => require_("../src/functions/student-submission.js");
const TEXT = "اقرأ الجدول\n| جهاز | منفذ |\n| R77 | G0/1 |";
const CANARY = "GRID-CANARY-RF4";
const questions = [
  { examQuestionId: "sa1", presentationType: "shortAnswer", text: TEXT, marks: 1, answer: { text: "x" } },
  { examQuestionId: "sv1", presentationType: "shortAnswer", questionTypeVersion: 1, text: TEXT, marks: 1, answer: { text: "x" } },
  { examQuestionId: "cf1", presentationType: "cliFill", text: TEXT, marks: 1, fields: [{ id: "f1", label: "الأمر", answer: "show ip int br" }] },
  { examQuestionId: "tf1", presentationType: "tableFill", text: TEXT, marks: 1, tableHeaders: ["عمود", CANARY], tableRows: [[CANARY, ""]], fields: [{ id: "r0c1", answer: "G0/1" }] },
  { examQuestionId: "tf2", presentationType: "tableFill", text: TEXT, marks: 1, answer: { rows: ["G0/1"] } },
];

describe("RF4-963-1 — the review route sends the student-view facts of each question", () => {
  it("version only when stored, the grid only as a presence flag", async () => {
    const ctx = F.seed({ a: F.assignment({ examSnapshot: { title: "exam", metadata: {}, presentationTheme: "classic", sections: [{ id: "s1", title: "s", gradingPolicy: "all", questions }] }, totalMarks: 5, questionCount: 5 }) });
    const deps = { container: ctx.container, requireStudentAuth: () => ({ ok: true, user: { sub: F.S1, sv: 1, role: "student" } }), requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-rf4", role: "teacher" } }), getContainer: () => ctx.container, env: F.ENV, fetch: F.runnerFetch() };
    const quiet = { logInfo: () => {}, logWarn: () => {}, logError: () => {} };
    const s = await submission().handler(F.studentRequest(F.submitBody({ sa1: { kind: "text", value: "x" } })), deps, quiet);
    expect(s.status).toBe(200);
    const r = await review().handler(F.teacherRequest("/api/assignment-review?assignmentId=" + F.AID + "&studentId=" + F.S1 + "&attemptNumber=1", undefined, "GET"), deps);
    expect(r.status).toBe(200);
    const byId = id => r.jsonBody.questions.find(q => q.questionId === id);
    expect(byId("sa1")).not.toHaveProperty("questionTypeVersion");
    expect(byId("sa1")).not.toHaveProperty("structuredTable");
    expect(byId("sv1").questionTypeVersion).toBe(1);
    expect(byId("cf1").type).toBe("cliFill");
    expect(byId("cf1")).not.toHaveProperty("structuredTable");
    expect(byId("tf1").structuredTable).toBe(true);
    expect(byId("tf2")).not.toHaveProperty("structuredTable");
    for (const q of r.jsonBody.questions) { expect(q).not.toHaveProperty("tableHeaders"); expect(q).not.toHaveProperty("tableRows"); }
    expect(JSON.stringify(byId("tf1"))).not.toContain(CANARY);
    // Only the two display facts are added: the same question shape with and without them differs by exactly that key.
    const extra = (a, b) => Object.keys(byId(a)).filter(k => !Object.prototype.hasOwnProperty.call(byId(b), k));
    expect(extra("tf1", "tf2")).toEqual(["structuredTable"]);
    expect(extra("sv1", "sa1")).toEqual(["questionTypeVersion"]);
    expect(extra("tf2", "sa1")).toEqual([]);
  });
});
