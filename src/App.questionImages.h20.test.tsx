// @vitest-environment happy-dom
//
// H2-0 — CHARACTERIZATION PINS (not fail-first) of App.tsx's QUESTION PICTURES in the flat exam editor: upload from the computer, creation
// by the AI, hiding and removing. Harness: src/test-setup/appHarness.h20.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, waitFor } from "@testing-library/react";
import App, { type ExamQuestion } from "./App";
import { NOW, button, builderError, card, click, currentExam, deferred, freezeDate, json, makeExam, makeQuestion, ok, openFlatExam, resetBrowser, untilError } from "./test-setup/appHarness.h20";

beforeEach(resetBrowser);
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

const IMAGE: ExamQuestion["image"] = { exists: true, visible: true, origin: "bank", assets: [{ origin: "bank", dataUrl: "data:image/png;base64,AA==" }], prompt: null };
const GENERATE = "POST /api/generate-question-image";
const status = (id: string) => card(id).querySelector(".image-status-line")?.textContent ?? null;
const pictures = (id: string) => [...card(id).querySelectorAll("img")].map(i => i.getAttribute("src"));
async function upload(id: string, file: File) {
  const input = card(id).querySelector('input[type="file"]') as HTMLInputElement;
  Object.defineProperty(input, "files", { configurable: true, value: [file] });
  await act(async () => { fireEvent.change(input); });
}

describe("H2-0 pin — a question's picture", () => {
  it("an uploaded picture is kept inside the exam as a data URL, and the question before it can be undone", async () => {
    freezeDate();
    const exam = makeExam([makeQuestion("q1", { redoStack: [makeQuestion("undone")] }), makeQuestion("q2")]);
    const api = await openFlatExam(App, exam);
    await upload("q1", new File([new Uint8Array([1, 2, 3])], "a.png", { type: "image/png" }));
    await waitFor(() => expect(pictures("q1")).toEqual(["data:image/png;base64,AQID"]));
    const saved = await currentExam(api);
    expect(saved.questions[0]).toEqual({
      ...exam.questions[0], history: [{ ...exam.questions[0], redoStack: [] }], redoStack: [],
      image: { exists: true, visible: true, origin: "uploaded", prompt: null, assets: [{ id: "uploaded-" + Date.parse(NOW), origin: "uploaded", contentType: "image/png", dataUrl: "data:image/png;base64,AQID" }] }
    });
    expect(saved.questions[1]).toEqual(exam.questions[1]);
    await click(button("↩ تراجع", card("q1")));
    expect(pictures("q1")).toEqual([]);
  }, 30000);

  it("another file type or a file over 3 MB is refused with its reason, on the page and beside the question", async () => {
    const api = await openFlatExam(App, makeExam([makeQuestion("q1")]));
    for (const [file, reason] of [
      [new File(["x"], "a.gif", { type: "image/gif" }), "يمكن رفع صور PNG أو JPG أو WEBP فقط."],
      [new File([new Uint8Array(3 * 1024 * 1024 + 1)], "a.png", { type: "image/png" }), "حجم الصورة كبير جدًا. الحد الأقصى 3 MB."]
    ] as [File, string][]) {
      await upload("q1", file);
      expect([builderError(), status("q1")]).toEqual([reason, reason]);
    }
    await upload("q1", new File([new Uint8Array(3 * 1024 * 1024)], "a.webp", { type: "image/webp" }));   // exactly 3 MB is accepted
    await waitFor(() => expect(pictures("q1")).toHaveLength(1));
    expect(builderError()).toBeNull();
    expect((await currentExam(api)).questions[0].image.assets[0].contentType).toBe("image/webp");
  }, 30000);

  it("«إنشاء صورة بالذكاء الاصطناعي» sends the question, shows its progress, and stores the picture with its prompt", async () => {
    const wait = deferred<Response>();
    const exam = makeExam([makeQuestion("q1"), makeQuestion("q2")]);
    const api = await openFlatExam(App, exam, { [GENERATE]: () => wait.promise });
    await click(button("إنشاء صورة بالذكاء الاصطناعي", card("q1")));
    expect(status("q1")).toBe("جاري إنشاء الصورة... قد يستغرق ذلك عدة ثوانٍ.");
    expect(button("⬆ رفع صورة", card("q1")).disabled).toBe(true);
    expect(button("⬆ رفع صورة", card("q2")).disabled).toBe(false);
    const asset = { id: "ai-1", origin: "ai-generated" as const, contentType: "image/png", dataUrl: "data:image/png;base64,BB==" };
    wait.resolve(ok({ model: "m", prompt: "مخطط شبكة", asset }));
    await waitFor(() => expect(pictures("q1")).toEqual([asset.dataUrl]));
    expect(api.bodies(GENERATE)).toEqual([{ question: exam.questions[0] }]);
    expect((await currentExam(api)).questions[0]).toEqual({ ...exam.questions[0], history: [exam.questions[0]], image: { exists: true, visible: true, origin: "ai-generated", assets: [asset], prompt: "مخطط شبكة" } });
  }, 30000);

  it("a failed creation says why beside the question and leaves it unchanged", async () => {
    const exam = makeExam([makeQuestion("q1")]);
    const api = await openFlatExam(App, exam, { [GENERATE]: () => json(429, { ok: false, error: "بلغت الحد اليومي." }) });
    await click(button("إنشاء صورة بالذكاء الاصطناعي", card("q1")));
    await untilError("بلغت الحد اليومي.");
    expect(status("q1")).toBe("تعذر إنشاء الصورة: بلغت الحد اليومي.");
    expect((await currentExam(api)).questions[0]).toEqual(exam.questions[0]);
  }, 30000);

  it("hiding keeps the picture without an undo step; removing drops it with one; a locked question allows neither upload nor removal", async () => {
    const exam = makeExam([makeQuestion("q1", { image: IMAGE }), makeQuestion("q2", { image: IMAGE, locked: true })]);
    const api = await openFlatExam(App, exam);
    await click(button("إخفاء الصورة", card("q1")));
    expect(pictures("q1")).toEqual([]);
    expect((await currentExam(api)).questions[0]).toEqual({ ...exam.questions[0], image: { ...IMAGE, visible: false } });
    await click(button("إظهار الصورة", card("q1")));
    await click(button("حذف الصورة", card("q1")));
    expect((await currentExam(api)).questions[0]).toEqual({ ...exam.questions[0], history: [exam.questions[0]], image: { exists: false, visible: false, origin: null, assets: [], prompt: null } });
    expect(["⬆ رفع صورة", "إعادة بناء الصورة", "حذف الصورة"].map(name => button(name, card("q2")).disabled)).toEqual([true, true, true]);
  }, 30000);
});
