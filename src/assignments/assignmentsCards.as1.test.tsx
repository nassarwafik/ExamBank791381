// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import AssignmentList, { type AssignmentListProps } from "./AssignmentList";
import AssignmentsHomeKpis from "./AssignmentsHomeKpis";
import type { Item } from "./types";

// AS1 (owner request 2026-12-17) — «الواجبات» in the toned card design: every assignment card carries its state (data-state: the
// card's tone) and a decorative cover; its title opens the assignment with the same handler as «فتح»; the headline figures carry
// decorative icons. The words (badge, chips, labels) still say everything the colours show.
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const NOW = Date.parse("2026-10-18T08:00:00.000Z");
const item = (id: string, title: string, extra: Partial<Item> = {}): Item => ({ assignmentId: id, classId: "c1", className: "العاشر – أ", title, instructions: "", status: "published", openAt: "2026-10-01T08:00:00.000Z", dueAt: "2026-10-30T08:00:00.000Z", questionCount: 5, totalMarks: 100, maxAttempts: 1, ...extra });
const ITEMS = [
  item("a-open", "واجب مفتوح"),
  item("a-soon", "واجب يُغلق قريبًا", { dueAt: "2026-10-18T20:00:00.000Z" }),
  item("a-draft", "مسودة واجب", { status: "draft" }),
  item("a-closed", "واجب مغلق", { dueAt: "2026-10-10T08:00:00.000Z" }),
];
const props = (extra: Partial<AssignmentListProps> = {}): AssignmentListProps => ({ items: ITEMS, showArchived: false, hasAnyInScope: true, selectedId: "", busy: false, loading: false, onOpen: vi.fn(), onPublish: vi.fn(), onUnpublish: vi.fn(), onEditAttempts: vi.fn(), onEditTiming: vi.fn(), onArchive: vi.fn(), onRestore: vi.fn(), onPurge: vi.fn(), onCreate: vi.fn(), fmt: v => v, now: NOW, ...extra });
const rowOf = (title: string) => screen.getByText(title, { selector: "strong" }).closest("li") as HTMLElement;

describe("AS1 — toned assignment cards", () => {
  it("each card carries its lifecycle state and a decorative cover; the badge still names the state", () => {
    render(<AssignmentList {...props()} />);
    expect(rowOf("واجب مفتوح").getAttribute("data-state")).toBe("open");
    expect(rowOf("واجب يُغلق قريبًا").getAttribute("data-state")).toBe("closingSoon");
    expect(rowOf("مسودة واجب").getAttribute("data-state")).toBe("draft");
    expect(rowOf("واجب مغلق").getAttribute("data-state")).toBe("closed");
    for (const t of ["واجب مفتوح", "مسودة واجب"]) {
      const cover = rowOf(t).querySelector(".eb-assign-cover") as HTMLElement;
      expect(cover.getAttribute("aria-hidden")).toBe("true");
      expect(cover.querySelector("svg")).toBeTruthy();
    }
    expect(within(rowOf("مسودة واجب")).getByText("مسودة")).toBeTruthy();
  });
  it("the title opens the assignment with the same handler as «فتح» (and is disabled while busy)", () => {
    const onOpen = vi.fn();
    const { rerender } = render(<AssignmentList {...props({ onOpen })} />);
    const title = within(rowOf("واجب مفتوح")).getByRole("button", { name: "واجب مفتوح" });
    fireEvent.click(title);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen.mock.calls[0][0].assignmentId).toBe("a-open");
    expect(onOpen.mock.calls[0][1]).toBe(title);
    fireEvent.click(within(rowOf("واجب مفتوح")).getByRole("button", { name: "فتح" }));
    expect(onOpen.mock.calls[1][0].assignmentId).toBe("a-open");
    rerender(<AssignmentList {...props({ onOpen, busy: true })} />);
    expect((within(rowOf("واجب مفتوح")).getByRole("button", { name: "واجب مفتوح" }) as HTMLButtonElement).disabled).toBe(true);
  });
  it("without the home clock a row falls back to the stored status for its state", () => {
    render(<AssignmentList {...props({ now: undefined, items: [item("a1", "واجب منشور")] })} />);
    expect(rowOf("واجب منشور").getAttribute("data-state")).toBe("published");
  });
});

describe("AS1 — the headline figures", () => {
  it("each figure carries a decorative icon; the labels are unchanged", () => {
    const { container } = render(<AssignmentsHomeKpis kpis={{ open: 4, closingSoon: 2, progressKnown: true, pendingReview: 0, pendingAssignments: 0, active: 0, completion: null, expected: 0, submitted: 0 } as never} />);
    const cards = Array.from(container.querySelectorAll(".eb-stat-card"));
    expect(cards.length).toBe(4);
    for (const c of cards) expect(c.querySelector(".eb-stat-icon")?.getAttribute("aria-hidden")).toBe("true");
    expect(cards.map(c => c.querySelector(".eb-stat-label")?.textContent)).toEqual(["مفتوحة الآن", "بانتظار التصحيح", "يحاولون الآن", "نسبة التسليم"]);
  });
});
