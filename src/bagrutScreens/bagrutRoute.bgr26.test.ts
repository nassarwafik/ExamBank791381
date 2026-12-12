// BGR26 — «بجروتي+»: the module's place in the URL (docs/enterprise-bagrut-bgr-plan.md §40). The parser is strict: anything malformed is
// «no route», never a crash and never a half-read route; the formatter never writes a malformed part.
import { describe, it, expect } from "vitest";
import { formatBagrutRoute, parseBagrutRoute } from "./bagrutRoute";

const C = "bc_00000000000000a1";

describe("BGR26 the «بجروتي+» fragment", () => {
  it("reads the module, a layer, a class, a tab and a student card", () => {
    expect(parseBagrutRoute("#/bagrut")).toEqual({ module: true });
    expect(parseBagrutRoute("#/bagrut/")).toEqual({ module: true });
    expect(parseBagrutRoute("#/bagrut/" + C + "/layer")).toEqual({ cohortId: C, scope: "layer" });
    expect(parseBagrutRoute("#/bagrut/" + C + "/layer/changes")).toEqual({ cohortId: C, scope: "layer", tab: "changes" });
    expect(parseBagrutRoute("#/bagrut/" + C + "/class/cA/table/student/s101")).toEqual({ cohortId: C, scope: "homeroom", classId: "cA", tab: "table", studentId: "s101" });
  });

  it("anything malformed is no route: another page's fragment, a bad cohort, class, tab or student, extra parts", () => {
    for (const hash of ["", "#", "#/learning", "#/bagrutx", "#/bagrut/bc_1/layer", "#/bagrut/" + C, "#/bagrut/" + C + "/school",
      "#/bagrut/" + C + "/class", "#/bagrut/" + C + "/class/../x", "#/bagrut/" + C + "/class/c%2FA", "#/bagrut/" + C + "/layer/owner",
      "#/bagrut/" + C + "/layer/table/student", "#/bagrut/" + C + "/layer/table/student/s%20101", "#/bagrut/" + C + "/layer/table/teacher/s101",
      "#/bagrut/" + C + "/layer/table/student/s101/x", "#/bagrut/" + C + "/layer/%E0%A4%A"]) {
      expect([hash, parseBagrutRoute(hash)]).toEqual([hash, null]);
    }
  });

  it("writes only well-formed parts, and what it writes reads back the same", () => {
    const places = [{ cohortId: C, scope: "layer" as const }, { cohortId: C, scope: "layer" as const, tab: "import" }, { cohortId: C, scope: "homeroom" as const, classId: "cA", tab: "table", studentId: "s101" }];
    for (const place of places) expect(parseBagrutRoute(formatBagrutRoute(place))).toEqual(place);
    expect(formatBagrutRoute({ cohortId: "../x", scope: "layer" })).toBe("#/bagrut");
    expect(formatBagrutRoute({ cohortId: C, scope: "homeroom" })).toBe("#/bagrut");
    expect(formatBagrutRoute({ cohortId: C, scope: "layer", tab: "owner" })).toBe("#/bagrut/" + C + "/layer");
    expect(formatBagrutRoute({ cohortId: C, scope: "layer", tab: "table", studentId: "a b" })).toBe("#/bagrut/" + C + "/layer/table");
  });
});
