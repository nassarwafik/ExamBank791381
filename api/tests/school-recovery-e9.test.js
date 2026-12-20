import { test } from "vitest";
import assert from "node:assert/strict";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { tenantOf } from "../src/lib/teacher-tenancy.js";
import { applyClassLifecycleAction } from "../src/lib/class-lifecycle.js";
import { computeTeacherAnalytics } from "../src/lib/teacher-analytics-core.js";
import {
  deleteBlobConditional, downloadJsonWithEtagOrNull as read, uploadJsonConditional as write
} from "../src/lib/platform-storage.js";

// Schools are scenario labels. The access boundary here is the managed teacher's class.
const a = tenantOf({ am: "managed", sub: "t_aaaaaaaaaaaaaaaa" });
const b = tenantOf({ am: "managed", sub: "t_bbbbbbbbbbbbbbbb" });
const submission = id => `platform/submissions/x${id}/u${id}.json`;
function result(id, percentage) {
  return {
    assignmentId: "x" + id, studentId: "u" + id,
    attempts: [{ percentage, finalized: true, submittedAt: "2026-10-01T00:00:00Z" }]
  };
}

function sandbox() {
  const seed = {};
  for (const [id, ownerId, mark] of [["a", a, 84], ["b", b, 61]]) {
    seed[`platform/classes/${id}.json`] = {
      classId: id, ownerId, schoolId: "school-" + id, name: "العاشر", status: "active", active: true
    };
    seed[`platform/users/u${id}.json`] = {
      userId: "u" + id, role: "student", classId: id, displayName: "طالب تجريبي"
    };
    seed[`platform/assignments/x${id}.json`] = {
      assignmentId: "x" + id, classId: id, title: "تدريب", status: "published"
    };
    seed[submission(id)] = result(id, mark);
  }
  return createMemoryContainer(seed).container;
}

async function verify(container, tenant, id, mark, classId = "") {
  const report = await computeTeacherAnalytics(container, { tenant, classId });
  assert.deepEqual(report.classes.map(c => c.classId), [id]);
  assert.deepEqual(report.students.map(s => s.userId), ["u" + id]);
  assert.deepEqual(report.assignmentTrend.map(x => x.assignmentId), ["x" + id]);
  assert.equal(report.kpis.average, mark);
  assert.equal(report.kpis.missingSubmissions, mark === null ? 1 : 0);
}

test("E9: archiving and reopening one class preserves history and the other owner's scope", async () => {
  const container = sandbox();
  const key = "platform/classes/a.json";
  await verify(container, a, "a", 84);
  await verify(container, b, "b", 61);
  for (const [action, now] of [["archive", "2026-10-02T00:00:00Z"], ["unarchive", "2026-10-03T00:00:00Z"]]) {
    const { value, etag } = await read(container, key);
    await write(container, key, applyClassLifecycleAction(value, action, { actor: a, now }), etag);
    await verify(container, b, "b", 61);
    await assert.rejects(computeTeacherAnalytics(container, { tenant: b, classId: "a" }), { httpStatus: 404 });
    if (action === "archive") {
      const { kpis } = await computeTeacherAnalytics(container, { tenant: a });
      assert.equal(kpis.activeClasses, 0);
      assert.equal(kpis.activeStudents, 0);
      assert.equal(kpis.average, null);
      await verify(container, a, "a", 84, "a");
    }
  }
  await verify(container, a, "a", 84);
});

test("E9: recover a missing submission without rolling back another school's later edit", async () => {
  const container = sandbox();
  const key = submission("a");
  const snapshot = await read(container, key);
  await deleteBlobConditional(container, key, snapshot.etag);
  await verify(container, a, "a", null);
  const other = submission("b");
  const newer = await write(container, other, result("b", 73), (await read(container, other)).etag);
  await write(container, key, snapshot.value, null);
  assert.deepEqual((await read(container, key)).value, snapshot.value);
  await verify(container, a, "a", 84);
  await verify(container, b, "b", 73);
  assert.equal((await read(container, other)).etag, newer);
});

test("E9: rollback only the drill version and stop on a concurrent replacement", async () => {
  const container = sandbox();
  const key = submission("a");
  const before = await read(container, key);
  const drill = await write(container, key, result("a", 42), before.etag);
  await verify(container, a, "a", 42);
  const restored = await write(container, key, before.value, drill);
  await verify(container, a, "a", 84);
  const latest = await write(container, key, result("a", 92), restored);
  await assert.rejects(write(container, key, before.value, restored), { statusCode: 412 });
  await assert.rejects(write(container, key, before.value, null), { statusCode: 409 });
  await assert.rejects(deleteBlobConditional(container, key, restored), { statusCode: 412 });
  assert.deepEqual(await read(container, key), { value: result("a", 92), etag: latest });
  await verify(container, a, "a", 92);
  await verify(container, b, "b", 61);
});
