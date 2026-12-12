// BGR35 — «بجروتي+»: the principal's place in the URL (design record §49): `#/bagrut/<cohortId>/summary`, with no tab and no card. The URL
// grants nothing: it only names a door the server listed.
import { describe, it, expect } from "vitest";
import { formatBagrutRoute, parseBagrutRoute } from "./bagrutRoute";

const C = "bc_00112233445566aa";

describe("BGR35 the principal's route", () => {
  it("the summary is read and written alone — a tab, a card or anything after it is «no route»", () => {
    expect(parseBagrutRoute("#/bagrut/" + C + "/summary")).toEqual({ cohortId: C, scope: "principal" });
    for (const bad of ["/summary/table", "/summary/reports/student/s101", "/summary/x"]) expect(parseBagrutRoute("#/bagrut/" + C + bad)).toBeNull();
    expect(parseBagrutRoute("#/bagrut/bc_bad/summary")).toBeNull();
    expect(formatBagrutRoute({ cohortId: C, scope: "principal", tab: "table", studentId: "s101" })).toBe("#/bagrut/" + C + "/summary");
    expect(formatBagrutRoute({ cohortId: "bc_bad", scope: "principal" })).toBe("#/bagrut");
  });
});
