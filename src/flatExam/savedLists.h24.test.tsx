// @vitest-environment happy-dom
//
// H2-4 — the two lists by themselves (no page): what each action asks, says and hands to the page. The page's own pins are
// src/App.savedRecovery.h20, App.templates.h20, App.builderServices.h20 and App.examsHome.21f7.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { makeExam, makePlan, makeQuestion } from "../test-setup/appHarness.h20";
import { useExamTemplates, type SavedTemplateListItem } from "./useExamTemplates";
import { useSavedExams, type SavedExamListItem } from "./useSavedExams";

vi.mock("./loadTools", async () => ({ loadFlatExamTools: async () => await import("./tools") }));   // the real tools, loaded at once
afterEach(cleanup);

const saved = (id: string): SavedExamListItem => ({ blobName: id + ".json", examId: id, title: "امتحان " + id, savedAt: "", questionCount: 1, totalMarks: 10 });
const template = (id: string): SavedTemplateListItem => ({ blobName: id + ".json", templateId: id, title: "قالب " + id, savedAt: "", totalMarks: 10, totalQuestions: 1 });

/** Everything a hook says or asks, in order; `answers` are given to its requests one by one. */
function page(answers: unknown[], confirmed = true) {
  const log: unknown[][] = [];
  const say = (name: string) => (...args: unknown[]) => { log.push([name, ...args]); };
  const apiRequest = vi.fn(async (url: string, init?: RequestInit) => {
    log.push([init?.method, url, ...(init?.body ? [JSON.parse(String(init.body))] : [])]);
    const answer = answers.shift();
    if (answer instanceof Error) throw answer;
    return answer;
  });
  const common = { apiRequest: apiRequest as never, confirm: (async (ask: { title: string }) => { log.push(["confirm", ask.title]); return confirmed; }) as never, setBuilderError: say("error"), setActionNotice: say("notice") };
  return { log, common, say };
}
function savedExams(answers: unknown[], confirmed?: boolean) {
  const { log, common, say } = page(answers, confirmed);
  return { log, hook: renderHook(() => useSavedExams({ ...common, openStructured: say("structured"), openFlat: say("flat") })).result };
}
function templates(answers: unknown[], { confirmed = true, generateBusy = false } = {}) {
  const { log, common, say } = page(answers, confirmed);
  return { log, hook: renderHook(() => useExamTemplates({ ...common, generateBusy, openGenerated: say("generated") })).result };
}

