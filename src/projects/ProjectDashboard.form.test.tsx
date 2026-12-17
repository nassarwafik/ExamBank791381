// @vitest-environment happy-dom
// The dashboard's «مكتملون» counts the exam form too (owner request 2026-12-17): where the class's form was opened the server
// sends `completedWithFormCount` (every stage done AND the form handed in) and the card shows it, with the students who
// finished the stages but not the form in its hint. Without the field (no form opened) the card reads as before.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";
import ProjectDashboard from "./ProjectDashboard";
import type { TrackMeta } from "./types";

const TRACKS = [{ trackId: "book", title: "الكتاب" }] as TrackMeta[];
const SUMMARY = { studentCount: 30, avgOverall: 40, trackAverages: { book: 50 }, completedCount: 5, studentsReadyForReview: 3, totalReadyStages: 5, staleCount: 4, trackWeights: { book: 100 }, staleDays: 7 };

function mount(summary: Record<string, unknown>) {
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => String(input).includes("resource=summary")
    ? ({ ok: true, status: 200, json: async () => ({ ok: true, summary }) }) as Response
    : ({ ok: true, status: 200, json: async () => ({ ok: true }) }) as Response) as unknown as typeof fetch;
  render(<ProjectDashboard token="t" projectCode="899373" classId="c1" tracks={TRACKS} />);
}
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const card = (label: string) => Array.from(document.querySelectorAll(".eb-stat-card")).find(c => c.querySelector(".eb-stat-label")?.textContent === label) as HTMLElement | undefined;

describe("«مكتملون» on the project dashboard and the exam form", () => {
  it("shows the students who finished everything, the form included, and those waiting for the form in the hint", async () => {
    mount({ ...SUMMARY, completedWithFormCount: 2 });
    await screen.findByText("لوحة المشروع");
    expect(card("مكتملون")!.querySelector(".eb-stat-value")?.textContent).toBe("2");
    expect(card("مكتملون")!.querySelector(".eb-stat-hint")?.textContent).toBe("بانتظار الاستمارة: 3");
  });
  it("everyone who finished the stages handed the form in: the same number, no one waiting", async () => {
    mount({ ...SUMMARY, completedWithFormCount: 5 });
    await screen.findByText("لوحة المشروع");
    expect(card("مكتملون")!.querySelector(".eb-stat-value")?.textContent).toBe("5");
    expect(card("مكتملون")!.querySelector(".eb-stat-hint")?.textContent).toBe("المراحل والاستمارة");
  });
  it("no form opened (the field is absent): the stages-only count, no hint", async () => {
    mount(SUMMARY);
    await screen.findByText("لوحة المشروع");
    expect(card("مكتملون")!.querySelector(".eb-stat-value")?.textContent).toBe("5");
    expect(card("مكتملون")!.querySelector(".eb-stat-hint")).toBeNull();
  });
});
