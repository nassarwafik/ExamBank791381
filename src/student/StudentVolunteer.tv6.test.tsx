// @vitest-environment happy-dom
//
// TV6 — «تطوعي» (owner decision ق15; docs/enterprise-volunteer-tv-plan.md §5.11): the sixth view of the student portal. Offered only
// when the server says the student's home class is in a volunteer center; a link to it without a center opens «اليوم»; the window
// shows the server's numbers and words, and the supervisor's code is typed on this phone, sent once and never kept.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, waitFor } from "@testing-library/react";
import StudentPortal from "../StudentPortal";
import StudentMobileNav from "../shell/StudentMobileNav";
import { STUDENT_VIEWS, studentViews, viewFromHash, viewHash, viewHeading } from "./portalViews";
import { volunteerOfAnswer, nextStepText, sessionWords, answersOf, codeLooksComplete } from "./studentVolunteerView";

const SLOW = { timeout: 8000 }, T = 20000;
const res = (status: number, body: unknown) => Promise.resolve({ status, ok: status >= 200 && status < 300, json: async () => body } as Response);
const student = { userId: "u1", code: "C1", displayName: "أحمد", classId: "c1", avatarId: "a1", shareAchievements: true };
const classroom = { classId: "c1", name: "الصف", grade: "10", schoolYear: "2026" };
const stats = { assigned: 0, completed: 0, average: null, pendingReview: 0, finalized: 0, inProgress: 0, averageFinalized: null };
const cat = (code: string, label: string, requiredHours: number | null, verifiedHours: number) => ({ code, label, kind: code === "Project" ? "project" : "place", requiredHours, mandatory: true, complete: requiredHours !== null && verifiedHours >= requiredHours, studentHours: 0, supervisorHours: 0, schoolHours: 1, verifiedHours, closedHours: 0 });
const VOLUNTEER = {
  ok: true, center: { label: "مركز التطوع التجريبي", year: { label: "2026-2027", startsOn: "2026-09-01", endsOn: "2027-06-30" } }, className: "عاشر 1", gradeLevel: 10,
  policy: { version: 1, categories: [{ code: "Personal", label: "تطوع شخصي", kind: "place" }, { code: "Project", label: "مشروع جماعي", kind: "project" }], requirements: [{ code: "Personal", gradeLevel: 10, hours: 60, mandatory: true }] },
  summary: { gradeLevel: 10, policyVersion: 1, categories: [cat("Personal", "تطوع شخصي", 60, 12.5), cat("Project", "مشروع جماعي", 9, 0)], totals: { studentHours: 0, supervisorHours: 0, schoolHours: 1, verifiedHours: 12.5, closedHours: 0, requiredMandatoryHours: 69, verifiedMandatoryHours: 12.5 }, mandatoryComplete: false, excellence: null },
  nextStep: { key: "sign" },
  places: [{ placeId: "vp_000000000001", name: "مكتبة الحي", description: "", category: "education", categoryLabel: "تعليم", city: "المدينة", minGrade: 10, orgName: "جمعية", status: "Approved", full: false }],
  applications: [], placements: [{ placementId: "vl_000000000001", placeId: "vp_000000000001", placeName: "مكتبة الحي", kind: "Official", status: "Active", startedOn: "2026-11-01", endedOn: "", hasCode: true, signingLockedUntil: "" }],
  sessions: [{ sessionId: "vs_000000000001", kind: "place", placementId: "vl_000000000001", placeId: "vp_000000000001", placeName: "مكتبة الحي", projectId: "", categoryCode: "Personal", date: "2026-12-01", start: "15:00", end: "17:00", minutes: 120, description: "ترتيب الكتب", status: "Submitted", version: 1, revisionNo: 1, attested: false, supervisorName: "", note: "", updatedAt: "" }],
  projects: [], forms: { supervisor: null, project: null, reflection: null }, evaluations: { supervisor: null, project: [], reflectionEval: null }, reflection: null
};

