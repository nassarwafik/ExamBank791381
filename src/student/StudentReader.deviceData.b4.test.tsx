// @vitest-environment happy-dom
// B4 (docs/enterprise-student-device-data-b4.md) — what the student's Reader hands to the shared Reader on this device: the scope of
// the index's "visited" marks and the learner of the «✓ حُلَّ» marks are the student's OPAQUE owner — no student id, one per student,
// the same at every visit — and nothing without an id. The shared Reader is replaced by a probe that records its props; the file
// uses only props that existed before B4, so it also runs against the baseline (fail-first). Synthetic ids only.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, waitFor } from "@testing-library/react";

const seen: { visitedScope?: string; codeRun?: { headers: Record<string, string>; learner?: string } }[] = [];
vi.mock("../learning/training/LearningReaderWithTraining", () => ({ default: (p: (typeof seen)[number]) => { seen.push(p); return null; } }));
import StudentReader from "./StudentReader";
import type { ProgressClient } from "../learning/progress/progressClient";

afterEach(() => { cleanup(); vi.restoreAllMocks(); seen.length = 0; });
const progress: ProgressClient = { get: async () => null, visit: async () => true };
async function readerOf(studentId?: string) {
  seen.length = 0;
  render(<StudentReader courseId="791381" allowedModuleIds={["791381-m01"]} token="tok" onExit={() => {}} progressClient={progress}
    annotationsClient={{} as never} {...(studentId !== undefined ? { studentId } : {})} />);
  await waitFor(() => expect(seen.length).toBeGreaterThan(0));
  const p = seen[seen.length - 1];
  cleanup();
  return { scope: p.visitedScope, learner: p.codeRun?.learner };
}

describe("B4 — the student's Reader binds the device marks to the student's opaque owner", () => {
  it("the visited scope and the «حلّ وافحص» learner: no id, the same owner for both, one per student, stable", async () => {
    const a = await readerOf("student-a"), a2 = await readerOf("student-a"), b = await readerOf("student-b");
    expect(a.scope).toMatch(/^[0-9a-f]{32}$/);
    expect(a.learner).toBe(a.scope);
    expect(a2).toEqual(a);
    expect(b.scope).toMatch(/^[0-9a-f]{32}$/);
    expect(b.scope).not.toBe(a.scope);
    expect(JSON.stringify([a, b])).not.toMatch(/student-a|student-b/);
  });
  it("PIN: no student id → no scope and no learner (nothing is kept on the device)", async () => {
    for (const id of [undefined, "", "  "]) {
      const r = await readerOf(id);
      expect(r.scope, String(id)).toBeUndefined();
      expect(r.learner, String(id)).toBeUndefined();
    }
  });
});
