import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { isStructuredExam } from "./examTypes";
import { parseStructuredExamJson } from "./structuredExamImport";
import { toSavedStructuredExam } from "./examBuilderState";
import { evaluateExamFinalization } from "./examFinalization";
import { catalogCategories, categoryLabel, type LibraryCatalogItem } from "./examLibrary";

// BGB-G1 — the app's side of the graded Bagrut exams (the 2 Exam Library items BG791381-01, -02, scripts/build-791381b-graded-exams.mjs):
//   • the library page names their category, last;
//   • «فتح نسخة في الباني» opens each item in the structured builder (App.handleCopyLibraryExamToBuilder: a structured exam is copied as
//     it is, so every image stays — the builder's save keeps it); the exam also reads in the builder's own file import with no error and
//     saves and reads back with every key and choice exact (that import keeps only embedded images, by design), and the builder's
//     finalization (the same source the server runs) lets it through.
const LIB = path.join(__dirname, "..", "api", "src", "data", "exam-library");
const IDS = ["BG791381-01", "BG791381-02"];
const item = (id: string) => JSON.parse(fs.readFileSync(path.join(LIB, "items", id + ".json"), "utf8"));
type Q = Record<string, unknown> & { examQuestionId: string };
const qs = (e: { sections: { questions: Q[] }[] }) => e.sections.flatMap(s => s.questions);
const KEPT = ["examQuestionId", "presentationType", "marks", "text", "options", "fields", "wordBank", "categorization", "answer"];
const pick = (q: Q) => KEPT.map(k => q[k] ?? null);
const imageOf = (q: Q) => (q.image as { assets?: { dataUrl?: string }[] } | undefined)?.assets?.[0]?.dataUrl ?? null;

describe("BGB-G1 — the graded Bagrut exams in the app", () => {
  it("the category «امتحانات بعلامة · بجروت 791381» comes last", () => {
    const catalog = JSON.parse(fs.readFileSync(path.join(LIB, "catalog.json"), "utf8")) as LibraryCatalogItem[];
    expect(catalogCategories(catalog).at(-1)).toBe("bagrut-791381b");
    expect(categoryLabel("bagrut-791381b")).toBe("امتحانات بعلامة · بجروت 791381");
  });

  for (const id of IDS) it(id + ": a structured exam the builder copies with every image, imports, saves and finalizes with every key and choice exact", () => {
    const e = item(id).examSnapshot;
    expect(isStructuredExam(e)).toBe(true);
    const imp = parseStructuredExamJson(JSON.stringify(e), id + ".json");
    expect([imp.canOpen, imp.parseErrors, imp.validationErrors.filter(i => i.severity === "error")]).toEqual([true, [], []]);
    expect(qs(imp.exam as never).map(pick)).toEqual(qs(e).map(pick));
    const again = parseStructuredExamJson(JSON.stringify(toSavedStructuredExam(imp.exam!)), "re-export.json");
    expect(qs(again.exam as never).map(pick)).toEqual(qs(e).map(pick));
    // the library copy: the structured exam as it is (a deep copy), saved by the builder — every question keeps its image
    const saved = toSavedStructuredExam(JSON.parse(JSON.stringify(e)));
    expect(qs(saved as never).map(imageOf)).toEqual(qs(e).map(imageOf));
    expect(qs(e).map(imageOf).filter(Boolean)).toHaveLength(id === "BG791381-01" ? 4 : 3);
    expect(evaluateExamFinalization(imp.exam!).blockers.map(b => b.message)).toEqual([]);
  });
});
