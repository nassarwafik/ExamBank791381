// @vitest-environment happy-dom
/// <reference types="node" />
// BGR33 — «جديد منذ زيارتك» (design record §47), the real page in front of the real handlers (synthetic data only). The first visit of a
// scope on a device shows nothing; a change made by someone else before the next visit is counted there; «عرض آخر التغييرات» opens the
// log and hides the line; the visit after shows nothing; the teacher's own saves are not «new» to her. No request is added.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";
import BagrutPage from "./BagrutPage";
import { enterGrade, fx, routeFetch, type Call, type Platform } from "./testing/bagrutServer";

const { ALIA, CARMEL } = fx;
const HOMEROOM = { scope: "homeroom", classId: "cA" };
let p: Platform, cohortId: string, calls: Call[] = [];

beforeEach(async () => {
  p = fx.platform();
  ({ cohortId } = await fx.cohortWithCoordinator(p));
  await fx.activateSeedRules(p, cohortId);
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  calls = routeFetch(() => p);
});
afterEach(() => { cleanup(); history.replaceState(null, "", "/"); vi.restoreAllMocks(); });

const visit = async () => {
  cleanup();
  history.replaceState(null, "", "/#/bagrut/" + cohortId + "/class/cA/table");
  render(<BagrutPage token={p.token[ALIA]} />);
  await screen.findByRole("tab", { name: "جدول الصف" });
};
const line = () => document.querySelector(".eb-bg-fresh");

describe("BGR33 new since your visit", () => {
  it("first visit: nothing; someone else's change before the next: counted; opening the log hides it; the visit after: nothing", async () => {
    await visit();
    expect(line()).toBeNull();
    const asked = calls.map(c => c.path);
    await enterGrade(p, CARMEL, cohortId, { scope: "layer" }, "s101", "history.ext1", 77);          // the coordinator, meanwhile
    calls.length = 0;
    await visit();
    expect(calls.map(c => c.path)).toEqual(asked);                                                   // no request added
    expect((await screen.findByText(/تغيّر سجل طالب واحد/)).className).toBe("eb-bg-fresh");
    fireEvent.click(screen.getByRole("button", { name: "عرض آخر التغييرات" }));
    expect(screen.getByRole("tab", { name: "آخر التغييرات" }).getAttribute("aria-selected")).toBe("true");
    expect(line()).toBeNull();
    await visit();
    expect(line()).toBeNull();
  });

  it("the teacher's own saves are not «new» to her on her next visit", async () => {
    await enterGrade(p, ALIA, cohortId, HOMEROOM, "s101", "history.ext1", 64);
    await visit();
    expect(line()).toBeNull();                                                                       // a first visit compares with nothing, records or not
    // her own save, from the student's card: the page reads the scope again after it, and remembers what it read
    fireEvent.click(await screen.findByRole("button", { name: "طالب تجريبي 101" }));
    const row = (await screen.findByRole("rowheader", { name: "היסטוריה (הערכה חיצונית) 1" })).closest("tr") as HTMLTableRowElement;
    fireEvent.click(within(row).getByRole("button", { name: /^تعديل 64/ }));
    const form = screen.getByRole("form", { name: /^تعديل محاولة/ });
    fireEvent.change(within(form).getByLabelText("علامة الامتحان"), { target: { value: "71" } });
    fireEvent.click(within(form).getByRole("button", { name: "حفظ المحاولة" }));
    expect(await screen.findByText("حُفظت العلامة.")).toBeTruthy();
    await waitFor(() => expect(calls.filter(c => c.path === "/api/bagrut-records" && c.method === "GET").length).toBeGreaterThan(1));
    await visit();
    expect(line()).toBeNull();
  });
});
