import { describe, it, expect } from "vitest";
import { buildIndex, courseIndex, courseIds } from "../src/lib/assistant/retrieval-index.js";

// DS3 (docs/enterprise-ds3-exercise-bank.md) — the exercise bank in the assistant's index: an exercise is indexed by its name, so the
// assistant can point to it; its statement, its given material and its solution are not. A code or a drawing of a lesson stays.
const text = (id, t) => ({ id, type: "text", spans: [{ text: t }] });
const heading = (id, t) => ({ id, type: "heading", text: t });
const table = id => ({ id, type: "table", headers: ["المعطى", "المطلوب"], rows: [["مصفوفة جدوليّة", "معدّل"]] });
const code = (id, t) => ({ id, type: "code", language: "csharp", code: t });
const window_ = (id, hints) => ({ id, type: "guided", guidedType: "ds-solution", title: "الحل", config: { hints, code: "SECRET_ANSWER();" } });
const drawing = id => ({ id, type: "interactive-diagram", interactionType: "ds-figure", title: "مثال " + id, fallback: { text: "رسم: " + id } });
const indexed = blocks => buildIndex([{ courseId: "c", moduleId: "c-m01", module: { id: "c-m01", title: "وحدة", lessons: [{ id: "l", title: "درس", pages: [{ id: "p", title: "صفحة", blocks }] }] } }])
  .passages.map(p => p.text).join("\n");

describe("DS3 — written exercises in the retrieval index", () => {
  it("keeps the exercise's name; leaves out its statement, table, signature, drawing and solution", () => {
    const t = indexed([heading("h1", "شرح"), code("k1", "LessonCode();"), drawing("d0"), heading("h2", "تمرين 1"), text("t1", "اكتب عملية المعدّل"), table("g1"), code("k2", "Signature(int[] A)"), drawing("d1"), window_("w1", ["تلميح"])]);
    expect(t).toContain("تمرين 1");
    expect(t).toContain("LessonCode();");
    expect(t).toContain("رسم: d0");          // the lesson's own drawing
    expect(t).not.toContain("مثال d1");
    for (const gone of ["اكتب عملية المعدّل", "جدوليّة", "Signature", "SECRET_ANSWER", "تلميح"]) expect(t, gone).not.toContain(gone);
  });
  it("a window without staged hints changes nothing before it (the other books' assignment pages)", () => {
    const t = indexed([heading("h", "تمرين"), text("t", "نص"), table("g"), code("k", "Given();"), window_("w", undefined)]);
    expect(t).toContain("Given();");
    expect(t).toContain("جدوليّة");
  });
  it("every bank page of the book is still found by its exercises' names; a signature to write is not indexed (the program of a tracing question is)", () => {
    expect(courseIds()).toContain("899271d");
    const bank = courseIndex("899271d").passages.filter(p => /-l95-/.test(p.pageId));
    expect(new Set(bank.map(p => p.pageId)).size).toBeGreaterThanOrEqual(30);
    expect(bank.filter(p => /public static [^\n]*\)(?!\s*\{)/.test(p.text)).map(p => p.id)).toEqual([]);
  });
});

describe("DS4 — the card of an exam question in the retrieval index", () => {
  it("is left out; another table of the page stays, and the question is still named", () => {
    const card = { id: "card", type: "table", headers: ["بطاقة السؤال", ""], rows: [["المستوى", "متقدّم-بطاقي"]] };
    const t = indexed([card, text("t", "نص السؤال"), table("g")]);
    expect(t).toContain("نص السؤال");
    expect(t).toContain("جدوليّة");
    expect(t).not.toContain("متقدّم-بطاقي");
  });
  it("a recorded trace is found by its title and description, not by its step count; another simulator keeps its fallback", () => {
    const sim = (id, simulationType) => ({ id, type: "simulation", simulationType, title: "تتبّع " + id, description: "وصف " + id, fallback: { text: "بديل " + id } });
    const t = indexed([sim("s1", "ds-trace"), sim("s2", "ds-lab")]);
    for (const kept of ["تتبّع s1", "وصف s1", "بديل s2"]) expect(t).toContain(kept);
    expect(t).not.toContain("بديل s1");
  });
  it("no card of the solutions book is indexed", () => {
    const passages = courseIndex("9899271").passages;
    expect(passages.length).toBeGreaterThan(100);
    expect(passages.filter(p => p.text.includes("المستوى (تقدير الكتاب)")).map(p => p.id)).toEqual([]);
  });
});
