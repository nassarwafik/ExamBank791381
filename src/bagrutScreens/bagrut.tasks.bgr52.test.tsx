// @vitest-environment happy-dom
/// <reference types="node" />
// BGR52 — «المهام والمواعيد» (design record §64): the real page in front of the real handlers (synthetic data only), and the number on the
// «بجروتي+» button of the teacher's shell.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, renderHook, cleanup, screen, fireEvent, within, waitFor, act } from "@testing-library/react";
import BagrutPage from "./BagrutPage";
import TeacherAppShell from "../shell/TeacherAppShell";
import { ALERTS_STALE_MS, useBagrutAlerts, type BagrutAlerts } from "./bagrutEntry";
import { fx, request, routeFetch, storedRecord, totpAt, type Call, type Json, type Platform } from "./testing/bagrutServer";

const { ALIA, CARMEL, NAMES } = fx;
const LAYER = { scope: "layer" }, CLASS_A = { scope: "homeroom", classId: "cA" };
let p: Platform, cohortId: string, calls: Call[], secret: Uint8Array;
type Task = { interventionId: string; assignee: string; priority: string; status: string; followUp: string | null; outcome?: string };
const stored = (id: string) => ((storedRecord(p, cohortId, id) as Json | null)?.interventions || []) as Task[];
const revOf = (id: string) => Number((storedRecord(p, cohortId, id) as Json | null)?.rev || 0);
const save = async (who: string, scope: Json, studentId: string, op: Json) => {
  const r = await request(p, p.token[who], "/api/bagrut-records/save", { cohortId, ...scope, students: [{ studentId, expectedRev: revOf(studentId), ops: [op] }] });
  expect((r.jsonBody as { results: { ok: boolean }[] }).results[0].ok).toBe(true);
};
const add = (extra: Json = {}): Json => ({ kind: "intervention.add", type: "meeting", date: "2026-01-01", followUp: "2026-01-02", ...extra });
const go = (hash: string) => history.replaceState(null, "", "/#/bagrut/" + cohortId + hash);
const count = async (name: string) => Number((await screen.findByRole("button", { name: new RegExp(name + "$") })).querySelector("strong")!.textContent);

beforeEach(async () => {
  p = fx.platform();
  ({ cohortId, secret } = await fx.cohortWithCoordinator(p));
  await fx.activateSeedRules(p, cohortId);
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  calls = routeFetch(() => p);
});
afterEach(() => { cleanup(); history.replaceState(null, "", "/"); vi.useRealTimers(); vi.restoreAllMocks(); });

