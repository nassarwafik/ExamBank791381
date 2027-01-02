// @vitest-environment happy-dom
//
// ES8 — saving, review and the hand-off to the assignments: what the teacher is told when an exam was never saved, when a save failed and when the
// server holds a newer version (on EVERY step); blockers before warnings; what is said after finalizing; the exam chosen in the existing wizard.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import App from "../App";
import AssignmentsPanel from "../AssignmentsPanel";
import StructuredExamBuilder from "../StructuredExamBuilder";
import { saveView, type StudioSaveFacts } from "./saveFacts";
import { useExamStudioController } from "./useExamStudioController";
import { NETWORK_ERROR_TEXT } from "../userFacingErrors";
import { examSaveState } from "../examHistory";
import { writeStudioView } from "./studioPreference";
import type { StructuredExam } from "../examTypes";

const q = (id: string, x: object = {}) => ({ examQuestionId: id, presentationType: "trueFalse", marks: 2, text: "نص " + id, answer: { correct: true }, ...x });
const exam = (x: object = {}, ...qs: object[]): StructuredExam => ({ schemaVersion: 2, examId: "E8", title: "امتحان", status: "draft", createdAt: "2026-10-01T10:00:00Z", updatedAt: "2026-10-01T10:00:00Z", sections: [{ id: "s1", title: "الأول", gradingPolicy: "all", stimuli: {}, questions: qs.length ? qs : [q("q1")] }], ...x }) as unknown as StructuredExam;
const facts = (x: Partial<StudioSaveFacts> = {}): StudioSaveFacts => ({ issue: null, conflict: false, neverSaved: false, ...x });

