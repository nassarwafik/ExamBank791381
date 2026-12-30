// @vitest-environment happy-dom
// SNET2 — the calm revision look belongs to the summary booklet alone: a revision page of another book keeps the look it had.
import { it, expect, afterEach } from "vitest";
import { cleanup, render } from "@testing-library/react";
import LearningPageRenderer from "./LearningPageRenderer";

afterEach(cleanup);
const classOf = (courseId: string, revision: boolean) => {
  const page = { id: "p", title: "بطاقة", order: 1, revision, source: { kind: "book", sourceId: courseId, pdfPageStart: 1 },
    blocks: [{ id: "b", type: "callout", kind: "clarification", origin: "teacher-enrichment", spans: [{ text: "تنبيه" }] }] };
  const { container } = render(<LearningPageRenderer header={{ courseId, pageTitle: "بطاقة", moduleTitle: "و", lessonTitle: "د", position: { index: 1, total: 1 } } as never} body={{ kind: "ready", page } as never} />);
  const c = container.querySelector("article")!.className; cleanup(); return c;
};

it("only a revision page of 791381s is drawn as a revision card", () => {
  expect(classOf("791381s", true)).toContain("is-revision");
  expect(classOf("791381s", false)).not.toContain("is-revision");
  for (const id of ["899371", "899371b", "791381", "9899271"]) expect(classOf(id, true), id).not.toContain("is-revision");
  expect(classOf("791381", true)).not.toContain("is-calm");
});
