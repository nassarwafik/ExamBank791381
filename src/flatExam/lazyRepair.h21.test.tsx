// @vitest-environment happy-dom
//
// H2-1 (review fix 1) — «تصحيح جميع الأخطاء» when its tool is still loading or did not load at first: an edit made meanwhile is kept, an
// exam opened meanwhile is not touched, a retry that works clears the load error, and the undo of an earlier repair stays.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen, waitFor } from "@testing-library/react";
import App from "../App";
import { FLAT_TOOLS_ERROR_TEXT } from "./loadTools";
import { LOAD, builderError, button, card, change, click, currentExam, deferred, json, makeExam, makeQuestion, notice, ok, openFlatExam, resetBrowser, untilError } from "../test-setup/appHarness.h20";

const gate = vi.hoisted(() => ({ before: async () => {} }));
vi.mock("./loadTools", async importOriginal => {
  const real = await importOriginal<typeof import("./loadTools")>();
  return { ...real, loadFlatExamTools: async () => { await gate.before(); return real.loadFlatExamTools(); } };
});
beforeEach(() => { resetBrowser(); gate.before = async () => {}; });
afterEach(cleanup);

const REPAIR = "✨ تصحيح جميع الأخطاء", UNDO = "↩ التراجع عن الإصلاح التلقائي";
const check = () => click(button("✅ فحص جودة الامتحان"));
const repaired = () => waitFor(() => expect(notice()).toMatch(/^✅ /), LOAD);
const marks = () => [...document.querySelectorAll<HTMLInputElement>(".marks-field input")].map(i => Number(i.value));
/** q1 has no marks: repaired without the AI, by the average of the others. */
const exam = () => makeExam([makeQuestion("q1", { marks: 0 }), makeQuestion("q2")], { totalMarks: 20 });
const fail = async () => { throw new Error(FLAT_TOOLS_ERROR_TEXT); };

describe("H2-1 — a repair that waited for its tool", () => {
  it("keeps what the teacher changed meanwhile, and its undo goes back to that", async () => {
    const wait = deferred<void>();
    const api = await openFlatExam(App, exam());
    await check();
    gate.before = () => wait.promise;
    await click(button(REPAIR));
    await change(card("q2").querySelector(".marks-field input"), "7");
    wait.resolve();
    await repaired();
    expect((await currentExam(api)).questions.map(q => q.marks)).toEqual([7, 7]);
    await click(button(UNDO));
    expect(marks()).toEqual([0, 7]);
  }, 40000);

  it("does not touch another exam opened meanwhile", async () => {
    const wait = deferred<void>();
    const api = await openFlatExam(App, exam());
    await check();
    gate.before = () => wait.promise;
    await click(button(REPAIR));
    const other = makeExam([makeQuestion("o1", { marks: 0 }), makeQuestion("o2")], { examId: "E2" });
    api.routes["POST /api/saved-exams"] = () => ok({ exam: other, savedAt: "2026-10-01T10:00:00Z" });
    await click(button(/الامتحانات المحفوظة/));
    await click(await screen.findByRole("button", { name: "فتح وتعديل" }, LOAD));
    await waitFor(() => expect(card("o1")).toBeTruthy(), LOAD);
    wait.resolve();
    await check();
    await waitFor(() => expect(button(REPAIR).disabled).toBe(false), LOAD);
    expect(marks()).toEqual([0, 10]);
    expect(screen.queryByRole("button", { name: UNDO })).toBeNull();
  }, 40000);

  it("a retry that works clears the load error, and only that one; a later failed load keeps the undo", async () => {
    const api = await openFlatExam(App, exam());
    await check();
    gate.before = fail;
    await click(button(REPAIR));
    await untilError(FLAT_TOOLS_ERROR_TEXT);
    gate.before = async () => {};
    await click(button(REPAIR));
    await repaired();
    expect(builderError()).toBeNull();
    expect(marks()).toEqual([10, 10]);

    await change(card("q2").querySelector(".marks-field input"), "0");
    await check();
    gate.before = fail;
    await click(button(REPAIR));
    await untilError(FLAT_TOOLS_ERROR_TEXT);
    await waitFor(() => expect(button(UNDO)).toBeTruthy(), LOAD);

    // an error of something else stays, as before H2-1
    gate.before = async () => {};
    api.routes["POST /api/question-bank-action"] = () => json(500, { ok: false, error: "تعذر البنك." });
    await click(button("🔄 تغيير السؤال", card("q1")));
    await untilError("تعذر البنك.");
    await click(button(REPAIR));
    await waitFor(() => expect(marks()).toEqual([10, 10]), LOAD);
    expect(builderError()).toBe("تعذر البنك.");
  }, 40000);

  it("fields beyond the table's rows are dropped", async () => {
    const f = (n: number) => ({ id: "f" + n, order: n, kind: "boolean" });
    const text = "أكمل\n| العنوان | صحيح |\n|---|---|\n| 10.0.0.1 | |\n| 10.0.0.2 | |";
    const api = await openFlatExam(App, makeExam([makeQuestion("q1", { text, fields: [f(0), f(1), f(2)] })], { totalMarks: 10 }));
    await check();
    await click(button(REPAIR));
    await repaired();
    expect((await currentExam(api)).questions[0].fields).toEqual([f(0), f(1)]);
  }, 40000);
});
