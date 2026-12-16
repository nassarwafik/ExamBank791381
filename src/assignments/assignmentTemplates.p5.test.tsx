// @vitest-environment happy-dom
// P5 — «ابدأ من قالب» (owner decisions 2026-12-16: built-in templates + the teacher's own; a template sets the settings and the
// instructions; the four proposed values; a separate bar), through the REAL AssignmentsPanel: applying a template fills the form
// (never the content, the title or the classes) and the create request carries exactly those settings; the teacher's own templates
// are listed, saved from the review step and deleted after a confirmation.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";
import AssignmentsPanel from "../AssignmentsPanel";
import { BUILTIN_TEMPLATES, templateSummary, templateFromForm, teacherTemplateOf, dueAfterLabel } from "./assignmentTemplates";
import { localDate } from "./assignmentsApi";

const NOW = new Date(2026, 11, 16, 10, 0, 0).getTime();
const CLASSES = [{ classId: "c1", name: "الحادي عشر", grade: "11", active: true, status: "active" }];
const EXAM = { examId: "e1", title: "امتحان الوحدة", questions: [{ examQuestionId: "q1", text: "س", marks: 1, presentationType: "open" }] };
const MINE = { templateId: "atp-00000001-aaaa", createdAt: "2026-12-15T08:00:00.000Z", name: "مراجعة أسبوعية", assignmentType: "practice", dueAfterHours: 48, maxAttempts: 3, durationMinutes: 30, attemptPolicy: "continuous", resultsRelease: "manual", latePolicy: null, instructions: "راجع الدرس قبل البدء." };
let calls: { url: string; method: string; body: Record<string, unknown> }[] = [], listResult: () => Promise<Response>;
const json = (body: unknown, status = 200) => Promise.resolve({ ok: status < 400, status, headers: new Headers(), json: async () => body } as unknown as Response);
function routed(input: RequestInfo | URL, init?: RequestInit) {
  const url = String(input), method = (init?.method || "GET").toUpperCase(), body = init?.body ? JSON.parse(String(init.body)) : {};
  calls.push({ url, method, body });
  if (url === "/api/assignment-templates" && body.action === "list") return listResult();
  if (url === "/api/assignment-templates" && body.action === "create") return json({ ok: true, item: { templateId: "atp-00000002-bbbb", createdAt: "2026-12-16T10:00:00.000Z", ...body.template } });
  if (url === "/api/assignment-templates" && body.action === "delete") return json({ ok: true, deleted: true, templateId: body.templateId });
  if (url === "/api/exam-library") return json({ ok: true, catalog: [{ libraryItemId: "L2", title: "غلاف امتحان", category: "infra", description: "", tags: [], questionCount: 1, totalMarks: 1, conversionStatus: "ready", publishable: true }] });
  if (url === "/api/exam-library/L2") return json({ ok: true, item: { examSnapshot: { ...EXAM, title: "غلاف امتحان", coverPage: { enabled: true, activityType: "exam" } } } });
  if (url === "/api/assignment-progress") return json({ ok: true, progress: [] });
  if (url === "/api/assignments" && body.action === "create") return json({ ok: true, assignment: { assignmentId: "new1", classId: body.classId, className: "الحادي عشر", title: body.title, status: "draft", questionCount: 1, totalMarks: 1, maxAttempts: body.maxAttempts, durationMinutes: body.durationMinutes } });
  if (url.startsWith("/api/assignments")) return json({ ok: true, assignments: [] });
  if (url.startsWith("/api/saved-exams")) return json({ ok: true, exams: [] });
  return json({ ok: true });
}
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(NOW); calls = []; localStorage.clear();
  listResult = () => json({ ok: true, items: [MINE], max: 30 });
  (window as unknown as { scrollTo: () => void }).scrollTo = () => {};
  globalThis.fetch = vi.fn(routed) as unknown as typeof fetch;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

async function openComposer() {
  render(<AssignmentsPanel token="t" classes={CLASSES as never} currentExam={EXAM as never} />);
  fireEvent.click((await screen.findAllByRole("button", { name: "إنشاء واجب" }))[0]);
  const composer = await screen.findByRole("region", { name: "إنشاء واجب جديد" });
  const bar = within(composer).getByRole("region", { name: "ابدأ من قالب" });
  return { composer, bar };
}
const card = (scope: HTMLElement, list: string, name: string) => within(within(scope).getByRole("list", { name: list })).getAllByRole("button").find(b => b.querySelector("strong")?.textContent === name)!;
const next = (composer: HTMLElement) => fireEvent.click(within(composer).getByRole("button", { name: "التالي" }));
const templateCalls = (action: string) => calls.filter(c => c.url === "/api/assignment-templates" && c.body.action === action).map(c => c.body);

