// @vitest-environment happy-dom
//
// H2-0 — CHARACTERIZATION PINS (not fail-first) of App.tsx's «تنزيل ملف للـ AI»: the whole downloaded document, its file name, the pictures,
// the check before it and its failure. The instruction list inside is pinned by legacyExportInstructions.test.ts. H2-1 moves this code out of
// the first download, so the document is compared whole. Harness: src/test-setup/appHarness.h20.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import App, { type ExamQuestion } from "./App";
import { legacyExportInstructionsForAI } from "./legacyExportInstructions";
import { DEFAULT_METADATA, LOAD, METADATA, NOW, button, click, deferred, freezeDate, makeExam, makeQuestion, notice, openFlatExam, resetBrowser, untilError, untilNotice } from "./test-setup/appHarness.h20";

let files: { name: string; type: string; text: string; url: string; attached: boolean }[] = [];
let revoked: string[] = [];
beforeEach(() => {
  resetBrowser();
  freezeDate();
  files = []; revoked = [];
  const blobs = new Map<string, Blob>();
  vi.spyOn(URL, "createObjectURL").mockImplementation(blob => { const url = "blob:h20/" + (blobs.size + 1); blobs.set(url, blob as Blob); return url; });
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(url => { revoked.push(url); });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    const blob = blobs.get(this.href);
    if (!blob) return;
    const file = { name: this.download, type: blob.type, text: "", url: this.href, attached: this.isConnected };
    files.push(file);
    void blob.text().then(text => { file.text = text; });
  });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

const DONE = "✓ تم تنزيل ملف Tadris+ AI Export إلى الحاسوب.";
const exportFile = async () => {
  await click(button("⬇️ تنزيل ملف للـ AI"));
  await untilNotice(DONE);
  await waitFor(() => expect(files.at(-1)?.text).toBeTruthy());
  return files.at(-1)!;
};