describe("H2-4 — saved exams", () => {
  const flat = makeExam([makeQuestion("q1")]);
  const structured = { examId: "S1", title: "منظّم", status: "draft", sections: [] };
  const LOAD = ["POST", "/api/saved-exams", { action: "load", blobName: "a.json" }];

  it("opening reads the list, closing does not; a failed read keeps the list it had", async () => {
    const { log, hook } = savedExams([{ exams: [saved("a")] }, new Error("تعذرت القراءة.")]);
    await act(() => hook.current.toggleSavedExams());
    expect([hook.current.savedExamsOpen, hook.current.savedExams.length, hook.current.savedExamsBusy]).toEqual([true, 1, false]);
    await act(() => hook.current.loadSavedExams());
    expect([hook.current.savedExams.length, hook.current.savedExamsBusy, log.at(-1)]).toEqual([1, false, ["error", "تعذرت القراءة."]]);
    await act(() => hook.current.toggleSavedExams());
    expect([hook.current.savedExamsOpen, log.filter(l => l[0] === "GET").length]).toEqual([false, 2]);
  });

  it("a flat exam goes to the page and closes the list; a structured one goes to the builder with the version its save starts from", async () => {
    const { log, hook } = savedExams([{ exams: [] }, { exam: flat }, { exam: structured, etag: "v7" }, { exam: structured, etag: "" }]);
    await act(() => hook.current.toggleSavedExams());
    log.length = 0;
    await act(() => hook.current.openSavedExam(saved("a")));
    expect(log).toEqual([["error", ""], LOAD, ["flat", flat], ["notice", "✓ تم فتح الامتحان المحفوظ ويمكنك متابعة تعديله."]]);
    expect([hook.current.savedExamsOpen, hook.current.savedExamsBusy]).toEqual([false, false]);
    log.length = 0;
    await act(() => hook.current.openSavedExam(saved("a")));
    await act(() => hook.current.openSavedExam(saved("a")));
    expect(log.filter(l => l[0] === "structured")).toEqual([["structured", structured, "saved", "v7"], ["structured", structured, "saved", undefined]]);
    expect(log.at(-1)).toEqual(["notice", "✓ تم فتح امتحان منظّم للتعديل."]);
  });

  it("a structured exam closes the list; an exam that cannot be read leaves it open and opens nothing", async () => {
    const { log, hook } = savedExams([{ exams: [] }, new Error("غير موجود."), { exam: structured }]);
    await act(() => hook.current.toggleSavedExams());
    await act(() => hook.current.openSavedExam(saved("a")));
    expect([hook.current.savedExamsOpen, hook.current.savedExamsBusy, log.at(-1)]).toEqual([true, false, ["error", "غير موجود."]]);
    await act(() => hook.current.openSavedExam(saved("a")));
    expect(hook.current.savedExamsOpen).toBe(false);
  });

  it("«تحويل إلى منظّم» makes a new unsaved draft with its own id and title; one that is structured already is just opened", async () => {
    const { log, hook } = savedExams([{ exam: { ...flat, title: " قديم " } }, { exam: structured }, { exam: structured }]);
    await act(() => hook.current.convertSavedLegacyExam(saved("a")));
    const [, exam, source, etag] = log.find(l => l[0] === "structured") as [string, { examId: string; title: string; status: string; sections: unknown[] }, string, null];
    expect([exam.title, exam.status, exam.sections.length, source, etag]).toEqual(["قديم (منظّم)", "draft", 1, "unsaved", null]);
    expect(exam.examId).not.toBe(flat.examId);
    log.length = 0;
    await act(() => hook.current.convertSavedLegacyExam(saved("a")));
    expect(log.filter(l => l[0] === "POST")).toEqual([LOAD, LOAD]);
    expect(log.find(l => l[0] === "structured")).toEqual(["structured", structured, "saved", undefined]);
  });

  it("a deletion is asked first and removes its row only once the server has done it", async () => {
    const list = { exams: [saved("a"), saved("b")] };
    const kept = savedExams([list], false);
    await act(() => kept.hook.current.loadSavedExams());
    await act(() => kept.hook.current.deleteSavedExam(saved("a")));
    expect([kept.hook.current.savedExams.length, kept.log.at(-1)]).toEqual([2, ["confirm", "حذف امتحان محفوظ"]]);
    const { log, hook } = savedExams([list, new Error("لم يُحذف."), {}]);
    await act(() => hook.current.loadSavedExams());
    await act(() => hook.current.deleteSavedExam(saved("a")));
    expect([hook.current.savedExams.length, hook.current.savedExamsBusy, log.at(-1)]).toEqual([2, false, ["error", "لم يُحذف."]]);
    await act(() => hook.current.deleteSavedExam(saved("a")));
    expect([hook.current.savedExams.map(e => e.examId), log.at(-1)]).toEqual([["b"], ["notice", "✓ تم حذف الامتحان المحفوظ."]]);
  });

  // TR1 — the scroll to an opened flat exam is due 80 ms later. A page that is gone by then never scrolls: its timer is cleared, so
  // nothing touches `document` after the page (or a test's environment) was torn down.
  describe("TR1 — the scroll to an opened flat exam", () => {
    afterEach(() => { vi.useRealTimers(); document.getElementById("generated-exam")?.remove(); });
    function opened() {
      const { common, say } = page([{ exam: flat }]);
      const view = renderHook(() => useSavedExams({ ...common, openStructured: say("structured"), openFlat: say("flat") }));
      const target = document.createElement("div");
      target.id = "generated-exam";
      document.body.append(target);
      const scrolled = vi.fn();
      target.scrollIntoView = scrolled;
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      return { view, scrolled };
    }
    it("pin: the opened exam is scrolled to 80 ms later, once", async () => {
      const { view, scrolled } = opened();
      await act(() => view.result.current.openSavedExam(saved("a")));
      vi.advanceTimersByTime(79);
      expect(scrolled).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(scrolled.mock.calls).toEqual([[{ behavior: "smooth", block: "start" }]]);
    });
    it("a page unmounted before the 80 ms never scrolls and never reads the document", async () => {
      const { view, scrolled } = opened();
      await act(() => view.result.current.openSavedExam(saved("a")));
      view.unmount();
      const lookups = vi.spyOn(document, "getElementById");
      vi.advanceTimersByTime(500);
      expect(lookups).not.toHaveBeenCalled();
      expect(scrolled).not.toHaveBeenCalled();
    });
  });
});

