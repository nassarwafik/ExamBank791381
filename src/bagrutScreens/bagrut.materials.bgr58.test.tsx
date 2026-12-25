// @vitest-environment happy-dom
/// <reference types="node" />
// BGR58 — learning materials on the screens (design record §69): the REAL staff page, student card and student portal in front of the real
// handlers on the in-memory store (synthetic data only).
import { createRequire } from "node:module";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import BagrutPage from "./BagrutPage";
import StudentBagrutPage from "../student/StudentBagrut";
import StudentPortal from "../StudentPortal";
import { useStudentBagrut } from "../student/useStudentBagrut";
import { presentNotification } from "../notifications/notificationPresentation";
import { notificationItemOf } from "../notifications/notificationsClient";
import { fx, request, routeFetch, storedRecord, studentToken, totpAt, type Call, type Json, type Platform } from "./testing/bagrutServer";

vi.mock("../student/StudentReader", () => ({ default: (p: { courseId: string; initialModuleId?: string }) => <div data-testid="reader">{p.courseId} {p.initialModuleId || "-"}</div> }));
const load = createRequire(import.meta.url);
type Handler = (request: unknown, deps: unknown) => Promise<{ status: number; jsonBody: Json }>;
const materialsRoute = (load("../../api/src/functions/student-learning-materials.js") as { handler: Handler }).handler;
const bellRoute = (load("../../api/src/functions/student-notifications.js") as { handler: Handler }).handler;

const { ALIA, CARMEL, NAMES } = fx;
const NET = "791381", M1 = "791381-m01", M2 = "791381-m02";
let p: Platform, cohortId: string, calls: Call[], secret: Uint8Array;
type Sent = { sendId: string; questionnaire: string; courseId: string; moduleIds: string[]; note: string };
const stored = (id = "s101") => ((p.mem.getJson("platform/bagrut/data/" + cohortId + "/materials/" + id + ".json") as { sent: Sent[] } | null)?.sent || []);
async function save(ops: Json[]) {
  const rev = (storedRecord(p, cohortId, "s101") as { rev: number } | null)?.rev ?? 0;
  const r = await request(p, p.token[ALIA], "/api/bagrut-records/save", { cohortId, scope: "homeroom", classId: "cA", students: [{ studentId: "s101", expectedRev: rev, ops }] });
  expect(((r.jsonBody.results as Json[])[0] as Json).ok).toBe(true);
}
const publish = (ids: string[]) => p.mem.setJson("platform/classes/cA.json", { ...p.mem.getJson("platform/classes/cA.json"), learningMaterials: [{ courseId: NET, visibleModuleIds: ids }] });
const sendNow = async (extra: Json = {}) => expect((await request(p, p.token[ALIA], "/api/bagrut-materials/send", { cohortId, scope: "homeroom", classId: "cA", studentId: "s101", questionnaire: "ict.ext", courseId: NET, moduleIds: [], note: "", ...extra })).status).toBe(200);
const posts = (path: string) => calls.filter(c => c.path === path && c.method === "POST");
const EXAMS = [{ sessionId: "winter", label: "شتاء 2027", exams: [{ questionnaire: "ict.ext", date: "2027-01-20" }] }, { sessionId: "summer", label: "صيف 2027", exams: [{ questionnaire: "ict.ext", date: "2027-06-20" }] }];

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: fx.T0 });
  p = fx.platform();
  ({ cohortId, secret } = await fx.cohortWithCoordinator(p));
  await fx.activateSeedRules(p, cohortId);
  await save([{ kind: "plan.set", trackId: "ict", subjects: ["ict"], schoolItemsDone: [] }]);
  const name = "platform/bagrut/data/" + cohortId + "/settings.json";
  p.mem.setJson(name, { ...p.mem.getJson(name), sessions: EXAMS });
  publish([M1, M2]);
  calls = routeFetch(() => p);
});
afterEach(() => { cleanup(); history.replaceState(null, "", "/"); vi.useRealTimers(); vi.restoreAllMocks(); });