type Call = { url: string; method: string; body: unknown };
function mount(volunteer: { status: number; body: unknown }) {
  const calls: Call[] = [];
  globalThis.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input), method = (init?.method || "GET").toUpperCase();
    calls.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : null });
    if (url.includes("/api/student-dashboard")) return res(200, { ok: true, student, classroom, assignments: [], stats, strength: null, recognition: null, study: { lastActivity: null } });
    if (url.includes("/api/achievement-feed")) return res(200, { ok: true, posts: [] });
    if (url.includes("/api/student-project-tracker")) return res(200, { ok: true, enrolled: false, projects: [] });
    if (url.includes("/api/student-learning-materials")) return res(200, { ok: true, materials: [] });
    if (url.includes("/api/student-volunteer/sign")) return res(403, { ok: false, code: "VOLUNTEER_WRONG_CODE", error: "الرمز غير صحيح." });
    if (url.includes("/api/student-volunteer")) return res(volunteer.status, volunteer.body);
    return res(404, { ok: false });
  }) as unknown as typeof fetch;
  render(<StudentPortal token="t" displayName="أحمد" onLogout={vi.fn()} />);
  return calls;
}
const viewBar = () => screen.findByRole("navigation", { name: "أقسام بوابة الطالب" }, SLOW);
const shownView = () => Array.from(document.querySelectorAll(".eb-sp [data-view]")).filter(e => !e.hasAttribute("hidden")).map(e => e.getAttribute("data-view"));

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, onchange: null, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
  (window as unknown as { scrollTo: () => void }).scrollTo = () => {};
  HTMLElement.prototype.scrollIntoView = function () {};
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("TV6 — the sixth view's link", () => {
  it("«تطوعي» comes after «المشاريع» only when offered; the five stay the five", () => {
    expect(STUDENT_VIEWS.map(v => v.key)).toEqual(["today", "learning", "tasks", "progress", "projects"]);
    expect(studentViews(true).map(v => [v.key, v.label])).toEqual([["today", "اليوم"], ["learning", "المواد"], ["tasks", "الواجبات"], ["progress", "التقدم"], ["projects", "المشاريع"], ["volunteer", "تطوعي"]]);
    expect(studentViews(false)).toBe(STUDENT_VIEWS);
    expect(viewHash("volunteer")).toBe("#/s/volunteer");
    expect(viewHeading("volunteer")).toBe("eb-sp-volunteer-title");
  });
  it("#/s/volunteer without a center opens «اليوم» (never an empty page); with one, it opens «تطوعي»", () => {
    expect(viewFromHash("#/s/volunteer", true)).toBe("today");
    expect(viewFromHash("#/s/volunteer", true, false)).toBe("today");
    expect(viewFromHash("#/s/volunteer", false, true)).toBe("volunteer");
  });
  it("the phone bar shows six items only for a student with a center", () => {
    const { unmount } = render(<StudentMobileNav active="today" onSelect={() => {}} volunteer />);
    const nav = screen.getByRole("navigation", { name: "التنقل السريع في بوابة الطالب" });
    expect(within(nav).getAllByRole("button").map(b => b.textContent)).toEqual(["اليوم", "المواد", "الواجبات", "التقدم", "المشاريع", "تطوعي"]);
    expect(nav.querySelector(".eb-sp-quicknav-list.is-six")).toBeTruthy();
    unmount();
    render(<StudentMobileNav active="today" onSelect={() => {}} />);
    expect(within(screen.getByRole("navigation", { name: "التنقل السريع في بوابة الطالب" })).getAllByRole("button")).toHaveLength(5);
  });
});

