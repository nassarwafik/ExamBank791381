// «مكتملون» in the project report's export uses the form-aware count where the server sends it (owner request 2026-12-17):
// the same figure as the project dashboard and the report's own card. Without it (no form opened), the stages-only count.
import { describe, it, expect } from "vitest";
import { projectExport } from "./reportExport";

const base = { tracks: [{ trackId: "book", title: "الكتاب" }], class: { name: "ص" }, summary: { avgOverall: 55, trackAverages: { book: 70 }, completedCount: 5, studentsReadyForReview: 3, staleCount: 1, studentCount: 24 } };
const completedRow = (data: Parameters<typeof projectExport>[0]) => projectExport(data, "899373").sections[0].rows.find(r => r[0] === "مكتملون");

describe("project report export — «مكتملون» and the exam form", () => {
  it("uses completedWithFormCount when present", () => {
    expect(completedRow({ ...base, summary: { ...base.summary, completedWithFormCount: 2 } } as never)).toEqual(["مكتملون", 2]);
  });
  it("falls back to completedCount without it", () => {
    expect(completedRow(base as never)).toEqual(["مكتملون", 5]);
  });
});