describe("P5 the templates themselves", () => {
  it("the four built-in templates carry the owner's values, one per type", () => {
    expect(BUILTIN_TEMPLATES.map(t => [t.name, t.assignmentType, t.dueAfterHours, t.maxAttempts, t.durationMinutes, t.attemptPolicy, t.resultsRelease, t.latePolicy])).toEqual([
      ["واجب بيتي", "homework", 72, 2, 0, "pausable", "immediate", { windowHours: 24, deductionPercent: 10 }],
      ["اختبار قصير", "quiz", 24, 1, 15, "continuous", "immediate", null],
      ["اختبار", "exam", 24, 1, 45, "strict", "afterDue", null],
      ["تدريب", "practice", 168, 5, 0, "pausable", "immediate", null]
    ]);
    expect(BUILTIN_TEMPLATES.every(t => t.builtin && t.instructions.length > 20)).toBe(true);
    expect(templateSummary(BUILTIN_TEMPLATES[0])).toBe("آخر موعد بعد 3 أيام · محاولتان · بلا مؤقت · حفظ مؤقت واستكمال · النتائج فور التصحيح · تأخير حتى يوم واحد بخصم 10٪");
    expect(templateSummary(BUILTIN_TEMPLATES[2])).toBe("آخر موعد بعد يوم · محاولة واحدة · 45 دقيقة · صارم · النتائج بعد الموعد النهائي · لا تأخير");
    expect([0, 5, 48, 168, 336].map(dueAfterLabel)).toEqual(["بلا موعد نهائي", "آخر موعد بعد 5 ساعات", "آخر موعد بعد يومين", "آخر موعد بعد أسبوع", "آخر موعد بعد 14 يومًا"]);
  });
  it("the form becomes a template: the window is a length in hours; no deadline → 0 and no late policy", () => {
    const f = { assignmentType: "" as const, openAt: "2026-12-16T10:00", dueAt: "2026-12-19T10:00", maxAttempts: 2, durationMinutes: 30, attemptPolicy: "strict" as const, resultsRelease: "manual" as const, latePolicy: { windowHours: 6, deductionPercent: 5 }, instructions: "  نص  " };
    expect(templateFromForm("  اسم  ", f)).toEqual({ name: "اسم", assignmentType: "", dueAfterHours: 72, maxAttempts: 2, durationMinutes: 30, attemptPolicy: "strict", resultsRelease: "manual", latePolicy: { windowHours: 6, deductionPercent: 5 }, instructions: "نص" });
    expect(templateFromForm("x", { ...f, dueAt: "" })).toMatchObject({ dueAfterHours: 0, latePolicy: null });
    expect(templateFromForm("x", { ...f, dueAt: "2026-12-16T10:10" }).dueAfterHours).toBe(1);
  });
  it("a stored template outside the create request's rules is never shown (nothing is guessed)", () => {
    expect(teacherTemplateOf(MINE)).toMatchObject({ id: MINE.templateId, builtin: false, name: "مراجعة أسبوعية" });
    for (const over of [{ maxAttempts: 11 }, { attemptPolicy: "open" }, { resultsRelease: "never" }, { dueAfterHours: -1 }, { durationMinutes: 1.5 }, { name: " " }, { templateId: "" }, { latePolicy: { windowHours: 0, deductionPercent: 1 } }])
      expect(teacherTemplateOf({ ...MINE, ...over })).toBeNull();
  });
});

