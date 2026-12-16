// @vitest-environment happy-dom
// Roster polish R4 — the «الواجبات» column says «سلّم س من م» (owner decisions 2026-12-16). The server counts; the roster only
// shows: the figure in <bdi>, a short bar toned by what was MISSED (0 calm, 1 attention, 2+ danger), one sentence for the tooltip and
// for a screen reader, a sort that puts the lowest share first and keeps rows without counts last, «تعذّر الحساب» when the server
// could not vouch for the class, and — without counts (no assignment access, an archived row) — the column as it was.
import { describe, it, expect, afterEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";
import RosterPane, { type RosterPaneProps } from "./RosterPane";
import { progressSentence, progressSortKey, progressTone, type ReadyProgress } from "./assignmentProgress";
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
    statusLabel: () => "فعّال", fmtDate: (v: string) => "الخميس " + v.slice(0, 10), splitName: () => ({ firstName: "", familyName: "" }),
    ...over,
  };
}
const tasksCells = () => [...document.querySelectorAll("td.eb-col-tasks")] as HTMLElement[];

describe("R4 — the sentence, the tone and the sort key", () => {
  it("words the proposal's worked example with Arabic number agreement", () => {
    expect(progressSentence(P({ missing: 2, inLateWindow: 1, lateUntil: "2026-12-18T12:00:00.000Z", openNow: 1 }), v => "الخميس " + v.slice(0, 10)))
      .toBe("سلّم 2 من 4 واجبات، فاتَه واجبان، منها واحد يمكنه تسليمه حتى الخميس 2026-12-18 وواجب مفتوح الآن");
    expect(progressSentence(P({ due: 1, submitted: 1, missing: 0 }), v => v)).toBe("سلّم 1 من واجب واحد");
    expect(progressSentence(P({ due: 2, submitted: 1, missing: 1 }), v => v)).toBe("سلّم 1 من واجبين، فاتَه واجب واحد");
    expect(progressSentence(P({ due: 12, submitted: 1, missing: 11, openNow: 3 }), v => v)).toBe("سلّم 1 من 12 واجبًا، فاتَه 11 واجبًا و3 واجبات مفتوحة الآن");
    expect(progressSentence(P({ due: 0, submitted: 0, missing: 0, openNow: 2 }), v => v)).toBe("لا واجبات مستحقّة بعد، واجبان مفتوحان الآن");
    expect(progressSentence(P({ due: 3, submitted: 3, missing: 0, incomplete: true }), v => v)).toBe("سلّم 3 من 3 واجبات (تعذّرت قراءة بعض التسليمات)");
  });

  it("the tone follows what was missed: 0 calm, 1 attention, 2+ danger", () => {
    expect(progressTone(P({ missing: 0 }))).toBe("calm");
    expect(progressTone(P({ missing: 1 }))).toBe("attention");
    expect(progressTone(P({ missing: 2 }))).toBe("danger");
    expect(progressTone(P({ due: 1, submitted: 0, missing: 1 }))).toBe("attention");   // 0 % but one missed: not «danger»
  });

  it("sort key: share handed in, «nothing due» after 100 %, no counts → null", () => {
    expect(progressSortKey(P())).toEqual({ share: 0.5, missing: 2 });
    expect(progressSortKey(P({ due: 0, submitted: 0, missing: 0 }))!.share).toBeGreaterThan(1);
    expect(progressSortKey({ unavailable: true })).toBeNull();
    expect(progressSortKey(undefined)).toBeNull();
  });
});

