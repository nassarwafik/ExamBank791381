// @vitest-environment happy-dom
//
// Tadris+ TU6 — «مهمة جديدة لهذه الحصة» through the REAL AssignmentsPanel (docs/enterprise-individual-tutoring-tu-plan.md §12): the wizard
// opens by itself on the lesson's class with a line naming the lesson; the task is created with the SAME create request as ever, then
// joins the lesson through the EXISTING linkAssignment action. A failed link never loses the task; the target is consumed once; a copy
// made in another class is never linked. TEST data only.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";
import AssignmentsPanel from "../AssignmentsPanel";

const CLASSES = [
  { classId: "c1", name: "الحادي عشر", grade: "11", active: true, status: "active" },
  { classId: "t1", name: "تعليم فردي — سارة", grade: "11", active: true, status: "active", classType: "tutoring" },
];
const SAVED = [{ blobName: "exams/e1.json", examId: "e1", title: "تمارين الكسور", savedAt: "", questionCount: 2, totalMarks: 10 }];
const EXAM = { examId: "e1", title: "تمارين الكسور", totalMarks: 10, questions: ["س١", "س٢"].map((text, i) => ({ examQuestionId: "q" + i, text, marks: 5, presentationType: "open" })) };
let calls: { url: string; method: string; body: Record<string, unknown> }[] = [], linkFails = false;
const json = (body: unknown, status = 200) => Promise.resolve({ ok: status < 400, status, headers: new Headers(), json: async () => body } as unknown as Response);
function routed(input: RequestInfo | URL, init?: RequestInit) {
  const url = String(input), method = (init?.method || "GET").toUpperCase(), body = init?.body ? JSON.parse(String(init.body)) : {};
  calls.push({ url, method, body });
  if (url === "/api/assignment-progress") return json({ ok: true, progress: [] });
  if (url.startsWith("/api/assignments") && method === "GET") return json({ ok: true, assignments: [] });
  if (url === "/api/assignments" && body.action === "create") {
    const c = CLASSES.find(x => x.classId === body.classId)!;
    return json({ ok: true, assignment: { assignmentId: "A-" + body.classId, classId: body.classId, className: c.name, title: body.title, instructions: "", status: "draft", openAt: body.openAt, dueAt: body.dueAt, questionCount: 2, totalMarks: 10, maxAttempts: 1 } });
  }
  if (url === "/api/tutoring-lessons") return linkFails ? json({ ok: false, error: "تعذّر الحفظ الآن." }, 503) : json({ ok: true, lesson: {} });
  if (url.startsWith("/api/saved-exams") && method === "GET") return json({ ok: true, exams: SAVED });
  if (url.startsWith("/api/saved-exams")) return json({ ok: true, exam: EXAM });
  return json({ ok: true });
}
beforeEach(() => { calls = []; linkFails = false; (window as unknown as { scrollTo: () => void }).scrollTo = () => {}; globalThis.fetch = vi.fn(routed) as unknown as typeof fetch; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const LESSON = { classId: "t1", lessonId: "L-1", lessonTitle: "الحصة الأولى: الكسور", seq: 1 };
const posts = (pred: (b: Record<string, unknown>) => boolean) => calls.filter(c => c.method === "POST" && pred(c.body));
async function mountFor(target = LESSON, consumed = vi.fn()) {
  const view = render(<AssignmentsPanel token="t" classes={CLASSES as never} currentExam={null} lessonCompose={target} onLessonComposeConsumed={consumed} />);
  const w = await screen.findByRole("region", { name: "إنشاء واجب جديد" });
  await waitFor(() => expect(within(w).getAllByRole("option").length).toBeGreaterThan(1));
  return { w, view, consumed };
}
async function createIn(w: HTMLElement) {
  fireEvent.change(within(w).getByLabelText("اختيار الامتحان"), { target: { value: "exams/e1.json" } });
  await within(w).findByText("2 سؤال · 10 علامة");
  fireEvent.click(within(w).getByRole("button", { name: /المراجعة/ }));
  fireEvent.click(await within(w).findByRole("button", { name: /^إنشاء الواجب/ }));
}

describe("TU6 — «مهمة جديدة لهذه الحصة» opens the wizard for the lesson and links the created task", () => {
  it("the wizard opens by itself on the lesson's class, names the lesson, and the target is consumed once", async () => {
    const { w, consumed } = await mountFor();
    expect(consumed).toHaveBeenCalledWith(1);
    expect(within(w).getByTestId("composer-lesson-note").textContent).toBe("ستُضاف هذه المهمة إلى الحصة «الحصة الأولى: الكسور» بعد إنشائها.");
    fireEvent.change(within(w).getByLabelText("اختيار الامتحان"), { target: { value: "exams/e1.json" } });
    await within(w).findByText("2 سؤال · 10 علامة");
    fireEvent.click(within(w).getByRole("button", { name: "التالي" }));
    expect((within(w).getByRole("checkbox", { name: /تعليم فردي — سارة/ }) as HTMLInputElement).checked).toBe(true);
    expect((within(w).getByRole("checkbox", { name: /^الحادي عشر/ }) as HTMLInputElement).checked).toBe(false);
  });

  it("creates the task in the lesson's class with the ordinary request, then links it to the lesson", async () => {
    const { w } = await mountFor();
    await createIn(w);
    await waitFor(() => expect(posts(b => b.action === "linkAssignment")).toHaveLength(1));
    expect(posts(b => b.action === "create").map(c => c.body.classId)).toEqual(["t1"]);
    expect(posts(b => b.action === "linkAssignment")[0]).toMatchObject({ url: "/api/tutoring-lessons", body: { action: "linkAssignment", classId: "t1", lessonId: "L-1", assignmentId: "A-t1" } });
    expect(await screen.findByText("✓ أُنشئت المهمة وأُضيفت إلى الحصة «الحصة الأولى: الكسور».")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "إنشاء واجب جديد" })).toBeNull();
  });

  it("a failed link keeps the task and says how to add it; nothing is created twice", async () => {
    linkFails = true;
    const { w } = await mountFor();
    await createIn(w);
    const alert = await screen.findByRole("alert");                                                     // an error, never a success notice
    expect(alert.textContent).toMatch(/أُنشئت المهمة، لكن تعذّرت إضافتها إلى الحصة «الحصة الأولى: الكسور» \(تعذّر الحفظ الآن\.\)\. أضفها من لوحة «الحصص»/);
    expect(screen.queryByText(/✓ أُنشئت المهمة وأُضيفت/)).toBeNull();
    expect(posts(b => b.action === "create")).toHaveLength(1);
  });

  it("the teacher moves the task to another class: that copy is never linked, and the wizard says so", async () => {
    const { w } = await mountFor();
    fireEvent.change(within(w).getByLabelText("اختيار الامتحان"), { target: { value: "exams/e1.json" } });
    await within(w).findByText("2 سؤال · 10 علامة");
    fireEvent.click(within(w).getByRole("button", { name: "التالي" }));
    fireEvent.click(within(w).getByRole("checkbox", { name: /تعليم فردي — سارة/ }));
    fireEvent.click(within(w).getByRole("checkbox", { name: /^الحادي عشر/ }));
    fireEvent.click(within(w).getByRole("button", { name: /المراجعة/ }));
    fireEvent.click(await within(w).findByRole("button", { name: /^إنشاء الواجب/ }));
    expect(await screen.findByText("لم تُنشأ نسخة في صف الحصة، فلم تُضف المهمة إلى الحصة «الحصة الأولى: الكسور».")).toBeTruthy();
    expect(posts(b => b.action === "create").map(c => c.body.classId)).toEqual(["c1"]);
    expect(posts(b => b.action === "linkAssignment")).toHaveLength(0);
  });

  it("a lesson of a class that is not one of the teacher's active classes is never chosen: an ordinary wizard and a calm note", async () => {
    await mountFor({ ...LESSON, classId: "gone" });
    expect(screen.getByText(/تعذّر فتح الحصة المطلوبة: صفها غير متاح الآن/)).toBeTruthy();
    expect(screen.queryByTestId("composer-lesson-note")).toBeNull();
  });

  it("the same target is never re-applied (a re-render with the consumed target does nothing)", async () => {
    const { w, view, consumed } = await mountFor();
    fireEvent.click(within(w).getByRole("button", { name: "إغلاق الإنشاء" }));
    // App hands a fresh object for the same consumed target (same seq): it is not applied again.
    view.rerender(<AssignmentsPanel token="t" classes={[...CLASSES] as never} currentExam={null} lessonCompose={{ ...LESSON }} onLessonComposeConsumed={consumed} />);
    await new Promise(r => setTimeout(r, 20));
    expect(screen.queryByRole("region", { name: "إنشاء واجب جديد" })).toBeNull();
    expect(consumed).toHaveBeenCalledTimes(1);
  });

  it("an ordinary wizard (no lesson) never shows the lesson line nor links anything (pin)", async () => {
    render(<AssignmentsPanel token="t" classes={CLASSES as never} currentExam={null} />);
    fireEvent.click(await screen.findByRole("button", { name: "إنشاء واجب" }));
    const w = await screen.findByRole("region", { name: "إنشاء واجب جديد" });
    await waitFor(() => expect(within(w).getAllByRole("option").length).toBeGreaterThan(1));
    expect(within(w).queryByTestId("composer-lesson-note")).toBeNull();
    await createIn(w);
    await screen.findByText("✓ تم إنشاء الواجب من الامتحان المختار.");
    expect(posts(b => b.action === "linkAssignment")).toHaveLength(0);
  });
});