beforeAll(async () => { await Promise.all([import("../structuredSavePolicy"), import("./StudioWorkspace"), import("./StudioReview"), import("./StudioPublish"), import("./StudioSetup"), import("./StudioExamsHome"), import("../TeacherPlatform")]); });
beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); (window as unknown as { scrollTo: () => void }).scrollTo = () => {};
  window.matchMedia = ((m: string) => ({ matches: false, media: m, addEventListener() {}, removeEventListener() {}, onchange: null, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const settle = (ms = 20) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const click = async (el: Element) => { await act(async () => { fireEvent.click(el); }); await settle(); };
const step = (key: string) => click(document.querySelector(`.st-topbar [data-step="${key}"]`)!);
const alertOf = (kind: string) => document.querySelector(`[data-save-alert="${kind}"]`) as HTMLElement | null;
const chip = () => screen.getByTestId("studio-save-state").textContent;

describe("ES8 — the save facts", () => {
  const refused = () => Object.assign(new Error("refused"), { status: 409, payload: { code: "EXAM_CONFLICT", serverEtag: "E-9", serverSavedAt: null, blobName: "exams/E8.json" } });
  const hook = () => { const replies: (() => Promise<unknown>)[] = []; const r = renderHook(() => useExamStudioController({ request: (async () => (replies.shift() ?? (async () => ({ ok: true, etag: "E-new" })))()) as never })); return { c: r.result, replies }; };
  const edit = (c: ReturnType<typeof hook>["c"], title: string) => act(() => c.current.history.update(p => ({ ...p, title })));
  const fail = (e: unknown) => async () => { throw e; };
  it("a failed autosave is a failure, not a success message, and the next save that succeeds takes the message away", async () => {
    const { c, replies } = hook(); act(() => c.current.openExam(exam(), "saved", "E-1")); edit(c, "أ");
    replies.push(fail(new Error(NETWORK_ERROR_TEXT))); await act(async () => { c.current.autosaveDraft(); }); await settle();
    expect(c.current.saveIssue).toMatchObject({ kind: "offline", mode: "draft" }); expect(c.current.notice).toContain("تعذّر الحفظ التلقائي");
    edit(c, "ب"); await act(async () => { c.current.autosaveDraft(); }); await settle();
    expect(examSaveState(c.current.history.history, false)).toBe("saved"); expect(c.current.saveIssue).toBeNull(); expect(c.current.notice).toBe("");
  });
  it("tells a lost connection from a refusal, and remembers which save it was", async () => {
    const { c, replies } = hook(); act(() => c.current.openExam(exam(), "unsaved", null)); expect(c.current.neverSaved).toBe(true);
    replies.push(fail(Object.assign(new Error("الامتحان كبير جدًا."), { status: 413 }))); await act(async () => { await c.current.save("final"); });
    expect(c.current.saveIssue).toEqual({ kind: "server", mode: "final", message: "الامتحان كبير جدًا." }); expect(c.current.neverSaved).toBe(true);
    await act(async () => { await c.current.save("draft"); }); expect(c.current.saveIssue).toBeNull(); expect(c.current.neverSaved).toBe(false);
    replies.push(fail(new TypeError("Failed to fetch"))); edit(c, "ت"); await act(async () => { await c.current.save("draft"); }); expect(c.current.saveIssue?.kind).toBe("offline");
    act(() => c.current.openExam(exam({ examId: "E-other" }), "saved", "E-1")); expect(c.current.saveIssue).toBeNull();
    act(() => c.current.openExam(exam(), "unsaved", null)); replies.push(async () => ({ ok: true })); await act(async () => { await c.current.save("draft"); }); expect(c.current.neverSaved).toBe(false);   // a server that reports no version
  });
  it("a conflict after a failed autosave: only the conflict is left", async () => {
    const { c, replies } = hook(); act(() => c.current.openExam(exam(), "saved", "E-1")); edit(c, "أ"); replies.push(fail(new TypeError("x"))); await act(async () => { c.current.autosaveDraft(); }); await settle(); expect(c.current.saveIssue).not.toBeNull();
    replies.push(fail(refused())); await act(async () => { await c.current.save("draft"); }); expect(c.current.saveIssue).toBeNull(); expect(c.current.notice).toBe(""); expect(c.current.conflict).not.toBeNull();
  });
  it("closing the conflict decides nothing: it stays, autosave waits, and it can be opened again", async () => {
    const { c, replies } = hook(); act(() => c.current.openExam(exam(), "saved", "E-1")); edit(c, "أ");
    replies.push(fail(refused())); await act(async () => { await c.current.save("draft"); }); expect(c.current.conflictOpen).toBe(true); expect(c.current.saveIssue).toBeNull();
    act(() => c.current.dismissConflict()); expect(c.current.conflictOpen).toBe(false); expect(c.current.conflict).not.toBeNull();
    edit(c, "ب"); await act(async () => { c.current.autosaveDraft(); }); await settle(); expect(examSaveState(c.current.history.history, false)).toBe("dirty");
    act(() => c.current.openConflict()); expect(c.current.conflictOpen).toBe(true);
    await act(async () => { c.current.saveAsCopy(); }); await settle(); expect(c.current.conflict).toBeNull(); expect(c.current.conflictOpen).toBe(false); expect(c.current.unassigned).toBe(true);
  });
  it("«not assigned» is known only for an exam made in this session, until the assignments are visited", () => {
    const { c } = hook(); act(() => c.current.openExam(exam(), "saved", "E-1")); expect(c.current.unassigned).toBe(false); act(() => c.current.openExam(exam(), "unsaved")); expect(c.current.unassigned).toBe(false);
    act(() => c.current.openExam(exam(), "unsaved", null)); expect(c.current.unassigned).toBe(true); act(() => c.current.assignmentsVisited()); expect(c.current.unassigned).toBe(false);
  });
  it("the status names the case; what is saved is never called failed", () => {
    const issue = { kind: "offline", mode: "draft", message: "" } as const;
    expect([saveView(facts({ issue, neverSaved: true }), "saved"), saveView(facts({ issue, neverSaved: true, conflict: true }), "dirty"), saveView(facts({ issue, neverSaved: true }), "dirty"), saveView(facts({ neverSaved: true }), "dirty"), saveView(facts({ neverSaved: true }), "recovered"), saveView(facts(), "dirty"), saveView(undefined, "dirty")]).toEqual([null, "conflict", "failed", "never", null, null, null]);
  });
});

const studio = async (props: Partial<React.ComponentProps<typeof StructuredExamBuilder>> = {}) => {
  const view = (x: typeof props) => <StructuredExamBuilder exam={exam()} onChange={() => {}} layout="studio" saveState="dirty" onSave={() => {}} {...props} {...x} />;
  const r = render(view({})); await screen.findByRole("navigation", { name: "خطوات العمل" }); await settle(); return (x: typeof props) => act(async () => { r.rerender(view(x)); });
};
describe("ES8 — the messages in the Studio", () => {
  it("a failed save is said on every step, as an error, with «إعادة المحاولة»", async () => {
    const onSave = vi.fn(); await studio({ onSave, error: "تعذر الاتصال", saveFacts: facts({ issue: { kind: "offline", mode: "draft", message: "تعذر الاتصال" } }) });
    for (const key of ["content", "setup", "review", "publish"]) { await step(key); expect(screen.getAllByRole("alert").filter(x => x.hasAttribute("data-save-alert")), key).toHaveLength(1); expect(alertOf("failed")!.textContent).toContain("الاتصال بالإنترنت"); expect(chip()).toBe("تعذّر الحفظ"); }
    expect(screen.queryByText("تعذر الاتصال")).toBeNull(); await click(within(alertOf("failed")!).getByRole("button", { name: "إعادة المحاولة" })); expect(onSave).toHaveBeenLastCalledWith("draft");
  });
  it("an error without save facts shows on the other steps too", async () => { await studio({ error: "رسالة خطأ", notice: "تم" }); await step("publish"); expect(screen.getByText("رسالة خطأ").getAttribute("role")).toBe("alert"); expect(screen.getByText("تم").getAttribute("role")).toBe("status"); });
  it("a failed autosave is never shown in the success colour; a refusal shows the server's reason; a final save is retried as final", async () => {
    const onSave = vi.fn(), set = await studio({ onSave, notice: "تعذّر الحفظ التلقائي", saveFacts: facts({ issue: { kind: "server", mode: "final", message: "الامتحان كبير." } }) });
    expect(document.querySelector(".st-banner.is-ok")).toBeNull(); expect(alertOf("failed")!.textContent).toContain("لم يُحفظ الامتحان: الامتحان كبير."); await click(within(alertOf("failed")!).getByRole("button")); await settle(); expect(onSave).toHaveBeenCalledWith("final");
    await set({ saveState: "saved" }); expect(alertOf("failed")).toBeNull(); expect(chip()).toBe("محفوظ");
  });
  it("another message is not swallowed by the save alert", async () => {
    const set = await studio({ error: "تعذّر فتح البنك", notice: "✓ أُضيف سؤال", saveFacts: facts({ issue: { kind: "offline", mode: "draft", message: "x" } }) });
    const both = () => { expect(screen.getByText("تعذّر فتح البنك").getAttribute("role")).toBe("alert"); expect(screen.getByText("✓ أُضيف سؤال").getAttribute("role")).toBe("status"); };
    both(); await set({ saveFacts: facts({ conflict: true }) }); both(); await set({ saveFacts: facts({ neverSaved: true }) }); both();
  });
  it("a conflict leads back to its choices", async () => {
    const onOpenConflict = vi.fn(); await studio({ saveFacts: facts({ conflict: true, onOpenConflict }) }); expect(chip()).toBe("تعارض نسخ"); await click(within(alertOf("conflict")!).getByRole("button", { name: "حل التعارض" })); expect(onOpenConflict).toHaveBeenCalledTimes(1);
  });
  it("an exam never saved: the first save is offered once there is a question, and not before", async () => {
    const onSave = vi.fn(), set = await studio({ onSave, exam: exam({ sections: [{ id: "s1", title: "", gradingPolicy: "all", stimuli: {}, questions: [] }] }), saveFacts: facts({ neverSaved: true }) });
    expect(chip()).toBe("لم يُحفظ بعد"); expect(alertOf("never")).toBeNull(); await set({ exam: exam() }); expect(alertOf("never")).not.toBeNull(); expect(onSave).not.toHaveBeenCalled();
    await click(within(alertOf("never")!).getByRole("button", { name: "احفظ المسودة الآن" })); expect(onSave).toHaveBeenCalledWith("draft"); await set({ exam: exam(), saving: true }); expect(chip()).toBe("جارٍ الحفظ…"); expect(alertOf("never")).toBeNull();
  });
  it("after finalizing: «not assigned yet» only when it is known, and the exam goes along only when it is final and saved", async () => {
    const go = vi.fn(), set = await studio({ exam: exam({ status: "final" }), saveState: "saved", onOpenAssignments: go, saveFacts: facts({ unassigned: true }) }); await step("publish");
    const state = () => document.querySelector("[data-final-state]"); expect(state()!.textContent).toContain("تم الاعتماد، لم يُعيَّن للطلاب بعد"); await click(screen.getByRole("button", { name: "الانتقال إلى الواجبات" })); expect(go).toHaveBeenLastCalledWith("E8");
    await set({ saveFacts: facts() }); expect(state()!.textContent).not.toContain("لم يُعيَّن"); await set({ exam: exam({ status: "final" }), saveState: "dirty" }); expect(state()).toBeNull(); await set({ exam: exam(), saveState: "saved" }); expect(state()).toBeNull();
  });
  it("the review lists blockers, then warnings; the simple view keeps the analysis behind one line, the professional view shows it", async () => {
    const bad = exam({}, q("q1", { text: "" }), q("q2")); bad.sections.push({ id: "s2", title: "فارغ", gradingPolicy: "all", stimuli: {}, questions: [] } as never);
    await studio({ exam: bad }); await step("review"); await screen.findByRole("heading", { name: "مراجعة الامتحان" });
    const lists = [...document.querySelectorAll(".st-issue-list")]; expect(lists.map(l => l.getAttribute("aria-label"))).toEqual(["العوائق", "التنبيهات"]);
    for (const [l, level] of [[lists[0], "blocker"], [lists[1], "warning"]] as const) expect([...l.children].every(x => x.getAttribute("data-review-level") === level)).toBe(true);
    expect(document.querySelector(".st-analysis")).toBeNull(); for (const h of ["العلامات حسب الأقسام", "أنواع الأسئلة", "المستويات المعرفية", "الصعوبة"]) expect(screen.getByRole("heading", { name: h })).toBeTruthy(); cleanup();
    writeStudioView("simple"); await studio({ exam: bad }); await step("review"); await screen.findByRole("heading", { name: "مراجعة الامتحان" }); const d = document.querySelector(".st-analysis") as HTMLDetailsElement; expect(d.open).toBe(false); expect(document.querySelectorAll("#st-review-sections, #st-review-types, #st-review-levels, #st-review-difficulty")).toHaveLength(4); expect(d.querySelectorAll("h3")).toHaveLength(4);
  });
});

const CLASSES = [{ classId: "c1", name: "الحادي عشر", grade: "11", active: true, status: "active" }, { classId: "c2", name: "الثاني عشر", grade: "12", active: true, status: "active" }];
const reply = (body: unknown) => Promise.resolve({ ok: true, status: 200, headers: new Headers(), json: async () => body } as unknown as Response);
let saveReply: (() => unknown) | null = null;
let posts: { url: string; body: Record<string, unknown> }[] = [];
const serve = (saved: StructuredExam) => { posts = []; globalThis.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input), body = init?.body ? JSON.parse(String(init.body)) : {}; if (init?.method === "POST") posts.push({ url, body });
  if (url.includes("/api/platform-session")) return reply({ ok: true, role: "teacher", displayName: "أ. أحمد" });
  if (url.includes("/api/teacher-profile")) return reply({ ok: true, profile: { teacherId: "t1", displayName: "أ. أحمد", hasCustomName: false, avatarId: "", profilePhoto: null, updatedAt: "" } });
  if (url.includes("/api/project-tracker")) return reply({ ok: true, projects: [], totalReadyForReview: 0, byProject: {} });
  if (url.includes("/api/assignment-progress")) return reply({ ok: true, progress: [] });
  if (url.includes("/api/assignments")) return reply({ ok: true, assignments: [] });
  if (url.includes("/api/classrooms")) return reply({ ok: true, classes: CLASSES });
  if (url.includes("/api/save-exam-artifact")) return saveReply ? saveReply() : reply({ ok: true, etag: "E-2", blobName: "exams/x.json" });
  if (url.includes("/api/saved-exams")) return reply(body.action === "load" ? { ok: true, exam: saved, blobName: "exams/E8.json", etag: "E-1" } : { ok: true, exams: [{ blobName: "exams/E8.json", examId: "E8", title: saved.title, savedAt: "2026-10-01T10:00:00Z", questionCount: 1, totalMarks: 2 }] });
  return reply({ ok: true });
}) as unknown as typeof fetch; };
const wizard = () => screen.findByRole("region", { name: "إنشاء واجب جديد" }, { timeout: 8000 });

