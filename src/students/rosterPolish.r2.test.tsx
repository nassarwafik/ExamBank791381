// @vitest-environment happy-dom
// Roster polish R2 — the summary figures are the status filter, and the class's students who never logged in are one step away
// from new login cards:
//   - the figures stay the R5 hairline strip; a zero is quiet («is-zero»), and the duplicate «الحالة» list is gone: a chosen
//     status is named in the toolbar with «عرض الجميع»;
//   - «لم يدخلوا بعد» notice: how many of the class never logged in, and «تحديد الذين لم يدخلوا» — a toggle with a constant name
//     that selects them (the host shows only them), or clears the selection again; it never selects a shared student, needs the
//     credentials capability, and is shown only for a loaded, active class without an open credentials batch; «إخفاء» hides it.
import { describe, it, expect, afterEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { ReactNode } from "react";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import RosterPane, { type RosterPaneProps } from "./RosterPane";
import { TeacherAccessContext } from "../shell/teacherAccessContext";
import type { Classroom, Student } from "./types";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const cls = (over: Partial<Classroom> = {}): Classroom => ({ classId: "c1", name: "الحادي عشر 2", grade: "11-2", schoolYear: "2026-2027", active: true, studentCount: 3, createdAt: "", ...over });
const student = (over: Partial<Student> = {}): Student => ({ userId: "u1", code: "S1", identityNumber: "333640076", firstName: "محمد", familyName: "جوالنة", displayName: "محمد جوالنة", classId: "c1", active: true, archived: false, createdAt: "", updatedAt: "", lastLoginAt: "", submittedAssignmentsCount: 0, likesCount: 0, ...over });
const ROWS = [
  student(),
  student({ userId: "u2", firstName: "نبيل", familyName: "حنوت", displayName: "نبيل حنوت" }),
  student({ userId: "u3", firstName: "ليان", familyName: "خالد", displayName: "ليان خالد", lastLoginAt: "2026-12-01T08:00:00.000Z" }),
];

function rosterProps(over: Partial<RosterPaneProps> = {}): RosterPaneProps {
  const noop = () => {};
  return {
    classroom: cls(), classActive: true, students: ROWS, visibleStudents: ROWS, stats: { total: 3, active: 3, disabled: 0, archived: 0, neverLogged: 2 },
    loading: false, busy: false, searchText: "", onSearch: noop, statusFilter: "all", onStatusFilter: noop, sortKey: "firstName", sortAsc: true, onSort: noop,
    selectedIds: [], onToggleSelected: noop, onToggleSelectVisible: noop, onClearSelection: noop, onAddStudent: noop, onImport: noop, onRefresh: noop, onExportCsv: noop,
    onOpenProfile: noop, onOpenHistory: noop, onEdit: noop, onCopyIdentity: noop, onToggleActive: noop, onArchive: noop, onDelete: noop,
    bulk: { targetClasses: [], targetClassId: "", onTargetChange: noop, onAction: noop }, credentialBox: null, onCopyCredentialBox: noop, onHideCredentialBox: noop,
    credentialBatch: null, onToggleBatch: noop, onDownloadBatch: noop, onDiscardBatch: noop, onCopyCredential: noop, bulkErrors: [],
    statusLabel: () => "فعّال", fmtDate: (v: string) => v, splitName: () => ({ firstName: "", familyName: "" }),
    onSelectNeverLogged: noop,
    ...over,
  };
}
const strip = () => screen.getByRole("group", { name: /ملخص الصف/ });
const tile = (label: string) => within(strip()).getByRole("button", { name: new RegExp("^" + label) });
const notice = () => screen.queryByRole("region", { name: "طلاب لم يدخلوا بعد" });
const withAccess = (capabilities: string[], ui: ReactNode) => <TeacherAccessContext.Provider value={{ status: "ok", enforced: true, capabilities }}>{ui}</TeacherAccessContext.Provider>;

describe("R2 — the figures are the status filter", () => {
  it("a zero figure is quiet; a figure with students is not; nothing is «zero» before the roster loaded", () => {
    const { unmount } = render(<RosterPane {...rosterProps()} />);
    expect(tile("معطّل").className).toContain("is-zero");
    expect(tile("مؤرشف").className).toContain("is-zero");
    expect(tile("لم يدخلوا بعد").className).not.toContain("is-zero");
    expect(tile("إجمالي").className).not.toContain("is-zero");
    unmount();
    render(<RosterPane {...rosterProps({ loading: true })} />);
    expect(document.querySelectorAll(".eb-roster-stat.is-zero").length).toBe(0);
  });
  it("there is no second status list; a chosen status is named with «عرض الجميع», which returns to everyone", () => {
    const onStatusFilter = vi.fn();
    const { rerender } = render(<RosterPane {...rosterProps({ onStatusFilter })} />);
    expect(screen.queryByLabelText("الحالة")).toBeNull();
    expect(document.querySelector("select.student-status-select")).toBeNull();
    expect(document.querySelector(".eb-roster-filter-chip")).toBeNull();          // «all»: nothing to name
    rerender(<RosterPane {...rosterProps({ onStatusFilter, statusFilter: "neverLogged" })} />);
    const chip = document.querySelector(".eb-roster-filter-chip") as HTMLElement;
    expect(chip.textContent).toContain("المعروض: لم يدخلوا بعد");
    expect(tile("لم يدخلوا بعد").getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(within(chip).getByRole("button", { name: "عرض الجميع" }));
    expect(onStatusFilter).toHaveBeenCalledWith("all");
  });
  it("a figure still filters, and pressing the chosen one again shows everyone", () => {
    const onStatusFilter = vi.fn();
    const { rerender } = render(<RosterPane {...rosterProps({ onStatusFilter })} />);
    fireEvent.click(tile("فعّال"));
    rerender(<RosterPane {...rosterProps({ onStatusFilter, statusFilter: "active" })} />);
    fireEvent.click(tile("فعّال"));
    expect(onStatusFilter.mock.calls).toEqual([["active"], ["all"]]);
  });
});

describe("R2 — the «لم يدخلوا بعد» notice", () => {
  it("says how many of the class never logged in, with the right Arabic agreement", () => {
    const cases: Array<[number, number, string]> = [
      [2, 3, "طالبان من 3 لم يدخلا المنصة بعد."],
      [15, 17, "15 طالبًا من 17 لم يدخلوا المنصة بعد."],
      [1, 17, "طالب واحد من 17 لم يدخل المنصة بعد."],
      [5, 5, "كل طلاب الصف لم يدخلوا المنصة بعد."],
    ];
    for (const [neverLogged, total] of cases) {
      const { unmount } = render(<RosterPane {...rosterProps({ stats: { total, active: total, disabled: 0, archived: 0, neverLogged } })} />);
      expect(notice()?.querySelector("strong")?.textContent).toBe(cases.find(c => c[0] === neverLogged)![2]);
      unmount();
    }
  });
  it("«تحديد الذين لم يدخلوا» asks the host to select them; once they are all selected it is pressed and clears the selection", () => {
    const onSelectNeverLogged = vi.fn(), onClearSelection = vi.fn();
    const { rerender } = render(<RosterPane {...rosterProps({ onSelectNeverLogged, onClearSelection })} />);
    const button = within(notice()!).getByRole("button", { name: "تحديد الذين لم يدخلوا" });
    expect(button.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(button);
    expect(onSelectNeverLogged).toHaveBeenCalledTimes(1);
    rerender(<RosterPane {...rosterProps({ onSelectNeverLogged, onClearSelection, selectedIds: ["u1", "u2"], statusFilter: "neverLogged" })} />);
    const pressed = within(notice()!).getByRole("button", { name: "تحديد الذين لم يدخلوا" });
    expect(pressed).toBe(button);                                                // the same control: focus is never lost
    expect(pressed.getAttribute("aria-pressed")).toBe("true");
    expect(notice()!.textContent).toContain("«كلمات مرور جديدة»");
    fireEvent.click(pressed);
    expect(onClearSelection).toHaveBeenCalledTimes(1);
    expect(onSelectNeverLogged).toHaveBeenCalledTimes(1);
  });
  it("a shared student is counted but never selectable: with only shared students left there is no select button", () => {
    const rows = [student({ shared: true }), student({ userId: "u3", lastLoginAt: "2026-12-01T08:00:00.000Z" })];
    render(<RosterPane {...rosterProps({ students: rows, visibleStudents: rows, stats: { total: 2, active: 2, disabled: 0, archived: 0, neverLogged: 1 } })} />);
    expect(notice()).not.toBeNull();
    expect(within(notice()!).queryByRole("button", { name: "تحديد الذين لم يدخلوا" })).toBeNull();
    expect(notice()!.textContent).toContain("تأكّد من أن بطاقات الدخول وصلتهم.");
  });
  it("without the credentials capability, or without the host callback, the notice only informs", () => {
    render(withAccess(["students.student.view"], <RosterPane {...rosterProps()} />));
    expect(notice()).not.toBeNull();
    expect(within(notice()!).queryByRole("button", { name: "تحديد الذين لم يدخلوا" })).toBeNull();
    cleanup();
    render(withAccess(["students.student.view", "students.credential.reset"], <RosterPane {...rosterProps()} />));
    expect(within(notice()!).getByRole("button", { name: "تحديد الذين لم يدخلوا" })).toBeTruthy();
    cleanup();
    render(<RosterPane {...rosterProps({ onSelectNeverLogged: undefined })} />);
    expect(within(notice()!).queryByRole("button", { name: "تحديد الذين لم يدخلوا" })).toBeNull();
  });
  it("is shown only for a loaded, active class with students who never logged in and no open credentials batch", () => {
    const hidden: Array<Partial<RosterPaneProps>> = [
      { stats: { total: 3, active: 3, disabled: 0, archived: 0, neverLogged: 0 } },
      { loading: true },
      { loadError: "تعذر" },
      { classActive: false },
      { credentialBatch: { createdAt: "x", classId: "c1", credentials: [], collapsed: false } as unknown as RosterPaneProps["credentialBatch"] },
    ];
    for (const over of hidden) {
      const { unmount } = render(<RosterPane {...rosterProps(over)} />);
      expect(notice(), JSON.stringify(Object.keys(over))).toBeNull();
      unmount();
    }
  });
  it("«إخفاء» (named «إخفاء التنبيه», distinct from the credentials box's «إخفاء») hides it for this class; another class shows its own", () => {
    const { rerender } = render(<RosterPane {...rosterProps()} />);
    fireEvent.click(within(notice()!).getByRole("button", { name: "إخفاء التنبيه" }));
    expect(notice()).toBeNull();
    rerender(<RosterPane {...rosterProps({ classroom: cls({ classId: "c2", name: "الثاني عشر 8" }) })} />);
    expect(notice()).not.toBeNull();
    rerender(<RosterPane {...rosterProps()} />);
    expect(notice()).toBeNull();
  });
});

describe("R2 — style contract", () => {
  const css = readFileSync(path.join(process.cwd(), "src", "page-parts.css"), "utf8");
  it("the chosen figure is underlined in its tone; a zero is muted; the notice is toned", () => {
    for (const tone of ["success", "attention", "info"]) expect(css).toMatch(new RegExp("\\.eb-roster-stat\\.tone-" + tone + "\\[aria-pressed=\"true\"\\]\\{ box-shadow:inset 0 -3px 0 "));
    expect(css).toContain(".eb-roster-stat.is-zero .eb-roster-stat-value{ color:var(--eb-muted);");
    expect(css).toMatch(/\.eb-roster-nudge\{[^}]*background:var\(--eb-info-bg\)/);
  });
});
