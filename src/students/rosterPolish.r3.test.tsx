// @vitest-environment happy-dom
// Roster polish R3 (owner decision 2026-12-16: a fold the device remembers, open by default) — «قائمة الصفوف» folds the class bar:
//   - open by default (the U.1 bar, unchanged): the toolbar and the class list are shown, the button says aria-expanded="true";
//   - folded: one line with the selected class, its details and «تغيير الصف»; no toolbar, no list; remembered on this device
//     (examBankViewPref:classes.folded), the default stored as the key's absence;
//   - never folded while no class is selected (nothing to show, no way to choose): no button then, and the list is shown;
//   - «تغيير الصف» opens the list and moves focus to the selected class's card (its own button is gone; focus never falls to <body>).
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import ClassesPane, { type ClassesPaneProps } from "./ClassesPane";
import type { Classroom } from "./types";

beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); });

const cls = (classId: string, name: string, over: Partial<Classroom> = {}): Classroom => ({ classId, name, grade: "11-2", schoolYear: "2026-2027", active: true, studentCount: 17, createdAt: "", ...over });
const CLASSES = [cls("c1", "الحادي عشر 2"), cls("c2", "الثاني عشر 8", { grade: "12", studentCount: 24 })];
function paneProps(over: Partial<ClassesPaneProps> = {}): ClassesPaneProps {
  const noop = () => {};
  return { classes: CLASSES, view: "active", onViewChange: noop, activeCount: 2, archivedCount: 0, selectedClassId: "c1", onSelect: noop, projects: [], projectTitle: (c: string) => c,
    isGraduationEligible: () => false, onToggleProject: noop, onToggleArchive: noop, onGraduate: noop, onCreate: noop, onRefresh: noop, loading: false, busy: false, fmtDate: (v: string) => v, ...over } as ClassesPaneProps;
}
const foldButton = () => screen.queryByRole("button", { name: "قائمة الصفوف" });
const list = () => document.querySelector(".eb-class-list");
const folded = () => screen.queryByRole("group", { name: "الصف المختار" });
const KEY = "examBankViewPref:classes.folded";

describe("R3 — the class bar folds to one line", () => {
  it("is open by default: the toolbar and the list are shown and the button controls the list", () => {
    render(<ClassesPane {...paneProps()} />);
    const button = foldButton()!;
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(button.getAttribute("aria-controls")).toBe("eb-class-list");
    expect(list()?.id).toBe("eb-class-list");
    expect(document.querySelector(".eb-class-toolbar")).not.toBeNull();
    expect(folded()).toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();
  });
  it("folded: one line with the selected class, its details and «تغيير الصف»; no toolbar or list; remembered on this device", () => {
    const { unmount } = render(<ClassesPane {...paneProps()} />);
    fireEvent.click(foldButton()!);
    expect(foldButton()!.getAttribute("aria-expanded")).toBe("false");
    expect(foldButton()!.getAttribute("aria-controls")).toBeNull();          // nothing to point at while folded
    expect(list()).toBeNull();
    expect(document.querySelector(".eb-class-toolbar")).toBeNull();
    const line = folded()!;
    expect(line.querySelector(".eb-class-folded-name")?.textContent).toBe("الحادي عشر 2");
    expect(line.textContent).toContain("17 طالبًا");
    expect(Array.from(line.querySelectorAll("bdi")).map(b => b.textContent)).toEqual(["11-2", "2026-2027"]);
    expect(within(line).getByRole("button", { name: "تغيير الصف" })).toBeTruthy();
    expect(JSON.parse(localStorage.getItem(KEY)!)).toBe(true);
    unmount();
    render(<ClassesPane {...paneProps({ selectedClassId: "c2" })} />);       // opened again: still folded, showing the selected class
    expect(folded()!.querySelector(".eb-class-folded-name")?.textContent).toBe("الثاني عشر 8");
  });
  it("opening it again stores the default as the key's absence", () => {
    render(<ClassesPane {...paneProps()} />);
    fireEvent.click(foldButton()!);
    fireEvent.click(foldButton()!);
    expect(list()).not.toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();
  });
  it("«تغيير الصف» opens the list and moves focus to the selected class's card", () => {
    render(<ClassesPane {...paneProps()} />);
    fireEvent.click(foldButton()!);
    const change = within(folded()!).getByRole("button", { name: "تغيير الصف" });
    change.focus();
    fireEvent.click(change);
    expect(list()).not.toBeNull();
    expect(folded()).toBeNull();
    const selectedCard = document.querySelector(".eb-class-row.selected .eb-class-select");
    expect(document.activeElement).toBe(selectedCard);
    expect(document.activeElement).not.toBe(document.body);
  });
  it("is never folded while no class is selected: no button, and the list is shown even when the device says folded", () => {
    localStorage.setItem(KEY, "true");
    const { rerender } = render(<ClassesPane {...paneProps({ selectedClassId: "" })} />);
    expect(foldButton()).toBeNull();
    expect(list()).not.toBeNull();
    expect(folded()).toBeNull();
    rerender(<ClassesPane {...paneProps({ selectedClassId: "c1" })} />);     // a class is chosen: the remembered fold applies
    expect(list()).toBeNull();
    expect(folded()).not.toBeNull();
  });
  it("an unreadable stored value is the default (open)", () => {
    localStorage.setItem(KEY, JSON.stringify("yes"));
    render(<ClassesPane {...paneProps()} />);
    expect(foldButton()!.getAttribute("aria-expanded")).toBe("true");
    expect(list()).not.toBeNull();
  });
  it("selecting a class from the open list keeps it open (the fold is the teacher's choice only)", () => {
    const onSelect = vi.fn();
    render(<ClassesPane {...paneProps({ onSelect })} />);
    fireEvent.click(screen.getByRole("button", { name: /^الثاني عشر 8/ }));
    expect(onSelect).toHaveBeenCalledWith("c2");
    expect(list()).not.toBeNull();
  });
});

describe("R3 — style contract", () => {
  const css = readFileSync(path.join(process.cwd(), "src", "page-parts.css"), "utf8");
  it("the folded line wraps and puts «تغيير الصف» at the line end; the arrow turns with the state and not under reduced motion", () => {
    expect(css).toContain(".eb-class-folded{ display:flex; flex-wrap:wrap;");
    expect(css).toContain(".eb-class-folded .eb-button{ margin-inline-start:auto; }");
    expect(css).toContain('.eb-classes-fold[aria-expanded="true"] svg{ transform:rotate(180deg); }');
    expect(css.slice(css.indexOf("@media (prefers-reduced-motion: reduce){"))).toContain(".eb-classes-fold svg{ transition:none; }");
  });
});
