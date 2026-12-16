// @vitest-environment happy-dom
// Roster polish R5 (owner decision 7, 2026-12-16) — the summary strip gains «فاتهم واجب»: how many current students have missed at
// least one assignment, by the R4 count. Like the other figures it IS a filter. It exists only where the server sent counts; a
// teacher without them (no assignment access, a class whose counts could not be read) sees the five figures as before.
import { describe, it, expect, afterEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { render, cleanup, screen, within, fireEvent } from "@testing-library/react";
import RosterPane, { type RosterPaneProps } from "./RosterPane";
import { hasMissed, type ReadyProgress } from "./assignmentProgress";
import type { Classroom, Student } from "./types";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const P = (over: Partial<ReadyProgress> = {}): ReadyProgress => ({ due: 4, submitted: 2, missing: 2, inLateWindow: 0, lateUntil: "", openNow: 0, incomplete: false, ...over });
const cls: Classroom = { classId: "c1", name: "الثاني عشر 8", grade: "12-8", schoolYear: "2026-2027", active: true, studentCount: 3, createdAt: "" };
const student = (over: Partial<Student> = {}): Student => ({ userId: "u1", code: "S1", identityNumber: "333640076", firstName: "محمد", familyName: "جوالنة", displayName: "محمد جوالنة", classId: "c1", active: true, archived: false, createdAt: "", updatedAt: "", lastLoginAt: "", submittedAssignmentsCount: 0, likesCount: 0, ...over });
function props(rows: Student[], over: Partial<RosterPaneProps> = {}): RosterPaneProps {
  const noop = () => {};
  return {
    classroom: cls, classActive: true, students: rows, visibleStudents: rows, stats: { total: rows.length, active: rows.length, disabled: 0, archived: 0, neverLogged: 0 },
    loading: false, busy: false, searchText: "", onSearch: noop, statusFilter: "all", onStatusFilter: noop, sortKey: "firstName", sortAsc: true, onSort: noop,
    selectedIds: [], onToggleSelected: noop, onToggleSelectVisible: noop, onClearSelection: noop, onAddStudent: noop, onImport: noop, onRefresh: noop, onExportCsv: noop,
    onOpenProfile: noop, onOpenHistory: noop, onEdit: noop, onCopyIdentity: noop, onToggleActive: noop, onArchive: noop, onDelete: noop,
    bulk: { targetClasses: [], targetClassId: "", onTargetChange: noop, onAction: noop }, credentialBox: null, onCopyCredentialBox: noop, onHideCredentialBox: noop,
    credentialBatch: null, onToggleBatch: noop, onDownloadBatch: noop, onDiscardBatch: noop, onCopyCredential: noop, bulkErrors: [],
    statusLabel: () => "فعّال", fmtDate: (v: string) => v.slice(0, 10), splitName: () => ({ firstName: "", familyName: "" }),
    ...over,
  };
}
const strip = () => screen.getByRole("group", { name: /ملخص الصف/ });
const missedTile = () => within(strip()).queryByRole("button", { name: /^فاتهم واجب/ });

describe("R5 — «فاتهم واجب»", () => {
  it("hasMissed: only a count with something missed", () => {
    expect(hasMissed(P())).toBe(true);
    expect(hasMissed(P({ missing: 0, submitted: 4 }))).toBe(false);
    expect(hasMissed(P({ due: 0, submitted: 0, missing: 0, openNow: 3 }))).toBe(false);
    expect(hasMissed({ unavailable: true })).toBe(false);
    expect(hasMissed(undefined)).toBe(false);
  });

  it("a sixth figure, toned danger, when the stats carry a count; the strip widens to six columns", () => {
    render(<RosterPane {...props([student({ assignmentProgress: P() })], { stats: { total: 1, active: 1, disabled: 0, archived: 0, neverLogged: 0, missedAssignment: 1 } })} />);
    const tile = missedTile()!;
    expect(tile.className).toContain("tone-danger");
    expect(tile.className).not.toContain("is-zero");
    expect(tile.textContent).toBe("فاتهم واجب1");
    expect(within(strip()).getAllByRole("button")).toHaveLength(6);
    expect(strip().className).toContain("has-six");
  });

  it("zero reads as a quiet zero, not hidden: the class has counts and nobody missed", () => {
    render(<RosterPane {...props([student({ assignmentProgress: P({ missing: 0, submitted: 4 }) })], { stats: { total: 1, active: 1, disabled: 0, archived: 0, neverLogged: 0, missedAssignment: 0 } })} />);
    expect(missedTile()!.className).toContain("is-zero");
  });

  it("no count → five figures, as before R5", () => {
    render(<RosterPane {...props([student()])} />);
    expect(missedTile()).toBeNull();
    expect(within(strip()).getAllByRole("button")).toHaveLength(5);
    expect(strip().className).not.toContain("has-six");
  });

  it("pressing it filters; pressed, it names the filter in the chip and pressing again clears it", () => {
    const onStatusFilter = vi.fn();
    const stats = { total: 1, active: 1, disabled: 0, archived: 0, neverLogged: 0, missedAssignment: 1 };
    const { rerender } = render(<RosterPane {...props([student({ assignmentProgress: P() })], { stats, onStatusFilter })} />);
    fireEvent.click(missedTile()!);
    expect(onStatusFilter).toHaveBeenLastCalledWith("missedAssignment");
    rerender(<RosterPane {...props([student({ assignmentProgress: P() })], { stats, onStatusFilter, statusFilter: "missedAssignment" })} />);
    expect(missedTile()!.getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelector(".eb-roster-filter-chip")!.textContent).toContain("فاتهم واجب");
    fireEvent.click(missedTile()!);
    expect(onStatusFilter).toHaveBeenLastCalledWith("all");
  });

  it("while loading it reads «—» like the other figures", () => {
    render(<RosterPane {...props([], { loading: true, stats: { total: 0, active: 0, disabled: 0, archived: 0, neverLogged: 0, missedAssignment: 0 } })} />);
    expect(missedTile()!.textContent).toBe("فاتهم واجب—");
  });

  it("the stylesheet gives the six-figure strip six columns, three on a tablet, and the phone keeps two", () => {
    const css = readFileSync(path.resolve(__dirname, "../page-parts.css"), "utf8");
    expect(css).toMatch(/\.eb-roster-stats\.has-six\{\s*grid-template-columns:repeat\(6,minmax\(0,1fr\)\);/);
    const phone = css.slice(css.indexOf("@media (max-width:767px){"));
    expect(phone).toContain(".eb-roster-stats.has-six{ grid-template-columns:repeat(2,minmax(0,1fr)); }");
    const tablet = css.slice(css.indexOf("@media (max-width:1023px){"), css.indexOf("@media (max-width:767px){"));
    expect(tablet).toContain(".eb-roster-stats.has-six{ grid-template-columns:repeat(3,minmax(0,1fr)); }");
    expect(css).toContain(".eb-roster-stat.tone-danger .eb-roster-stat-label::before{ background:var(--eb-danger); }");
  });
});
