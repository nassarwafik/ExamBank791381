// @vitest-environment happy-dom
//
// H2-0 — CHARACTERIZATION PINS (not fail-first) of what App.tsx hands to the pages it opens: the structured builder's services (bank,
// academic presets, simulations, 3D models, AI authoring, governance, pictures) and the exams that arrive from the import panel and the
// library. The lazy pages are replaced by probes that record their props, so what is pinned is App's side only: which request each callback
// sends, with which session, and what it returns. The pages themselves have their own suites. Harness: src/test-setup/appHarness.h20.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import App, { type ExamQuestion } from "./App";
import { teacherFetchJson } from "./teacherFetch";
import type StructuredExamBuilder from "./StructuredExamBuilder";
import type ImportQuestionsPanel from "./ImportQuestionsPanel";
import type ExamBankPage from "./bank/ExamBankPage";
import { DEFAULT_METADATA, LOAD, NOW, SAVED, TOKEN, button, cardOrder, change, click, currentExam, deferred, freezeDate, installApi, json, makeExam, makePlan, makeQuestion, ok, openBuilder, openFlatExam, resetBrowser, savedExamRoutes, type Api } from "./test-setup/appHarness.h20";

type Of<T> = T extends (props: infer P) => unknown ? P : never;
const probe = vi.hoisted(() => ({ builder: null as unknown, importPanel: null as unknown, bank: null as unknown }));
vi.mock("./StructuredExamBuilder", () => ({ default: (props: unknown) => { probe.builder = props; return <h2 id="sb-builder-title">BUILDER</h2>; } }));
vi.mock("./ImportQuestionsPanel", () => ({ default: (props: unknown) => { probe.importPanel = props; return <p>IMPORT</p>; } }));
vi.mock("./bank/ExamBankPage", () => ({ default: (props: unknown) => { probe.bank = props; return <p>BANK</p>; } }));
const builder = () => probe.builder as ComponentProps<typeof StructuredExamBuilder>;
const importPanel = () => probe.importPanel as ComponentProps<typeof ImportQuestionsPanel>;
const bank = () => probe.bank as Of<typeof ExamBankPage>;

beforeEach(() => { resetBrowser(); probe.builder = probe.importPanel = probe.bank = null; });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

async function openStructured(routes = {}) {
  const api = installApi(routes);
  await openBuilder(App);
  await click(button("🧱 امتحان منظّم جديد"));
  await screen.findByText("BUILDER", {}, LOAD);
  return api;
}
const last = (api: Api, key: string) => {
  const sent = api.to(key).at(-1)!;
  expect([sent.headers.get("x-builder-token"), sent.headers.get("Authorization")], key + " carries the teacher's session").toEqual([TOKEN, "Bearer " + TOKEN]);
  return sent;
};
/** Records the raw uploads (they go through XMLHttpRequest, for their progress) and refuses each. */
function recordUploads() {
  const uploads: { url: string; headers: Record<string, string>; body: unknown }[] = [];
  vi.stubGlobal("XMLHttpRequest", class {
    status = 0; responseText = ""; upload = {}; onload: (() => void) | null = null; onerror = null;
    private item = { url: "", headers: {} as Record<string, string>, body: undefined as unknown };
    open(_method: string, url: string) { this.item.url = url; }
    setRequestHeader(name: string, value: string) { this.item.headers[name] = value; }
    send(body: unknown) { this.item.body = body; uploads.push(this.item); this.status = 500; this.responseText = "{}"; this.onload?.(); }
  });
  return uploads;
}
const dirty = () => document.querySelector(".save-status-line strong")?.textContent;
const nav = (name: string) => click(within(screen.getByRole("complementary", { name: "التنقل الرئيسي" })).getByRole("button", { name }));

