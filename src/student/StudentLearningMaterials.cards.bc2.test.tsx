// @vitest-environment happy-dom
// BC2 — the student's «موادي التعليمية» cards in the library's BC1 design (owner request 2026-12-15): each card carries its
// book's tone and its topic icon in a decorative round cover (solutions books add their subject's badge); a book the catalog
// does not know keeps the open book in the primary colour. What the card SHOWS is unchanged: the title, the book number, the
// count and the released units (each still opening the Reader at that unit) and «فتح المادة». The sheet: tokens and
// logical sides only, a tone rule for every catalog tone, reduced motion and forced colours handled, scoped to `.eb-sp-book`.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, within, fireEvent, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { LEARNING_COURSES } from "../learning/catalog";
import StudentLearningMaterials, { type StudentLearningCourse } from "./StudentLearningMaterials";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const course = (courseId: string, title: string, n = 2): StudentLearningCourse => ({
  courseId, title, modules: Array.from({ length: n }, (_, i) => ({ moduleId: courseId + "-m0" + (n - i), title: "الوحدة " + (n - i), order: n - i })),
});
const css = readFileSync(path.join(process.cwd(), "src", "student", "student-learning-cards.css"), "utf8");

function serve(list: StudentLearningCourse[]) {
  vi.spyOn(globalThis, "fetch").mockImplementation(async () => ({ status: 200, ok: true, json: async () => ({ ok: true, materials: list }) } as Response));
}

describe("BC2 — the student's book card", () => {
  it("carries its book's tone and topic icon (with the subject badge on a solutions book) in a decorative cover", async () => {
    serve([course("791381", "شبكات الاتصال"), course("9899271", "899271 حلول امتحانات بجروت مبنى المعطيات"), course("unknown-x", "كتاب آخر")]);
    render(<StudentLearningMaterials token="t" onOpen={vi.fn()} />);
    const net = await screen.findByRole("article", { name: "شبكات الاتصال" });
    const cover = (a: HTMLElement) => a.querySelector(".eb-sp-learning-cover")!;
    const icons = (a: HTMLElement) => [...cover(a).querySelectorAll("[data-course-icon]")].map(s => s.getAttribute("data-course-icon"));
    expect(net.getAttribute("data-tone")).toBe("blue");
    expect(cover(net).getAttribute("aria-hidden")).toBe("true");
    expect(icons(net)).toEqual(["network"]);
    const ds = screen.getByRole("article", { name: "899271 حلول امتحانات بجروت مبنى المعطيات" });
    expect(ds.getAttribute("data-tone")).toBe("emerald");
    expect(icons(ds)).toEqual(["exam", "tree"]);
    const other = screen.getByRole("article", { name: "كتاب آخر" });
    expect(other.hasAttribute("data-tone")).toBe(false);
    expect(icons(other)).toEqual(["book"]);
  });

  it("shows what it showed before: number, count, the released units in order (each opening its unit) and «فتح المادة»", async () => {
    serve([course("791381", "شبكات الاتصال", 3)]);
    const onOpen = vi.fn();
    render(<StudentLearningMaterials token="t" onOpen={onOpen} />);
    const card = await screen.findByRole("article", { name: "شبكات الاتصال" });
    expect(card.querySelector(".eb-sp-learning-meta")?.textContent).toBe("كتاب 791381");
    expect(card.querySelector(".eb-sp-learning-count")?.textContent).toBe("الوحدات المتاحة الآن: 3");
    const units = within(within(card).getByRole("list", { name: "وحدات شبكات الاتصال" })).getAllByRole("button");
    expect(units.map(b => b.textContent)).toEqual(["الوحدة 1", "الوحدة 2", "الوحدة 3"]);
    fireEvent.click(units[1]);
    await waitFor(() => expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ courseId: "791381" }), "791381-m02"));
    expect(within(card).getByRole("button", { name: "فتح المادة" })).toBeTruthy();
  });
});

describe("BC2 — the sheet", () => {
  it("uses design tokens only, logical sides only, and handles reduced motion and forced colours", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/);
    expect(css).not.toMatch(/(?:margin|padding|border)-(?:left|right)\s*:|\b(?:left|right)\s*:/);
    expect(css).toContain("prefers-reduced-motion: reduce");
    expect(css).toContain("forced-colors: active");
    expect(css).toContain(":focus-visible");
  });
  it("has a tone rule for every tone the catalog uses, from the book palette", () => {
    for (const tone of new Set(LEARNING_COURSES.map(c => c.tone))) {
      expect(css, tone).toContain(`.eb-sp-book[data-tone="${tone}"]`);
      expect(css, tone).toContain(`var(--eb-book-${tone})`);
    }
  });
  it("is scoped to the student's book cards", () => {
    for (const sel of css.replace(/\/\*[\s\S]*?\*\//g, "").match(/^[^{}@\n][^{}\n]*(?=\{)/gm) || []) {
      for (const part of sel.split(",")) expect(part.trim()).toMatch(/^\.eb-sp-(book|learning-card\.eb-sp-book|learning-list > li:has\(> \.eb-sp-book\))/);
    }
  });
});