describe("BGR52 «المهام والمواعيد»", () => {
  it("the coordinator sees his own, then all; gives one to the homeroom teacher — with a day only — and the button's number is asked for again", async () => {
    await save(CARMEL, LAYER, "s101", add({ followUp: null }));
    await save(ALIA, CLASS_A, "s102", add({ type: "parents" }));
    const changed = vi.fn();
    go("/layer/tasks");
    render(<BagrutPage token={p.token[CARMEL]} onTasksChanged={changed} />);
    await waitFor(async () => expect(await count("مهامي")).toBe(1));
    expect(await count("كل مهام الطبقة")).toBe(2);
    expect(screen.getByRole("heading", { name: "بلا موعد (1)" })).toBeTruthy();
    expect(screen.queryByText(/تواصل مع الأهل/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "تعديل: لقاء مع الطالب — طالب تجريبي 101" }));
    const form = screen.getByRole("form", { name: "تعديل المهمة" }), who = within(form).getByLabelText("المسؤول") as HTMLSelectElement;
    expect([...who.options].map(o => o.textContent).sort()).toEqual(["أنت", NAMES[ALIA] + " (مربّي الصف)"].sort());   // never the other class's teacher
    fireEvent.change(who, { target: { value: ALIA } });
    fireEvent.click(within(form).getByRole("button", { name: "حفظ التعديل" }));
    expect(within(form).getByRole("alert").textContent).toContain("تحتاج موعدًا");
    expect(stored("s101")[0].assignee).toBe(CARMEL);
    fireEvent.change(within(form).getByLabelText("الموعد"), { target: { value: "2026-01-05" } });
    fireEvent.change(within(form).getByLabelText("الأولوية"), { target: { value: "high" } });
    fireEvent.click(within(form).getByRole("button", { name: "حفظ التعديل" }));
    const said = await screen.findByText("حُفظ تعديل المهمة.");
    expect(stored("s101")[0]).toMatchObject({ assignee: ALIA, followUp: "2026-01-05", priority: "high" });
    await waitFor(() => expect(changed).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(document.activeElement).toBe(said));
    expect(await screen.findByText("لا مهمة مفتوحة عليك في هذا النطاق.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /كل مهام الطبقة$/ }));
    const late = screen.getByRole("heading", { name: "متأخّرة (2)" }).closest("section") as HTMLElement;
    expect(within(late).getAllByRole("listitem")[0].textContent).toContain("المسؤول: " + NAMES[ALIA]);
    expect(within(late).getAllByRole("listitem")[0].textContent).toContain("أولوية عالية");
  });

  it("the homeroom teacher ends a task with its outcome; one the coordinator gave her she does not edit; the choice stays while a card is open", async () => {
    // The server records closedAt on the fixture's clock (fx.T0); the page counts «the last 30 days» from the browser's school day.
    // Pin the browser clock (Date only, so findBy/waitFor keep real timers) to the same instant, as in production both read one clock.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(fx.T0);
    await save(CARMEL, LAYER, "s101", add({ assignee: ALIA }));
    await save(ALIA, CLASS_A, "s102", add());
    go("/class/cA/tasks");
    render(<BagrutPage token={p.token[ALIA]} />);
    expect(await screen.findByRole("button", { name: "تعديل: لقاء مع الطالب — طالب تجريبي 102" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "تعديل: لقاء مع الطالب — طالب تجريبي 101" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "تعديل: لقاء مع الطالب — طالب تجريبي 102" }));
    expect(within(screen.getByRole("form", { name: "تعديل المهمة" })).queryByLabelText("المسؤول")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "أُنجز: لقاء مع الطالب — طالب تجريبي 101" }));
    const asked = screen.getByRole("group", { name: "نتيجة: لقاء مع الطالب — طالب تجريبي 101" });
    expect(document.activeElement).toBe(within(asked).getByRole("button", { name: "تحسّن" }));
    fireEvent.click(within(asked).getByRole("button", { name: "إلغاء" }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "أُنجز: لقاء مع الطالب — طالب تجريبي 101" }));
    expect(stored("s101")[0].status).toBe("open");
    fireEvent.click(screen.getByRole("button", { name: "أُنجز: لقاء مع الطالب — طالب تجريبي 101" }));
    fireEvent.click(screen.getByRole("button", { name: "يحتاج متابعة أخرى" }));
    expect(await screen.findByText("أُنجزت المهمة: يحتاج متابعة أخرى.")).toBeTruthy();
    expect(stored("s101")[0]).toMatchObject({ status: "done", outcome: "more" });
    expect((await screen.findByText(/أُنجز في آخر 30 يومًا/)).textContent).toContain("يحتاج متابعة أخرى: 1");
    fireEvent.click(screen.getByRole("button", { name: /كل مهام الصف$/ }));
    fireEvent.click(screen.getByRole("button", { name: "طالب تجريبي 102" }));
    fireEvent.click(await screen.findByRole("button", { name: /رجوع|عودة/ }));
    await waitFor(() => expect(screen.getByRole("button", { name: /كل مهام الصف$/ }).getAttribute("aria-pressed")).toBe("true"));
  });

  it("a record somebody else changed meanwhile is not overwritten: it is said, and read again", async () => {
    await save(ALIA, CLASS_A, "s101", add());
    go("/class/cA/tasks");
    render(<BagrutPage token={p.token[ALIA]} />);
    await screen.findByRole("button", { name: "تعديل: لقاء مع الطالب — طالب تجريبي 101" });
    await save(CARMEL, LAYER, "s101", add({ type: "plan", assignee: ALIA }));
    fireEvent.click(screen.getByRole("button", { name: "أُنجز: لقاء مع الطالب — طالب تجريبي 101" }));
    fireEvent.click(screen.getByRole("button", { name: "تحسّن" }));
    expect((await screen.findByText(/تغيّر سجل الطالب منذ فتح الصفحة/))).toBeTruthy();
    expect(stored("s101").map(t => t.status)).toEqual(["open", "open"]);
    expect(await screen.findByText(/خطة تعلّم/)).toBeTruthy();
  });

  it("a task whose responsible left is listed apart for the coordinator; without the names every task is shown and none is called «not yours»", async () => {
    await save(CARMEL, LAYER, "s101", add({ assignee: ALIA }));
    p.mem.setJson("platform/classes/cA.json", { ...p.mem.getJson("platform/classes/cA.json"), ownerId: fx.BASIL });
    go("/layer/tasks");
    render(<BagrutPage token={p.token[CARMEL]} />);
    fireEvent.click(await screen.findByRole("button", { name: /بلا مسؤول الآن$/ }));
    expect(screen.getByText(/لم يعد مسؤولًا هنا/)).toBeTruthy();
    cleanup();
    const real = globalThis.fetch;
    let down = true;
    globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => (down && String(input).includes("view=staff") ? Promise.reject(new TypeError("down")) : real(input, init))) as typeof fetch;
    go("/layer/tasks");
    render(<BagrutPage token={p.token[CARMEL]} />);
    const alert = (await screen.findByText(/أسماء المسؤولين غير محمّلة/));
    expect(await count("كل مهام الطبقة")).toBe(1);
    expect(screen.queryByText(/لا مهمة مفتوحة/)).toBeNull();
    down = false;
    fireEvent.click(within(alert).getByRole("button", { name: "إعادة المحاولة" }));
    await waitFor(async () => expect(await count("مهامي")).toBe(0));
  });

  it("an archived layer: the tasks are read, nothing is offered", async () => {
    await save(ALIA, CLASS_A, "s101", add());
    await fx.own(p, "archive", { cohortId });
    go("/class/cA/tasks");
    render(<BagrutPage token={p.token[ALIA]} />);
    expect(await screen.findByRole("heading", { name: "متأخّرة (1)" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^(أُنجز|تعديل)/ })).toBeNull();
  });

  it("the exams ahead, by month, with how many wait — and the numbers of a scope beside its name, with the way to them", async () => {
    await save(CARMEL, LAYER, "s101", { kind: "plan.set", trackId: null, subjects: ["ict"], schoolItemsDone: [] });
    const settings = (await request(p, p.token[CARMEL], "/api/bagrut-rules?cohortId=" + cohortId + "&scope=layer")).jsonBody as { settings: { rev: number } };
    const day = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
    const date = day(400);
    await request(p, p.token[CARMEL], "/api/bagrut-rules/sessions-save", { cohortId, expectedRev: settings.settings.rev, sessions: [{ sessionId: "w", label: "شتاء", exams: [{ questionnaire: "ict.ext", date }] }] });
    const alerts: BagrutAlerts = { due: 2, exams: 1, days: 7, scopes: [{ cohortId, scope: "homeroom", classId: "cA", due: 2, exams: 1 }] };
    go("/class/cA/dashboard");
    render(<BagrutPage token={p.token[ALIA]} alerts={alerts} />);
    const line = (await screen.findByText(/مهمتان حان موعدهما، وامتحان واحد خلال 7 أيام/));
    fireEvent.click(within(line).getByRole("button", { name: "عرض المهام والمواعيد" }));
    const list = await screen.findByRole("list", { name: /^امتحانات / });
    expect(list.textContent).toContain(date.split("-").reverse().join("/"));   // BGR56: day first, like the reports
    expect(list.textContent).toContain("ينتظره طالب واحد");
    expect(screen.queryByText(/مهمتان حان موعدهما/)).toBeNull();   // the tab itself does not repeat it
  });

  it("on the card the coordinator gives a new task to the homeroom teacher", async () => {
    go("/layer/dashboard/student/s101");
    render(<BagrutPage token={p.token[CARMEL]} />);
    const fold = (await screen.findByRole("heading", { name: "التدخّلات والمتابعة" })).closest("details") as HTMLDetailsElement;
    expect(calls.some(c => c.path === "/api/bagrut-tasks")).toBe(false);   // the names are asked for only where they are shown
    fold.open = true; fireEvent(fold, new Event("toggle"));
    const form = within(fold).getByRole("form", { name: "تدخّل جديد" });
    fireEvent.change(within(form).getByLabelText("النوع"), { target: { value: "tutoring" } });
    fireEvent.change(await within(form).findByLabelText("المسؤول"), { target: { value: ALIA } });
    fireEvent.click(within(form).getByRole("button", { name: "سجّل التدخّل" }));
    expect(within(form).getByRole("alert").textContent).toContain("تحتاج موعد متابعة");
    fireEvent.change(within(form).getByLabelText("موعد المتابعة (اختياري)"), { target: { value: "2999-01-01" } });
    fireEvent.click(within(form).getByRole("button", { name: "سجّل التدخّل" }));
    expect(await screen.findByText("سُجّل التدخّل.")).toBeTruthy();
    expect(stored("s101")).toEqual([expect.objectContaining({ assignee: ALIA, followUp: "2999-01-01" })]);
    await waitFor(() => expect((within(fold).getByLabelText("النوع") as HTMLSelectElement).value).toBe(""));   // saved: the form is empty again
  });
});