describe("H2-0 pin — the structured builder's services", () => {
  it("the bank picker lists and selects from the networking bank", async () => {
    const api = await openStructured({ "GET /api/bank-questions": () => ok({ questions: [{ id: "b1" }] }), "POST /api/bank-question-select": () => ok({ questions: [{ id: "b1", text: "س" }] }) });
    const picker = builder().bankPicker!;
    expect(picker.scope).toEqual({ subjectId: "networking", courseId: "791381" });
    expect(await picker.list()).toEqual([{ id: "b1" }]);
    expect(await picker.select(["b1"])).toEqual([{ id: "b1", text: "س" }]);
    last(api, "GET /api/bank-questions");
    expect(last(api, "POST /api/bank-question-select").body).toEqual({ ids: ["b1"] });
    api.routes["GET /api/bank-questions"] = () => ok({});
    expect(await picker.list()).toEqual([]);
  }, 30000);

  it("presets, governance and the AI author post to their own routes; a refusal keeps its status and code", async () => {
    const PRESETS = "POST /api/assessment-presets", GOVERNANCE = "POST /api/exam-governance";
    const api = await openStructured({ [PRESETS]: () => ok({ items: [], nextCursor: null, total: 0, record: { presetId: "p" } }), [GOVERNANCE]: () => ok({ governed: false, items: [], revision: { id: "r" } }) });
    const { presets, governance, aiAuthor } = builder();
    await presets!.list("ش", 20);
    await presets!.load("p1");
    await presets!.create({ name: "n" } as never);
    await presets!.update("p1", 3, { name: "m" } as never);
    await presets!.remove("p1", 4);
    expect(api.bodies(PRESETS)).toEqual([
      { action: "list", q: "ش", cursor: 20, limit: 20 }, { action: "load", presetId: "p1" }, { action: "create", preset: { name: "n" } },
      { action: "update", presetId: "p1", expectedVersion: 3, preset: { name: "m" } }, { action: "delete", presetId: "p1", expectedVersion: 4 }
    ]);
    last(api, PRESETS);
    const exam = { examId: "E1" } as never, args = { requestId: "r1", expectedStateVersion: 2 };
    await governance!.status("E1");
    await governance!.enable("E1", exam, "r0");
    await governance!.createRevision("E1", exam, args);
    await governance!.transition("E1", "publish" as never, args);
    await governance!.listRevisions("E1", 5);
    expect(await governance!.loadRevision("E1", "rev")).toEqual({ id: "r" });
    await governance!.listEvents("E1");
    expect(api.bodies(GOVERNANCE)).toEqual([
      { action: "status", examId: "E1" }, { action: "enable", examId: "E1", exam: { examId: "E1" }, requestId: "r0" }, { action: "create-revision", examId: "E1", exam: { examId: "E1" }, ...args },
      { action: "publish", examId: "E1", ...args }, { action: "revisions", examId: "E1", cursor: 5, limit: 20 }, { action: "revision", examId: "E1", revisionId: "rev" }, { action: "events", examId: "E1", limit: 20 }
    ]);
    last(api, GOVERNANCE);
    api.routes[GOVERNANCE] = () => json(409, { ok: false, code: "STATE_CONFLICT", error: "تغيّرت الحالة." });
    await expect(governance!.status("E1")).rejects.toMatchObject({ status: 409, code: "STATE_CONFLICT", message: "تغيّرت الحالة." });
    await aiAuthor!.author({ a: 1 } as never);
    await aiAuthor!.authorScenario!({ b: 2 } as never);
    await aiAuthor!.composeExam!({ c: 3 } as never, new AbortController().signal);
    expect(["ai-question-author", "ai-scenario-author", "ai-exam-composer"].map(r => last(api, "POST /api/" + r).body)).toEqual([{ a: 1 }, { b: 2 }, { c: 3 }]);
  }, 30000);

  it("simulations and 3D models are listed through the session, and their uploads carry it too", async () => {
    const uploads = recordUploads();
    const api = await openStructured({ "GET /api/simulators": () => ok({ packages: [{ packageId: "s1" }] }), "GET /api/simulators/s1": () => ok({ versions: [{ packageHash: "h" }] }), "GET /api/mesh-assets": () => ok({ assets: [{ bad: true }] }) });
    const { simulations, meshAssets } = builder();
    expect(await simulations!.list()).toEqual([{ packageId: "s1" }]);
    expect(await simulations!.versions("s1")).toEqual([{ packageHash: "h" }]);
    expect(await meshAssets!.list()).toEqual([]);
    for (const key of ["GET /api/simulators", "GET /api/simulators/s1", "GET /api/mesh-assets"]) last(api, key);
    const file = new File(["x"], "a.zip", { type: "application/zip" });
    expect((await simulations!.upload(file)).status).toBe("error");
    expect((await meshAssets!.upload(file)).status).toBe("error");
    expect(uploads.map(u => [u.url, u.headers["x-builder-token"], u.headers.Authorization, u.body])).toEqual([["/api/simulators/upload", TOKEN, "Bearer " + TOKEN, file], ["/api/mesh-assets/upload", TOKEN, "Bearer " + TOKEN, file]]);
  }, 30000);

  it("a picture for a structured question comes back without the prompt; the services keep their identity between renders", async () => {
    const api = await openStructured({ "POST /api/generate-question-image": () => ok({ prompt: "سري", asset: { id: "i1", contentType: "", dataUrl: "data:image/png;base64,AA==" } }) });
    const before = builder();
    const question = { examQuestionId: "q1", text: "س" } as never;
    expect(await before.requestQuestionImage!(question)).toEqual({ id: "i1", origin: "ai-generated", contentType: "image/png", dataUrl: "data:image/png;base64,AA==" });
    expect(last(api, "POST /api/generate-question-image").body).toEqual({ question });
    await act(async () => { before.onChange(exam => ({ ...exam, title: "عنوان جديد" })); });
    const after = builder();
    expect(after.exam.title).toBe("عنوان جديد");
    for (const key of ["bankPicker", "presets", "governance", "simulations", "meshAssets", "aiAuthor"] as const) expect(after[key], key).toBe(before[key]);
    expect([after.recoveryScope, after.saveState, after.layout]).toEqual(["t1", "dirty", "classic"]);
  }, 30000);

  it("closing the builder keeps its exam behind «متابعة تحرير الامتحان المنظّم»; opening a flat exam lets it go", async () => {
    const api = await openStructured(savedExamRoutes(makeExam([makeQuestion("q1")])));
    const { examId } = builder().exam;
    await act(async () => { builder().onExit!(); });
    expect(screen.queryByText("BUILDER")).toBeNull();
    await click(button("🧱 متابعة تحرير الامتحان المنظّم"));
    expect(builder().exam.examId).toBe(examId);
    await act(async () => { builder().onExit!(); });
    await click(button("📚 الامتحانات المحفوظة"));
    await click(await screen.findByRole("button", { name: "فتح وتعديل" }, LOAD));
    await waitFor(() => expect(cardOrder()).toEqual(["q1"]), LOAD);
    expect(screen.queryByRole("button", { name: "🧱 متابعة تحرير الامتحان المنظّم" })).toBeNull();
    expect(api.bodies("POST /api/save-exam-artifact")).toEqual([]);
    await click(button("🧱 تحويل إلى امتحان منظّم"));
    await screen.findByText("BUILDER", {}, LOAD);
    expect([builder().exam.examId, builder().exam.sections?.map(s => s.questions?.map(q => q.examQuestionId)), builder().saveState]).toEqual(["E1", [["q1"]], "dirty"]);
  }, 30000);
});

