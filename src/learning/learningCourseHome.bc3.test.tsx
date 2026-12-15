// @vitest-environment happy-dom
// BC3 — the book's home page (the course overview) in the library card's design (owner request 2026-12-15): a toned hero with
// the book's round topic cover (and its subject badge on a solutions book), the number of sections, the title, the description,
// «بدء القراءة» and the details; the sections list carries the same tone. Names, roles and actions are unchanged. The sheet:
// tokens and logical sides only, scoped to the overview, reduced motion and forced colours handled.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, within, fireEvent } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { findLearningCourse } from "./catalog";
import LearningMaterialsPage from "./LearningMaterialsPage";

vi.mock("./training/LearningReaderWithTraining", () => ({
  default: (props: { courseId: string }) => <div data-testid="reader" data-course={props.courseId} />,
}));

const reset = () => history.replaceState(null, "", location.pathname);
afterEach(() => { cleanup(); reset(); });
const css = readFileSync(path.join(process.cwd(), "src", "learning", "learning-course-home.css"), "utf8");

function openHome(courseId: string) {
  history.replaceState(null, "", location.pathname + "#/learning/" + courseId);
  render(<LearningMaterialsPage />);
  return screen.getByRole("region", { name: findLearningCourse(courseId)!.productTitle });
}

describe("BC3 — the book's home page", () => {
  it("opens from its library card with a toned hero: the round topic cover, the sections tag, the title and «بدء القراءة»", () => {
    render(<LearningMaterialsPage />);
    fireEvent.click(within(screen.getByRole("article", { name: "شبكات الاتصال" })).getByRole("button", { name: "فتح الكتاب" }));
    const page = screen.getByRole("region", { name: "كتاب 791381 — شبكات الاتصال" });
    const hero = page.querySelector(".eb-lm-home-hero")!;
    expect(hero.getAttribute("data-tone")).toBe("blue");
    const cover = hero.querySelector(".eb-lm-cover")!;
    expect(cover.getAttribute("aria-hidden")).toBe("true");
    expect([...cover.querySelectorAll("[data-course-icon]")].map(s => s.getAttribute("data-course-icon"))).toEqual(["network"]);
    expect(hero.querySelector(".eb-lm-card-eyebrow")?.textContent).toBe("9 أقسام");
    expect(within(hero as HTMLElement).getByRole("heading", { level: 2, name: "كتاب 791381 — شبكات الاتصال" })).toBeTruthy();
    expect(within(hero as HTMLElement).getByRole("button", { name: "بدء القراءة" })).toBeTruthy();
    expect(within(hero as HTMLElement).getByText("المادة")).toBeTruthy();
    expect(page.querySelector(".eb-lm-batches")?.getAttribute("data-tone")).toBe("blue");
  });

  it("a solutions book shows its subject's badge, in its own tone", () => {
    const page = openHome("9899271");
    const hero = page.querySelector(".eb-lm-home-hero")!;
    expect(hero.getAttribute("data-tone")).toBe("emerald");
    expect([...hero.querySelectorAll(".eb-lm-cover [data-course-icon]")].map(s => s.getAttribute("data-course-icon"))).toEqual(["exam", "tree"]);
    expect(page.querySelector(".eb-lm-batches")?.getAttribute("data-tone")).toBe("emerald");
  });

  it("«بدء القراءة» still opens the Reader on that book", async () => {
    const page = openHome("899271");
    fireEvent.click(within(page).getByRole("button", { name: "بدء القراءة" }));
    expect((await screen.findByTestId("reader")).getAttribute("data-course")).toBe("899271");
  });
});

describe("BC3 — the sheet", () => {
  it("uses design tokens only, logical sides only, and handles reduced motion and forced colours", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/);
    expect(css).not.toMatch(/(?:margin|padding|border)-(?:left|right)\s*:|\b(?:left|right)\s*:/);
    expect(css).toContain("prefers-reduced-motion: reduce");
    expect(css).toContain("forced-colors: active");
  });
  it("is scoped to the course overview", () => {
    for (const sel of css.replace(/\/\*[\s\S]*?\*\//g, "").match(/^[^{}@\n][^{}\n]*(?=\{)/gm) || []) {
      for (const part of sel.split(",")) expect(part.trim()).toMatch(/^\.eb-lm-overview /);
    }
  });
});
