// @vitest-environment happy-dom
// CS5 (docs/enterprise-cs5-reader-cs-books.md) — a page of the C# books that holds only added blocks says it once in its head; a page that mixes
// the book with additions keeps every tag and box; every other course is unchanged; the how-to line of an exercise page says what really happens.
import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import LearningPageRenderer from "./LearningPageRenderer";
import type { ContentBlock, ContentPage } from "../content/types";

afterEach(cleanup);
const source = { kind: "book" as const, sourceId: "899371", pdfPageStart: 9 };
const added = { id: "s1", type: "text", origin: "teacher-enrichment", spans: [{ text: "نصّ مضاف" }] } as ContentBlock;
const printed = { id: "b1", type: "text", origin: "book", spans: [{ text: "نصّ الكتاب" }] } as ContentBlock;
const question = (reveal: boolean) => ({ id: "q1", type: "practice", origin: "teacher-enrichment", ...(reveal ? { reveal: true } : {}), question: { kind: "trueFalse", prompt: "سؤال", answer: true } }) as ContentBlock;
function show(courseId: string, blocks: ContentBlock[], layout?: "practice") {
  const page = { id: "p", title: "صفحة", order: 1, source, blocks, ...(layout ? { layout } : {}) } as ContentPage;
  return render(<LearningPageRenderer header={{ courseId, pageTitle: "صفحة", moduleTitle: "و", lessonTitle: "د", position: { index: 1, total: 1 }, source }} body={{ kind: "ready", page }} />).container;
}
describe("CS5 — calm pages", () => {
  it("only a page of added blocks only, and only in the two C# books", () => {
    const calm = (id: string, blocks: ContentBlock[]) => show(id, blocks).querySelector(".learning-reader-page")!.classList.contains("is-calm");
    expect(calm("899371", [added])).toBe(true);
    expect(calm("899371b", [added, question(true)])).toBe(true);
    expect(calm("899371", [printed, added])).toBe(false);
    expect(calm("899371", [])).toBe(false);
    expect(calm("899271", [added])).toBe(false);
    expect(calm("791381s", [added])).toBe(false);
  });
  it("the provenance is still said in words: once in the head, and each tag stays in the document", () => {
    const c = show("899371", [added]);
    expect(c.querySelector(".learning-reader-metarow")!.textContent).toContain("إثراء تعليمي");
    expect(c.querySelectorAll(".learning-reader-enrichment-tag")).toHaveLength(1);
  });
  it("the how-to line: colours and answer in reveal mode, hints otherwise", () => {
    expect(show("899371", [question(true)], "practice").querySelector(".learning-unit-practice-intro")!.textContent).toContain("تظهر الإجابة الصحيحة بالأخضر");
    cleanup();
    const hinted = show("899371", [question(false)], "practice").querySelector(".learning-unit-practice-intro")!.textContent!;
    expect(hinted).toContain("تلميح");
    expect(hinted).not.toContain("بالأخضر");
  });
});