describe("H2-0 pin — which exam is the active one", () => {
  const CONTINUE = "🧱 متابعة تحرير الامتحان المنظّم";
  const leaveBuilder = () => act(async () => { builder().onExit!(); });
  const PLAN_ROUTES = { "POST /api/interpret-exam-request": () => ok({ plan: makePlan({ totalQuestions: 1 }), topics: [] }), "POST /api/exam-question-availability": () => ok({ availableCount: 9, topicFacets: [], difficultyFacets: [], typeFacets: [] }), "POST /api/generate-exam": () => ok({ exam: makeExam([makeQuestion("g1")]) }) };

  it("an exam created from the bank, or built from imported questions, lets the structured one go", async () => {
    await openStructured(PLAN_ROUTES);
    await leaveBuilder();
    await change(document.querySelector(".prompt-card textarea"), "طلب");
    await click(button("تحليل الطلب"));
    await waitFor(() => expect(button("إنشاء الامتحان").disabled).toBe(false), LOAD);
    expect(button(CONTINUE)).toBeTruthy();                                                    // analysing alone does not
    await click(button("إنشاء الامتحان"));
    await waitFor(() => expect(cardOrder()).toEqual(["g1"]), LOAD);
    expect(screen.queryByRole("button", { name: CONTINUE })).toBeNull();
    await click(button("🧱 امتحان منظّم جديد"));
    await screen.findByText("BUILDER", {}, LOAD);
    await leaveBuilder();
    expect([!!screen.queryByRole("button", { name: CONTINUE }), !!document.querySelector(".plan-card")]).toEqual([true, true]);
    await nav("استيراد من ملف");
    await screen.findByText("IMPORT", {}, LOAD);
    await act(async () => { importPanel().onBuildNewExam([makeQuestion("i1")]); });
    expect([cardOrder(), screen.queryByRole("button", { name: CONTINUE }), document.querySelector(".plan-card")]).toEqual([["i1"], null, null]);
  }, 30000);

  it("a flat library copy lets the structured exam go too", async () => {
    await openStructured();
    await leaveBuilder();
    await nav("بنك الامتحانات");
    await screen.findByText("BANK", {}, LOAD);
    await act(async () => { bank().onCopyLibraryExamToBuilder({ questions: [makeQuestion("i1")] } as never, "امتحان المكتبة"); });
    expect([cardOrder(), screen.queryByRole("button", { name: CONTINUE })]).toEqual([["i1"], null]);
  }, 30000);

  it("a saved structured exam opens in the builder and closes the list; saving it reads an open list again", async () => {
    const structured = { examId: "S1", title: "منظّم", status: "draft", sections: [{ sectionId: "s1", title: "أ", questions: [] }] };
    const api = installApi(savedExamRoutes(structured));
    await openBuilder(App);
    await click(button("📚 الامتحانات المحفوظة"));
    await click(await screen.findByRole("button", { name: "فتح وتعديل" }, LOAD));
    await screen.findByText("BUILDER", {}, LOAD);
    expect([builder().exam.examId, builder().saveState, document.querySelector(".saved-exams-panel")]).toEqual(["S1", "saved", null]);
    await leaveBuilder();
    await click(button("📚 الامتحانات المحفوظة"));
    await screen.findByText(SAVED.title, {}, LOAD);
    await click(button(CONTINUE));
    const reads = api.to("GET /api/saved-exams").length;
    await act(async () => { await builder().onSave!("draft"); });
    await waitFor(() => expect(api.to("GET /api/saved-exams")).toHaveLength(reads + 1), LOAD);
  }, 30000);

  it.each([["building an exam of imported questions", "onBuildNewExam"], ["adding imported questions to the open exam", "onAppendToExam"]] as const)("%s is unsaved work", async (_name, action) => {
    await openFlatExam(App, makeExam([makeQuestion("q1")]));
    expect(dirty()).toBe("محفوظ");
    await nav("استيراد من ملف");
    await screen.findByText("IMPORT", {}, LOAD);
    await act(async () => { importPanel()[action]([makeQuestion("i1")]); });
    expect(dirty()).toBe("تغييرات غير محفوظة");
  }, 30000);

  it("a saved exam opened from the bank page is shown in the builder; a structured library exam opens as a new exam of its own", async () => {
    installApi(savedExamRoutes(makeExam([makeQuestion("q1")])));
    await openBuilder(App);
    await nav("بنك الامتحانات");
    await screen.findByText("BANK", {}, LOAD);
    await act(async () => { await bank().onOpenSavedExam(SAVED as never); });
    expect([screen.queryByText("BANK"), cardOrder()]).toEqual([null, ["q1"]]);
    await nav("بنك الامتحانات");
    await screen.findByText("BANK", {}, LOAD);
    const source = { examId: "LIB-1", title: "أصل", status: "final", sections: [{ sectionId: "s1", title: "أ", questions: [] }] };
    await act(async () => { bank().onCopyLibraryExamToBuilder(source as never, "امتحان المكتبة"); });
    await screen.findByText("BUILDER", {}, LOAD);
    const copy = builder().exam;
    expect(copy.examId).toBeTruthy();
    expect(copy.examId).not.toBe("LIB-1");
    expect([copy.title, copy.status, copy.sections, builder().saveState]).toEqual(["امتحان المكتبة (نسخة قابلة للتعديل)", "draft", source.sections, "dirty"]);
  }, 30000);

  const SECOND = { "POST /api/platform-login": () => ok({ role: "teacher", token: "second-token", displayName: "أ. ليلى" }) };
  const signInAsAnother = async () => {
    await click(document.querySelector(".app-sidebar-logout"));
    await waitFor(() => expect(document.querySelector("form.auth-form")).toBeTruthy(), LOAD);
    await change(document.querySelector('input[autocomplete="username"]'), "T-8");
    await change(document.querySelector('input[type="password"]'), "pw");
    await act(async () => { fireEvent.submit(document.querySelector("form.auth-form") as HTMLFormElement); });
  };

  it("the builder's requests and uploads carry the session of the teacher who has just signed in", async () => {
    const api = installApi(SECOND);
    await openBuilder(App);
    await signInAsAnother();
    await click(await screen.findByRole("button", { name: "باني الامتحان" }, LOAD));
    await click(await screen.findByRole("button", { name: "🧱 امتحان منظّم جديد" }, LOAD));
    await screen.findByText("BUILDER", {}, LOAD);
    const uploads = recordUploads();
    await builder().bankPicker!.list();
    await builder().simulations!.upload(new File(["x"], "a.zip", { type: "application/zip" }));
    expect([api.to("GET /api/bank-questions")[0].headers.get("x-builder-token"), uploads[0].headers["x-builder-token"], uploads[0].headers.Authorization]).toEqual(["second-token", "second-token", "Bearer second-token"]);
  }, 30000);

  // Sign-out hotfix (owner decision 2026-12-28): nothing the former teacher opened, listed or typed is left for the next one on the tab.
  it("the next teacher on the same tab finds nothing of the former one: no structured exam, no saved exams, no import session", async () => {
    const api = installApi({ ...savedExamRoutes(null), ...SECOND });
    await openBuilder(App);
    await nav("استيراد من ملف");
    await screen.findByText("IMPORT", {}, LOAD);
    await act(async () => { importPanel().onSessionChange(s => ({ ...s, filterTopic: "OSPF" })); });
    await nav("باني الامتحان");
    await click(button("📚 الامتحانات المحفوظة"));
    await screen.findByText(SAVED.title, {}, LOAD);
    await click(button("🧱 امتحان منظّم جديد"));
    await screen.findByText("BUILDER", {}, LOAD);
    await act(async () => { builder().onChange(exam => ({ ...exam, title: "امتحان المعلم الأول" })); });
    await signInAsAnother();
    probe.builder = probe.importPanel = null;
    await click(await screen.findByRole("button", { name: "باني الامتحان" }, LOAD));
    await screen.findByRole("button", { name: "📚 الامتحانات المحفوظة" }, LOAD);
    expect([screen.queryByText("BUILDER"), probe.builder, screen.queryByRole("button", { name: CONTINUE }), screen.queryByText(SAVED.title)]).toEqual([null, null, null, null]);
    expect(api.to("GET /api/saved-exams")).toHaveLength(1);
    await nav("استيراد من ملف");
    await screen.findByText("IMPORT", {}, LOAD);
    expect(importPanel().session.filterTopic).toBe("");
  }, 30000);

  it("a list that arrives after the sign-out is not shown to the next teacher", async () => {
    const list = deferred<Response>();
    installApi({ ...SECOND, "GET /api/saved-exams": () => list.promise });
    await openBuilder(App);
    await click(button("📚 الامتحانات المحفوظة"));
    await signInAsAnother();
    await click(await screen.findByRole("button", { name: "باني الامتحان" }, LOAD));
    await act(async () => { list.resolve(ok({ exams: [SAVED] })); });
    await act(async () => { await new Promise(r => setTimeout(r, 30)); });
    expect(screen.queryByText(SAVED.title)).toBeNull();
    expect(button("📚 الامتحانات المحفوظة")).toBeTruthy();
  }, 30000);

  it.each([
    ["App's own requests", () => click(button("🗂 القوالب"))],
    ["the other teacher pages", async () => { void teacherFetchJson(TOKEN, "/api/templates").catch(() => undefined); }]
  ])("a late 401 of the former teacher does not end the next teacher's session: %s", async (_, send) => {
    const late = deferred<Response>();
    const api = installApi({ ...SECOND, "GET /api/templates": () => late.promise });
    await openBuilder(App);
    await send();
    expect(api.to("GET /api/templates")).toHaveLength(1);
    await signInAsAnother();
    await screen.findByRole("button", { name: "باني الامتحان" }, LOAD);
    await act(async () => { late.resolve(json(401, { ok: false, error: "انتهت الجلسة." })); });
    await act(async () => { await new Promise(r => setTimeout(r, 30)); });
    expect([document.querySelector("form.auth-form"), sessionStorage.getItem("examBankBuilderToken")]).toEqual([null, "second-token"]);
  }, 30000);
});