describe("ES8 — the exam in the assignments wizard", () => {
  it("the wizard opens with the exam chosen, no class chosen, and nothing created", async () => {
    serve(exam()); const consumed = vi.fn(); render(<AssignmentsPanel token="t" classes={CLASSES as never} currentExam={exam({ status: "final" })} examCompose={{ examId: "E8", seq: 1 }} onExamComposeConsumed={consumed} />);
    const w = await wizard(); await settle(); expect(consumed).toHaveBeenCalledTimes(1); expect((within(w).getByLabelText("اختيار الامتحان") as HTMLSelectElement).value).toBe("current"); expect(screen.getByText(/حدّد الصف والموعد/)).toBeTruthy();
    await click(within(w).getByRole("button", { name: "التالي" })); for (const c of CLASSES) expect((within(w).getByRole("checkbox", { name: new RegExp("^" + c.name) }) as HTMLInputElement).checked).toBe(false); expect(posts.filter(x => x.body.action === "create")).toEqual([]);
  });
  it("another exam is open than the one asked for: it says so and claims no choice", async () => {
    serve(exam()); render(<AssignmentsPanel token="t" classes={CLASSES as never} currentExam={exam({ examId: "OTHER" })} examCompose={{ examId: "E8", seq: 1 }} />); const w = await wizard(); await settle();
    expect(screen.getByText(/لم يعد الامتحان الذي جئت منه مفتوحًا/)).toBeTruthy(); expect(screen.queryByText(/اختير الامتحان/)).toBeNull(); expect(w).toBeTruthy();
  });
  it("through the real App: a finalized exam → «الانتقال إلى الواجبات» → the wizard holds it", async () => {
    serve(exam({ status: "final", title: "امتحان الوحدة" })); sessionStorage.setItem("examBankBuilderToken", "teacher-token"); sessionStorage.setItem("examBankSessionRole", "teacher"); sessionStorage.setItem("examBankSessionDisplayName", "أ. أحمد");
    render(<App />); await click(await screen.findByRole("button", { name: "باني الامتحان" }, { timeout: 8000 })); await click(await screen.findByRole("button", { name: /^فتح/ }, { timeout: 8000 }));
    await screen.findByRole("navigation", { name: "خطوات العمل" }, { timeout: 8000 }); await step("publish"); await click(await screen.findByRole("button", { name: "الانتقال إلى الواجبات" }));
    const w = await wizard(); await waitFor(() => expect(within(w).getAllByText(/امتحان الوحدة/).length).toBeGreaterThan(0)); expect((within(w).getByLabelText("اختيار الامتحان") as HTMLSelectElement).value).toBe("current"); expect(posts.filter(x => x.body.action === "create" || x.url.includes("save-exam"))).toEqual([]);
  }, 30000);
  it("through the real App: a new exam — a closed conflict stays reachable; «not assigned yet» holds until the assignments are opened", async () => {
    serve(exam()); sessionStorage.setItem("examBankBuilderToken", "teacher-token"); sessionStorage.setItem("examBankSessionRole", "teacher"); sessionStorage.setItem("examBankSessionDisplayName", "أ. أحمد");
    await import("./PasteQuestionsDialog"); await import("./SaveConflictDialog");
    render(<App />); await click(await screen.findByRole("button", { name: "باني الامتحان" }, { timeout: 8000 })); await waitFor(() => expect(document.querySelector('[data-quick-start="short"]')).not.toBeNull(), { timeout: 8000 }); await click(document.querySelector('[data-quick-start="short"]')!);
    await screen.findByRole("navigation", { name: "خطوات العمل" }, { timeout: 8000 }); await click((await screen.findAllByRole("button", { name: /لصق أسئلة من نص/ }))[0]);
    await waitFor(() => expect(document.querySelector(".pq-source")).not.toBeNull()); fireEvent.change(document.querySelector(".pq-source")!, { target: { value: "اشرح عمل المبدّل." } }); await click(screen.getByRole("button", { name: "معاينة الأسئلة" })); await click(screen.getAllByRole("button", { name: /^إضافة/ }).at(-1)!);
    await step("publish"); const main = () => document.querySelector(".st-step-view") as HTMLElement, dialog = () => screen.queryByRole("dialog", { name: "تعارض في الحفظ" });
    saveReply = () => Promise.resolve({ ok: false, status: 409, headers: new Headers(), json: async () => ({ ok: false, code: "EXAM_CONFLICT", error: "نسخة أحدث", serverEtag: "E-9", serverSavedAt: "2026-10-01T10:00:00Z", blobName: "exams/x.json" }) });
    await click(within(main()).getAllByRole("button", { name: "حفظ مسودة" })[0]); await waitFor(() => expect(dialog()).not.toBeNull()); await click(within(dialog()!).getByRole("button", { name: "إلغاء" })); expect(dialog()).toBeNull();
    await click(within(alertOf("conflict")!).getByRole("button", { name: "حل التعارض" })); await waitFor(() => expect(dialog()).not.toBeNull()); await click(within(dialog()!).getByRole("button", { name: "إلغاء" }));
    saveReply = null; await click(within(main()).getAllByRole("button", { name: "اعتماد نهائي" })[0]); await waitFor(() => expect(document.querySelector('[data-final-state="unassigned"]')).not.toBeNull());
    await click(screen.getByRole("button", { name: "الانتقال إلى الواجبات" })); await wizard(); await click(screen.getByRole("button", { name: "باني الامتحان" })); await click(await screen.findByRole("button", { name: "متابعة التحرير" }));
    await waitFor(() => expect(document.querySelector(".st-topbar")).not.toBeNull()); await step("publish"); expect(document.querySelector('[data-final-state="unknown"]')).not.toBeNull();
  }, 30000);
});
