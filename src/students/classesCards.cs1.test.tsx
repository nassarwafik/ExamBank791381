// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";
import ClassesPane, { type ClassesPaneProps } from "./ClassesPane";
import RosterPane, { type RosterPaneProps } from "./RosterPane";
import { classTone, CLASS_TONES } from "./classTone";
import type { Classroom } from "./types";

// CS1 (owner request 2026-12-17) — «الصفوف والطلاب» in the toned card design: every class card carries its class's stable tone
// and a decorative round cover OUTSIDE its select button (the button's name and the stretched selection area are unchanged), and
// the roster of the selected class carries the same tone.
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const cls = (classId: string, name: string, extra: Partial<Classroom> = {}): Classroom => ({ classId, name, grade: "11", schoolYear: "2026", active: true, status: "active", studentCount: 3, createdAt: "2026-01-01", ...extra } as Classroom);
const CLASSES = [cls("c-a", "الحادي عشر – أ"), cls("c-b", "الحادي عشر – ب"), cls("c-t", "دروس خصوصية", { classType: "tutoring" } as Partial<Classroom>)];
const paneProps = (extra: Partial<ClassesPaneProps> = {}): ClassesPaneProps => ({ classes: CLASSES, view: "active", onViewChange: vi.fn(), activeCount: 3, archivedCount: 0, selectedClassId: "c-a", onSelect: vi.fn(), projects: [], projectTitle: c => c, isGraduationEligible: () => false, onToggleProject: vi.fn(), onToggleArchive: vi.fn(), onGraduate: vi.fn(), onCreate: vi.fn(), onRefresh: vi.fn(), loading: false, busy: false, fmtDate: v => v, ...extra });

describe("CS1 — the class tone", () => {
  it("comes from the class id: stable, one of the palette, and spread across classes", () => {
    expect(classTone("c-a")).toBe(classTone("c-a"));
    const tones = new Set(Array.from({ length: 40 }, (_, i) => classTone("class-" + i)));
    for (const t of tones) expect(CLASS_TONES).toContain(t);
    expect(tones.size).toBeGreaterThan(4);
  });
});

describe("CS1 — toned class cards", () => {
  it("each card carries its class's tone and a decorative cover outside the select button; the button's name is unchanged", () => {
    const { container } = render(<ClassesPane {...paneProps()} />);
    const rows = Array.from(container.querySelectorAll<HTMLElement>(".eb-class-row"));
    expect(rows.map(r => r.getAttribute("data-tone"))).toEqual(CLASSES.map(c => classTone(c.classId)));
    for (const row of rows) {
      const cover = row.querySelector(".eb-class-cover") as HTMLElement;
      expect(cover.getAttribute("aria-hidden")).toBe("true");
      expect(cover.closest("button")).toBeNull();
      expect(row.firstElementChild).toBe(cover);
    }
    const select = screen.getByRole("button", { name: /^الحادي عشر – أ/ });
    expect(select.getAttribute("aria-pressed")).toBe("true");
    expect(select.querySelector(".eb-class-cover")).toBeNull();
  });
  it("the selection still works from the card (the cover adds no control of its own)", () => {
    const onSelect = vi.fn();
    const { container } = render(<ClassesPane {...paneProps({ onSelect })} />);
    screen.getByRole("button", { name: /^الحادي عشر – ب/ }).click();
    expect(onSelect).toHaveBeenCalledWith("c-b");
    expect(container.querySelectorAll(".eb-class-cover button, .eb-class-cover [tabindex]").length).toBe(0);
  });
  it("an archived class keeps a cover too (its grey tone comes from the stylesheet)", () => {
    const archived = cls("c-old", "العاشر – أ", { active: false, status: "archived", archivedAt: "2026-06-01", archiveReason: "graduated" } as Partial<Classroom>);
    const { container } = render(<ClassesPane {...paneProps({ classes: [archived], view: "archived", activeCount: 0, archivedCount: 1, selectedClassId: "c-old" })} />);
    const row = container.querySelector(".eb-class-row.archived") as HTMLElement;
    expect(row.querySelector(".eb-class-cover svg")).toBeTruthy();
  });
});

describe("CS1 — the roster carries the selected class's tone", () => {
  it("the roster section's data-tone is the class's tone", () => {
    const noop = () => {};
    const props = {
      classroom: CLASSES[1], classActive: true, students: [], visibleStudents: [], stats: { total: 0, active: 0, disabled: 0, archived: 0, neverLogged: 0 },
      loading: false, busy: false, searchText: "", onSearch: noop, statusFilter: "all", onStatusFilter: noop, sortKey: "firstName", sortAsc: true, onSort: noop,
      selectedIds: [], onToggleSelected: noop, onToggleSelectVisible: noop, onClearSelection: noop, onAddStudent: noop, onImport: noop, onRefresh: noop, onExportCsv: noop,
      onOpenProfile: noop, onOpenHistory: noop, onEdit: noop, onCopyIdentity: noop, onToggleActive: noop, onArchive: noop, onDelete: noop,
      bulk: { targetClasses: [], targetClassId: "", onTargetChange: noop, onAction: noop }, credentialBox: null, onCopyCredentialBox: noop, onHideCredentialBox: noop,
      credentialBatch: null, onToggleBatch: noop, onDownloadBatch: noop, onDiscardBatch: noop, onCopyCredential: noop, bulkErrors: [],
      statusLabel: () => "فعّال", fmtDate: (v: string) => v, splitName: () => ({ firstName: "", familyName: "" }),
    } as unknown as RosterPaneProps;
    const { container } = render(<RosterPane {...props} />);
    expect(container.querySelector("section.eb-roster-pane")?.getAttribute("data-tone")).toBe(classTone("c-b"));
    expect(screen.getByRole("heading", { level: 2, name: "الحادي عشر – ب" })).toBeTruthy();
  });
});
