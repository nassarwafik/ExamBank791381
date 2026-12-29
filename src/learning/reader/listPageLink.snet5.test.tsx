// @vitest-environment happy-dom
// SNET5 — a list item may open a page of the same book: the Reader shows the page's title as a button; an unknown page shows none, and the
// validator refuses it.
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import LearningPageRenderer from "./LearningPageRenderer";
import { validateLearningCourseContent } from "../content/validation";
import type { ContentPage, LearningCourseContent } from "../content/types";

afterEach(cleanup);
const page = (pageId: string): ContentPage => ({ id: "c-m01-l01-p01", title: "مسار", order: 1, source: { kind: "book", sourceId: "c", pdfPageStart: 1 },
  blocks: [{ id: "b1", type: "list", origin: "teacher-enrichment", variant: "ordered", items: [{ id: "i1", text: [{ text: "بطاقة" }], pageId }] }] });
const show = (pageId: string, open = vi.fn()) => {
  render(<LearningPageRenderer header={{ courseId: "c", courseTitle: "كتاب", moduleTitle: "وحدة", lessonTitle: "درس", pageTitle: "مسار", position: { index: 1, total: 1 } } as never} body={{ kind: "ready", page: page(pageId) } as never}
    bookPages={{ title: id => id === "c-m01-l01-p02" ? "المنافذ" : null, open }} />);
  return open;
};

describe("a list item that opens a page", () => {
  it("shows the page's title and opens it", () => {
    const open = show("c-m01-l01-p02");
    fireEvent.click(screen.getByRole("button", { name: "افتح الصفحة: المنافذ" }));
    expect(open).toHaveBeenCalledWith("c-m01-l01-p02");
  });
  it("shows no button for a page the book does not have", () => {
    show("c-m09-l01-p01");
    expect(screen.queryByRole("button", { name: /افتح/ })).toBeNull();
  });
  it("the validator refuses a page that is not in the course", () => {
    const course = (id: string) => ({ schemaVersion: 1, courseId: "c", title: "كتاب", direction: "rtl", modules: [{ id: "c-m01", title: "وحدة", order: 1, lessons: [{ id: "c-m01-l01", title: "درس", order: 1, pages: [page(id)] }] }] }) as unknown as LearningCourseContent;
    const codes = (id: string) => validateLearningCourseContent(course(id)).map(i => i.code);
    expect(codes("c-m09-l01-p01")).toContain("invalid-review-page");
    expect(codes("c-m01-l01-p01")).not.toContain("invalid-review-page");
  });
});
