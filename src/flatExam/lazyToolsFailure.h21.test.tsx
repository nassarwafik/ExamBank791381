// @vitest-environment happy-dom
//
// H2-1 — the flat editor's tools do not load (a dropped connection, a new deployment): every action says so in Arabic, in the editor's own
// error line, its button is free again, the exam is unchanged and no request was sent. The page is never reloaded by itself.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import App from "../App";
import { FLAT_TOOLS_ERROR_TEXT } from "./loadTools";
import { LOAD, button, builderError, card, change, click, currentExam, makeExam, makeQuestion, notice, ok, openFlatExam, resetBrowser, untilError } from "../test-setup/appHarness.h20";

vi.mock("./tools", () => { throw new TypeError("Failed to fetch dynamically imported module"); });
beforeEach(resetBrowser);
afterEach(cleanup);

const TOOL_REQUESTS = /question-ai-action|question-bank-action|exam-quality-fix|analyze-global-exam-instruction|generate-exam/;
const TEMPLATE = { blobName: "templates/t1.json", title: "قالب نهائي", savedAt: "2026-10-01T10:00:00Z", questionCount: 10, totalMarks: 50 };

it("every action that needs a tool says so in the editor, frees its button, sends nothing and leaves the exam as it was", async () => {
  const api = await openFlatExam(App, makeExam([makeQuestion("q1", { aiInstruction: "بسّط السؤال", answer: {} })], { totalMarks: 10 }), { "GET /api/templates": () => ok({ templates: [TEMPLATE] }) });
  const before = await currentExam(api);
  /** Runs one action and waits for its message; the message before it is cleared first by the action itself or by the next click. */
  const fails = async (act: () => Promise<void>, free: () => HTMLButtonElement) => {
    await act();
    await untilError(FLAT_TOOLS_ERROR_TEXT);
    await waitFor(() => expect(free().disabled).toBe(false), LOAD);
    await click(button("حفظ الامتحان"));   // a save clears the error line, so the next message is its own
    await waitFor(() => expect(builderError()).toBeNull(), LOAD);
  };

  await fails(() => click(button("🔄 تغيير السؤال", card("q1"))), () => button("🔄 تغيير السؤال", card("q1")));
  await fails(() => click(button("🤖 تطبيق التعديل", card("q1"))), () => button("🤖 تطبيق التعديل", card("q1")));
  await fails(() => change(card("q1").querySelectorAll("select")[1], "multipleChoice"), () => button("🔄 تغيير السؤال", card("q1")));
  await click(button("✅ فحص جودة الامتحان"));
  await fails(() => click(button("✨ تصحيح جميع الأخطاء")), () => button("✨ تصحيح جميع الأخطاء"));
  expect(screen.queryByRole("button", { name: "↩ التراجع عن الإصلاح التلقائي" })).toBeNull();   // nothing was repaired: nothing to undo
  await change(document.querySelector(".global-ai-box textarea"), "بسّط الكل");
  const global = () => button("🤖 تطبيق على الامتحان بالذكاء الاصطناعي");
  await fails(() => click(global()), global);
  await click(button("🗂 القوالب"));
  const row = await screen.findByText(TEMPLATE.title, {}, LOAD);
  const use = () => within(row.closest("article") as HTMLElement).getByRole<HTMLButtonElement>("button", { name: /استخدام|استعمال|إنشاء/ });
  await fails(() => click(use()), use);

  await click(button("⬇️ تنزيل ملف للـ AI"));
  const remarks = await screen.findByRole("dialog", {}, LOAD);   // the empty answer always asks first, and the dialog itself loads on demand
  await click(within(remarks).getAllByRole("button").at(-1));
  await untilError(FLAT_TOOLS_ERROR_TEXT);
  await waitFor(() => expect(button("⬇️ تنزيل ملف للـ AI").disabled).toBe(false), LOAD);
  expect(notice()).toBe("⚠ تعذر تنزيل ملف AI.");

  expect(api.sent.filter(s => TOOL_REQUESTS.test(s.url))).toEqual([]);
  expect((await currentExam(api)).questions).toEqual(before.questions);
}, 60000);