describe("BGR58 — the teacher", () => {
  const openCard = async () => {
    history.replaceState(null, "", "/#/bagrut/" + cohortId + "/class/cA/table/student/s101");
    render(<BagrutPage token={p.token[ALIA]} />);
    return (await screen.findByRole("heading", { name: "مواد مقترحة للطالب" })).closest("details")!;
  };
  const unfold = async () => { const fold = await openCard(); fold.open = true; fireEvent(fold, new Event("toggle")); await within(fold).findByRole("region", { name: /ict|תקשוב.*חיצונית/ }); return fold; };
  const paper = (fold: HTMLElement) => within(fold).getAllByRole("region")[0];

  it("nothing is read until it is opened; then each paper with its courses: what is open can be sent, what is not says where it is opened", async () => {
    const fold = await openCard();
    expect(calls.filter(c => c.path.startsWith("/api/bagrut-materials"))).toEqual([]);
    fold.open = true; fireEvent(fold, new Event("toggle"));
    await within(fold).findByText("شبكات الاتصال");
    const first = paper(fold);
    expect(first.textContent).toMatch(/بلا علامة محتسبة بعد · الامتحان في 20\/01\/2027/);
    expect(within(first).getAllByRole("button").map(b => b.getAttribute("aria-label"))).toEqual([expect.stringMatching(/^أرسل للطالب: شبكات الاتصال — /)]);
    const closed = within(first).getByText("أوراق تلخيص شبكات الاتصال").closest("li")!;
    expect(closed.textContent).toContain("غير منشورة لصف الطالب");
    expect(closed.textContent).toContain("«المواد التعليمية لهذا الصف»");
    expect(posts("/api/bagrut-materials/send")).toEqual([]);
  });

  it("chosen units with a line are sent; a unit that is not open cannot be chosen; what was sent is listed and can be taken back", async () => {
    const fold = await unfold();
    fireEvent.click(within(paper(fold)).getByRole("button", { name: /^أرسل للطالب/ }));
    const form = within(fold).getByRole("form", { name: /^إرسال: شبكات الاتصال/ }), boxes = within(form).getAllByRole("checkbox") as HTMLInputElement[];
    expect(boxes.filter(b => !b.disabled)).toHaveLength(2);
    expect(within(form).getByRole("button", { name: "أرسل المادة كلها" })).toBeTruthy();
    fireEvent.click(boxes[1]);
    fireEvent.change(within(form).getByLabelText("سطر للطالب (اختياري)"), { target: { value: "ابدأ بالموازين" } });
    fireEvent.click(within(form).getByRole("button", { name: "أرسل الفصول المختارة (1)" }));
    await within(fold).findByText("أُرسلت المادة: تظهر في بطاقة الطالب ووصله إشعار.");
    expect(posts("/api/bagrut-materials/send").map(c => c.body)).toEqual([{ cohortId, scope: "homeroom", classId: "cA", studentId: "s101", questionnaire: "ict.ext", courseId: NET, moduleIds: [M2], note: "ابدأ بالموازين" }]);
    expect(stored()).toMatchObject([{ moduleIds: [M2], note: "ابدأ بالموازين" }]);
    const sent = within(fold).getByRole("region", { name: "أُرسل إلى الطالب (1)" });
    expect(sent.textContent).toContain(NAMES[ALIA]);
    expect(sent.textContent).toContain("الفصول: الأعداد والموازين");
    fireEvent.click(within(sent).getByRole("button", { name: /^اسحب شبكات الاتصال/ }));
    await within(fold).findByText("سُحبت المادة: لم تعد تظهر للطالب.");
    expect(stored()).toEqual([]);
    expect(within(fold).queryByRole("region", { name: /^أُرسل إلى الطالب/ })).toBeNull();
  });

  it("a refusal is said, what was chosen stays, and the list is read again; what the student no longer sees says why", async () => {
    await sendNow({ moduleIds: [M1] });
    calls.length = 0;
    const fold = await unfold();
    fireEvent.click(within(paper(fold)).getByRole("button", { name: /^أرسل للطالب/ }));
    fireEvent.change(within(fold).getByLabelText("سطر للطالب (اختياري)"), { target: { value: "سطر كتبته" } });
    publish([]);
    fireEvent.submit(within(fold).getByRole("form", { name: /^إرسال/ }));
    expect((await within(fold).findByRole("alert")).textContent).toContain("غير منشورة لصف الطالب");
    await within(fold).findByText("لا تظهر للطالب الآن: لم تعد منشورة لصفه.");
    expect((within(fold).getByLabelText("سطر للطالب (اختياري)") as HTMLInputElement).value).toBe("سطر كتبته");
    expect(calls.filter(c => c.path.startsWith("/api/bagrut-materials") && c.method === "GET")).toHaveLength(2);
  });

  it("a unit hidden after it was chosen can be unticked, and the rest is sent; the focus follows the form", async () => {
    const fold = await unfold(), button = () => within(paper(fold)).getByRole("button", { name: /^أرسل للطالب/ });
    fireEvent.click(button());
    const form = within(fold).getByRole("form", { name: /^إرسال/ });
    expect(document.activeElement).toBe(form);
    fireEvent.click(within(form).getByRole("button", { name: "إلغاء" }));
    expect(document.activeElement).toBe(button());
    fireEvent.click(button());
    const boxes = () => within(fold).getAllByRole("checkbox") as HTMLInputElement[];
    fireEvent.click(boxes()[0]); fireEvent.click(boxes()[1]);
    fireEvent.change(within(fold).getByLabelText("سطر للطالب (اختياري)"), { target: { value: "سطر كتبته" } });
    publish([M2]);
    fireEvent.submit(within(fold).getByRole("form", { name: /^إرسال/ }));
    await within(fold).findByRole("alert");
    await waitFor(() => expect(paper(fold).textContent).toContain("منشور لصفه: 1 من"));
    expect([boxes()[0].disabled, boxes()[0].checked]).toEqual([false, true]);
    boxes()[0].focus();
    fireEvent.click(boxes()[0]);
    expect(boxes()[0].disabled).toBe(true);
    expect(document.activeElement).toBe(within(fold).getByRole("form", { name: /^إرسال/ }));   // BGR56: the focus never stays on a box that went out
    fireEvent.submit(within(fold).getByRole("form", { name: /^إرسال/ }));
    await within(fold).findByText(/^أُرسلت المادة/);
    expect(stored()).toMatchObject([{ moduleIds: [M2], note: "سطر كتبته" }]);
  });

  it("BGR56: cancelled after the course closed meanwhile (its button is gone), the focus goes to the fold's own title", async () => {
    const fold = await unfold();
    fireEvent.click(within(paper(fold)).getByRole("button", { name: /^أرسل للطالب/ }));
    publish([]);
    fireEvent.submit(within(fold).getByRole("form", { name: /^إرسال/ }));
    await within(fold).findByRole("alert");
    await waitFor(() => expect(paper(fold).textContent).toContain("غير منشورة لصف الطالب"));
    fireEvent.click(within(fold).getByRole("button", { name: "إلغاء" }));
    expect(document.activeElement).toBe(fold.querySelector("summary"));
  });

  it("a student without a plan: said as such, never as «nothing is missing»; a course the owner archived is said so", async () => {
    await sendNow();
    p.mem.setJson("platform/catalog/courses/791381.json", { schemaVersion: 1, courseId: NET, status: "archived" });
    await within(await unfold()).findByText("لا تظهر للطالب الآن: أرشف مالك المنصة هذه المادة.");
    cleanup();
    await save([{ kind: "plan.set", trackId: null, subjects: [], schoolItemsDone: [] }]);
    const fold = await openCard();
    fold.open = true; fireEvent(fold, new Event("toggle"));
    await within(fold).findByText("لا مواد في خطة الطالب بعد. حدّد خطته أولًا لتظهر المواد المقترحة.");
  });

  it("the coordinator's second factor ran out: the code is asked for and the same material is sent; a saved grade has the list read again", async () => {
    history.replaceState(null, "", "/#/bagrut/" + cohortId + "/layer/table/student/s101");
    render(<BagrutPage token={p.token[CARMEL]} />);
    const fold = (await screen.findByRole("heading", { name: "مواد مقترحة للطالب" })).closest("details")!, real = globalThis.fetch;
    fold.open = true; fireEvent(fold, new Event("toggle"));
    fireEvent.click(await within(fold).findByRole("button", { name: /^أرسل للطالب: شبكات/ }));
    let once = true;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (once && String(input).endsWith("/bagrut-materials/send")) { once = false; return { ok: false, status: 403, json: async () => ({ ok: false, code: "BAGRUT_STEP_UP_REQUIRED" }) } as Response; }
      return real(input, init);
    }) as unknown as typeof fetch;
    fireEvent.submit(within(fold).getByRole("form", { name: /^إرسال/ }));
    const dialog = await screen.findByRole("dialog");
    p.clock.t += 60e3;
    fireEvent.change(within(dialog).getByRole("textbox"), { target: { value: totpAt(secret, p.clock.t) } });
    fireEvent.submit(within(dialog).getByRole("textbox").closest("form")!);
    await within(fold).findByText(/^أُرسلت المادة/);
    expect(stored()).toHaveLength(1);
    const reads = () => calls.filter(c => c.path === "/api/bagrut-materials").length, before = reads();
    fireEvent.click(screen.getAllByRole("button", { name: /^إدخال علامة/ })[0]);
    fireEvent.change(await screen.findByLabelText("علامة الامتحان"), { target: { value: "90" } });
    fireEvent.click(screen.getByRole("button", { name: "حفظ المحاولة" }));
    await within(fold).findByText("لا تظهر للطالب الآن: لم تعد هذه الاستمارة ناقصة.");
    expect(reads()).toBe(before + 1);
  });

  it("a notification that was not recorded is told; an archived layer only reads; a failure offers to try again", async () => {
    const fold = await unfold();
    const real = globalThis.fetch;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const r = await real(input, init);
      if (!String(input).includes("/api/bagrut-materials/send")) return r;
      const body = await r.json() as Json;
      return { ok: true, status: 200, headers: new Headers(), json: async () => ({ ...body, notified: false }), text: async () => JSON.stringify({ ...body, notified: false }) } as Response;
    }) as typeof fetch;
    fireEvent.click(within(paper(fold)).getByRole("button", { name: /^أرسل للطالب/ }));
    fireEvent.submit(within(fold).getByRole("form", { name: /^إرسال/ }));
    await within(fold).findByText(/لكن الإشعار لم يُسجَّل/);
    globalThis.fetch = real;
    cleanup();
    const doc = "platform/bagrut/cohorts/" + cohortId + ".json", name = p.mem.names("platform/bagrut/").find(n => n.endsWith("/" + cohortId + ".json")) || doc;
    p.mem.setJson(name, { ...p.mem.getJson(name), status: "archived", archivedAt: "2026-12-02T00:00:00Z" });
    const read = await unfold();
    await within(read).findByText("الطبقة مؤرشفة: للقراءة فقط.");
    expect([within(read).queryByRole("button", { name: /^أرسل/ }), within(read).queryByRole("button", { name: /^اسحب/ })]).toEqual([null, null]);
    cleanup();
    p.mem.setJson("platform/bagrut/data/" + cohortId + "/materials/s101.json", { broken: true });
    const failed = await openCard();
    failed.open = true; fireEvent(failed, new Event("toggle"));
    const alert = await within(failed).findByRole("alert");
    p.mem.setJson("platform/bagrut/data/" + cohortId + "/materials/s101.json", { schemaVersion: 1, cohortId, studentId: "s101", rev: 1, sent: [] });
    fireEvent.click(within(alert).getByRole("button", { name: "إعادة المحاولة" }));
    await within(failed).findByText("شبكات الاتصال");
  });
});

