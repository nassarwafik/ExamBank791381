import { describe, it, expect } from "vitest";
import { buildIndex, courseIndex, courseIds } from "../src/lib/assistant/retrieval-index.js";

// DS3 (docs/enterprise-ds3-exercise-bank.md) — the exercise bank in the assistant's index: an exercise's statement is indexed, its given
// material (table, signature, drawing) and its solution are not; a code or a drawing of a lesson stays.
const text = (id, t) => ({ id, type: "text", spans: [{ text: t }] });
const heading = (id, t) => ({ id, type: "heading", text: t });
const table = id => ({ id, type: "table", headers: ["المعطى", "المطلوب"], rows: [["مصفوفة جدوليّة", "معدّل"]] });
const code = (id, t) => ({ id, type: "code", language: "csharp", code: t });
const window_ = (id, hints) => ({ id, type: "guided", guidedType: "ds-solution", title: "الحل", config: { hints, code: "SECRET_ANSWER();" } });
const drawing = id => ({ id, type: "interactive-diagram", diagramType: "ds-figure", title: "مثال", fallback: { text: "رسم المثال" } });
const indexed = blocks => buildIndex([{ courseId: "c", moduleId: "c-m01", module: { id: "c-m01", title: "وحدة", lessons: [{ id: "l", title: "درس", pages: [{ id: "p", title: "صفحة", blocks }] }] } }])
  .passages.map(p => p.text).join("\n");

describe("DS3 — written exercises in the retrieval index", () => {
  it("keeps the statement, leaves out the given table, signature, drawing and the solution", () => {
    const t = indexed([heading("h1", "شرح"), code("k1", "LessonCode();"), drawing("d0"), heading("h2", "تمرين 1"), text("t1", "اكتب عملية المعدّل"), table("g1"), code("k2", "Signature(int[] A)"), drawing("d1"), window_("w1", ["تلميح"])]);
    expect(t).toContain("تمرين 1");
    expect(t).toContain("اكتب عملية المعدّل");
    expect(t).toContain("LessonCode();");
    expect(t.match(/رسم المثال/g)).toHaveLength(1);   // the lesson's own drawing
    for (const gone of ["جدوليّة", "Signature", "SECRET_ANSWER", "تلميح"]) expect(t, gone).not.toContain(gone);
  });
  it("a window without staged hints changes nothing before it (the other books' assignment pages)", () => {
    const t = indexed([heading("h", "تمرين"), text("t", "نص"), table("g"), code("k", "Given();"), window_("w", undefined)]);
    expect(t).toContain("Given();");
    expect(t).toContain("جدوليّة");
  });
  it("every bank page of the book is still found by its statement; a signature to write is not indexed (the program of a tracing question is)", () => {
    expect(courseIds()).toContain("899271d");
    const bank = courseIndex("899271d").passages.filter(p => /-l95-/.test(p.pageId));
    expect(new Set(bank.map(p => p.pageId)).size).toBeGreaterThanOrEqual(30);
    expect(bank.filter(p => /public static [^\n]*\)(?!\s*\{)/.test(p.text)).map(p => p.id)).toEqual([]);
  });
});
