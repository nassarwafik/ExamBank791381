// @vitest-environment happy-dom
//
// H2-0 — CHARACTERIZATION PINS (not fail-first) of App.tsx's SAVED EXAMS list and the local RECOVERY DRAFT of a flat exam. Whose draft it is
// (one teacher's, removed at sign-out) is pinned by legacyRecoveryDraft.d2.test.tsx, the delete confirmation by App.sharedConfirm.21e1.test.tsx;
// this file pins what the draft holds and what opening / restoring puts on the page. Harness: src/test-setup/appHarness.h20.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import App, { type ExamQuestion } from "./App";
import { LOAD, SAVED, builderError, button, card, change, click, currentExam, installApi, json, makeExam, makePlan, makeQuestion, notice, ok, openBuilder, openFlatExam, resetBrowser, savedExamRoutes, untilError, untilNotice } from "./test-setup/appHarness.h20";

beforeEach(resetBrowser);
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const KEY = "ExamBank791381-Recovery-V2:t1";
const LIST = "GET /api/saved-exams", ACT = "POST /api/saved-exams";
const bar = () => document.querySelector(".recovery-draft-bar");
const prompt = () => (document.querySelector(".prompt-card textarea") as HTMLTextAreaElement).value;
const stored = () => JSON.parse(localStorage.getItem(KEY) as string);

describe("H2-0 pin — the saved exams list", () => {
  it("opens with a fresh read, shows each exam, refreshes, and closes without another read", async () => {
    const api = installApi({ [LIST]: () => ok({ exams: [SAVED, { ...SAVED, blobName: "exams/e2.json", title: "بلا تاريخ", savedAt: "" }] }) });
    await openBuilder(App);
    expect(api.to(LIST)).toHaveLength(0);
    await click(button("📚 الامتحانات المحفوظة"));
    await screen.findByText("بلا تاريخ", {}, LOAD);
    const rows = [...document.querySelectorAll(".saved-exam-item")].map(r => [...r.querySelectorAll("strong, span, small")].map(e => e.textContent));
    expect(rows).toEqual([["امتحان الشبكات", "3 سؤال · 30 علامة", "آخر حفظ: " + new Date(SAVED.savedAt).toLocaleString("ar")], ["بلا تاريخ", "3 سؤال · 30 علامة", "آخر حفظ: غير معروف"]]);
    api.routes[LIST] = () => ok({});
    await click(button("↻ تحديث"));
    await screen.findByText("لا توجد امتحانات محفوظة حتى الآن.", {}, LOAD);
    await click(button("✕ إغلاق الامتحانات المحفوظة"));
    expect(document.querySelector(".saved-exams-panel")).toBeNull();
    expect(api.to(LIST)).toHaveLength(2);
  }, 30000);

  it("opening a flat exam loads it by its blob name and starts clean: its plan and request, saved, no answers shown, no old report, list closed", async () => {
    const exam = makeExam([makeQuestion("q1"), makeQuestion("q2")]);
    const api = await openFlatExam(App, exam);
    expect(api.bodies(ACT)).toEqual([{ action: "load", blobName: "exams/e1.json" }]);
    expect(notice()).toBe("✓ تم فتح الامتحان المحفوظ ويمكنك متابعة تعديله.");
    await click(button("👨‍🏫 نسخة المعلم"));
    await click(button("✅ فحص جودة الامتحان"));
    expect([document.querySelectorAll(".answer-box").length, !!document.querySelector(".quality-report")]).toEqual([2, true]);
    await click(button("📚 الامتحانات المحفوظة"));
    await click(await screen.findByRole("button", { name: "فتح وتعديل" }, LOAD));
    await untilNotice("✓ تم فتح الامتحان المحفوظ ويمكنك متابعة تعديله.");
    expect([document.querySelectorAll(".answer-box").length, document.querySelector(".quality-report"), document.querySelector(".saved-exams-panel"), document.getElementById("generated-exam")?.className]).toEqual([0, null, null, "generated-exam preview-edit"]);
    expect([prompt(), document.querySelector(".plan-card h3")?.textContent, document.querySelector(".save-status-line strong")?.textContent]).toEqual(["امتحان شبكات من ثلاثة أسئلة", "خطة الشبكات", "محفوظ"]);
    expect(await currentExam(api)).toEqual(exam);
  }, 30000);

  it("an exam without its own request shows its plan's, and one without a plan shows neither", async () => {
    const api = await openFlatExam(App, makeExam([makeQuestion("q1")], { originalRequest: "", plan: makePlan({ originalRequest: "طلب الخطة" }) }));
    expect(prompt()).toBe("طلب الخطة");
    api.routes[ACT] = () => ok({ exam: makeExam([makeQuestion("q9")], { originalRequest: "", plan: null as never }) });
    await click(button("📚 الامتحانات المحفوظة"));
    await click(await screen.findByRole("button", { name: "فتح وتعديل" }, LOAD));
    await waitFor(() => expect(card("q9")).toBeTruthy(), LOAD);
    expect([prompt(), document.querySelector(".plan-card")]).toEqual(["", null]);
  }, 30000);

  it("a failed opening or deletion says why; a deletion removes only its row", async () => {
    const second = { ...SAVED, blobName: "exams/e2.json", title: "الثاني" };
    const api = installApi({ ...savedExamRoutes(null), [LIST]: () => ok({ exams: [SAVED, second] }), [ACT]: () => json(404, { ok: false, error: "الامتحان غير موجود." }) });
    await openBuilder(App);
    await click(button("📚 الامتحانات المحفوظة"));
    await screen.findByText("الثاني", {}, LOAD);
    const row = (title: string) => screen.getByText(title).closest("article") as HTMLElement;
    const remove = async () => {
      await click(button("حذف", row("الثاني")));
      await click(within(await screen.findByRole("dialog", { name: "حذف امتحان محفوظ" }, LOAD)).getByRole("button", { name: "حذف الامتحان" }));
    };
    await click(button("فتح وتعديل", row("الثاني")));
    await untilError("الامتحان غير موجود.");
    await remove();
    await waitFor(() => expect(api.bodies(ACT)).toHaveLength(2));
    await untilError("الامتحان غير موجود.");
    expect(document.querySelectorAll(".saved-exam-item")).toHaveLength(2);
    api.routes[ACT] = () => ok({ deleted: true });
    await remove();
    await waitFor(() => expect([...document.querySelectorAll(".saved-exam-item strong")].map(e => e.textContent)).toEqual(["امتحان الشبكات"]));
    expect(builderError()).toBeNull();
    expect(api.to(LIST)).toHaveLength(1);
  }, 30000);
});