describe("H2-0 pin — the AI export file", () => {
  it("holds the exam's details, the student's questions without answers, the answer key and the full questions", async () => {
    const q1 = makeQuestion("q1", {
      difficulty: 4, hasCLI: true, requiresCalculation: true, presentationType: "wordBank", textHtml: "<p>نص</p>", secondaryTopics: undefined as unknown as string[],
      wordBank: [" راوتر ", "مبدّل", "راوتر"], options: [{ text: "أول" }, { label: "ثانٍ" }, { value: "ثالث" }, {}],
      fields: [{ label: "الطبقة", kind: "select", options: [{ text: "3" }, { value: "مبدّل" }] }, {}],
      image: { exists: true, visible: false, origin: "bank", prompt: "وصف", assets: [
        { id: "a1", origin: "bank", contentType: "image/webp", dataUrl: "data:image/webp;base64,AA==" }, { origin: "uploaded", dataUrl: "https://files.test/one.png" }, { origin: "bank", dataUrl: "https://files.test/gone.png" }
      ] }
    });
    const q2 = makeQuestion("q2", { difficulty: 9, marks: 20, text: "النطاقات 10.0.0.1 - 10.0.0.9 و 10.0.1.1 - 10.0.1.9" });
    const exam = makeExam([q1, q2], { title: "امتحان الشبكات" });
    const api = await openFlatExam(App, exam, {
      "GET https://files.test/one.png": () => new Response(new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" })),
      "GET https://files.test/gone.png": () => new Response("", { status: 404 })
    });
    const file = await exportFile();
    expect({ name: file.name, type: file.type, attached: file.attached }).toEqual({ name: "امتحان الشبكات-2026-12-01.ai-exam.json", type: "application/json;charset=utf-8", attached: true });
    expect(revoked).toEqual([file.url]);
    expect(document.querySelector("a[download]")).toBeNull();
    expect(api.to("GET https://files.test/one.png")[0].headers.get("x-builder-token")).toBeNull();     // a picture's address never gets the session

    const image = (id: string, origin: string, contentType: string, dataUrl: string) => ({ id, origin, contentType, dataUrl, prompt: "وصف" });
    const first = {
      number: 1, marks: 10, section: "BASIC", topic: "IPV4", secondaryTopics: [], difficulty: 4, difficultyLabel: "Harder", type: "wordBank", hasCLI: true, requiresCalculation: true,
      text: q1.text, textHtml: "<p>نص</p>",
      options: [{ number: 1, text: "أول" }, { number: 2, text: "ثانٍ" }, { number: 3, text: "ثالث" }, { number: 4, text: "" }],
      fields: [{ number: 1, label: "الطبقة", kind: "select" }, { number: 2, label: "حقل 2", kind: "text" }],
      wordBank: ["راوتر", "مبدّل", "3"], table: null,
      images: [image("a1", "bank", "image/webp", "data:image/webp;base64,AA=="), image("q1-img-2", "uploaded", "image/png", "data:image/png;base64,AQID"), image("q1-img-3", "bank", "image/png", "https://files.test/gone.png")]
    };
    // TODAY `table` is null even for a question that lists address ranges: the range pattern in App.tsx never matches (its backslashes are doubled).
    const second = {
      number: 2, marks: 20, section: "BASIC", topic: "IPV4", secondaryTopics: ["SUBNET"], difficulty: 9, difficultyLabel: "Level 9", type: "open", hasCLI: false, requiresCalculation: false,
      text: q2.text, textHtml: "", options: [], fields: [], wordBank: [], table: null, images: []
    };
    const document_ = {
      format: "TadrisPlus-AI-Export", version: 1, exportedAt: NOW, source: "Tadris+", purpose: "Create a polished printable exam PDF with a separate teacher answer key.",
      document: { language: "ar", direction: "rtl", paperSize: "A4", title: "امتحان الشبكات", examId: "E1", totalMarks: 30, questionCount: 2, metadata: METADATA },
      instructionsForAI: legacyExportInstructionsForAI(), originalRequest: exam.originalRequest, plan: exam.plan,
      studentExam: { title: "امتحان الشبكات", totalMarks: 30, metadata: METADATA, questions: [first, second] },
      answerKey: [{ questionNumber: 1, marks: 10, answer: q1.answer }, { questionNumber: 2, marks: 20, answer: q2.answer }],
      fullQuestions: [{ ...first, answer: q1.answer }, { ...second, answer: q2.answer }]
    };
    expect(JSON.parse(file.text)).toEqual(JSON.parse(JSON.stringify(document_)));
    expect(file.text).toBe(JSON.stringify(document_, null, 2));                                          // the same key order and layout, byte for byte
  }, 30000);

  // TODAY the file name's cleaning pattern (its backslashes are doubled) also replaces digits, capital letters, «u» and ; = @ [, and keeps spaces.
  it.each([["  شبكات: 791381 / A?  ", "شبكات- - - -2026-12-01.ai-exam.json"], ["suba ;=@[ ] v", "s-ba - ] v-2026-12-01.ai-exam.json"], ["***", "exam-2026-12-01.ai-exam.json"], ["", "exam-2026-12-01.ai-exam.json"], ["س".repeat(90), "س".repeat(80) + "-2026-12-01.ai-exam.json"]])("the file of an exam titled %j is named %j", async (title, name) => {
    await openFlatExam(App, makeExam([makeQuestion("q1", { marks: 30 })], { title, metadata: undefined }));
    const file = await exportFile();
    expect(file.name).toBe(name);
    expect(JSON.parse(file.text).studentExam.metadata).toEqual(DEFAULT_METADATA);
  }, 30000);

  it("remarks found before the export are listed and asked about; going back exports nothing, going on exports", async () => {
    const broken: ExamQuestion[] = [makeQuestion("q1", { text: " " }), makeQuestion("q2", { answer: {} }), makeQuestion("q3", { presentationType: "wordBank" })];
    await openFlatExam(App, makeExam(broken, { totalMarks: 40 }));
    const remarks = ["مجموع العلامات الحالي 30 وليس 40.", "السؤال 1 بلا نص.", "السؤال 2 بلا نموذج إجابة.", "السؤال 3 مخزن كلمات بلا كلمات."];
    const ask = async (answer: string) => {
      await click(button("⬇️ تنزيل ملف للـ AI"));
      const dialog = await screen.findByRole("dialog", { name: "ملاحظات قبل التصدير" }, LOAD);
      for (const remark of remarks) expect(dialog.textContent).toContain(remark);
      expect(dialog.textContent).toContain("وجد الفحص 4 ملاحظة قبل التصدير.");
      await click(within(dialog).getByRole("button", { name: answer }));
    };
    await ask("العودة للمراجعة");
    expect(notice()).toBe("تم إيقاف التصدير حتى تراجع الملاحظات.");
    expect([...document.querySelectorAll(".quality-report li")].map(li => li.textContent)).toEqual(remarks);
    expect(document.querySelector(".quality-autofix-actions")).toBeNull();
    expect(files).toEqual([]);
    await ask("التصدير رغم ذلك");
    await untilNotice(DONE);
    expect(files).toHaveLength(1);
  }, 30000);

  it("the question before the export names the first six remarks only", async () => {
    await openFlatExam(App, makeExam(Array.from({ length: 7 }, (_, i) => makeQuestion("q" + (i + 1), { answer: {} })), { totalMarks: 70 }));
    await click(button("⬇️ تنزيل ملف للـ AI"));
    const text = (await screen.findByRole("dialog", { name: "ملاحظات قبل التصدير" }, LOAD)).textContent;
    expect([text?.includes("وجد الفحص 7 ملاحظة"), text?.includes("السؤال 6 بلا"), text?.includes("السؤال 7 بلا"), text?.includes("...")]).toEqual([true, true, false, true]);
  }, 30000);

  it("a picture still being made is a remark too", async () => {
    await openFlatExam(App, makeExam([makeQuestion("q1", { marks: 30 })]), { "POST /api/generate-question-image": () => new Promise<Response>(() => {}) });
    await click(button("إنشاء صورة بالذكاء الاصطناعي"));
    await click(button("⬇️ تنزيل ملف للـ AI"));
    expect((await screen.findByRole("dialog", { name: "ملاحظات قبل التصدير" }, LOAD)).textContent).toContain("صورة السؤال 1 ما زالت قيد الإنشاء.");
  }, 30000);

  it("both export buttons wait for the pictures, and a failure says so and frees them", async () => {
    const wait = deferred<Response>();
    const image: ExamQuestion["image"] = { exists: true, visible: true, origin: "bank", prompt: null, assets: [{ origin: "bank", dataUrl: "https://files.test/slow.png" }] };
    await openFlatExam(App, makeExam([makeQuestion("q1", { marks: 30, image })]), { "GET https://files.test/slow.png": () => wait.promise });
    await click(button("👨‍🏫 نسخة المعلم"));
    await click(button("⬇️ تنزيل للـ AI"));
    expect(notice()).toBe("⏳ جارٍ تجهيز ملف AI وتنزيل الصور...");
    expect([button("⏳ جارٍ تجهيز ملف AI...").disabled, button("⏳ جارٍ تجهيز الملف...").disabled]).toEqual([true, true]);
    vi.mocked(URL.createObjectURL).mockImplementation(() => { throw new Error("لا مساحة كافية."); });
    wait.resolve(new Response(new Blob(["x"], { type: "image/png" })));
    await untilError("لا مساحة كافية.");
    expect(notice()).toBe("⚠ تعذر تنزيل ملف AI.");
    expect(button("⬇️ تنزيل للـ AI").disabled).toBe(false);
  }, 30000);
});
