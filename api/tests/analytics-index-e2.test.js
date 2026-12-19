const test = require("node:test");
const assert = require("node:assert/strict");
const { computeTeacherAnalytics } = require("../src/lib/teacher-analytics-core");

function fixture() {
  const docs = new Map();
  for (const classId of ["a", "b", "empty"]) {
    docs.set("platform/classes/" + classId + ".json", { classId, name: classId, status: "active" });
    docs.set("platform/assignments/" + classId + ".json", { assignmentId: classId, classId, status: "published" });
  }
  docs.set("platform/users/x.json", { userId: "x", role: "student", classId: "a", sharedClasses: [{ classId: "b" }] });
  docs.set("platform/users/y.json", { userId: "y", role: "student", classId: "a" });
  docs.set("platform/users/z.json", { userId: "z", role: "student", classId: "a", archived: true });
  for (const [assignmentId, percentage] of [["a", 72], ["b", 91]]) {
    docs.set("platform/submissions/" + assignmentId + "/x.json", {
      assignmentId, studentId: "x", attempts: [{ percentage, finalized: true, submittedAt: "2026-01-01T00:00:00Z" }]
    });
  }
  return {
    async *listBlobsFlat({ prefix }) {
      for (const name of docs.keys()) if (name.startsWith(prefix)) yield { name };
    },
    getBlobClient(name) {
      return { async download() { return { readableStreamBody: [Buffer.from(JSON.stringify(docs.get(name)))] }; } };
    }
  };
}

for (const [label, scope, expected] of [
  ["global", {}, { a: [2, 1, 1, 72], b: [1, 1, 0, 91], empty: [0, 0, 0, null] }],
  ["class", { classId: "a" }, { a: [2, 1, 1, 72] }],
  ["student", { classId: "a", studentId: "x" }, { a: [1, 1, 0, 72] }],
  ["shared", { classId: "b", studentId: "x" }, { b: [1, 1, 0, 91] }],
  ["assignments withheld", { assignments: false }, {}]
]) {
  test("trend groups preserve " + label + " scope", async () => {
    const report = await computeTeacherAnalytics(fixture(), scope);
    assert.equal(report.assignmentTrend.length, Object.keys(expected).length);
    const rows = report.assignmentTrend.map(r => [r.assignmentId, [r.students, r.submitted, r.missing, r.average]]);
    assert.deepEqual(Object.fromEntries(rows), expected);
  });
}
