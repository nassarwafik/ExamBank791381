// Assignments home P2 — every row in exactly ONE group, in the order of what the teacher has to do; progress only adds «يحتاج
// انتباهك» when the server says something waits for grading (unknown progress guesses nothing).
import { describe, it, expect } from "vitest";
import { groupOf, groupAssignments } from "./assignmentsHome";
import type { AssignmentProgress, Item } from "./types";

const NOW = Date.parse("2026-10-16T12:00:00.000Z");
const H = 3600 * 1000, D = 24 * H;
const iso = (offset: number) => new Date(NOW + offset).toISOString();
const item = (id: string, over: Partial<Item> = {}): Item => ({ assignmentId: id, classId: "c1", className: "صف", title: id, instructions: "", status: "published", openAt: iso(-D), dueAt: iso(5 * D), questionCount: 1, totalMarks: 10, maxAttempts: 1, ...over });
const prog = (id: string, pendingReview: number): AssignmentProgress => ({ assignmentId: id, classId: "c1", expected: 5, submitted: 5, notSubmitted: 0, pendingReview, graded: 5 - pendingReview, active: 0, average: null, lastSubmittedAt: "" });

describe("groupOf", () => {
  it("time alone: closing soon and a late window need attention; the rest by lifecycle", () => {
    expect(groupOf(item("a", { dueAt: iso(5 * H) }), null, NOW)).toBe("attention");
    expect(groupOf(item("a", { dueAt: iso(-2 * H), latePolicy: { windowHours: 24, deductionPercent: 10 } } as Partial<Item>), null, NOW)).toBe("attention");
    expect(groupOf(item("a"), null, NOW)).toBe("open");
    expect(groupOf(item("a", { dueAt: "" }), null, NOW)).toBe("open");
    expect(groupOf(item("a", { openAt: iso(2 * H) }), null, NOW)).toBe("scheduled");
    expect(groupOf(item("a", { status: "draft" }), null, NOW)).toBe("draft");
    expect(groupOf(item("a", { dueAt: iso(-3 * D) }), null, NOW)).toBe("closed");
    expect(groupOf(item("a", { status: "archived" }), null, NOW)).toBe("closed");
  });
  it("a pending grading count moves an open, scheduled or closed assignment to «يحتاج انتباهك»; zero or unknown does not", () => {
    for (const over of [{}, { dueAt: iso(-3 * D) }, { openAt: iso(2 * H) }]) {
      expect(groupOf(item("a", over), new Map([["a", prog("a", 1)]]), NOW)).toBe("attention");
      expect(groupOf(item("a", over), new Map([["a", prog("a", 0)]]), NOW)).not.toBe("attention");
      expect(groupOf(item("a", over), undefined, NOW)).not.toBe("attention");
    }
    expect(groupOf(item("a", { status: "draft" }), new Map([["a", prog("a", 3)]]), NOW)).toBe("draft");   // only a published one counts
  });
});

describe("groupAssignments", () => {
  it("fixed order, empty groups left out, list order kept inside a group, every row exactly once", () => {
    const items = [item("c1", { dueAt: iso(-3 * D) }), item("o1"), item("d1", { status: "draft" }), item("c2", { dueAt: iso(-4 * D) }), item("q1", { dueAt: iso(H) })];
    const g = groupAssignments(items, null, NOW);
    expect(g.map(x => [x.label, x.items.map(i => i.assignmentId)])).toEqual([["يحتاج انتباهك", ["q1"]], ["مفتوحة", ["o1"]], ["مسودات", ["d1"]], ["مغلقة", ["c1", "c2"]]]);
    expect(g.flatMap(x => x.items).length).toBe(items.length);
    expect(groupAssignments([], null, NOW)).toEqual([]);
  });
});
