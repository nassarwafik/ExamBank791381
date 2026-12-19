const test = require("node:test");
const assert = require("node:assert/strict");
const { computeTeacherAnalytics } = require("../src/lib/teacher-analytics-core");

function roster(size, shared = false) {
  const docs = new Map();
  for (const classId of ["a", "b"]) docs.set("platform/classes/" + classId + ".json", { classId, name: classId, status: "active" });
  for (let i = 0; i < size; i++) {
    const userId = "u" + i;
    docs.set("platform/users/" + userId + ".json", {
      role: "student", classId: "a", userId, displayName: "Student " + i,
      sharedClasses: shared && i === 0 ? [{ classId: "b" }] : []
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

for (const size of [0, 19, 20, 21, 35]) {
  test("follow-up total and complete membership list at " + size, async () => {
    for (const scope of [{}, { classId: "a" }]) {
      const r = await computeTeacherAnalytics(roster(size), scope);
      assert.equal(r.kpis.neverLogged, size);
      assert.equal(r.kpis.followUpStudents, size);
      assert.equal(r.followUp.length, size);
      assert.deepEqual(new Set(r.followUp.map(row => row.userId)), new Set(Array.from({ length: size }, (_, i) => "u" + i)));
    }
  });
}

test("a shared student counts once globally and is included in each class, and student scope includes only the requested student", async () => {
  const c = roster(35, true);
  const all = await computeTeacherAnalytics(c);
  assert.equal(all.followUp.length, 35);
  assert.deepEqual(all.followUp.filter(row => row.userId === "u0").map(row => row.classId), ["a"]);
  const one = await computeTeacherAnalytics(c, { classId: "a", studentId: "u34" });
  assert.deepEqual(one.followUp.map(row => row.userId), ["u34"]);
  const other = await computeTeacherAnalytics(c, { classId: "b" });
  assert.deepEqual(other.followUp.map(row => row.userId), ["u0"]);
});

test("withholding the follow-up widget clears both the list and its total", async () => {
  const r = await computeTeacherAnalytics(roster(35), { shows: key => key !== "students.followUp" });
  assert.deepEqual(r.followUp, []);
  assert.equal(r.kpis.followUpStudents, 0);
});
