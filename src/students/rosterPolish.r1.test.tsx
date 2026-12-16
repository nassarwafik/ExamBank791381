// @vitest-environment happy-dom
// Roster polish R1 — the students roster reads better and works faster:
//   - the class's grade in the roster header (and on the class card) is isolated (<bdi>): after an Arabic word, a grade such as
//     «11-2» would otherwise take the Arabic-number bidi rule and show reversed («2-11»), unlike the card that shows it first;
//   - the identity numbers are masked on screen (a projector, a shared screen) until «إظهار أرقام الهوية»; copy, export and
//     search still use the real number;
//   - one name column (first + family name) whose header still sorts by either; the name opens the student's details, and so
//     does a click anywhere else on the row (never a click on a control inside it);
//   - each letter avatar has a stable colour of its own (by the student's id), not one colour for the whole class.
import { describe, it, expect, afterEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import RosterPane, { type RosterPaneProps } from "./RosterPane";
import ClassesPane, { type ClassesPaneProps } from "./ClassesPane";
import { maskIdentity } from "./rosterText";
import { avatarColorFor, AVATAR_COLORS } from "./avatarColors";
import type { Classroom, Student } from "./types";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const cls = (over: Partial<Classroom> = {}): Classroom => ({ classId: "c1", name: "الحادي عشر 2", grade: "11-2", schoolYear: "2026-2027", active: true, studentCount: 2, createdAt: "", ...over });
const student = (over: Partial<Student> = {}): Student => ({ userId: "u1", code: "S1", identityNumber: "333640076", firstName: "محمد", familyName: "جوالنة", displayName: "محمد جوالنة", classId: "c1", active: true, archived: false, createdAt: "", updatedAt: "", lastLoginAt: "", submittedAssignmentsCount: 0, likesCount: 0, ...over });

function rosterProps(over: Partial<RosterPaneProps> = {}): RosterPaneProps {
  const noop = () => {};
  const rows = [student(), student({ userId: "u2", identityNumber: "333648020", firstName: "نبيل", familyName: "حنوت", displayName: "نبيل حنوت" })];
  return {
    classroom: cls(), classActive: true, students: rows, visibleStudents: rows, stats: { total: 2, active: 2, disabled: 0, archived: 0, neverLogged: 2 },
    loading: false, busy: false, searchText: "", onSearch: noop, statusFilter: "all", onStatusFilter: noop, sortKey: "firstName", sortAsc: true, onSort: noop,
    selectedIds: [], onToggleSelected: noop, onToggleSelectVisible: noop, onClearSelection: noop, onAddStudent: noop, onImport: noop, onRefresh: noop, onExportCsv: noop,
    onOpenProfile: noop, onOpenHistory: noop, onEdit: noop, onCopyIdentity: noop, onToggleActive: noop, onArchive: noop, onDelete: noop,
    bulk: { targetClasses: [], targetClassId: "", onTargetChange: noop, onAction: noop }, credentialBox: null, onCopyCredentialBox: noop, onHideCredentialBox: noop,
    credentialBatch: null, onToggleBatch: noop, onDownloadBatch: noop, onDiscardBatch: noop, onCopyCredential: noop, bulkErrors: [],
    statusLabel: () => "فعّال", fmtDate: (v: string) => v, splitName: () => ({ firstName: "", familyName: "" }),
    ...over,
  };
}

describe("R1 — the class grade keeps its written order", () => {
  it("the roster header isolates the grade in a <bdi> (it follows an Arabic word there)", () => {
    render(<RosterPane {...rosterProps()} />);
    const header = document.querySelector(".eb-roster-pane .eb-section-header, .eb-roster-pane header") ?? document.querySelector(".eb-roster-pane") as HTMLElement;
    const isolated = Array.from(header.querySelectorAll("bdi")).map(b => b.textContent);
    expect(isolated).toContain("11-2");
  });
  it("the class card isolates the grade too", () => {
    const noop = () => {};
    const props = { classes: [cls()], view: "active", onViewChange: noop, activeCount: 1, archivedCount: 0, selectedClassId: "c1", onSelect: noop, projects: [], projectTitle: (c: string) => c,
      isGraduationEligible: () => false, onToggleProject: noop, onToggleArchive: noop, onGraduate: noop, onCreate: noop, onRefresh: noop, loading: false, busy: false, fmtDate: (v: string) => v } as unknown as ClassesPaneProps;
    render(<ClassesPane {...props} />);
    const meta = document.querySelector(".eb-class-meta") as HTMLElement;
    expect(Array.from(meta.querySelectorAll("bdi")).map(b => b.textContent)).toContain("11-2");
  });
});

describe("R1 — identity numbers are masked on screen until asked", () => {
  it("maskIdentity keeps the last three digits behind a fixed-length mask", () => {
    expect(maskIdentity("333640076")).toBe("••••076");
    expect(maskIdentity("12")).toBe("••••");
    expect(maskIdentity("")).toBe("");
  });
  it("the table shows the masked number; «إظهار أرقام الهوية» shows the real one and hides it again", () => {
    render(<RosterPane {...rosterProps()} />);
    const cells = () => Array.from(document.querySelectorAll(".eb-roster-table tbody td.eb-col-identity")).map(td => td.textContent);
    expect(cells().join(" ")).not.toContain("333640076");
    expect(cells()[0]).toContain("••••076");
    const toggle = screen.getByRole("button", { name: "إظهار أرقام الهوية" });
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(cells()).toEqual(["333640076", "333648020"]);
    fireEvent.click(toggle);
    expect(cells().join(" ")).not.toContain("333640076");
  });
  it("a student without a number still reads «يحتاج تحديث», masked or not", () => {
    const rows = [student({ identityNumber: "", code: "" })];
    render(<RosterPane {...rosterProps({ students: rows, visibleStudents: rows })} />);
    expect(document.querySelector(".eb-roster-table tbody td.eb-col-identity")?.textContent).toBe("يحتاج تحديث");
  });
  it("«نسخ رقم الهوية» still hands the student (the real number) to the host", () => {
    const onCopyIdentity = vi.fn();
    render(<RosterPane {...rosterProps({ onCopyIdentity })} />);
    fireEvent.click(screen.getByRole("button", { name: "إجراءات محمد جوالنة" }));
    fireEvent.click(screen.getByRole("button", { name: "نسخ رقم الهوية" }));
    expect(onCopyIdentity).toHaveBeenCalledWith(expect.objectContaining({ identityNumber: "333640076" }));
  });
});

describe("R1 — one name column; the row opens the student", () => {
  it("the name cell shows the full name and there is no separate family-name column", () => {
    render(<RosterPane {...rosterProps()} />);
    const headers = Array.from(document.querySelectorAll(".eb-roster-table thead th")).map(th => th.textContent ?? "");
    expect(headers.some(h => h.includes("اسم العائلة"))).toBe(false);
    expect(document.querySelector(".eb-roster-table tbody td.eb-col-family")).toBeNull();
    const nameButton = screen.getByRole("button", { name: "تفاصيل محمد جوالنة" });
    expect(nameButton.closest("td")?.className).toContain("eb-col-name");
  });
  it("the name header still sorts by first name and by family name", () => {
    const onSort = vi.fn();
    render(<RosterPane {...rosterProps({ onSort, sortKey: "familyName", sortAsc: false })} />);
    const th = document.querySelector(".eb-roster-table thead th.eb-col-name") as HTMLElement;
    expect(th.getAttribute("aria-sort")).toBe("descending");
    fireEvent.click(within(th).getByRole("button", { name: /^الاسم/ }));
    fireEvent.click(within(th).getByRole("button", { name: /^العائلة/ }));
    expect(onSort.mock.calls).toEqual([["firstName"], ["familyName"]]);
  });
  it("the name, and a click on the row's empty space, open the details; a click on a control in the row does not", () => {
    const onOpenProfile = vi.fn(), onToggleSelected = vi.fn();
    render(<RosterPane {...rosterProps({ onOpenProfile, onToggleSelected })} />);
    fireEvent.click(screen.getByRole("button", { name: "تفاصيل محمد جوالنة" }));
    expect(onOpenProfile).toHaveBeenCalledTimes(1);
    const row = screen.getByRole("button", { name: "تفاصيل نبيل حنوت" }).closest("tr") as HTMLElement;
    fireEvent.click(row.querySelector("td.eb-col-status") as HTMLElement);
    expect(onOpenProfile).toHaveBeenCalledTimes(2);
    expect(onOpenProfile.mock.calls[1][0].userId).toBe("u2");
    fireEvent.click(within(row).getByRole("checkbox"));
    fireEvent.click(within(row).getByRole("button", { name: "إجراءات نبيل حنوت" }));
    expect(onToggleSelected).toHaveBeenCalledWith("u2");
    expect(onOpenProfile).toHaveBeenCalledTimes(2);
  });
  it("a click inside the row's action menu (rendered outside the row, bubbling through React) never opens the details", () => {
    const onOpenProfile = vi.fn();
    render(<RosterPane {...rosterProps({ onOpenProfile })} />);
    fireEvent.click(screen.getByRole("button", { name: "إجراءات محمد جوالنة" }));
    const panel = screen.getByRole("group", { name: "إجراءات محمد جوالنة" });
    expect(panel.closest("tr")).toBeNull();                       // the panel is portalled out of the row
    fireEvent.click(panel);                                       // its padding / separator: not a control
    expect(onOpenProfile).not.toHaveBeenCalled();
  });
  it("a busy roster opens nothing from the row", () => {
    const onOpenProfile = vi.fn();
    render(<RosterPane {...rosterProps({ onOpenProfile, busy: true })} />);
    const row = document.querySelector(".eb-roster-table tbody tr") as HTMLElement;
    fireEvent.click(row.querySelector("td.eb-col-login") as HTMLElement);
    expect(onOpenProfile).not.toHaveBeenCalled();
  });
});

describe("R1 — the letter avatars are told apart by colour", () => {
  it("a student's colour is stable and taken from the palette; different students spread over it", () => {
    expect(avatarColorFor("u1")).toBe(avatarColorFor("u1"));
    expect(AVATAR_COLORS).toContain(avatarColorFor("u1"));
    const used = new Set(Array.from({ length: 40 }, (_, i) => avatarColorFor("student-" + i)));
    expect(used.size).toBeGreaterThan(4);
  });
  it("the row avatar carries the colour the letter avatar is drawn with", () => {
    render(<RosterPane {...rosterProps()} />);
    const wrap = document.querySelector(".eb-roster-table tbody .eb-row-avatar") as HTMLElement;
    expect(wrap.style.getPropertyValue("--eb-primary")).toBe(avatarColorFor("u1"));
  });
  it("every palette colour keeps a white letter readable (contrast ≥ 4.5:1)", () => {
    const lum = (hex: string) => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
    for (const color of AVATAR_COLORS) expect(1.05 / (lum(color) + 0.05)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("R1 — style contract", () => {
  const css = readFileSync(path.join(process.cwd(), "src", "page-parts.css"), "utf8");
  it("the phone card no longer appends a family name the name cell already shows", () => {
    expect(css).not.toContain("strong[data-family]::after");
    expect(css).not.toContain("td.eb-col-family");
  });
  it("the clickable row shows it is clickable", () => {
    expect(css).toMatch(/\.eb-roster-table tbody tr\.is-clickable\{[^}]*cursor:pointer/);
  });
});
