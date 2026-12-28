// @vitest-environment happy-dom
/// <reference types="node" />
// BGR31 — «بجروتي+»: «الطبقة عبر الزمن» in the reports tab (design record §45), the real page in front of the real handlers (synthetic
// data only). The coordinator keeps today's counts and sees the day listed; the homeroom teacher keeps none and reads her class only; an
// archived layer offers no button. The server decides each.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import BagrutPage from "./BagrutPage";
import { enterGrade, fx, request, routeFetch, type Call, type Platform } from "./testing/bagrutServer";

const { ALIA, CARMEL } = fx;
let p: Platform, cohortId: string, calls: Call[] = [];

beforeEach(async () => {
  p = fx.platform();
  ({ cohortId } = await fx.cohortWithCoordinator(p));
  await fx.activateSeedRules(p, cohortId);
  await enterGrade(p, ALIA, cohortId, { scope: "homeroom", classId: "cA" }, "s101", "history.ext1", 88);
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  calls = routeFetch(() => p);
});
afterEach(() => { cleanup(); history.replaceState(null, "", "/"); vi.restoreAllMocks(); });

// Folded: opened as the teacher opens it (nothing is asked of the server before).
const trendSection = async () => {
  const fold = (await screen.findByRole("heading", { name: "الطبقة عبر الزمن" })).closest("details") as HTMLDetailsElement;
  expect(calls.filter(c => c.path === "/api/bagrut-reports" && c.method === "GET")).toHaveLength(1);    // the report only
  fold.open = true;
  fireEvent(fold, new Event("toggle"));
  return fold as HTMLElement;
};
const stored = () => p.mem.names("platform/bagrut/data/" + cohortId + "/snapshots/");

describe("BGR31 the layer over time", () => {
  it("the coordinator keeps today's counts and sees the day listed", async () => {
    render(<BagrutPage token={p.token[CARMEL]} />);
    fireEvent.click(await screen.findByRole("tab", { name: "التقارير" }));
    const section = await trendSection();
    expect(within(await within(section).findByRole("region", { name: "الاتجاه" })).getAllByRole("row")).toHaveLength(2);   // BGR53: the week's, kept when the tab opened
    fireEvent.click(within(section).getByRole("button", { name: "احفظ لقطة اليوم" }));
    expect(await within(section).findByText(/حُفظت لقطة/)).toBeTruthy();
    const table = await within(section).findByRole("region", { name: "الاتجاه" });
    expect(within(table).getAllByRole("row")).toHaveLength(2);                              // the header and today
    expect(stored()).toHaveLength(1);
    expect(calls.filter(c => c.method === "POST").map(c => [c.path, c.status])).toEqual([["/api/bagrut-reports/snapshot", 200], ["/api/bagrut-reports/snapshot", 200]]);
  });

  it("opened before the week's snapshot is kept: the day is listed once it is, without asking again", async () => {
    const real = globalThis.fetch; let release = () => {}; const gate = new Promise<void>(r => { release = r; });
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => { if (init?.method === "POST" && String(input).includes("/snapshot")) await gate; return real(input, init); }) as typeof fetch;
    render(<BagrutPage token={p.token[CARMEL]} />);
    fireEvent.click(await screen.findByRole("tab", { name: "التقارير" }));
    const section = await trendSection();
    expect(await within(section).findByText("لا لقطات بعد.")).toBeTruthy();
    release();
    expect(within(await within(section).findByRole("region", { name: "الاتجاه" })).getAllByRole("row")).toHaveLength(2);
    expect(within(section).queryByText("لا لقطات بعد.")).toBeNull();
    expect(calls.filter(c => c.method === "POST")).toHaveLength(1);
  });

  it("the homeroom teacher keeps none and reads her class's numbers only", async () => {
    await request(p, p.token[CARMEL], "/api/bagrut-reports/snapshot", { cohortId });
    const layerDays = (await request(p, p.token[CARMEL], "/api/bagrut-reports?" + new URLSearchParams({ cohortId, scope: "layer", view: "trend" }))).jsonBody.days as Array<{ totals: { students: number }; classes: Array<{ classId: string; students: number }> }>;
    const first = layerDays[0];
    const cA = first.classes.find(k => k.classId === "cA")!;
    render(<BagrutPage token={p.token[ALIA]} />);
    fireEvent.click(await screen.findByRole("tab", { name: "تقارير الصف" }));
    const section = await trendSection();
    const table = await within(section).findByRole("region", { name: "الاتجاه" });
    expect(within(section).queryByRole("button", { name: "احفظ لقطة اليوم" })).toBeNull();
    const cells = within(within(table).getAllByRole("row")[1]).getAllByRole("cell").map(c => c.textContent);
    expect(cells[0]).toBe(String(cA.students));                                              // her class, not the layer
    expect(cA.students).toBeLessThan(first.totals.students);
  });

  it("an archived layer offers no button; its kept days are still read", async () => {
    await request(p, p.token[CARMEL], "/api/bagrut-reports/snapshot", { cohortId });
    await fx.own(p, "archive", { cohortId });
    render(<BagrutPage token={p.token[CARMEL]} />);
    fireEvent.click(await screen.findByRole("tab", { name: "التقارير" }));
    const section = await trendSection();
    expect(await within(section).findByRole("region", { name: "الاتجاه" })).toBeTruthy();
    expect(within(section).queryByRole("button", { name: "احفظ لقطة اليوم" })).toBeNull();
  });
});
