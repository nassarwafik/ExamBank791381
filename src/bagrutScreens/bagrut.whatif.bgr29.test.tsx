// @vitest-environment happy-dom
/// <reference types="node" />
// BGR29 — «بجروتي+»: «ماذا لو؟» on the student's card (design record §43), the real page in front of the real handlers. An assumption
// is computed on the device: no request is sent and no byte of storage changes; the card's real status stays as it was.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import BagrutPage from "./BagrutPage";
import { fx, routeFetch, type Call, type Platform } from "./testing/bagrutServer";

const { ALIA } = fx;
let p: Platform, cohortId: string;
let calls: Call[] = [];

beforeEach(async () => {
  p = fx.platform();
  ({ cohortId } = await fx.cohortWithCoordinator(p));
  await fx.activateSeedRules(p, cohortId);
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  calls = routeFetch(() => p);
});
afterEach(() => { cleanup(); history.replaceState(null, "", "/"); vi.restoreAllMocks(); });

describe("BGR29 what if — on the device only", () => {
  it("an assumed grade shows the engine's answer with it; nothing is sent and nothing is stored", async () => {
    history.replaceState(null, "", "/#/bagrut/" + cohortId + "/class/cA/table/student/s101");
    render(<BagrutPage token={p.token[ALIA]} />);
    const fold = (await screen.findByRole("heading", { name: "ماذا لو؟" })).closest("details") as HTMLDetailsElement;
    expect(within(fold).getByText(/لا يُحفظ شيء ولا يُرسل/)).toBeTruthy();
    expect(within(fold).queryByRole("form")).toBeNull();                                    // folded: no form until the teacher opens it
    fold.open = true;
    fireEvent(fold, new Event("toggle"));
    const before = fx.snapshot(p.mem);
    const sent = calls.length;
    const form = within(fold).getByRole("form", { name: "افتراض علامة" });
    fireEvent.change(within(form).getByLabelText("الاستمارة"), { target: { value: "history.ext1" } });
    fireEvent.change(within(form).getByLabelText("علامة افتراضية"), { target: { value: "120" } });
    fireEvent.click(within(form).getByRole("button", { name: "أضف الافتراض" }));
    expect(within(form).getByRole("alert").textContent).toContain("من 0 إلى 100");      // never a grade, never a zero
    fireEvent.change(within(form).getByLabelText("علامة افتراضية"), { target: { value: "85" } });
    fireEvent.click(within(form).getByRole("button", { name: "أضف الافتراض" }));
    const result = within(fold).getByRole("status", { name: "نتيجة الافتراض" });
    expect(result.textContent).toContain("مع الافتراضات");
    expect(within(fold).getByRole("list", { name: "الافتراضات" }).textContent).toContain("85");
    fireEvent.click(within(fold).getByRole("button", { name: /^إزالة افتراض/ }));
    expect(within(fold).queryByRole("status", { name: "نتيجة الافتراض" })).toBeNull();
    expect(calls.length).toBe(sent);                                                        // no request at all
    expect(fx.snapshot(p.mem)).toBe(before);                                                // not one byte stored
  });
});
