// @vitest-environment happy-dom
/// <reference types="node" />
// BGR39 — «بجروتي+»: the principal's page shows «—» where the server hid a small group's counts (design record §53), and says why. The REAL
// handlers on the in-memory platform (synthetic names only): the fixture layer has classes of 2 and 1 students.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, within } from "@testing-library/react";
import BagrutPage from "./BagrutPage";
import { base32Decode, fx, request, routeFetch, totpAt, type Platform } from "./testing/bagrutServer";

const { DANA } = fx;
let p: Platform, cohortId: string;

beforeEach(async () => {
  p = fx.platform();
  ({ cohortId } = await fx.cohortWithCoordinator(p));
  await fx.activateSeedRules(p, cohortId);
  const code = (await request(p, p.owner, "/api/owner-bagrut/add-principal", { cohortId, accountId: DANA }, true)).jsonBody.enrolmentCode as string;
  const start = await request(p, p.token[DANA], "/api/bagrut-mfa/enrol-start", { enrolmentCode: code });
  expect((await request(p, p.token[DANA], "/api/bagrut-mfa/enrol-confirm", { code: totpAt(base32Decode(String(start.jsonBody.secret)), p.clock.t) })).status).toBe(200);
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  routeFetch(() => p);
});
afterEach(() => { cleanup(); history.replaceState(null, "", "/"); vi.restoreAllMocks(); });

describe("BGR39 the principal's page with small groups", () => {
  it("sizes are shown, statuses are «—», and a note says why", async () => {
    render(<BagrutPage token={p.token[DANA]} />);
    const counts = await screen.findByRole("list", { name: "الطلاب بحسب حالة الشهادة" });
    expect(within(counts).getAllByRole("listitem").map(li => li.textContent)).toEqual(["3كل الطلاب"]);
    const byClass = screen.getByRole("region", { name: "الحالة بحسب الصف" });
    const rows = within(byClass).getAllByRole("row").slice(1).map(r => Array.from(r.querySelectorAll("td")).map(td => td.textContent));
    expect(rows).toEqual([["2", "—", "—", "—", "—", "—"], ["1", "—", "—", "—", "—", "—"]]);
    expect(screen.getByRole("note").textContent).toContain("أقل من 5 طلاب");
  });
});
