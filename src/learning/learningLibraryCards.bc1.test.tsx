// @vitest-environment happy-dom
// BC1 — the library's book card: a round cover with the book's TOPIC icon and its own tone (owner request 2026-12-15).
// Pins the catalog data (every book names a known icon and tone; solutions books name their subject's badge), the card's
// markup (tone, icon, badge, section count; the name, the details and «فتح الكتاب» unchanged) and the sheet's rules
// (tokens only, logical sides only, a tone rule for every tone used, reduced motion and forced colours handled).
import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { LEARNING_COURSES } from "./catalog";
import LearningMaterialsPage from "./LearningMaterialsPage";

afterEach(() => { cleanup(); });

const ICONS = ["network", "summary", "code", "automata", "tree", "hardware", "web", "exam"];
const css = readFileSync(path.join(process.cwd(), "src", "learning", "learning-library-cards.css"), "utf8");

describe("BC1 — catalog", () => {
  it("every book has a known topic icon and a tone", () => {
    for (const c of LEARNING_COURSES) {
      expect(ICONS, c.id).toContain(c.icon);
      expect(c.tone, c.id).toBeTruthy();
    }
  });
  it("the topic books have distinct icons; a solutions book is an exam with its subject's badge", () => {
    const topics = LEARNING_COURSES.filter(c => c.icon !== "exam");
    expect(new Set(topics.map(c => c.icon)).size).toBe(topics.length);
    for (const c of LEARNING_COURSES.filter(c => c.icon === "exam")) expect(ICONS, c.id).toContain(c.badgeIcon);
    expect(LEARNING_COURSES.find(c => c.id === "791381")?.icon).toBe("network");
    expect(LEARNING_COURSES.find(c => c.id === "899271d")?.icon).toBe("tree");
    expect(LEARNING_COURSES.find(c => c.id === "9899271")?.badgeIcon).toBe("tree");
  });
  it("the books' tones are distinct", () => {
    expect(new Set(LEARNING_COURSES.map(c => c.tone)).size).toBe(LEARNING_COURSES.length);
  });
});

describe("BC1 — the card", () => {
  it("carries its tone, its topic icon in a decorative cover, and its section count; name, details and button unchanged", () => {
    render(<LearningMaterialsPage />);
    for (const c of LEARNING_COURSES) {
      const card = screen.getByRole("article", { name: c.title });
      expect(card.getAttribute("data-tone")).toBe(c.tone);
      const cover = card.querySelector(".eb-lm-cover")!;
      expect(cover.getAttribute("aria-hidden")).toBe("true");
      const icons = [...cover.querySelectorAll("[data-course-icon]")].map(s => s.getAttribute("data-course-icon"));
      expect(icons).toEqual(c.badgeIcon ? [c.icon, c.badgeIcon] : [c.icon]);
      expect(within(card).getByText("المادة")).toBeTruthy();
      expect(within(card).getByText("العام الدراسي")).toBeTruthy();
      expect(within(card).getByRole("button", { name: "فتح الكتاب" })).toBeTruthy();
    }
    const networks = screen.getByRole("article", { name: "شبكات الاتصال" });
    expect(within(networks).getByText("9 أقسام")).toBeTruthy();
  });
});

describe("BC1 — the sheet", () => {
  it("uses design tokens only, logical sides only, and handles reduced motion and forced colours", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/);
    expect(css).not.toMatch(/(?:margin|padding|border)-(?:left|right)\s*:|\b(?:left|right)\s*:/);
    expect(css).toContain("prefers-reduced-motion: reduce");
    expect(css).toContain("forced-colors: active");
    expect(css).toContain(":focus-visible");
  });
  it("has a tone rule for every tone the catalog uses, from the book palette", () => {
    for (const tone of new Set(LEARNING_COURSES.map(c => c.tone))) {
      expect(css, tone).toContain(`.eb-lm-book[data-tone="${tone}"]`);
      expect(css, tone).toContain(`var(--eb-book-${tone})`);
    }
  });
  it("is scoped to the library's book cards", () => {
    for (const sel of css.replace(/\/\*[\s\S]*?\*\//g, "").match(/^[^{}@\n][^{}\n]*(?=\{)/gm) || []) {
      for (const part of sel.split(",")) expect(part.trim()).toMatch(/^\.eb-lm-(book|premium-library|cover-badge)/);
    }
  });
});
