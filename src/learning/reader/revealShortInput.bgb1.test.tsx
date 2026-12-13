// @vitest-environment happy-dom
// BGB1 (docs/enterprise-bagrut-exam-books.md) — REVEAL mode for a WRITTEN answer (shortInput) in the Reader, the owner's «يظهر
// له الإجابة الصحيحة … واذا خطا يظهر لون احمر ويعطي الجواب الصحيح»: nothing of the key before an answer; after a wrong one the
// field turns red, the verdict line names the right answer AS AUTHORED and the worked solution shows (its lines kept); the field
// locks until «أعد السؤال»; an accepted spelling is right; a served block takes the right answer from the server's reply only.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";
import PracticeBlockView from "./PracticeBlockView";
import type { StudyAttemptResponse, StudyHost, StudyResponse } from "../study/types";
import type { PracticeQuestion } from "../content/types";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const SI: PracticeQuestion = {
  kind: "shortInput", prompt: "ماذا نكتب بعد Router# لكي ندخل إلى حالة التعريف؟", answer: "configure terminal", accept: ["conf t"],
  feedback: { explanation: "من حالة السماح ندخل إلى حالة التعريف.\nفيصبح المؤشّر Router(config)#." },
};
const field = () => screen.getByRole("textbox") as HTMLInputElement;
const submit = (text: string) => { fireEvent.change(field(), { target: { value: text } }); fireEvent.click(screen.getByRole("button", { name: "تحقّق" })); };

describe("reveal mode — a written answer, authored key (local)", () => {
  it("nothing of the key before an answer; a WRONG answer: red, «الإجابة الصحيحة: …» as written, the solution, a locked field", () => {
    const { container } = render(<PracticeBlockView question={SI} activityId="q1" reveal />);
    expect(container.textContent).not.toContain("configure terminal");
    expect(container.textContent).not.toContain("حالة التعريف.");
    expect(container.textContent).toContain("اكتب إجابتك ثم اضغط «تحقّق»");

    submit("enable");
    expect(field().className).toContain("is-wrong");
    const verdict = screen.getByRole("status");
    expect(verdict.textContent).toContain("✕ إجابة خاطئة — الإجابة الصحيحة: configure terminal");
    expect(verdict.querySelector("strong bdi")?.textContent).toBe("configure terminal");
    expect(container.querySelector(".learning-reader-practice-explain")?.textContent).toContain("حالة التعريف.\nفيصبح");
    expect(field().readOnly).toBe(true);
    expect((screen.getByRole("button", { name: "تحقّق" }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "أعد السؤال" }));
    expect(field().readOnly).toBe(false);
    expect(field().value).toBe("");
    expect(container.textContent).not.toContain("configure terminal");
  });

  it("an accepted spelling is RIGHT, and the solution shows", () => {
    const { container } = render(<PracticeBlockView question={SI} activityId="q1" reveal />);
    submit("  CONF   T ");
    expect(field().className).toContain("is-right");
    expect(screen.getByRole("status").textContent).toContain("✓ صحيح");
    expect(container.querySelector(".learning-reader-practice-explain")?.textContent).toContain("حالة التعريف.");
  });
});

describe("reveal mode — a written answer, served block (the server decides)", () => {
  it("the right answer comes only from the server's reply", async () => {
    const served: PracticeQuestion = { kind: "shortInput", prompt: SI.prompt };
    const reply: StudyAttemptResponse = {
      ok: true, actor: "student", correct: false, persisted: false, alreadyCompleted: false, gained: 0, study: true,
      page: { pageId: "p1", moduleId: "m1", completed: [], eligible: 1 }, module: { completed: 0, eligible: 1, points: 0, max: 20 }, totalPoints: 0,
      feedback: { explanation: "شرح من الخادم." }, reveal: { kind: "shortInput", answer: "configure terminal" },
    };
    const report = vi.fn((_p: string, _a: string, _r: StudyResponse) => Promise.resolve(reply));
    const study = { pageStatus: () => ({ kind: "ready", completed: new Set<string>(), eligible: 1, module: null }), report } as unknown as StudyHost;
    render(<PracticeBlockView question={served} activityId="q1" pageId="p1" study={study} serverCheck reveal />);
    submit("enable");
    expect(report).toHaveBeenCalledWith("p1", "q1", { kind: "shortInput", text: "enable" });
    expect(await screen.findByText(/الإجابة الصحيحة:/)).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("configure terminal");
    expect(screen.getByText("شرح من الخادم.")).toBeTruthy();
  });
});
