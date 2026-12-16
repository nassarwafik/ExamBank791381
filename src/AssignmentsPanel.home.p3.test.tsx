// @vitest-environment happy-dom
//
// Assignments home P3 — through the REAL AssignmentsPanel: the multi-selection and its bulk actions (one confirmation, the SAME
// requests as the single actions, one after another; an assignment the server keeps because of an active attempt is named, never
// archived silently), «تذكير من لم يسلّم» from a row's menu, and the month calendar of the same list.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import type { ReactNode } from "react";
import { render, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";
import AssignmentsPanel from "./AssignmentsPanel";
import { TeacherAccessContext } from "./shell/teacherAccessContext";

const H = 3600 * 1000, D = 24 * H;
// A fixed local morning (only Date is faked; timers stay real), so «due today at noon» is open whatever time the suite runs.
const NOW = new Date(2026, 9, 14, 10, 0, 0).getTime();
const at = (offset: number) => new Date(NOW + offset).toISOString();
const noonToday = () => new Date(2026, 9, 14, 12, 0, 0).toISOString();
const CLASSES = [{ classId: "c1", name: "الحادي عشر", grade: "11", active: true, status: "active" }];
const base = { classId: "c1", className: "الحادي عشر", instructions: "", status: "published", questionCount: 5, totalMarks: 10, maxAttempts: 1, durationMinutes: 0 };
const ITEMS = [
  { ...base, assignmentId: "o1", title: "واجب مفتوح أول", openAt: at(-D), dueAt: noonToday() },
  { ...base, assignmentId: "o2", title: "واجب مفتوح ثان", openAt: at(-D), dueAt: at(60 * D) },
  { ...base, assignmentId: "o3", title: "واجب سلّمه الجميع", openAt: at(-D), dueAt: at(60 * D + H) },
  { ...base, assignmentId: "c1x", title: "واجب مغلق", openAt: at(-30 * D), dueAt: at(-20 * D) },
  { ...base, assignmentId: "d1", title: "مسودة بلا موعد", status: "draft", openAt: "", dueAt: "" }
];
const prog = (id: string, notSubmitted: number) => ({ assignmentId: id, classId: "c1", expected: 4, submitted: 4 - notSubmitted, notSubmitted, pendingReview: 0, graded: 4 - notSubmitted, active: 0, average: null, lastSubmittedAt: "" });
const PROGRESS = [prog("o1", 2), prog("o2", 1), prog("o3", 0), prog("c1x", 1)];
let calls: { url: string; method: string; body: Record<string, unknown> }[] = [];
let activeIds = new Set<string>();
const json = (body: unknown, status = 200) => Promise.resolve({ ok: status < 400, status, headers: new Headers(), json: async () => body } as unknown as Response);
function routed(input: RequestInfo | URL, init?: RequestInit) {
  const url = String(input), method = (init?.method || "GET").toUpperCase(), body = init?.body ? JSON.parse(String(init.body)) : {};
  calls.push({ url, method, body });
  if (url === "/api/assignment-progress") return json({ ok: true, progress: PROGRESS });
  if (url.startsWith("/api/assignments") && method === "GET") return json({ ok: true, assignments: ITEMS });
  if (url === "/api/assignments" && body.action === "archive") {
    if (activeIds.has(String(body.assignmentId))) return json({ ok: false, requiresConfirmation: true, error: "يوجد طلاب في محاولات نشطة." }, 409);
    const item = ITEMS.find(x => x.assignmentId === body.assignmentId)!;
    return json({ ok: true, archived: true, assignment: { ...item, status: "archived", archivedAt: at(0) } });
  }
  if (url === "/api/assignment-results" && body.action === "remindStudents") return json({ ok: true, reminded: body.assignmentId === "o1" ? 2 : 1, alreadyToday: 0, notNeeded: 0, failed: 0 });
  if (url.startsWith("/api/saved-exams")) return json({ ok: true, exams: [] });
  if (url.startsWith("/api/assignment-results")) return json({ ok: true, stats: { students: 0, submitted: 0, pendingReview: 0, average: null, highest: null, lowest: null }, students: [] });
  return json({ ok: true });
}
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(NOW); calls = []; activeIds = new Set(); localStorage.clear(); (window as unknown as { scrollTo: () => void }).scrollTo = () => {}; globalThis.fetch = vi.fn(routed) as unknown as typeof fetch; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

const withAccess = (capabilities: string[] | null, ui: ReactNode) => <TeacherAccessContext.Provider value={capabilities ? { status: "ok", enforced: true, capabilities } : null}>{ui}</TeacherAccessContext.Provider>;
async function mount(capabilities: string[] | null = null) {
  render(withAccess(capabilities, <AssignmentsPanel token="t" classes={CLASSES as never} currentExam={null} />));
  await screen.findByText("واجب مفتوح أول");
  await waitFor(() => expect(calls.some(c => c.url === "/api/assignment-progress")).toBe(true));
}
const list = () => document.querySelector(".eb-assign-rows") as HTMLElement;
const rowOf = (title: string) => within(list()).getByText(title).closest(".assignment-row") as HTMLElement;
const pick = (title: string) => fireEvent.click(screen.getByRole("checkbox", { name: "تحديد «" + title + "»" }));
const bar = () => screen.getByRole("group", { name: "تحديد الواجبات" });
const confirmEl = () => waitFor(() => { const el = document.querySelector('.eb-confirm[role="dialog"]') as HTMLElement | null; if (!el) throw new Error("no confirm yet"); return el; });
const posts = (action: string) => calls.filter(c => c.method === "POST" && c.body.action === action).map(c => c.body.assignmentId);
const rowTitles = () => [...list().querySelectorAll(".eb-assign-row-title strong")].map(x => x.textContent);

describe("assignments home P3 — selection and bulk actions", () => {
  it("bulk reminder: ONE confirmation, the SAME remindStudents request per assignment still accepting submissions, summed counts", async () => {
    await mount();
    expect(within(bar()).queryByRole("button", { name: /^أرشفة/ })).toBeNull();                    // nothing selected yet
    pick("واجب مفتوح أول"); pick("واجب مفتوح ثان"); pick("واجب سلّمه الجميع"); pick("واجب مغلق");
    expect(within(bar()).getByRole("status").textContent).toBe("محدد: 4 واجبات");
    fireEvent.click(within(bar()).getByRole("button", { name: "تذكير من لم يسلّم (2)" }));        // everyone submitted o3; c1x is closed
    const dlg = await confirmEl();
    expect(dlg.textContent).toContain("كل من لم يسلّم بعد في واجبان");
    expect(posts("remindStudents")).toEqual([]);                                                  // nothing before the confirmation
    fireEvent.click(within(dlg).getByRole("button", { name: "إرسال التذكير" }));
    await waitFor(() => expect(posts("remindStudents")).toEqual(["o1", "o2"]));
    expect(await screen.findByText("✓ أُرسل التذكير إلى 3 طلاب.")).toBeTruthy();
    await waitFor(() => expect(within(bar()).queryByRole("status")).toBeNull());                // the selection is cleared
  });

  it("bulk archive: ONE confirmation, the SAME archive request WITHOUT confirmActiveAttempts; one the server keeps is named", async () => {
    activeIds = new Set(["o2"]);
    await mount();
    pick("واجب مفتوح ثان"); pick("واجب مغلق");
    fireEvent.click(within(bar()).getByRole("button", { name: "أرشفة (2)" }));
    fireEvent.click(within(await confirmEl()).getByRole("button", { name: "أرشفة" }));
    await waitFor(() => expect(posts("archive")).toEqual(["o2", "c1x"]));
    expect(calls.filter(c => c.body.action === "archive").every(c => !("confirmActiveAttempts" in c.body))).toBe(true);
    expect(await screen.findByText("✓ تمت أرشفة واجب واحد.")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("لم يُؤرشف «واجب مفتوح ثان» لأن فيه طلابًا في محاولة جارية");
    await waitFor(() => expect(rowTitles()).not.toContain("واجب مغلق"));                           // archived → out of the current list
    expect(rowTitles()).toContain("واجب مفتوح ثان");
  });

  it("cancelling the confirmation sends nothing; «تحديد الكل» selects every assignment in the list", async () => {
    await mount();
    fireEvent.click(within(bar()).getByRole("checkbox", { name: "تحديد الكل (5)" }));
    expect(within(bar()).getByRole("status").textContent).toBe("محدد: 5 واجبات");
    fireEvent.click(within(bar()).getByRole("button", { name: "أرشفة (5)" }));
    fireEvent.click(within(await confirmEl()).getByRole("button", { name: "إلغاء" }));
    await waitFor(() => expect(document.querySelector('.eb-confirm[role="dialog"]')).toBeNull());
    expect(posts("archive")).toEqual([]);
    fireEvent.click(within(bar()).getByRole("button", { name: "إلغاء التحديد" }));
    expect(within(bar()).queryByRole("status")).toBeNull();
  });

  it("a filter that hides a selected row also drops it from the bulk actions", async () => {
    await mount();
    pick("واجب مفتوح أول"); pick("مسودة بلا موعد");
    fireEvent.click(within(screen.getByRole("group", { name: "تصفية حسب الوقت" })).getByRole("button", { name: /^مسودات/ }));
    expect(within(bar()).getByRole("status").textContent).toBe("محدد: واجب واحد");
  });

  it("no checkboxes or reminders for a teacher without the schedule capability (presentation only)", async () => {
    await mount(["assignments.assignment.view", "assignments.assignment.create"]);
    expect(screen.queryByRole("checkbox", { name: /^تحديد/ })).toBeNull();
    expect(screen.queryByRole("group", { name: "تحديد الواجبات" })).toBeNull();
  });
});

describe("assignments home P3 — reminder from a row's menu", () => {
  it("offered only while the assignment accepts submissions and someone has not submitted", async () => {
    await mount();
    const menu = async (title: string) => { fireEvent.click(within(rowOf(title)).getByRole("button", { name: "إجراءات الواجب " + title })); return screen.findByRole("group", { name: "إجراءات الواجب " + title }); };
    expect(within(await menu("واجب سلّمه الجميع")).queryByRole("button", { name: "تذكير من لم يسلّم" })).toBeNull();
    fireEvent.keyDown(document.activeElement || document.body, { key: "Escape" });
    expect(within(await menu("واجب مغلق")).queryByRole("button", { name: "تذكير من لم يسلّم" })).toBeNull();
    fireEvent.keyDown(document.activeElement || document.body, { key: "Escape" });
    fireEvent.click(within(await menu("واجب مفتوح أول")).getByRole("button", { name: "تذكير من لم يسلّم" }));
    const dlg = await confirmEl();
    expect(dlg.textContent).toContain("كل من لم يسلّم «واجب مفتوح أول» بعد");
    fireEvent.click(within(dlg).getByRole("button", { name: "إرسال التذكير" }));
    await waitFor(() => expect(posts("remindStudents")).toEqual(["o1"]));
  });
});

describe("assignments home P3 — calendar view", () => {
  it("places the same list on the month by deadline, today marked; undated listed; another month counted; opens like «فتح»", async () => {
    await mount();
    fireEvent.click(within(screen.getByRole("group", { name: "القائمة أو التقويم" })).getByRole("button", { name: "التقويم" }));
    const cal = await screen.findByRole("region", { name: new Date().toLocaleString("ar", { month: "long", year: "numeric" }) });
    expect(document.querySelector(".eb-assign-rows")?.closest("section")?.hidden).toBe(true);    // the list waits, mounted
    const today = cal.querySelector('td[aria-current="date"]') as HTMLElement;
    expect(within(today).getByRole("button", { name: /واجب مفتوح أول/ }).textContent).toContain("مفتوح");
    expect(within(cal).getByRole("heading", { name: "بلا موعد تسليم (1)" })).toBeTruthy();
    expect(within(cal).getByRole("button", { name: /مسودة بلا موعد/ })).toBeTruthy();
    expect(cal.textContent).toContain("في أشهر أخرى");
    const before = calls.length;
    fireEvent.click(within(today).getByRole("button", { name: /واجب مفتوح أول/ }));
    await screen.findByRole("region", { name: "واجب مفتوح أول" });
    expect(calls.slice(before).map(c => c.method + " " + c.url)).toEqual(["GET /api/assignment-results?assignmentId=o1"]);
  });

  it("month navigation and the time filter apply to the calendar; the choice is kept on this device", async () => {
    await mount();
    fireEvent.click(within(screen.getByRole("group", { name: "القائمة أو التقويم" })).getByRole("button", { name: "التقويم" }));
    const nav = await screen.findByRole("group", { name: "التنقل بين الأشهر" });
    fireEvent.click(within(nav).getByRole("button", { name: "الشهر التالي" }));
    fireEvent.click(within(nav).getByRole("button", { name: "الشهر التالي" }));
    const cal = document.querySelector(".eb-assign-calendar") as HTMLElement;
    expect(within(cal).getByRole("button", { name: /واجب مفتوح ثان/ })).toBeTruthy();             // due in about 60 days
    fireEvent.click(within(screen.getByRole("group", { name: "تصفية حسب الوقت" })).getByRole("button", { name: /^مسودات/ }));
    expect(within(cal).queryByRole("button", { name: /واجب مفتوح ثان/ })).toBeNull();
    expect(within(cal).getByRole("button", { name: /مسودة بلا موعد/ })).toBeTruthy();
    expect(localStorage.getItem([...Array(localStorage.length).keys()].map(i => localStorage.key(i)!).find(k => k.includes("view.assignments.layout")) || "")).toContain("calendar");
  });
});