describe("R4 — the roster cell", () => {
  it("shows «س / م» in <bdi> with a bar toned by what was missed, and one sentence for the tooltip and a screen reader", () => {
    render(<RosterPane {...props([student({ assignmentProgress: P() })])} />);
    const [cell] = tasksCells();
    const figure = cell.querySelector("bdi.eb-roster-progress-figure") as HTMLElement;
    expect(figure.textContent).toBe("2 / 4");
    expect(cell.querySelector(".eb-roster-progress")!.className).toContain("is-danger");
    expect((cell.querySelector(".eb-roster-progress-fill") as HTMLElement).style.inlineSize).toBe("50%");
    expect(cell.querySelector(".eb-roster-progress")!.getAttribute("aria-hidden")).toBe("true");
    expect(cell.textContent).toContain("سلّم 2 من 4 واجبات، فاتَه واجبان");
    expect(cell.querySelector("[title]")!.getAttribute("title")).toBe("سلّم 2 من 4 واجبات، فاتَه واجبان");
  });

  it("with handed-in work the cell opens the student's history, named by the sentence", () => {
    const onOpenHistory = vi.fn();
    const row = student({ submittedAssignmentsCount: 3, assignmentProgress: P({ due: 3, submitted: 3, missing: 0 }) });
    render(<RosterPane {...props([row], { onOpenHistory })} />);
    const button = screen.getByRole("button", { name: /^سلّم 3 من 3 واجبات — سجلّ واجبات محمد جوالنة$/ });
    expect(button.querySelector(".eb-roster-progress")!.className).toContain("is-calm");
    fireEvent.click(button);
    expect(onOpenHistory).toHaveBeenCalledWith(row);
  });

  it("nothing due yet: «لا مستحقّ بعد», no bar", () => {
    render(<RosterPane {...props([student({ assignmentProgress: P({ due: 0, submitted: 0, missing: 0, openNow: 1 }) })])} />);
    const [cell] = tasksCells();
    expect(cell.querySelector(".eb-roster-progress-none")!.textContent).toBe("لا مستحقّ بعد");
    expect(cell.querySelector(".eb-roster-progress-track")).toBeNull();
    expect(cell.textContent).toContain("لا واجبات مستحقّة بعد، واجب مفتوح الآن");
  });

  it("the server could not vouch for the class: «تعذّر الحساب», never a figure", () => {
    render(<RosterPane {...props([student({ submittedAssignmentsCount: 2, assignmentProgress: { unavailable: true } })])} />);
    const [cell] = tasksCells();
    expect(cell.textContent).toBe("تعذّر الحساب");
    expect(cell.querySelector(".eb-roster-progress")).toBeNull();
  });

  it("without counts (no assignment access, an archived row) the column is as before and does not sort", () => {
    const onSort = vi.fn();
    render(<RosterPane {...props([student({ submittedAssignmentsCount: 2 }), student({ userId: "u2", displayName: "نبيل حنوت", firstName: "نبيل", familyName: "حنوت" })], { onSort })} />);
    expect(screen.getByRole("button", { name: /الواجبات \(2\)/ })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "الواجبات" }).querySelector("button")).toBeNull();
    expect(tasksCells()[1].textContent).toContain("لا واجبات مسلّمة");
  });

  it("with counts the header sorts by «assignments» and reports its order", () => {
    const onSort = vi.fn();
    const rows = [student({ assignmentProgress: P() })];
    const { rerender } = render(<RosterPane {...props(rows, { onSort })} />);
    fireEvent.click(screen.getByRole("button", { name: /^الواجبات/ }));
    expect(onSort).toHaveBeenCalledWith("assignments");
    rerender(<RosterPane {...props(rows, { onSort, sortKey: "assignments", sortAsc: true })} />);
    expect(screen.getByRole("columnheader", { name: /الواجبات/ }).getAttribute("aria-sort")).toBe("ascending");
  });

  it("an archived row without counts keeps its history link while active rows show counts", () => {
    render(<RosterPane {...props([student({ assignmentProgress: P() }), student({ userId: "u9", archived: true, submittedAssignmentsCount: 1, displayName: "قديم" })])} />);
    expect(screen.getByRole("button", { name: /الواجبات \(1\)/ })).toBeTruthy();
    expect(tasksCells()[0].querySelector(".eb-roster-progress")).not.toBeNull();
  });
});

describe("R4 — style contract", () => {
  const css = readFileSync(path.resolve(__dirname, "../page-parts.css"), "utf8");
  it("tones the figure and bar by class, keeps a 44 px target on touch and names the cell on a phone card", () => {
    expect(css).toMatch(/\.eb-roster-progress\.is-attention \.eb-roster-progress-figure\{ color:var\(--eb-warn-tx\); \}/);
    expect(css).toMatch(/\.eb-roster-progress\.is-danger \.eb-roster-progress-figure\{ color:var\(--eb-danger-tx\); \}/);
    expect(css).toMatch(/\.eb-students-workspace \.eb-roster-progress-button\{ display:inline-flex; align-items:center; min-height:44px; \}/);
    const start = css.indexOf("@media (max-width:767px){\n  /* UX-8a");
    const phone = css.slice(start, css.indexOf("\n}\n", start));
    expect(start).toBeGreaterThan(0);
    expect(phone).toContain('td.eb-col-tasks .eb-roster-progress::before');
  });
});
