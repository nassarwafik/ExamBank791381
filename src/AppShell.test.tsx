// @vitest-environment happy-dom
//
// UX-2 — App-level integration of the new shell: routing, login/session and logout are UNCHANGED, every sidebar
// destination still renders its surface, the project breadcrumb returns to the hub, the student session never
// sees the teacher shell or teacher endpoints, and the shell adds NO API requests.
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, waitFor, fireEvent, within, act } from "@testing-library/react";
import { configure } from "@testing-library/react";
// Phase 8E-5 — StudentPortal is a lazy chunk: the FIRST student render in a test file also performs its dynamic import,
// and vitest transforms the whole portal module tree at that moment (regularly > 1 s in a cold worker), while production
// shows the local status fallback. Give the async queries the headroom that first import needs.
configure({ asyncUtilTimeout: 5000 });
import App from "./App";

const DASHBOARD_OK = {
  student: { userId: "stu-1", code: "S-1", displayName: "أحمد محمد", classId: "c1", shareAchievements: true },
  classroom: { classId: "c1", name: "الحادي عشر", grade: "11", schoolYear: "2026" },
  assignments: [], stats: { assigned: 0, completed: 0, average: null }
};
const PROJECTS = [{ projectCode: "899373", title: "مشروع 899373", tracks: [{ trackId: "book", title: "الكتاب", icon: "📘" }] }];
const res = (status: number, body: unknown) => Promise.resolve({ status, ok: status >= 200 && status < 300, json: async () => body } as Response);

function installFetch(role: "student" | "teacher") {
  const calls: string[] = [];
  const fn = vi.fn((input: RequestInfo | URL) => {
    const url = String(input); calls.push(url);
    if (url.includes("/api/platform-login")) return res(200, { ok: true, role, token: role + "-token", displayName: role === "teacher" ? "المعلم" : "أحمد محمد" });
    if (url.includes("/api/student-dashboard")) return res(200, DASHBOARD_OK);
    if (url.includes("/api/achievement-feed")) return res(200, { ok: true, posts: [] });
    if (url.includes("/api/student-project-tracker")) return res(200, { ok: true, enrolled: false });
    if (url.includes("/api/project-tracker")) {
      if (url.includes("resource=projects-summary")) return res(200, { ok: true, totalReadyForReview: 2, byProject: { "899373": 2 } });
      if (url.includes("resource=projects")) return res(200, { ok: true, projects: PROJECTS });
      if (url.includes("resource=classes")) return res(200, { ok: true, projectCode: "899373", title: "مشروع 899373", tracks: PROJECTS[0].tracks, classes: [] });
      return res(200, { ok: true });
    }
    if (url.includes("/api/classrooms")) return res(200, { ok: true, classes: [] });
    if (url.includes("/api/students")) return res(200, { ok: true, students: [] });
    if (url.includes("/api/assignments")) return res(200, { ok: true, assignments: [] });
    if (url.includes("/api/saved-exams")) return res(200, { ok: true, exams: [] });
    if (url.includes("/api/audit-history")) return res(200, { ok: true, events: [], count: 0, limit: 50, hardMax: 100 });
    if (url.includes("/api/reports")) return res(200, { ok: true, schoolYears: [], classes: [], projects: PROJECTS });
    if (url.includes("/api/teacher-achievement-feed")) return res(200, { ok: true, posts: [] });
    if (url.includes("/api/teacher-analytics")) return res(500, { ok: false, error: "x" });
    return res(200, { ok: true });
  });
  globalThis.fetch = fn as unknown as typeof fetch;
  return calls;
}
async function login() {
  fireEvent.change(document.querySelector('input[autocomplete="username"]') as HTMLInputElement, { target: { value: "T" } });
  fireEvent.change(document.querySelector('input[type="password"]') as HTMLInputElement, { target: { value: "pw" } });
  fireEvent.submit(document.querySelector("form.auth-form") as HTMLFormElement);
}
const sidebar = () => screen.getByRole("complementary", { name: "التنقل الرئيسي" });
// exact match, except the projects item whose accessible name also carries the badge text
const nav = (label: string) => within(sidebar()).getByRole("button", { name: label === "المشاريع" ? /^المشاريع/ : label });
const h1 = () => screen.getByRole("heading", { level: 1 }).textContent;
const pathOf = (u: string) => u.replace(/^https?:\/\/[^/]+/, "");