describe("H2-0 pin — exams that arrive from the import panel and the library", () => {
  const imported = (): ExamQuestion[] => [makeQuestion("i1", { origin: "imported", marks: 4 }), makeQuestion("i2", { origin: "imported", marks: 6, section: "INFRASTRUCTURE" })];
  const draft = (title: string, questions: ExamQuestion[]) => ({
    schemaVersion: 1, title, originalRequest: "", totalMarks: 10, status: "draft", createdAt: NOW, updatedAt: NOW, metadata: DEFAULT_METADATA, questions, warnings: [], revisionHistory: [],
    plan: {
      title, originalRequest: "", totalQuestions: 2, requestedQuestionCount: 2, totalMarks: 10, sectionTargets: { BASIC: 2, INFRASTRUCTURE: 0 }, difficultyTargets: { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 }, topicTargets: [], excludedTopics: [],
      typeTargets: { multipleChoice: 0, fillBlank: 0, wordBank: 0, open: 0 }, minimums: { images: 0, cli: 0, calculations: 0 },
      rules: { excludeNeedsReview: false, avoidSameFamily: false, preferOfficialSources: false, avoidPreviouslyUsed: false, recentExamCount: 0 }, explanation: "امتحان مبني من أسئلة مستوردة من ملفات خارجية، بلا توليد بالذكاء الاصطناعي."
    },
    summary: { sections: { BASIC: 1, INFRASTRUCTURE: 1 }, difficulty: { "1": 0, "2": 2, "3": 0, "4": 0, "5": 0 }, topics: { IPV4: 2 }, types: { open: 2 }, images: 0, cli: 0, calculations: 0 }
  });

  it("the import panel builds a new exam, adds to the open one, and finds its session again after leaving", async () => {
    freezeDate();
    const api = installApi(savedExamRoutes(null));
    await openBuilder(App);
    await nav("استيراد من ملف");
    await screen.findByText("IMPORT", {}, LOAD);
    expect([importPanel().token, importPanel().hasOpenDraft, importPanel().currentExamQuestionCount]).toEqual([TOKEN, false, 0]);
    await act(async () => { importPanel().onSessionChange(s => ({ ...s, filterTopic: "OSPF" })); });
    await act(async () => { importPanel().onBuildNewExam(imported()); });
    expect(cardOrder()).toEqual(["i1", "i2"]);                                                // …and the builder is the page shown
    const built = await currentExam(api);
    expect(built.examId).toMatch(new RegExp("^DRAFT-" + Date.parse(NOW) + "-[0-9a-f]{1,6}$"));
    expect(built).toEqual({ ...draft("امتحان من أسئلة مستوردة", imported()), examId: built.examId });
    await nav("استيراد من ملف");
    expect([importPanel().hasOpenDraft, importPanel().currentExamQuestionCount, importPanel().session.filterTopic]).toEqual([true, 2, "OSPF"]);
    await act(async () => { importPanel().onAppendToExam([makeQuestion("i3")]); });
    expect(cardOrder()).toEqual(["i1", "i2", "i3"]);
    const appended = await currentExam(api);
    expect([appended.examId, appended.totalMarks, appended.summary.sections]).toEqual([built.examId, 10, { BASIC: 2, INFRASTRUCTURE: 1 }]);
  }, 30000);

  it("a flat library exam opens as the teacher's own unsaved copy; one without questions opens nothing", async () => {
    freezeDate();
    const api = await openFlatExam(App, makeExam([makeQuestion("q1")]));
    await nav("بنك الامتحانات");
    await screen.findByText("BANK", {}, LOAD);
    await act(async () => { bank().onCopyLibraryExamToBuilder({ questions: [] } as never, "فارغ"); });
    expect(screen.getByText("BANK")).toBeTruthy();
    await act(async () => { bank().onCopyLibraryExamToBuilder({ title: "أصل", questions: imported() } as never, "امتحان المكتبة"); });
    expect(cardOrder()).toEqual(["i1", "i2"]);
    expect([document.querySelector(".plan-card"), (document.querySelector(".prompt-card textarea") as HTMLTextAreaElement).value, document.querySelector(".save-status-line strong")?.textContent]).toEqual([null, "", "تغييرات غير محفوظة"]);
    const copy = await currentExam(api);
    expect(copy).toEqual({ ...draft("امتحان المكتبة (نسخة قابلة للتعديل)", imported()), examId: copy.examId });
  }, 30000);
});