describe("BGR58 — the student", () => {
  function Card({ onOpen }: { onOpen?: (courseId: string, moduleId: string) => void }) {
    const token = studentToken(p, "s101"), b = useStudentBagrut(token);
    return b.card ? <StudentBagrutPage card={b.card} stale={b.stale} token={token} onOpenMaterial={onOpen} /> : null;
  }
  const exams = async () => (await screen.findByRole("heading", { name: "امتحاناتي القادمة" })).closest("section")!;

  it("what the teacher sent stands under the paper's first exam, once, with its line and a way to open each unit; no name of the teacher", async () => {
    await sendNow({ moduleIds: [M1, M2], note: "ابدأ بالموازين" });
    const open = vi.fn();
    render(<Card onOpen={open} />);
    const box = await exams(), lists = within(box).getAllByRole("list", { name: "مواد من معلّمك لهذا الامتحان" });
    expect(lists).toHaveLength(1);
    expect(lists[0].closest(".eb-sbg-exam")!.textContent).toContain("20/01/2027");
    expect(lists[0].textContent).toContain("ابدأ بالموازين");
    expect(document.body.textContent).not.toContain(NAMES[ALIA]);
    fireEvent.click(within(lists[0]).getByRole("button", { name: "افتح شبكات الاتصال: الأعداد والموازين" }));
    expect(open.mock.calls).toEqual([[NET, M2]]);
    expect(screen.getByRole("link", { name: "امتحاناتي ومواد معلّمي" })).toBeTruthy();
  });

  it("without a date ahead it is listed with its paper; nothing sent, nothing said; a list that could not be read says so", async () => {
    render(<Card />);
    expect((await exams()).textContent).not.toMatch(/معلّمك/);
    cleanup();
    const name = "platform/bagrut/data/" + cohortId + "/settings.json";
    p.mem.setJson(name, { ...p.mem.getJson(name), sessions: [] });
    await sendNow();
    render(<Card onOpen={() => {}} />);
    const list = await within(await exams()).findByRole("list", { name: "مواد من معلّمك لاستمارات أخرى" });
    expect(list.textContent).toMatch(/791381.*شبكات الاتصال/);
    expect(within(list).getByRole("button", { name: "افتح المادة: شبكات الاتصال" })).toBeTruthy();
    cleanup();
    p.mem.setJson("platform/bagrut/data/" + cohortId + "/materials/s101.json", { broken: true });
    render(<Card />);
    expect((await exams()).textContent).toContain("تعذّر الآن تحميل ما أرسله معلّمك من مواد");
  });

  it("in the portal: the notification leads to the exams of the card, and the link opens the unit after the learning route is asked again", async () => {
    await sendNow({ moduleIds: [M2] });
    const real = globalThis.fetch, token = studentToken(p, "s101");
    const reads: string[] = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input), u = new URL(url, "https://x.invalid"), path = u.pathname;
      if (path.startsWith("/api/student-bagrut")) return real(input, init);
      reads.push(path);
      const json = (status: number, body: unknown) => ({ status, ok: status === 200, json: async () => body }) as Response;
      const route = path === "/api/student-learning-materials" ? materialsRoute : path === "/api/student-notifications" ? bellRoute : null;
      if (route) { const r = await route({ method: init?.method || "GET", url: u.href, params: {}, query: u.searchParams, headers: { get: (k: string) => (k.toLowerCase() === "x-student-token" ? token : null) }, json: async () => JSON.parse(String(init?.body || "{}")) }, p.deps); return json(r.status, r.jsonBody); }
      if (path === "/api/student-dashboard") return json(200, { ok: true, student: { userId: "s101", code: "C", displayName: "طالب تجريبي", classId: "cA", avatarId: "a1", shareAchievements: true }, classroom: { classId: "cA", name: "يب 01 تجريبي", grade: "12", schoolYear: "2026" }, assignments: [], stats: { assigned: 0, completed: 0, average: null, pendingReview: 0, finalized: 0, inProgress: 0, averageFinalized: null } });
      if (path === "/api/achievement-feed") return json(200, { ok: true, posts: [] });
      return json(404, { ok: false });
    }) as unknown as typeof fetch;
    render(<StudentPortal token={token} displayName="طالب تجريبي" onLogout={() => {}} />);
    await screen.findByText(/مرحبًا/);
    fireEvent.click(await screen.findByRole("button", { name: /^الإشعارات/ }));
    fireEvent.click(await waitFor(() => { const b = document.querySelector<HTMLButtonElement>('[data-type="bagrut_material"]'); expect(b).toBeTruthy(); return b!; }));
    await waitFor(() => expect(document.activeElement?.id).toBe("eb-sbg-exams"));
    expect(window.location.hash).toBe("#/s/bagrut");
    // closed after the card was loaded: refused, and the student is taken to where that is said
    publish([]);
    const scrolled = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    fireEvent.click(await screen.findByRole("button", { name: "افتح شبكات الاتصال: الأعداد والموازين" }));
    await screen.findByText("لم تعد هذه المادة متاحة.");
    expect(scrolled).toHaveBeenCalled();
    publish([M1, M2]);
    const before = reads.filter(x => x === "/api/student-learning-materials").length;
    fireEvent.click(await screen.findByRole("button", { name: "افتح شبكات الاتصال: الأعداد والموازين" }));
    expect((await screen.findByTestId("reader")).textContent).toBe(NET + " " + M2);
    expect(reads.filter(x => x === "/api/student-learning-materials")).toHaveLength(before + 1);
  });

  it("the notification's words, and one that is not whole is dropped", () => {
    const common = { id: "s-1", createdAt: "2026-12-02T09:00:00.000Z", unread: true, type: "bagrut_material" };
    const item = notificationItemOf({ ...common, courseId: NET, courseTitle: "شبكات الاتصال" })!;
    expect(presentNotification(item)).toMatchObject({ title: "مادة من معلّمك لامتحان البجروت", icon: "material" });
    expect(presentNotification(item).preview).toContain("شبكات الاتصال");
    expect(notificationItemOf(common)).toBeNull();
  });
});
