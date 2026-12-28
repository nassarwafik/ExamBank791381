// H2-3 — the file of «تنزيل لـ AI» as a pure document: no page, no request, no download. The download itself is pinned by
// src/App.exportForAi.h20.test.tsx.
import { describe, expect, it } from "vitest";
import { makeExam, makeQuestion } from "../test-setup/appHarness.h20";
import { aiExportDocument, safeDownloadName, type PortableImage } from "./aiExportDocument";

const picture = (id: string): PortableImage => ({ id, origin: "bank", contentType: "image/png", dataUrl: "data:" + id, prompt: null });

describe("H2-3 — the export document", () => {
  const exam = makeExam([makeQuestion("q1", { answer: { value: "سرّ١" } }), makeQuestion("q2", { answer: { value: "سرّ٢" } })]);
  const file = aiExportDocument(exam, [[], [picture("p2")]], new Date("2026-12-28T10:00:00.000Z"));

  it("each question carries its own pictures, and the date is the one given", () => {
    expect(file.fullQuestions.map(q => q.images.map(i => i.id))).toEqual([[], ["p2"]]);
    expect([file.exportedAt, file.format, file.document.questionCount]).toEqual(["2026-12-28T10:00:00.000Z", "TadrisPlus-AI-Export", 2]);
  });

  it("the answers are in the key and the full questions, never in the student's part", () => {
    expect(file.answerKey.map(k => [k.questionNumber, k.answer])).toEqual([[1, { value: "سرّ١" }], [2, { value: "سرّ٢" }]]);
    expect(file.studentExam.questions).toHaveLength(2);
    expect(JSON.stringify(file.studentExam)).not.toContain("سرّ");
  });

  it("a file name without a title is «exam», and a long one is cut", () => {
    expect([safeDownloadName(""), safeDownloadName("a/b:c"), safeDownloadName("x".repeat(100)).length]).toEqual(["exam", "a-b-c", 80]);
  });
});