describe("TV6 — the tab in the real portal", () => {
  it("a student of no center: no tab, no view, no card; a pasted #/s/volunteer shows «اليوم»", async () => {
    window.history.replaceState(null, "", "/#/s/volunteer");
    const calls = mount({ status: 200, body: { ok: true, center: null } });
    const bar = await viewBar();
    await waitFor(() => expect(calls.some(c => c.url.includes("/api/student-volunteer"))).toBe(true));
    await waitFor(() => expect(shownView()).toEqual(["today"]), SLOW);
    expect(within(bar).queryByText("تطوعي")).toBeNull();
    expect(document.querySelector('[data-view="volunteer"]')).toBeNull();
    expect(screen.queryByText("خطوتك التالية في التطوع")).toBeNull();
  }, T);

  it("a refused or failed read is «no tab», never an error on screen", async () => {
    mount({ status: 503, body: { ok: false } });
    const bar = await viewBar();
    await waitFor(() => expect(within(bar).queryByText("تطوعي")).toBeNull());
    expect(document.querySelector('[data-view="volunteer"]')).toBeNull();
  }, T);

  it("a student with a center: «تطوعي» after «المشاريع», the next step in «اليوم», and the window with the server's numbers", async () => {
    mount({ status: 200, body: VOLUNTEER });
    const bar = await viewBar();
    await waitFor(() => expect(within(bar).getByText("تطوعي")).toBeTruthy(), SLOW);
    expect(await screen.findByText("خطوتك التالية في التطوع")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "افتح تطوعي" }));
    await waitFor(() => expect(shownView()).toEqual(["volunteer"]));
    expect(window.location.hash).toBe("#/s/volunteer");
    const view = document.querySelector('[data-view="volunteer"]') as HTMLElement;
    expect(within(view).getByRole("heading", { name: "تطوعي" })).toBeTruthy();
    expect(view.textContent).toContain(nextStepText("sign"));
    expect(within(view).getByRole("progressbar").getAttribute("aria-valuenow")).toBe("18");   // 12.5 of 69: the server's numbers, rounded for the bar
    expect(view.textContent).toContain("بانتظار توقيع المشرف");
  }, T);

  it("the supervisor types the code on this phone: sent once with the name; a wrong code shows the server's words and is cleared", async () => {
    const calls = mount({ status: 200, body: VOLUNTEER });
    await viewBar();
    fireEvent.click(await screen.findByRole("button", { name: "افتح تطوعي" }, SLOW));
    fireEvent.click(await screen.findByRole("button", { name: "توقيع المشرف" }));
    const dialog = await screen.findByRole("dialog");
    const confirm = within(dialog).getByRole("button", { name: "أؤكّد اللقاء" });
    expect(confirm.hasAttribute("disabled")).toBe(true);
    fireEvent.change(within(dialog).getByLabelText("اسم المشرف"), { target: { value: "مشرفة" } });
    const code = within(dialog).getByLabelText("رمز المشرف (4 أرقام)") as HTMLInputElement;
    expect(code.type).toBe("password");
    fireEvent.change(code, { target: { value: "٤٢٤٢" } });
    expect(confirm.hasAttribute("disabled")).toBe(false);
    fireEvent.click(confirm);
    await within(dialog).findByText("الرمز غير صحيح.");
    const sign = calls.filter(c => c.url.endsWith("/api/student-volunteer/sign"));
    expect(sign).toHaveLength(1);
    expect(sign[0].body).toMatchObject({ sessionId: "vs_000000000001", version: 1, supervisorName: "مشرفة", code: "٤٢٤٢", drawing: "" });
    expect(code.value).toBe("");
    expect(localStorage.getItem("x")).toBeNull();
    expect(JSON.stringify({ ...localStorage })).not.toContain("٤٢٤٢");
  }, T);
});

describe("TV6 — the words", () => {
  it("reads only a well-formed answer; a status is always words", () => {
    expect(volunteerOfAnswer({ ok: true, center: null })).toBeNull();
    expect(volunteerOfAnswer({ ok: false })).toBeNull();
    expect(volunteerOfAnswer(VOLUNTEER)).not.toBeNull();
    expect(sessionWords("Verified")).toEqual(["معتمد", "success"]);
    expect(codeLooksComplete("12a4")).toBe(false);
    expect(codeLooksComplete("۱۲۳۴")).toBe(true);
    expect(answersOf({ formId: "f", version: 1, title: "t", criteria: [{ id: "c1", type: "scale", label: "x", max: 3 }, { id: "c2", type: "text", label: "y" }] }, { c1: "2" })).toEqual([{ id: "c1", score: 2 }, { id: "c2", text: "" }]);
  });
});
