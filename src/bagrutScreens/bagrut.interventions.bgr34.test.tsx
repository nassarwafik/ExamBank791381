// @vitest-environment happy-dom
/// <reference types="node" />
// BGR34 — interventions on the student's card and the follow-ups that are due on the dashboard (design record §48), the real page in front
// of the real handlers (synthetic data only). Folded: no form until opened; a fixed type and days; «أُنجز» marks it done; the dashboard
// lists an open intervention whose follow-up day has come, and opens the student's card from it.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import BagrutPage from "./BagrutPage";
import { fx, request, routeFetch, storedRecord, type Json, type Platform } from "./testing/bagrutServer";

const { ALIA } = fx;
const HOMEROOM = { scope: "homeroom", classId: "cA" };
let p: Platform, cohortId: string;
const interventions = (studentId: string) => ((storedRecord(p, cohortId, studentId) as Json | null)?.interventions || []) as Array<{ type: string; status: string; followUp: string | null }>;
const addVia = (studentId: string, expectedRev: number, op: Json) => request(p, p.token[ALIA], "/api/bagrut-records/save", { cohortId, ...HOMEROOM, students: [{ studentId, expectedRev, ops: [{ kind: "intervention.add", ...op }] }] });

beforeEach(async () => {
  p = fx.platform();
  ({ cohortId } = await fx.cohortWithCoordinator(p));
  await fx.activateSeedRules(p, cohortId);
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  routeFetch(() => p);
});
afterEach(() => { cleanup(); history.replaceState(null, "", "/"); vi.restoreAllMocks(); });

describe("BGR34 interventions", () => {
  it("on the card: folded without a form; a type and a day are recorded; «أُنجز» marks it done", async () => {
    history.replaceState(null, "", "/#/bagrut/" + cohortId + "/class/cA/table/student/s101");
    render(<BagrutPage token={p.token[ALIA]} />);
    const fold = (await screen.findByRole("heading", { name: "التدخّلات والمتابعة" })).closest("details") as HTMLDetailsElement;
    expect(within(fold).getByText(/لا تظهر للطالب/)).toBeTruthy();
    expect(within(fold).queryByRole("form")).toBeNull();
    fold.open = true;
    fireEvent(fold, new Event("toggle"));
    const form = within(fold).getByRole("form", { name: "تدخّل جديد" });
    fireEvent.click(within(form).getByRole("button", { name: "سجّل التدخّل" }));
    expect(within(form).getByRole("alert").textContent).toContain("اختر نوع التدخّل");
    expect(interventions("s101")).toEqual([]);
    fireEvent.change(within(form).getByLabelText("النوع"), { target: { value: "parents" } });
    fireEvent.change(within(form).getByLabelText("التاريخ"), { target: { value: "2026-12-01" } });
    fireEvent.change(within(form).getByLabelText("موعد المتابعة (اختياري)"), { target: { value: "2026-11-01" } });
    fireEvent.click(within(form).getByRole("button", { name: "سجّل التدخّل" }));
    expect(within(form).getByRole("alert").textContent).toContain("لا يسبق");
    fireEvent.change(within(form).getByLabelText("موعد المتابعة (اختياري)"), { target: { value: "2026-12-15" } });
    fireEvent.click(within(form).getByRole("button", { name: "سجّل التدخّل" }));
    expect(await screen.findByText("سُجّل التدخّل.")).toBeTruthy();
    expect(interventions("s101")).toEqual([expect.objectContaining({ type: "parents", status: "open", followUp: "2026-12-15" })]);
    const list = await within(fold).findByRole("list", { name: "التدخّلات" });
    expect(list.textContent).toContain("تواصل مع الأهل");
    fireEvent.click(within(list).getByRole("button", { name: "أُنجز: تواصل مع الأهل 2026-12-01" }));
    // BGR52 (§64): «أُنجز» asks how it ended — nothing is saved until the teacher says.
    expect(interventions("s101").map(i => i.status)).toEqual(["open"]);
    fireEvent.click(within(list).getByRole("button", { name: "تحسّن" }));
    expect(await screen.findByText("عُلّم التدخّل منجَزًا.")).toBeTruthy();
    expect(interventions("s101").map(i => i.status)).toEqual(["done"]);
  });

  it("the dashboard lists an open intervention whose follow-up day has come — not a later one, not a done one — and opens the card", async () => {
    await addVia("s101", 0, { type: "tutoring", date: "2020-01-01", followUp: "2020-01-02" });     // due
    await addVia("s102", 0, { type: "meeting", date: "2020-01-01", followUp: "2999-01-01" });      // not yet
    await addVia("s102", 1, { type: "plan", date: "2020-01-01", followUp: null });                 // no follow-up
    await addVia("s101", 1, { type: "counselor", date: "2020-01-01", followUp: "2020-01-03" });    // due, but done:
    const done = interventions("s101").find(i => i.type === "counselor") as unknown as { interventionId: string };
    await request(p, p.token[ALIA], "/api/bagrut-records/save", { cohortId, ...HOMEROOM, students: [{ studentId: "s101", expectedRev: 2, ops: [{ kind: "intervention.close", interventionId: done.interventionId }] }] });
    history.replaceState(null, "", "/#/bagrut/" + cohortId + "/class/cA/dashboard");
    render(<BagrutPage token={p.token[ALIA]} />);
    const due = (await screen.findByRole("heading", { name: "متابعات حان موعدها (1)" })).closest("section") as HTMLElement;
    expect(due.textContent).toContain("دروس تقوية");
    expect(due.textContent).not.toContain("لقاء مع الطالب");
    expect(due.textContent).not.toContain("إحالة إلى المستشار/ة");
    fireEvent.click(within(due).getByRole("button", { name: "طالب تجريبي 101" }));
    expect(await screen.findByRole("article")).toBeTruthy();
  });
});