const openCard = async (who: string, hash: string) => {
  go(hash);
  render(<BagrutPage token={p.token[who]} />);
  const fold = (await screen.findByRole("heading", { name: "التدخّلات والمتابعة" })).closest("details") as HTMLDetailsElement;
  fold.open = true; fireEvent(fold, new Event("toggle"));
  return fold;
};
/** The staff request fails until the returned function is called. */
const staffDown = () => {
  const real = globalThis.fetch;
  let down = true;
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => (down && String(input).includes("view=staff") ? Promise.reject(new TypeError("down")) : real(input, init))) as typeof fetch;
  return () => { down = false; };
};

describe("BGR52 review findings", () => {
  it("a student in two classes: the second class's homeroom teacher holds his task — he did not «leave»", async () => {
    p.mem.setJson("platform/users/s101.json", { ...p.mem.getJson("platform/users/s101.json"), sharedClasses: [{ classId: "cB", addedAt: "2026-01-01T00:00:00Z", addedBy: fx.BASIL }] });
    p.mem.setJson("platform/classes/cB.json", { ...p.mem.getJson("platform/classes/cB.json"), studentIds: ["s201", "s101"] });
    await save(fx.BASIL, { scope: "homeroom", classId: "cB" }, "s101", add());
    go("/layer/tasks");
    render(<BagrutPage token={p.token[CARMEL]} />);
    await waitFor(async () => expect(await count("مهامي")).toBe(0));
    expect(screen.queryByRole("button", { name: /بلا مسؤول الآن$/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /كل مهام الطبقة$/ }));
    expect(screen.getByText(NAMES[fx.BASIL])).toBeTruthy();
    cleanup();
    go("/class/cA/tasks");
    render(<BagrutPage token={p.token[ALIA]} />);
    await waitFor(async () => expect(await count("مهامي")).toBe(0));
    fireEvent.click(screen.getByRole("button", { name: /كل مهام الصف$/ }));
    expect(screen.getByText("مسؤول من خارج هذا الصف")).toBeTruthy();
  });

  it("the change log says who holds the task before and after, and how it ended; it offers no «تراجع» the server refuses", async () => {
    await save(CARMEL, LAYER, "s101", add());
    const id = stored("s101")[0].interventionId;
    await save(CARMEL, LAYER, "s101", { kind: "intervention.update", interventionId: id, assignee: ALIA });
    await save(CARMEL, LAYER, "s101", { kind: "intervention.close", interventionId: id, outcome: "unchanged" });
    await save(CARMEL, LAYER, "s101", { kind: "note.set", staffNote: "س" });
    go("/layer/changes");
    render(<BagrutPage token={p.token[CARMEL]} />);
    const row = (await screen.findByText("تعديل مهمة")).closest("tr") as HTMLElement;
    await waitFor(() => expect(row.children[4].textContent).toContain("المسؤول: أنت"));
    expect(row.children[5].textContent).toContain("المسؤول: " + NAMES[ALIA]);
    expect((screen.getByText("إنجاز تدخّل").closest("tr") as HTMLElement).children[5].textContent).toContain("(أُنجز: بلا تغيير)");
    expect(screen.getAllByRole("button", { name: /^تراجع عن تغيير/ })).toHaveLength(1);   // the note's only
  });

  it("an edit saved after somebody else changed the task never puts the others' values back", async () => {
    await save(CARMEL, LAYER, "s101", add());
    go("/layer/tasks");
    render(<BagrutPage token={p.token[CARMEL]} />);
    fireEvent.click(await screen.findByRole("button", { name: /كل مهام الطبقة$/ }));
    fireEvent.click(await screen.findByRole("button", { name: /^تعديل: / }));
    await save(CARMEL, LAYER, "s101", { kind: "intervention.update", interventionId: stored("s101")[0].interventionId, assignee: ALIA, followUp: "2026-01-20" });
    fireEvent.change(screen.getByLabelText("الأولوية"), { target: { value: "high" } });
    fireEvent.click(screen.getByRole("button", { name: "حفظ التعديل" }));
    expect(await screen.findByText(/تغيّر سجل الطالب منذ فتح الصفحة/)).toBeTruthy();
    await waitFor(() => expect((screen.getByLabelText("الموعد") as HTMLInputElement).value).toBe("2026-01-20"));
    expect((screen.getByLabelText("الأولوية") as HTMLSelectElement).value).toBe("high");
    fireEvent.click(screen.getByRole("button", { name: "حفظ التعديل" }));
    await screen.findByText("حُفظ تعديل المهمة.");
    expect(stored("s101")[0]).toMatchObject({ assignee: ALIA, followUp: "2026-01-20", priority: "high" });
  });

  it("when the coordinator's factor runs out on the tab, the code is asked for and the same save is done", async () => {
    await save(CARMEL, LAYER, "s101", add());
    go("/layer/tasks");
    render(<BagrutPage token={p.token[CARMEL]} />);
    fireEvent.click(await screen.findByRole("button", { name: /^أُنجز: / }));
    p.clock.t += 5 * 3600e3;
    fireEvent.click(screen.getByRole("button", { name: "تحسّن" }));
    fireEvent.change(await screen.findByLabelText("الرمز من تطبيق المصادقة (6 أرقام)"), { target: { value: totpAt(secret, p.clock.t) } });
    fireEvent.click(screen.getByRole("button", { name: "تأكيد" }));
    expect(await screen.findByText("أُنجزت المهمة: تحسّن.")).toBeTruthy();
    expect(stored("s101")[0].outcome).toBe("improved");
  });

  it("finishing one task keeps the open edit of another", async () => {
    await save(ALIA, CLASS_A, "s101", add()); await save(ALIA, CLASS_A, "s102", add());
    go("/class/cA/tasks");
    render(<BagrutPage token={p.token[ALIA]} />);
    fireEvent.click(await screen.findByRole("button", { name: /^تعديل: .*101$/ }));
    fireEvent.change(screen.getByLabelText("الموعد"), { target: { value: "2026-03-03" } });
    fireEvent.click(screen.getByRole("button", { name: /^أُنجز: .*102$/ }));
    fireEvent.click(screen.getByRole("button", { name: "تحسّن" }));
    await screen.findByText("أُنجزت المهمة: تحسّن.");
    expect((screen.getByLabelText("الموعد") as HTMLInputElement).value).toBe("2026-03-03");
  });

  it("on the card: a refused task keeps what was typed; without the names the task is the coordinator's own, as it says; the button's number is asked for again", async () => {
    let fold = await openCard(CARMEL, "/layer/dashboard/student/s101");
    fireEvent.change(within(fold).getByLabelText("النوع"), { target: { value: "tutoring" } });
    fireEvent.change(await within(fold).findByLabelText("المسؤول"), { target: { value: ALIA } });
    fireEvent.change(within(fold).getByLabelText("موعد المتابعة (اختياري)"), { target: { value: "2999-01-01" } });
    p.mem.setJson("platform/classes/cA.json", { ...p.mem.getJson("platform/classes/cA.json"), ownerId: fx.BASIL });
    fireEvent.click(within(fold).getByRole("button", { name: "سجّل التدخّل" }));
    expect(await screen.findByText("لا يمكن إسناد المهمة إلى هذا المسؤول.")).toBeTruthy();
    expect([(screen.getByLabelText("النوع") as HTMLSelectElement).value, (screen.getByLabelText("موعد المتابعة (اختياري)") as HTMLInputElement).value]).toEqual(["tutoring", "2999-01-01"]);
    cleanup();
    p.mem.setJson("platform/classes/cA.json", { ...p.mem.getJson("platform/classes/cA.json"), ownerId: ALIA });

    staffDown();
    const changed = vi.fn();
    go("/layer/dashboard/student/s101");
    render(<BagrutPage token={p.token[CARMEL]} onTasksChanged={changed} />);
    fold = (await screen.findByRole("heading", { name: "التدخّلات والمتابعة" })).closest("details") as HTMLDetailsElement;
    (fold as HTMLDetailsElement).open = true; fireEvent(fold, new Event("toggle"));
    expect(await within(fold).findByText(/فتُسجَّل المهمة عليك/)).toBeTruthy();
    fireEvent.change(within(fold).getByLabelText("النوع"), { target: { value: "tutoring" } });
    fireEvent.click(within(fold).getByRole("button", { name: "سجّل التدخّل" }));
    await screen.findByText("سُجّل التدخّل.");
    expect(stored("s101").map(t => t.assignee)).toEqual([CARMEL]);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it("on the card: a responsible chosen before the names could not be read again is not sent behind the sentence «on you»", async () => {
    const fold = await openCard(CARMEL, "/layer/dashboard/student/s101");
    fireEvent.change(within(fold).getByLabelText("النوع"), { target: { value: "tutoring" } });
    fireEvent.change(await within(fold).findByLabelText("المسؤول"), { target: { value: ALIA } });
    fireEvent.change(within(fold).getByLabelText("موعد المتابعة (اختياري)"), { target: { value: "2999-01-01" } });
    staffDown();
    fold.open = false; fireEvent(fold, new Event("toggle"));
    fold.open = true; fireEvent(fold, new Event("toggle"));
    expect(await within(fold).findByText(/فتُسجَّل المهمة عليك/)).toBeTruthy();
    fireEvent.click(within(fold).getByRole("button", { name: "سجّل التدخّل" }));
    await screen.findByText("سُجّل التدخّل.");
    expect(stored("s101").map(t => t.assignee)).toEqual([CARMEL]);
  });
});

describe("BGR52 the number on «بجروتي+»", () => {
  const shell = (bagrutAlerts: { due: number; exams: number; days: number } | null, bagrut = true) => render(<TeacherAppShell nav={{ teacherView: "home", workspaceTab: "dashboard", projectCode: "", projectList: [] } as never} projectReadyTotal={0} displayName="م" onNavigate={() => undefined} onLogout={() => undefined} bagrut={bagrut} bagrutAlerts={bagrutAlerts}>x</TeacherAppShell>);
  it("the sum, said in words; nothing at zero", () => {
    shell({ due: 2, exams: 1, days: 7 });
    const button = screen.getAllByRole("button", { name: /بجروتي\+/ }).find(b => b.classList.contains("eb-nav-link"))!;
    expect(button.querySelector(".eb-nav-badge")!.firstChild!.textContent).toBe("3");
    expect(button.textContent).toContain("مهمتان حان موعدهما، وامتحان واحد خلال 7 أيام");
    // On a phone the button is inside «المزيد»: the same number is on it.
    const more = document.querySelector(".eb-bottom-more")!;
    expect(more.querySelector(".eb-bottom-badge")!.firstChild!.textContent).toBe("3");
    expect(more.textContent).toContain("بجروتي+: مهمتان حان موعدهما");
    cleanup(); shell({ due: 0, exams: 0, days: 7 });
    expect(document.querySelector(".eb-nav-badge, .eb-bottom-badge")).toBeNull();
    cleanup(); shell({ due: 1, exams: 0, days: 7 }, false);   // an account outside the module
    expect(document.querySelector(".eb-nav-badge, .eb-bottom-badge")).toBeNull();
  });

  it("asked for only by an account in the module, again after a change and when the page returns after a while; a failure keeps the last answer", async () => {
    await save(ALIA, CLASS_A, "s101", add());
    const asked = () => calls.filter(c => c.path === "/api/bagrut-tasks").length;
    const { result, rerender } = renderHook(({ on }) => useBagrutAlerts(p.token[ALIA], on), { initialProps: { on: false } });
    expect([result.current.alerts, asked()]).toEqual([null, 0]);
    rerender({ on: true });
    await waitFor(() => expect(result.current.alerts).toMatchObject({ due: 1, exams: 0, days: 7 }));
    document.dispatchEvent(new Event("visibilitychange"));
    expect(asked()).toBe(1);
    const now = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(now + ALERTS_STALE_MS + 1000);
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    await waitFor(() => expect(asked()).toBe(2));
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}) })) as unknown as typeof fetch;
    act(() => result.current.refresh());
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalledTimes(1));
    await act(async () => { await new Promise(done => setTimeout(done, 0)); });   // the refusal has reached the hook
    expect(result.current.alerts).toMatchObject({ due: 1 });
    rerender({ on: false });
    expect(result.current.alerts).toBeNull();
  });

  it("another session never sees the number of the one before it, and a page left open asks again by itself", async () => {
    await save(ALIA, CLASS_A, "s101", add());
    const { result, rerender } = renderHook(({ token }) => useBagrutAlerts(token, true), { initialProps: { token: p.token[ALIA] } });
    await waitFor(() => expect(result.current.alerts).toMatchObject({ due: 1 }));
    globalThis.fetch = vi.fn(() => new Promise(() => undefined)) as unknown as typeof fetch;
    rerender({ token: p.token[fx.BASIL] });
    expect(result.current.alerts).toBeNull();
    cleanup();
    vi.useFakeTimers();
    try {
      const asked = vi.fn(() => new Promise(() => undefined));
      globalThis.fetch = asked as unknown as typeof fetch;
      renderHook(() => useBagrutAlerts(p.token[ALIA], true));
      vi.advanceTimersByTime(ALERTS_STALE_MS - 1000);
      expect(asked).toHaveBeenCalledTimes(1);
      act(() => { vi.advanceTimersByTime(3 * 60_000); });
      expect(asked).toHaveBeenCalledTimes(2);
    } finally { vi.useRealTimers(); }
  });
});
