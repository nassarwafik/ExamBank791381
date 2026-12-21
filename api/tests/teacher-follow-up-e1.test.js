import { test } from "vitest";
import assert from "node:assert/strict";
import { computeTeacherAnalytics } from "../src/lib/teacher-analytics-core.js";

function roster(size, shared = false, separate = false) {
  const docs = new Map();
  for (const classId of ["a", "b"]) docs.set("platform/classes/" + classId + ".json", { classId, name: classId, status: "active" });
  for (let i = 0; i < size; i++) {
    const userId = "u" + i;
    docs.set("platform/users/" + userId + ".json", {
      role: "student", classId: "a", userId, displayName: "Student " + i,
      sharedClasses: shared && i === 0 ? [{ classId: "b" }] : []
    });
  }
  if (separate) {
    for (const classId of ["a", "b"]) {
      docs.get("platform/classes/" + classId + ".json").ownerId = "teacher-" + classId;
    }
    for (let i = 0; i < size; i++) {
      const field = i % 2 ? "identityNumber" : "code";
      docs.get("platform/users/u" + i + ".json")[field] = "testA" + String(i).padStart(4, "0");
      docs.set("platform/users/v" + i + ".json", {
        role: "student", classId: "b", userId: "v" + i, displayName: "Other " + i,
        [field]: "testB" + String(i).padStart(4, "0")
      });
    }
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

test("the complete follow-up list stays tenant-scoped beyond 20, including shared membership", async () => {
  const c = roster(35, true, true);
  for (const [own, foreign, prefix] of [["a", "b", "u"], ["b", "a", "v"]]) {
    const tenant = "teacher-" + own;
    const ids = new Set(Array.from({ length: 35 }, (_, i) => prefix + i));
    if (own === "b") ids.add("u0");
    for (const scope of [{ tenant }, { classId: own, tenant }]) {
      const r = await computeTeacherAnalytics(c, scope);
      assert.equal(r.kpis.followUpStudents, ids.size);
      assert.deepEqual(new Set(r.followUp.map(row => row.userId)), ids);
      assert.ok(r.followUp.every(row => row.classId === own));
    }
    await assert.rejects(computeTeacherAnalytics(c, { tenant, classId: foreign }), { httpStatus: 404 });
  }
});

test("neither an identity number nor its code fallback is sent in full in analytics", async () => {
  const c = roster(35, false, true);
  for (const scope of [{}, { tenant: "teacher-a" }, { tenant: "teacher-b", classId: "b" }]) {
    const r = await computeTeacherAnalytics(c, scope);
    assert.doesNotMatch(JSON.stringify(r), /test[AB][0-9]{4}/);
    assert.equal(r.followUp.length, scope.tenant ? 35 : 70);
    for (const row of r.followUp) assert.equal(row.identityNumber, "•••••" + row.userId.slice(1).padStart(4, "0"));
  }
});

// E1 Review Fix 2 — a value of four characters or fewer is withheld, never sent whole: the code fallback is the student's sign-in code
// (manage-students.js hashes it for sign-in), so a short one must not reach the analytics payload in any form.
test("a short identity number or code fallback is withheld entirely", async () => {
  const docs = new Map([["platform/classes/a.json", { classId: "a", name: "a", status: "active" }]]);
  const values = ["7", "q2", "Zk9", "W4x8", "V5y7a"];
  values.forEach((value, i) => docs.set("platform/users/s" + i + ".json", {
    role: "student", classId: "a", userId: "s" + i, displayName: "Short " + i, [i % 2 ? "identityNumber" : "code"]: value
  }));
  const container = {
    async *listBlobsFlat({ prefix }) { for (const name of docs.keys()) if (name.startsWith(prefix)) yield { name }; },
    getBlobClient(name) { return { async download() { return { readableStreamBody: [Buffer.from(JSON.stringify(docs.get(name)))] }; } }; }
  };
  for (const scope of [{}, { classId: "a" }, { classId: "a", studentId: "s3" }]) {
    const r = await computeTeacherAnalytics(container, scope);
    const body = JSON.stringify(r);
    for (const value of ["q2", "Zk9", "W4x8"]) assert.ok(!body.includes(value), value + " reached the payload");
    for (const row of [...r.followUp, ...r.students]) {
      const expected = row.userId === "s4" ? "•••••5y7a" : "";
      if ("identityNumber" in row) assert.equal(row.identityNumber, expected, row.userId);
    }
  }
  const all = await computeTeacherAnalytics(container, {});
  assert.deepEqual(all.followUp.map(row => [row.userId, row.identityNumber]).sort(), [["s0", ""], ["s1", ""], ["s2", ""], ["s3", ""], ["s4", "•••••5y7a"]]);
});