describe("H2-4 — templates", () => {
  const plan = makePlan({ title: "خطة" });
  const LOADED = { template: { title: "ق", originalRequest: "طلب", plan } };

  it("a template gives the page a new exam and its request, then closes the panel", async () => {
    const { log, hook } = templates([{ templates: [template("t")] }, LOADED, { exam: makeExam([makeQuestion("g")], { examId: "NEW" }) }]);
    await act(() => hook.current.toggleTemplates());
    expect([hook.current.templatesOpen, hook.current.templates.length]).toEqual([true, 1]);
    log.length = 0;
    await act(() => hook.current.applyTemplate(template("t")));
    expect(log.map(l => l[0] + " " + (typeof l[1] === "string" ? l[1] : ""))).toEqual(["error ", "POST /api/templates", "POST /api/generate-exam", "generated ", "notice ✓ تم إنشاء امتحان جديد من القالب."]);
    const [, exam, from] = log[3] as [string, { examId: string }, typeof LOADED.template];
    expect([exam.examId, from.originalRequest, from.plan]).toEqual(["NEW", "طلب", plan]);
    expect([hook.current.templatesOpen, hook.current.templatesBusy]).toEqual([false, false]);
  });

  it("no template is used while an exam is being generated", async () => {
    const { log, hook } = templates([], { generateBusy: true });
    await act(() => hook.current.applyTemplate(template("t")));
    expect(log).toEqual([]);
  });

  it("no second template is used while the first one is on its way", async () => {
    let answer: (loaded: unknown) => void = () => undefined;
    const { log, hook } = templates([new Promise(done => { answer = done; }), { exam: makeExam([makeQuestion("g")]) }]);
    let first: Promise<void> | undefined;
    await act(async () => { first = hook.current.applyTemplate(template("t")); });
    expect(hook.current.templatesBusy).toBe(true);
    await act(() => hook.current.applyTemplate(template("u")));
    await act(async () => { answer(LOADED); await first; });
    expect(log.filter(l => l[0] === "POST").map(l => l[1])).toEqual(["/api/templates", "/api/generate-exam"]);
  });

  it("a failure says why, keeps the panel open and gives the page nothing", async () => {
    const { log, hook } = templates([{}, LOADED, new Error("لا توجد أسئلة كافية.")]);
    await act(() => hook.current.toggleTemplates());
    await act(() => hook.current.applyTemplate(template("t")));
    expect([hook.current.templatesOpen, hook.current.templatesBusy, log.at(-1), log.some(l => l[0] === "generated")]).toEqual([true, false, ["error", "لا توجد أسئلة كافية."], false]);
  });

  it("a deletion is asked first and removes its row only once the server has done it; TODAY it leaves the error line as it was", async () => {
    const list = { templates: [template("a"), template("b")] };
    const kept = templates([list], { confirmed: false });
    await act(() => kept.hook.current.loadTemplates());
    await act(() => kept.hook.current.deleteTemplate(template("a")));
    expect([kept.hook.current.templates.length, kept.log.at(-1)]).toEqual([2, ["confirm", "حذف قالب"]]);
    const { log, hook } = templates([list, new Error("لم يُحذف."), {}]);
    await act(() => hook.current.loadTemplates());
    log.length = 0;
    await act(() => hook.current.deleteTemplate(template("a")));
    expect([hook.current.templates.length, hook.current.templatesBusy]).toEqual([2, false]);
    await act(() => hook.current.deleteTemplate(template("a")));
    const REMOVE = ["POST", "/api/templates", { action: "delete", blobName: "a.json" }];
    expect(log).toEqual([["confirm", "حذف قالب"], REMOVE, ["error", "لم يُحذف."], ["confirm", "حذف قالب"], REMOVE, ["notice", "✓ تم حذف القالب."]]);
    expect(hook.current.templates.map(t => t.templateId)).toEqual(["b"]);
  });
});