beforeEach(() => { try { sessionStorage.clear(); } catch { /* ignore */ } window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, onchange: null, addListener() {}, removeListener() {}, dispatchEvent: () => true })) as unknown as typeof window.matchMedia; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("UX-2 App + TeacherAppShell integration", () => {
  // «every sidebar destination» opens six lazy pages, and the test runner loads each module graph on first use, inside the test.
  // With a cold transform cache that load (TeacherPlatform alone: 4 s on a loaded 4-core host) pushed the test past its 5 s
  // limit (docs/development/validation-matrix.md §4). They are loaded once here, as in §11 and §12. Every boundary still loads
  // through `React.lazy`; the lazy Dashboard frame itself is pinned by AppShell.lazyDashboard.8e.
  beforeAll(async () => {
    await Promise.all([import("./teacher/TeacherHome"), import("./TeacherPlatform"), import("./TeacherDashboard"), import("./reports/ReportsCenter"), import("./ImportQuestionsPanel"), import("./learning/LearningMaterialsPage")]);
  });
  it("teacher login lands in the shell on the welcome page («الرئيسية», owner request) with the existing login form intact", async () => {
    installFetch("teacher");
    render(<App />);
    expect(document.querySelector("form.auth-form")).toBeTruthy();
    await login();
    await waitFor(() => expect(document.querySelector(".app-sidebar-logout")).toBeTruthy());
    expect(h1()).toBe("الرئيسية");
    expect(await screen.findByRole("heading", { level: 2, name: /مرحبًا بك في/ })).toBeTruthy();
    expect(document.querySelector(".builder-content")).toBeNull();
    expect((document.querySelector(".eb-topbar-pill") as HTMLElement).getAttribute("aria-current")).toBe("page");
    fireEvent.click(nav("باني الامتحان"));
    expect(h1()).toBe("باني الامتحان");
    expect(document.querySelector(".builder-content")).toBeTruthy();
    expect(nav("باني الامتحان").getAttribute("aria-current")).toBe("page");
  });
  it("every sidebar destination renders its surface and updates the title (teacherView / workspaceTab authority unchanged)", async () => {
    installFetch("teacher");
    render(<App />); await login();
    await waitFor(() => expect(document.querySelector(".app-sidebar-logout")).toBeTruthy());
    fireEvent.click(nav("الصفوف والطلاب"));
    expect(h1()).toBe("الصفوف والطلاب"); expect(await screen.findByRole("heading", { level: 2, name: "الصفوف" })).toBeTruthy();
    fireEvent.click(nav("الواجبات"));
    expect(h1()).toBe("الواجبات"); expect(await screen.findByRole("button", { name: "إنشاء واجب" })).toBeTruthy();
    fireEvent.click(nav("سجل النشاط"));
    expect(h1()).toBe("سجل النشاط"); expect(await screen.findByRole("heading", { level: 2, name: "سجل النشاط" })).toBeTruthy();
    fireEvent.click(nav("لوحة المتابعة"));
    // Phase 8E-2: the Dashboard body is a lazy chunk — the shell title is immediate, the surface arrives once it resolves.
    expect(h1()).toBe("لوحة المتابعة"); await waitFor(() => expect(document.querySelector(".analytics-loading, .analytics-dashboard, .platform-error")).toBeTruthy());
    fireEvent.click(nav("التقارير"));
    expect(h1()).toBe("التقارير"); expect(await screen.findByRole("group", { name: "تصنيف التقارير" })).toBeTruthy(); // ReportsCenter hub (no hero)
    fireEvent.click(nav("استيراد من ملف"));
    expect(h1()).toBe("استيراد من ملف"); expect(await screen.findByText("استيراد أسئلة من ملف")).toBeTruthy();
    fireEvent.click(nav("المواد التعليمية"));
    expect(h1()).toBe("المواد التعليمية"); expect(within(await screen.findByRole("article", { name: "شبكات الاتصال" })).getByRole("button", { name: "فتح الكتاب" })).toBeTruthy();
    fireEvent.click(nav("باني الامتحان"));
    expect(h1()).toBe("باني الامتحان"); expect(document.querySelector(".builder-content")).toBeTruthy();
    // no teacher bottom bar and no emoji in the shell navigation
    expect(document.querySelector(".app-sidebar-nav")).toBeNull();
    expect(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(sidebar().textContent || "")).toBe(false);
  });
  it("ProjectHub → open project → title/breadcrumb reflect it → breadcrumb returns to the hub; the ready badge uses the existing request", async () => {
    installFetch("teacher");
    render(<App />); await login();
    await waitFor(() => expect(document.querySelector(".app-sidebar-logout")).toBeTruthy());
    await waitFor(() => expect(nav("المشاريع").textContent).toMatch(/2/));           // projectReady.total from projects-summary
    fireEvent.click(nav("المشاريع"));
    expect(h1()).toBe("المشاريع");
    fireEvent.click(await screen.findByRole("button", { name: "فتح المشروع" }));
    await waitFor(() => expect(h1()).toBe("مشروع 899373"));
    expect(await screen.findByRole("region", { name: "مساحة عمل المشروع" })).toBeTruthy(); // ProjectTracker workspace rendered
    const crumbs = screen.getByRole("navigation", { name: "مسار الصفحة" });
    expect(crumbs.textContent).toContain("المشاريع");
    fireEvent.click(within(crumbs).getByRole("button", { name: "المشاريع" }));
    await waitFor(() => expect(h1()).toBe("المشاريع"));
    expect(await screen.findByRole("button", { name: "فتح المشروع" })).toBeTruthy();  // hub again
  });
  it("UX-6a: the project catalog is read exactly once at teacher boot — opening the hub and the Classes & Students workspace add no catalog request", async () => {
    const calls = installFetch("teacher");
    render(<App />); await login();
    await waitFor(() => expect(document.querySelector(".app-sidebar-logout")).toBeTruthy());
    await waitFor(() => expect(calls.some(u => u.includes("resource=projects-summary"))).toBe(true));
    const catalogReads = () => calls.map(pathOf).filter(u => u === "/api/project-tracker?resource=projects").length;
    expect(catalogReads()).toBe(1);
    fireEvent.click(nav("المشاريع"));
    expect(await screen.findByRole("button", { name: "فتح المشروع" })).toBeTruthy();             // hub renders from App's catalog
    expect(screen.getByText("الرمز 899373")).toBeTruthy();
    expect(catalogReads()).toBe(1);
    fireEvent.click(nav("الصفوف والطلاب"));
    await waitFor(() => expect(calls.some(u => u.includes("/api/classrooms"))).toBe(true));
    expect(catalogReads()).toBe(1);                                                                // TeacherPlatform reuses the boot read
    expect(document.querySelectorAll("h1").length).toBe(1);
  });
  it("logout still works through .app-sidebar-logout and returns to the login form", async () => {
    installFetch("teacher");
    render(<App />); await login();
    const logout = await waitFor(() => { const el = document.querySelector(".app-sidebar-logout") as HTMLElement | null; if (!el) throw new Error("no logout"); return el; });
    fireEvent.click(logout);
    await waitFor(() => expect(document.querySelector("form.auth-form")).toBeTruthy());
    expect(sessionStorage.getItem("examBankBuilderToken")).toBeNull();
  });
  it("the shell adds no API requests: a teacher boot calls exactly platform-login, projects, projects-summary, the ONE teacher self-profile read and (Phase 5D) the App-owned unread-messages summary", async () => {
    const calls = installFetch("teacher");
    render(<App />); await login();
    await waitFor(() => expect(document.querySelector(".app-sidebar-logout")).toBeTruthy());
    await waitFor(() => expect(calls.some(u => u.includes("resource=projects-summary"))).toBe(true));
    await screen.findByRole("heading", { level: 2, name: /مرحبًا بك في/ });
    await act(async () => { await new Promise(r => setTimeout(r, 50)); });
    const set = new Set(calls.map(pathOf));
    // /api/teacher-profile is the teacher identity (name / icon / photo metadata) — read once per session, never per page.
    // /api/messages?kind=unread-summary is App's «الرسائل» badge (Phase 5D), owned by App like projects-summary — not the shell.
    // Teacher home — the landing is now the welcome page, which fetches nothing: /api/saved-exams (the builder's «امتحاناتي» list) is
    // no longer read at sign-in, only when the teacher opens the builder.
    // Phase P6 — the ONE summary read now asks for the students' own marks too (`include=attention`); updated deliberately.
    // BGR5 — /api/bagrut-scope is App's ONE quiet question «has this account anything in بجروتي+?» (the sidebar shows the destination only
    // then). Once per teacher session, never per page; a refusal or a failure only means «not shown». Updated deliberately.
    // TV9 — /api/volunteer-scope is the same ONE quiet question for «تطوعي+» (the «التطوع» destination). Updated deliberately.
    expect(set).toEqual(new Set(["/api/platform-login", "/api/project-tracker?resource=projects", "/api/project-tracker?resource=projects-summary&include=attention", "/api/teacher-profile", "/api/messages?kind=unread-summary", "/api/bagrut-scope", "/api/volunteer-scope"]));
    expect(calls.filter(u => pathOf(u) === "/api/bagrut-scope").length).toBe(1);
    expect(calls.filter(u => pathOf(u) === "/api/volunteer-scope").length).toBe(1);
    expect(calls.filter(u => pathOf(u) === "/api/teacher-profile").length).toBe(1);
    expect(calls.filter(u => pathOf(u) === "/api/saved-exams").length).toBe(0);
  });
  it("student login renders the StudentShell-wrapped portal (welcome text unchanged), never the teacher shell, never teacher requests", async () => {
    const calls = installFetch("student");
    render(<App />); await login();
    expect(await screen.findByText(/مرحبًا أحمد محمد/)).toBeTruthy();
    expect(document.querySelector("main.student-portal header.student-topbar")).toBeTruthy();
    expect(screen.getByLabelText("الطالب الحالي").textContent).toContain("الحادي عشر");
    expect(screen.queryByRole("complementary", { name: "التنقل الرئيسي" })).toBeNull();
    expect(calls.some(u => u.includes("/api/project-tracker"))).toBe(false);
    // content order of the portal is untouched: welcome card precedes the assignments panel
    const html = document.body.innerHTML;
    expect(html.indexOf("student-welcome-card")).toBeLessThan(html.indexOf("student-assignment-list"));
  });
});
