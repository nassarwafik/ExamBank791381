import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";

// E4 review fix 2 — the teacher's read-only question block shows a note for the legacy text the student does not see. When the question
// has a rich stem the student sees that stem instead, so the review payload says so (a boolean only, never the stem itself), through the
// REAL submission and review handlers.
const require_ = createRequire(import.meta.url);
const F = require_("./fixtures/coding-17c.js");
const rich = { schemaVersion: 1, blocks: [{ type: "paragraph", runs: [{ text: "show vlan brief | include 20 ثم اختر" }] }] };
const choice = (id, extra = {}) => ({ examQuestionId: id, presentationType: "multipleChoice", text: "show vlan brief\n| include 20\nثم اختر", marks: 1, options: ["أ", "ب"], answer: { correctOptionIndex: 0 }, ...extra });

describe("E4 review fix 2 — the review payload marks a rich stem", () => {
  it("richStem is true only for a question whose rich stem the student sees", async () => {
    const questions = [choice("q-rich", { richContent: rich }), choice("q-plain"), choice("q-empty", { richContent: null }), choice("q-generated", { richContent: rich, parametric: { seed: 1 } })];
    const ctx = F.seed({ a: F.assignment({ examSnapshot: { title: "exam", metadata: {}, presentationTheme: "classic", sections: [{ id: "s1", title: "s", gradingPolicy: "all", questions }] }, totalMarks: 4, questionCount: 4 }) });
    const deps = { container: ctx.container, requireStudentAuth: () => ({ ok: true, user: { sub: F.S1, sv: 1, role: "student" } }), requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-e4", role: "teacher" } }), getContainer: () => ctx.container, env: F.ENV, fetch: F.runnerFetch() };
    const s = await require_("../src/functions/student-submission.js").handler(F.studentRequest(F.submitBody({ "q-rich": 0, "q-plain": 1, "q-empty": 0, "q-generated": 0 })), deps, { logInfo() {}, logWarn() {}, logError() {} });
    expect(s.status).toBe(200);
    const rv = await require_("../src/functions/assignment-review.js").handler(F.teacherRequest("/api/assignment-review?assignmentId=" + F.AID + "&studentId=" + F.S1 + "&attemptNumber=1", undefined, "GET"), deps);
    expect(rv.status).toBe(200);
    const byId = Object.fromEntries(rv.jsonBody.questions.map(q => [q.questionId, q]));
    expect(byId["q-rich"].richStem).toBe(true);
    expect("richStem" in byId["q-plain"]).toBe(false);
    expect("richStem" in byId["q-empty"]).toBe(false);
    expect("richStem" in byId["q-generated"]).toBe(false);   // a node generated per attempt never shows its authored rich template
    expect("richContent" in byId["q-rich"]).toBe(false);
  });
});
