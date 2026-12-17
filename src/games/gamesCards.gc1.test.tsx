// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";
import TeacherGamesPage from "./TeacherGamesPage";
import StudentGamesPage from "./StudentGamesPage";

// GC1 (owner request 2026-12-17) — the teacher's games page gets the toned card look (a band and a round cover); the cover is
// decoration (aria-hidden), the card keeps its name and its one action, and the student's games hub is unchanged.
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("GC1 — toned game cards", () => {
  it("each teacher game card carries a decorative band and cover, and keeps its accessible name and single action", () => {
    render(<TeacherGamesPage token="t" />);
    for (const name of ["تحدّي أنظمة العد", "التحدّي المباشر"]) {
      const card = screen.getByRole("article", { name });
      expect(card.classList.contains("has-cover")).toBe(true);
      expect(card.querySelector(".eb-game-card-band")?.getAttribute("aria-hidden")).toBe("true");
      expect(card.querySelector(".eb-game-card-cover")?.getAttribute("aria-hidden")).toBe("true");
      expect(card.querySelectorAll("button").length).toBe(1);
    }
  });
  it("the student's games hub has no cover (unchanged)", () => {
    const { container } = render(<StudentGamesPage token="t" onBack={vi.fn()} />);
    expect(container.querySelectorAll(".eb-game-card").length).toBe(2);
    expect(container.querySelector(".has-cover, .eb-game-card-cover, .eb-game-card-band")).toBeNull();
  });
});
