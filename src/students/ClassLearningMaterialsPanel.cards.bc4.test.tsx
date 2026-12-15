// @vitest-environment happy-dom
// BC4 — the class materials panel («المواد التعليمية لهذا الصف», in «الصفوف والطلاب») in the library card's design (owner
// request 2026-12-15). (1) The book is named by its NUMBER, as everywhere else (BK1, owner decision 2026-12-14): 9899271 reads
// «كتاب 899271» on its class card and in «إضافة مادة تعليمية» — before this phase both read «كتاب 9899271». (2) The class card
// and each book choice carry the book's tone and its round topic cover (with the subject badge on a solutions book); a book the
// catalog does not know keeps the open book. (3) Nothing else changes: titles, publication toggles and their states. The sheet:
// tokens and logical sides only, scoped to the panel's book cards and the dialog's choices.
import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup, screen, within, fireEvent } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import ClassLearningMaterialsPanel from "./ClassLearningMaterialsPanel";
import type { Classroom, LearningCatalogCourse } from "./types";

afterEach(cleanup);

const modules = (id: string, n: number) => Array.from({ length: n }, (_, i) => ({ moduleId: id + "-m" + (i + 1), title: "وحدة " + (i + 1), order: i + 1 }));
const CATALOG: LearningCatalogCourse[] = [
  { courseId: "791381", title: "شبكات الاتصال", subject: "أنظمة محوسبة", modules: modules("791381", 3) },
  { courseId: "9899271", title: "899271 حلول امتحانات بجروت مبنى المعطيات", subject: "علم الحاسوب", modules: modules("9899271", 2) },
  { courseId: "unknown-x", title: "كتاب آخر", subject: "مادة", modules: modules("unknown-x", 1) },
  { courseId: "899271", title: "الأتمتة", subject: "علم الحاسوب", modules: modules("899271", 2) },
];
const noop = () => {};
function mount(attached: string[]) {
  const classroom: Classroom = {
    classId: "c1", name: "الحادي عشر — أ", grade: "11", schoolYear: "2026", active: true, studentCount: 20, createdAt: "",
    learningMaterials: attached.map(courseId => ({ courseId, visibleModuleIds: courseId === "791381" ? ["791381-m1"] : [] })),
  };
  render(<ClassLearningMaterialsPanel classroom={classroom} classActive catalog={CATALOG} catalogError="" busy={false}
    onRetryCatalog={noop} onAddCourse={noop} onToggleModule={noop} onRemoveCourse={noop} />);
}
const icons = (el: Element) => [...el.querySelectorAll(".eb-lm-class-cover [data-course-icon]")].map(s => s.getAttribute("data-course-icon"));
const css = readFileSync(path.join(process.cwd(), "src", "students", "class-learning-cards.css"), "utf8");

describe("BC4 — the book's number (BK1 parity)", () => {
  it("the class card reads «كتاب 899271 · …» for 9899271, and its id for every other book", () => {
    mount(["9899271", "791381"]);
    expect(screen.getByText("كتاب 899271 · علم الحاسوب")).toBeTruthy();
    expect(screen.getByText("كتاب 791381 · أنظمة محوسبة")).toBeTruthy();
    expect(screen.queryByText(/كتاب 9899271/)).toBeNull();
  });
  it("«إضافة مادة تعليمية» lists 9899271 as «كتاب 899271 · …»", () => {
    mount(["791381"]);
    fireEvent.click(screen.getByRole("button", { name: "إضافة مادة تعليمية" }));
    const dialog = screen.getByRole("dialog");
    const choice = within(dialog).getByRole("radio", { name: /مبنى المعطيات/ }).closest("label")!;
    expect(within(choice).getByText("كتاب 899271 · علم الحاسوب")).toBeTruthy();
    expect(within(dialog).queryByText(/كتاب 9899271/)).toBeNull();
  });
});

describe("BC4 — the design", () => {
  it("each class card carries its book's tone and round topic cover; an unknown book keeps the open book", () => {
    mount(["791381", "9899271", "unknown-x"]);
    const card = (name: string) => screen.getByRole("article", { name });
    expect(card("شبكات الاتصال").getAttribute("data-tone")).toBe("blue");
    expect(icons(card("شبكات الاتصال"))).toEqual(["network"]);
    expect(card("899271 حلول امتحانات بجروت مبنى المعطيات").getAttribute("data-tone")).toBe("emerald");
    expect(icons(card("899271 حلول امتحانات بجروت مبنى المعطيات"))).toEqual(["exam", "tree"]);
    expect(card("كتاب آخر").hasAttribute("data-tone")).toBe(false);
    expect(icons(card("كتاب آخر"))).toEqual(["book"]);
    expect(card("شبكات الاتصال").querySelector(".eb-lm-class-cover")?.getAttribute("aria-hidden")).toBe("true");
  });
  it("the publication toggles are unchanged", () => {
    mount(["791381"]);
    const boxes = within(screen.getByRole("list", { name: "فصول شبكات الاتصال" })).getAllByRole("checkbox") as HTMLInputElement[];
    expect(boxes.map(b => b.checked)).toEqual([true, false, false]);
    expect(within(screen.getByRole("article", { name: "شبكات الاتصال" })).getByText("يرى الطلاب 1 من 3")).toBeTruthy();
  });
  it("each book choice in «إضافة مادة تعليمية» carries its tone and topic cover", () => {
    mount(["791381"]);
    fireEvent.click(screen.getByRole("button", { name: "إضافة مادة تعليمية" }));
    const choice = (name: string) => screen.getByRole("radio", { name: new RegExp(name) }).closest("label")!;
    expect(choice("الأتمتة").getAttribute("data-tone")).toBe("orange");
    expect(icons(choice("الأتمتة"))).toEqual(["automata"]);
    expect(icons(choice("كتاب آخر"))).toEqual(["book"]);
  });
});

describe("BC4 — the sheet", () => {
  it("uses design tokens only, logical sides only, and handles forced colours", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/);
    expect(css).not.toMatch(/(?:margin|padding|border)-(?:left|right)\s*:|\b(?:left|right)\s*:/);
    expect(css).toContain("forced-colors: active");
  });
  it("is scoped to the panel's book cards and the dialog's book choices", () => {
    for (const sel of css.replace(/\/\*[\s\S]*?\*\//g, "").match(/^[^{}@\n][^{}\n]*(?=\{)/gm) || []) {
      for (const part of sel.split(",")) expect(part.trim()).toMatch(/^\.eb-lm-(class-card > article\.eb-lm-book|add-course\.eb-lm-book)/);
    }
  });
});
