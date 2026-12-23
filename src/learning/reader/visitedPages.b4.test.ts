// @vitest-environment happy-dom
// B4 Review Fix 1 (R4; docs/enterprise-student-device-data-b4.md) — no learner, no visited marks: without a usable scope nothing is read,
// written or shown, whatever the device holds — not even under the empty name "", which a name made of an empty owner would be.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { loadVisitedPages, mergeVisited, recordVisited, saveVisitedPages, visitedSnapshot } from "./visitedPages";
import { visitedKey } from "../../student/deviceDataNames";

const all = () => Object.keys(localStorage).sort().map(k => k + "=" + localStorage.getItem(k));
beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("", JSON.stringify(["p1", "p2"]));                       // what a nameless write would have left
  localStorage.setItem(visitedKey("someone", "c1"), JSON.stringify(["p3"]));
});
afterEach(() => localStorage.clear());

describe("visited marks fail closed without a scope", () => {
  for (const scope of [undefined, "", "   "]) {
    it(`scope ${JSON.stringify(scope)}: nothing read or shown, nothing written`, () => {
      const before = all();
      expect(loadVisitedPages(scope, "c1").size).toBe(0);
      expect(visitedSnapshot(scope, "c1").size).toBe(0);
      recordVisited(scope, "c1", "p9");
      mergeVisited(scope, "c1", ["p8"]);
      saveVisitedPages(scope, "c1", new Set(["p7"]));
      expect(visitedSnapshot(scope, "c1").size).toBe(0);
      expect(all()).toEqual(before);
    });
  }
  it("with a scope: its own marks only", () => {
    recordVisited("someone", "c1", "p4");
    expect([...loadVisitedPages("someone", "c1")].sort()).toEqual(["p3", "p4"]);
    expect(localStorage.getItem("")).toBe(JSON.stringify(["p1", "p2"]));
  });
});
