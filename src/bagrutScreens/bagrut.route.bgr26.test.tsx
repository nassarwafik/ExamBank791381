// @vitest-environment happy-dom
/// <reference types="node" />
// BGR26 — «بجروتي+»: the page and the URL (docs/enterprise-bagrut-bgr-plan.md §40). A link opens the scope, the tab and the card it
// names; the page writes where the teacher is; Back closes a card. THE URL GRANTS NOTHING: a scope the server did not list is not
// opened, and a card the scope does not reach is the server's refusal. Real handlers behind the fetch, synthetic data only.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";
import BagrutPage from "./BagrutPage";
import { fx, routeFetch, type Call, type Platform } from "./testing/bagrutServer";

const { ALIA, CARMEL } = fx;
const S101 = "طالب تجريبي 101", S201 = "طالب تجريبي 201";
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

const at = (hash: string) => history.replaceState(null, "", "/" + hash);
const selectedTab = () => screen.getAllByRole("tab").find(t => t.getAttribute("aria-selected") === "true")?.textContent;

describe("BGR26 a link opens where it says — only what the server lists", () => {
  it("the coordinator's link to the layer's «آخر التغييرات» opens that tab", async () => {
    at("#/bagrut/" + cohortId + "/layer/changes");
    render(<BagrutPage token={p.token[CARMEL]} />);
    await screen.findByRole("tab", { name: "آخر التغييرات" });
    expect(selectedTab()).toBe("آخر التغييرات");
    expect(location.hash).toBe("#/bagrut/" + cohortId + "/layer/changes");
  });

  it("a homeroom teacher's link to the LAYER opens the teacher's own class — the URL is rewritten to it", async () => {
    at("#/bagrut/" + cohortId + "/layer/import");
    render(<BagrutPage token={p.token[ALIA]} />);
    await screen.findByRole("tab", { name: "جدول الصف" });
    expect(screen.queryByRole("tab", { name: "الاستيراد من Excel" })).toBeNull();
    expect(selectedTab()).toBe("جدول الصف");
    expect(calls.some(c => c.path === "/api/bagrut-records" && c.status === 200)).toBe(true);
    await waitFor(() => expect(location.hash.startsWith("#/bagrut/" + cohortId + "/class/cA")).toBe(true));
  });

  it("a link to the card of a student outside the class is the server's refusal: nothing of that student is shown", async () => {
    at("#/bagrut/" + cohortId + "/class/cA/table/student/s201");
    render(<BagrutPage token={p.token[ALIA]} />);
    const refused = await screen.findByRole("alert");
    expect(refused.textContent).not.toContain(S201);
    expect(calls.filter(c => c.path === "/api/bagrut-records" && c.status === 404).length).toBeGreaterThan(0);
  });
});

describe("BGR26 the page writes where the teacher is", () => {
  it("a tab replaces the entry; opening a card is a new entry, and its «رجوع» goes back to the tab", async () => {
    at("#/bagrut");
    const back = vi.spyOn(history, "back").mockImplementation(() => {
      history.replaceState(null, "", "/#/bagrut/" + cohortId + "/layer/dashboard");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    const push = vi.spyOn(history, "pushState");
    render(<BagrutPage token={p.token[CARMEL]} />);
    fireEvent.click(await screen.findByRole("tab", { name: "لوحة الطبقة" }));
    await waitFor(() => expect(location.hash).toBe("#/bagrut/" + cohortId + "/layer/dashboard"));
    expect(push).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: S101 }));
    await waitFor(() => expect(location.hash).toBe("#/bagrut/" + cohortId + "/layer/dashboard/student/s101"));
    expect(push).toHaveBeenCalledTimes(1);
    fireEvent.click(await screen.findByRole("button", { name: "→ رجوع" }));
    expect(back).toHaveBeenCalledTimes(1);
    await screen.findByRole("tab", { name: "لوحة الطبقة" });
    expect(location.hash).toBe("#/bagrut/" + cohortId + "/layer/dashboard");
  });

  it("leaving the page removes its fragment, and leaves any other fragment alone", async () => {
    at("#/bagrut/" + cohortId + "/layer/rules");
    const page = render(<BagrutPage token={p.token[CARMEL]} />);
    await screen.findByRole("tab", { name: "القواعد والمواعيد" });
    page.unmount();
    expect(location.hash).toBe("");
    at("#/learning");
    const again = render(<BagrutPage token={p.token[CARMEL]} />);
    again.unmount();
    expect(location.hash).toBe("#/learning");
  });
});
