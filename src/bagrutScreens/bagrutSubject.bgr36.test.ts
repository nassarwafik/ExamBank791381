// BGR36 — «بجروتي+»: a subject teacher's place in the URL (`#/bagrut/<cohortId>/subject`, no tab, no card) and the grade his sheet sends
// (an integer from 0 to 100, nothing else). The server checks each again; this only keeps the screen honest.
import { describe, it, expect } from "vitest";
import { formatBagrutRoute, parseBagrutRoute } from "./bagrutRoute";
import { typedGrade } from "./bagrutSubjectGrade";

const C = "bc_00112233445566aa";

describe("BGR36 the subject teacher's route and grade", () => {
  it("the sheet is read and written alone — a tab, a card or anything after it is «no route»", () => {
    expect(parseBagrutRoute("#/bagrut/" + C + "/subject")).toEqual({ cohortId: C, scope: "subject" });
    for (const bad of ["/subject/table", "/subject/table/student/s101", "/subject/x"]) expect(parseBagrutRoute("#/bagrut/" + C + bad)).toBeNull();
    expect(formatBagrutRoute({ cohortId: C, scope: "subject", tab: "table", studentId: "s101" })).toBe("#/bagrut/" + C + "/subject");
  });

  it("a grade is a whole number from 0 to 100", () => {
    expect(["0", "100", " 87 ", "7"].map(typedGrade)).toEqual([0, 100, 87, 7]);
    for (const bad of ["", "101", "-1", "8.5", "abc", "1e2", "0x10", "١٠"]) expect(typedGrade(bad)).toBeNull();
  });
});