describe("P5 «ابدأ من قالب» in the create form", () => {
  it("the bar lists the four built-in templates and the teacher's own (read once)", async () => {
    const { bar } = await openComposer();
    expect(within(within(bar).getByRole("list", { name: "القوالب الجاهزة" })).getAllByRole("button").map(b => b.querySelector("strong")!.textContent)).toEqual(["واجب بيتي", "اختبار قصير", "اختبار", "تدريب"]);
    expect(await within(bar).findByRole("list", { name: "قوالبي" })).toBeTruthy();
    expect(card(bar, "قوالبي", "مراجعة أسبوعية").textContent).toContain("آخر موعد بعد يومين · 3 محاولات · 30 دقيقة");
    expect(card(bar, "قوالبي", "مراجعة أسبوعية").querySelector(".eb-template-type")!.textContent).toBe("تدريب");   // a teacher's template names its type
    expect(card(bar, "القوالب الجاهزة", "اختبار").querySelector(".eb-template-type")).toBeNull();                 // never twice («اختبار» / «اختبار»)
    expect(templateCalls("list")).toHaveLength(1);
  });
  it("applying «اختبار» sets the type, the window, the attempts, the rules and the instructions — never the title or the content — and the create sends them", async () => {
    const { composer, bar } = await openComposer();
    fireEvent.change(within(composer).getByLabelText("عنوان الواجب"), { target: { value: "اختبار الشهر" } });
    fireEvent.click(card(bar, "القوالب الجاهزة", "اختبار"));
    expect(card(bar, "القوالب الجاهزة", "اختبار").getAttribute("aria-pressed")).toBe("true");
    expect(card(bar, "القوالب الجاهزة", "تدريب").getAttribute("aria-pressed")).toBe("false");
    expect(within(bar).getByText(/^طُبّق القالب «اختبار» \(النوع: اختبار\): آخر موعد بعد يوم/)).toBeTruthy();
    expect((within(composer).getByLabelText("نوع الواجب") as HTMLSelectElement).value).toBe("exam");
    expect((within(composer).getByLabelText("تعليمات") as HTMLTextAreaElement).value).toBe(BUILTIN_TEMPLATES[2].instructions);
    expect((within(composer).getByLabelText("عنوان الواجب") as HTMLInputElement).value).toBe("اختبار الشهر");
    expect(within(composer).getByText("امتحان الوحدة")).toBeTruthy();
    next(composer); next(composer);
    expect((within(composer).getByLabelText("آخر موعد") as HTMLInputElement).value).toBe(localDate(24));
    expect((within(composer).getByLabelText("عدد المحاولات") as HTMLSelectElement).value).toBe("1");
    expect((within(composer).getByLabelText("مدة المحاولة (بالدقائق)") as HTMLSelectElement).value).toBe("45");
    next(composer);
    expect((within(composer).getByRole("radio", { name: /^صارم/ }) as HTMLInputElement).checked).toBe(true);
    expect((within(composer).getByRole("radio", { name: /^بعد الموعد النهائي/ }) as HTMLInputElement).checked).toBe(true);
    next(composer);
    fireEvent.click(within(composer).getByRole("button", { name: "إنشاء الواجب" }));
    await waitFor(() => expect(calls.some(c => c.body.action === "create" && c.url === "/api/assignments")).toBe(true));
    const sent = calls.find(c => c.body.action === "create" && c.url === "/api/assignments")!.body;
    expect(sent).toMatchObject({ title: "اختبار الشهر", assignmentType: "exam", maxAttempts: 1, durationMinutes: 45, attemptPolicy: "strict", resultsRelease: "afterDue", instructions: BUILTIN_TEMPLATES[2].instructions, dueAt: new Date(localDate(24)).toISOString() });
    expect(sent).not.toHaveProperty("latePolicy");
  });
  it("«واجب بيتي» turns late submissions on; a later template without them turns them off again", async () => {
    const { composer, bar } = await openComposer();
    fireEvent.click(card(bar, "القوالب الجاهزة", "واجب بيتي"));
    fireEvent.change(within(composer).getByLabelText("عنوان الواجب"), { target: { value: "و" } });
    next(composer); next(composer); next(composer); next(composer);
    expect(within(composer).getByText("يُقبل حتى يوم واحد بعد الموعد، بخصم 10٪ من علامة المحاولة")).toBeTruthy();
    fireEvent.click(within(composer).getByRole("button", { name: "المحتوى" }));
    fireEvent.click(card(within(composer).getByRole("region", { name: "ابدأ من قالب" }), "القوالب الجاهزة", "تدريب"));
    next(composer); next(composer); next(composer); next(composer);
    expect(within(composer).getByText("لا يُقبل بعد الموعد")).toBeTruthy();
  });
  it("the teacher's own template applies its values; deleting it needs a confirmation and removes it", async () => {
    const { composer, bar } = await openComposer();
    fireEvent.click(await within(bar).findByRole("button", { name: /^مراجعة أسبوعية/ }));
    expect((within(composer).getByLabelText("نوع الواجب") as HTMLSelectElement).value).toBe("practice");
    expect((within(composer).getByLabelText("تعليمات") as HTMLTextAreaElement).value).toBe("راجع الدرس قبل البدء.");
    fireEvent.click(within(bar).getByRole("button", { name: "حذف القالب مراجعة أسبوعية" }));
    expect(templateCalls("delete")).toHaveLength(0);
    const confirm = within(bar).getByRole("group", { name: "تأكيد حذف القالب" });
    fireEvent.click(within(confirm).getByRole("button", { name: "إلغاء" }));
    expect(within(bar).queryByRole("group", { name: "تأكيد حذف القالب" })).toBeNull();
    fireEvent.click(within(bar).getByRole("button", { name: "حذف القالب مراجعة أسبوعية" }));
    fireEvent.click(within(within(bar).getByRole("group", { name: "تأكيد حذف القالب" })).getByRole("button", { name: "حذف القالب" }));
    await screen.findByText("✓ حُذف القالب «مراجعة أسبوعية».");
    expect(templateCalls("delete")).toEqual([{ action: "delete", templateId: "atp-00000001-aaaa" }]);
    expect(within(bar).queryByRole("list", { name: "قوالبي" })).toBeNull();
  });
  it("the review step saves the current settings as a template (no content, title or classes) and it joins «قوالبي»", async () => {
    listResult = () => json({ ok: true, items: [], max: 30 });
    const { composer, bar } = await openComposer();
    await within(bar).findByText(/لم تحفظ قوالب بعد/);
    fireEvent.click(card(bar, "القوالب الجاهزة", "اختبار قصير"));
    fireEvent.change(within(composer).getByLabelText("عنوان الواجب"), { target: { value: "و" } });
    next(composer); next(composer); next(composer); next(composer);
    const save = within(composer).getByRole("button", { name: "حفظ كقالب" }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.change(within(composer).getByLabelText("اسم القالب"), { target: { value: " اختبار الحصة " } });
    fireEvent.click(save);
    await screen.findByText(/^✓ حُفظ القالب «اختبار الحصة»/);
    expect(templateCalls("create")).toEqual([{ action: "create", template: { name: "اختبار الحصة", assignmentType: "quiz", dueAfterHours: 24, maxAttempts: 1, durationMinutes: 15, attemptPolicy: "continuous", resultsRelease: "immediate", latePolicy: null, instructions: BUILTIN_TEMPLATES[1].instructions } }]);
    expect((within(composer).getByLabelText("اسم القالب") as HTMLInputElement).value).toBe("");
    fireEvent.click(within(composer).getByRole("button", { name: "المحتوى" }));
    expect(card(within(composer).getByRole("region", { name: "ابدأ من قالب" }), "قوالبي", "اختبار الحصة")).toBeTruthy();
  });
  it("a template's type is the teacher's choice: choosing «بدون نوع» template keeps the form untyped", async () => {
    listResult = () => json({ ok: true, items: [{ ...MINE, assignmentType: undefined }], max: 30 });
    const { composer, bar } = await openComposer();
    fireEvent.click(card(bar, "القوالب الجاهزة", "اختبار"));
    fireEvent.click(await within(bar).findByRole("button", { name: /^مراجعة أسبوعية/ }));
    expect((within(composer).getByLabelText("نوع الواجب") as HTMLSelectElement).value).toBe("");
    expect(within(bar).getByText(/^طُبّق القالب «مراجعة أسبوعية»: /)).toBeTruthy();
  });
  it("a library item never replaces the type a template set (the template is the teacher's choice)", async () => {
    const { composer, bar } = await openComposer();
    fireEvent.click(card(bar, "القوالب الجاهزة", "تدريب"));
    fireEvent.click(within(composer).getByRole("button", { name: "المكتبة الرسمية" }));
    const items = await within(composer).findByRole("list", { name: "عناصر المكتبة" });
    fireEvent.click(within(items).getByRole("button", { name: /^L2 غلاف امتحان/ }));
    await screen.findByText("✓ تم اختيار «غلاف امتحان» من المكتبة الرسمية.");
    expect((within(composer).getByLabelText("نوع الواجب") as HTMLSelectElement).value).toBe("practice");
  });
  it("when the teacher's templates cannot be read, the built-in ones still work and nothing else breaks", async () => {
    listResult = () => json({ ok: false, error: "x" }, 503);
    const { composer, bar } = await openComposer();
    await within(bar).findByText("تعذر تحميل قوالبك الآن؛ القوالب الجاهزة متاحة.");
    fireEvent.click(card(bar, "القوالب الجاهزة", "تدريب"));
    expect((within(composer).getByLabelText("نوع الواجب") as HTMLSelectElement).value).toBe("practice");
  });
  it("at the limit, saving is off and says why", async () => {
    listResult = () => json({ ok: true, items: [MINE], max: 1 });
    const { composer, bar } = await openComposer();
    await within(bar).findByRole("list", { name: "قوالبي" });
    fireEvent.change(within(composer).getByLabelText("عنوان الواجب"), { target: { value: "و" } });
    next(composer); next(composer); next(composer); next(composer);
    fireEvent.change(within(composer).getByLabelText("اسم القالب"), { target: { value: "آخر" } });
    expect((within(composer).getByRole("button", { name: "حفظ كقالب" }) as HTMLButtonElement).disabled).toBe(true);
    expect(within(composer).getByText(/وصلت إلى الحد الأقصى \(1 قالبًا\)/)).toBeTruthy();
  });
});
