// @vitest-environment happy-dom
// BGR5 — «بجروتي+» in the teacher shell (test data only). The destination is offered — in the sidebar and in the quick search — only to
// an account the SERVER says has a layer or a homeroom class in the module (the shell's `bagrut`), and, once access is enforced, only
// with the capability. It is its own section: never one of the arranged destinations, never in the phone's bottom bar. All of this is
// presentation: the page and every route decide again.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";
import TeacherAppShell from "./TeacherAppShell";
import { NAV_LABELS, PRIMARY_NAV, BAGRUT_NAV, activeNavId, pageTitleFor, type TeacherNavState } from "./teacherNav";
import { ARRANGEABLE_NAV } from "./navLayout";
import { NAV_CAPABILITIES, navAllowed, type TeacherAccessView } from "./teacherAccess";

const state = (over: Partial<TeacherNavState> = {}): TeacherNavState => ({ teacherView: "platform", workspaceTab: "dashboard", projectCode: "", projectList: [], ...over });
function mount(props: { bagrut?: boolean; access?: TeacherAccessView | null; nav?: Partial<TeacherNavState> } = {}) {
  const onNavigate = vi.fn();
  render(
    <TeacherAppShell nav={state(props.nav)} projectReadyTotal={0} displayName="المعلم" onNavigate={onNavigate as never} onLogout={vi.fn()} access={props.access ?? null} bagrut={props.bagrut}>
      <p>محتوى الصفحة</p>
    </TeacherAppShell>
  );
  return { onNavigate };
}
const sidebar = () => screen.getByRole("complementary", { name: "التنقل الرئيسي" });
const sidebarLabels = () => Array.from(sidebar().querySelectorAll<HTMLButtonElement>("button.eb-nav-link")).map(b => b.textContent || "");
const searchFor = (text: string) => {
  const input = screen.getByRole("combobox", { name: "انتقل إلى صفحة" });
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: text } });
  return screen.queryAllByRole("option").map(o => o.textContent || "");
};

beforeEach(() => {
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, onchange: null, addListener() {}, removeListener() {}, dispatchEvent: () => true })) as unknown as typeof window.matchMedia;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("BGR5 «بجروتي+» in the teacher shell", () => {
  it("an account without a scope is offered nothing: no sidebar item, no section, no search result", () => {
    mount();
    expect(sidebarLabels()).not.toContain("بجروتي+");
    expect(screen.queryByText("البجروت")).toBeNull();
    expect(searchFor("بجروتي")).toEqual([]);
    cleanup();
    mount({ bagrut: false });
    expect(sidebarLabels()).not.toContain("بجروتي+");
  });

  it("an account with a scope: its own section, and the item opens the page", () => {
    const { onNavigate } = mount({ bagrut: true });
    expect(sidebarLabels().filter(l => l === "بجروتي+")).toHaveLength(1);
    expect(screen.getByText("البجروت")).toBeTruthy();
    fireEvent.click(Array.from(sidebar().querySelectorAll<HTMLButtonElement>("button.eb-nav-link")).find(b => b.textContent === "بجروتي+") as HTMLButtonElement);
    expect(onNavigate).toHaveBeenCalledWith("bagrut");
    expect(searchFor("بجروتي")).toEqual(["بجروتي+"]);
  });

  it("the open page is marked current and titled", () => {
    mount({ bagrut: true, nav: { teacherView: "bagrut" } });
    expect(screen.getByRole("heading", { level: 1, name: "بجروتي+" })).toBeTruthy();
    const current = Array.from(sidebar().querySelectorAll<HTMLButtonElement>("button.eb-nav-link")).filter(b => b.getAttribute("aria-current") === "page");
    expect(current.map(b => b.textContent)).toEqual(["بجروتي+"]);
    expect(activeNavId(state({ teacherView: "bagrut" }))).toBe("bagrut");
    expect(pageTitleFor(state({ teacherView: "bagrut" }))).toBe("بجروتي+");
  });

  it("once access is enforced, the capability is needed too — a scope alone does not show it", () => {
    const without: TeacherAccessView = { status: "ok", enforced: true, capabilities: ["classes.class.view"] };
    const withIt: TeacherAccessView = { status: "ok", enforced: true, capabilities: ["bagrut.grades.view"] };
    expect(NAV_CAPABILITIES.bagrut).toEqual(["bagrut.grades.view"]);
    expect(navAllowed("bagrut", without)).toBe(false);
    expect(navAllowed("bagrut", withIt)).toBe(true);
    mount({ bagrut: true, access: without });
    expect(sidebarLabels()).not.toContain("بجروتي+");
    expect(searchFor("بجروتي")).toEqual([]);
    cleanup();
    mount({ bagrut: true, access: withIt });
    expect(sidebarLabels()).toContain("بجروتي+");
    cleanup();
    mount({ bagrut: true, access: { status: "unavailable", enforced: true, capabilities: [] } });   // fail closed
    expect(sidebarLabels()).not.toContain("بجروتي+");
  });

  it("it is never an arranged destination and never in the phone's bottom bar", () => {
    expect(BAGRUT_NAV).toBe("bagrut");
    expect(NAV_LABELS.bagrut).toBe("بجروتي+");
    expect(PRIMARY_NAV).not.toContain("bagrut");
    expect(ARRANGEABLE_NAV as readonly string[]).not.toContain("bagrut");
    mount({ bagrut: true });
    expect(screen.getByRole("navigation", { name: "التنقل السريع" }).textContent || "").not.toContain("بجروتي+");
  });
});