describe("H2-0 pin — the local recovery draft of a flat exam", () => {
  const big = "data:image/png;base64," + "A".repeat(300000);
  const picture = (...dataUrls: string[]): ExamQuestion["image"] => ({ exists: true, visible: true, origin: "uploaded", prompt: null, assets: dataUrls.map(dataUrl => ({ origin: "uploaded", dataUrl })) });

  it("an edit is written shortly after, without undo versions and without pictures too large for the browser's storage; an unedited exam never is", async () => {
    const exam = makeExam([makeQuestion("q1", { image: picture(big, "data:image/png;base64,AA=="), history: [makeQuestion("old")] }), makeQuestion("q2", { image: picture(big) })]);
    await openFlatExam(App, exam);
    await new Promise(r => setTimeout(r, 2100));                                              // longer than the draft's delay
    expect(localStorage.getItem(KEY)).toBeNull();
    await change(document.querySelector(".prompt-card textarea"), "طلب كُتب بعد الفتح");
    await change(card("q1").querySelector(".marks-field input"), "3");
    await new Promise(r => setTimeout(r, 500));                                               // timers fire in order: a longer stall cannot pass the draft's
    expect(localStorage.getItem(KEY)).toBeNull();                                             // not on every keystroke
    await waitFor(() => expect(localStorage.getItem(KEY)).toBeTruthy(), LOAD);
    const draft = stored();
    expect(Object.keys(draft)).toEqual(["exam", "plan", "examPrompt", "savedAt"]);
    expect([draft.plan, draft.examPrompt]).toEqual([exam.plan, "طلب كُتب بعد الفتح"]);
    expect(draft.exam.questions).toEqual([
      { ...exam.questions[0], marks: 3, history: [], image: picture("data:image/png;base64,AA==") },
      { ...exam.questions[1], image: { ...picture(), exists: false, visible: false } }
    ]);
    await waitFor(() => expect(document.querySelector(".save-status-line")?.textContent).toContain("توجد نسخة استرجاع محلية"));
    expect(bar()).toBeTruthy();
    await change(document.querySelector(".prompt-card textarea"), "طلب آخر بلا تعديل بعده");      // the request alone is written too
    await waitFor(() => expect(stored().examPrompt).toBe("طلب آخر بلا تعديل بعده"), LOAD);
    await click(button("👨‍🏫 نسخة المعلم"));
    await click(button("استعادة"));
    expect(document.getElementById("generated-exam")?.className).toBe("generated-exam preview-edit");
    expect(bar()).toBeNull();
    await waitFor(() => expect(bar()).toBeTruthy(), LOAD);                                    // restored work is unsaved: it is written again
    await click(button("💾 حفظ نسخة جديدة"));
    await untilNotice("✓ تم حفظ نسخة جديدة، وأنت الآن تعمل على النسخة الجديدة.");
    expect([bar(), localStorage.getItem(KEY)]).toEqual([null, null]);
  }, 30000);

  it("«استعادة» brings the exam, plan and request back as unsaved work and keeps the stored draft; «حفظ نسخة جديدة» then removes it", async () => {
    const exam = makeExam([makeQuestion("q1", { marks: 4 })]);
    localStorage.setItem(KEY, JSON.stringify({ exam, plan: null, examPrompt: "", savedAt: "2026-10-01T10:00:00Z" }));
    const api = installApi(savedExamRoutes(exam));
    await openBuilder(App);
    await waitFor(() => expect(bar()).toBeTruthy(), LOAD);
    expect(document.getElementById("generated-exam")).toBeNull();                             // offered, never applied by itself
    await click(button("استعادة"));
    expect(notice()).toBe("✓ تم استعادة المسودة المحلية. الصور الكبيرة المولدة بالذكاء الاصطناعي قد تحتاج إلى إعادة إنشاء.");
    expect([bar(), prompt(), document.querySelector(".plan-card h3")?.textContent, document.querySelector(".save-status-line strong")?.textContent]).toEqual([null, "امتحان شبكات من ثلاثة أسئلة", "خطة الشبكات", "تغييرات غير محفوظة"]);
    expect(await currentExam(api)).toEqual(exam);
    expect(localStorage.getItem(KEY)).toBeTruthy();
    await click(button("💾 حفظ نسخة جديدة"));
    await untilNotice("✓ تم حفظ نسخة جديدة، وأنت الآن تعمل على النسخة الجديدة.");
    expect(localStorage.getItem(KEY)).toBeNull();
  }, 30000);

  it("the draft's own plan and request win over the exam's", async () => {
    localStorage.setItem(KEY, JSON.stringify({ exam: makeExam([makeQuestion("q1")]), plan: makePlan({ title: "خطة المسودة" }), examPrompt: "طلب المسودة", savedAt: "" }));
    installApi();
    await openBuilder(App);
    await waitFor(() => expect(bar()).toBeTruthy(), LOAD);
    await click(button("استعادة"));
    expect([prompt(), document.querySelector(".plan-card h3")?.textContent]).toEqual(["طلب المسودة", "خطة المسودة"]);
  }, 30000);

  it("«تجاهل» deletes the draft; a draft without an exam is refused and stays offered", async () => {
    localStorage.setItem(KEY, JSON.stringify({ plan: null, examPrompt: "" }));
    installApi();
    await openBuilder(App);
    await waitFor(() => expect(bar()).toBeTruthy(), LOAD);
    await click(button("استعادة"));
    expect(builderError()).toBe("Recovery draft is invalid.");
    expect(bar()).toBeTruthy();
    await click(button("تجاهل"));
    expect([bar(), localStorage.getItem(KEY), document.getElementById("generated-exam")]).toEqual([null, null, null]);
  }, 30000);
});
