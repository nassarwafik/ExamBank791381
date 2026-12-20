// @vitest-environment happy-dom
//
// DC2 / PD1 / PS1 / RV2 (owner request 2026-12-18) — the follow-up dashboard's long lists are cut to their first rows with
// «عرض المزيد» and a quick filter; the recent activity is a short timeline; the project dashboard and statistics carry the
// project's tone; the publish reviews page has a toned head and an empty-state card. Presentation only: every row stays in the
// document (print, CSV and the existing suites see the whole list), texts and targets are unchanged.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";

vi.mock("react-chartjs-2", () => ({ Line: () => <div />, Doughnut: () => <div />, Bar: () => <div /> }));
// The stage charts are not what PS1 dresses; their own suites cover them over the real handler.
vi.mock("./projects/ProjectAnalyticsCharts", () => ({ default: () => <div data-testid="stage-charts" /> }));
import TeacherDashboard from "./TeacherDashboard";
import TeacherTodayHub, { type TeacherToday } from "./teacher/TeacherTodayHub";
import { useShowMore } from "./ui/useShowMore";
import { ShowMoreBar } from "./ui/ShowMoreBar";

const css = (f: string) => readFileSync(path.join(process.cwd(), "src", f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

const student = (n: number, severity: "high" | "medium") => ({
  userId: "u" + n, displayName: "طالب رقم" + n, identityNumber: "1000" + n, classId: "c1", className: "الحادي عشر", average: severity === "high" ? 44 : 58,
  assigned: 5, completed: 3, missing: n % 3, completionRate: 60, trendDelta: 0, trend: "stable", lastLoginAt: "2026-09-01T00:00:00.000Z", severity, reasons: ["سبب"]
});
const assignment = (n: number) => ({
  assignmentId: "a" + n, classId: "c1", className: "الحادي عشر", title: "واجب " + n, dueAt: "", date: "", students: 20, submitted: 20 - (n % 4), missing: n % 4,
  pendingReview: n % 5 === 0 ? 1 : 0, completionRate: 80, average: 40 + n * 4, highest: 90, lowest: 30
});
function payload() {
  return {
    ok: true, generatedAt: "2026-09-10T08:30:00.000Z", scope: { classId: "", className: "كل الصفوف", from: "", to: "" },
    classes: [{ classId: "c1", name: "الحادي عشر", grade: "11", schoolYear: "2026", active: true, studentCount: 20 }],
    kpis: { activeClasses: 1, activeStudents: 20, publishedAssignments: 13, submissions: 50, expectedSubmissions: 60, missingSubmissions: 4, pendingReview: 2, lateSubmissions: 0, completionRate: 83, average: 70, highest: 90, lowest: 50, performanceChange: 2, followUpStudents: 14, neverLogged: 0 },
    submissionStatus: { submitted: 50, missing: 4, pendingReview: 2, late: 0 }, gradeDistribution: [],
    assignmentTrend: Array.from({ length: 13 }, (_, i) => assignment(i + 1)), classComparison: [], topicAnalytics: [],
    followUp: Array.from({ length: 14 }, (_, i) => student(i + 1, i < 9 ? "high" : "medium")),
    topImprovers: [{ userId: "u1", displayName: "طالب رقم1", className: "الحادي عشر", trendDelta: 20 }], insights: [], students: [], studentDetail: null
  };
}
const res = (body: unknown) => Promise.resolve({ status: 200, ok: true, json: async () => body } as Response);
async function mountDashboard() {
  globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
    const url = String(input);
    if (url.startsWith("/api/teacher-analytics")) return res(payload());
    if (url.startsWith("/api/teacher-achievement-feed")) return res({ ok: true, posts: [] });
    return res({ ok: true });
  }) as unknown as typeof fetch;
  render(<TeacherDashboard token="t" />);
  await screen.findByRole("heading", { level: 2, name: /طلاب يحتاجون متابعة/ });
}
const shownRows = (table: HTMLElement) => Array.from(table.querySelectorAll("tbody tr")).filter(r => !r.classList.contains("eb-list-beyond"));

beforeEach(() => {
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, onchange: null, addListener() {}, removeListener() {}, dispatchEvent: () => true })) as unknown as typeof window.matchMedia;
  (Element.prototype as unknown as { scrollIntoView: () => void }).scrollIntoView = () => {};
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("DC2 — «طلاب يحتاجون متابعة» is cut to six rows with «عرض المزيد» and a severity filter", () => {
  it("every row stays in the document; six are shown; the bar reveals six more, then all, then folds back", async () => {
    await mountDashboard();
    const table = document.getElementById("eb-followup-table") as HTMLElement;
    expect(table.querySelectorAll("tbody tr")).toHaveLength(14);
    expect(shownRows(table)).toHaveLength(6);
    const bar = screen.getByRole("group", { name: "طول القائمة: طلاب يحتاجون متابعة" });
    expect(bar.textContent).toContain("يُعرض 6 من 14 طالبًا");
    fireEvent.click(within(bar).getByRole("button", { name: "عرض 6 أخرى" }));
    expect(shownRows(table)).toHaveLength(12);
    const toggle = within(bar).getByRole("button", { name: "عرض الكل (14)" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.getAttribute("aria-controls")).toBe("eb-followup-table");
    fireEvent.click(within(bar).getByRole("button", { name: "عرض 2 أخرى" }));
    expect(shownRows(table)).toHaveLength(14);
    expect(within(bar).queryByRole("button", { name: /أخرى$/ })).toBeNull();
    const less = within(bar).getByRole("button", { name: "عرض أقل" });
    expect(document.activeElement).toBe(less);                                   // focus stays on the bar when «عرض المزيد» goes
    fireEvent.click(less);
    expect(shownRows(table)).toHaveLength(6);
  });
  it("returning from a short filter resets the preview without removing rows or moving focus", async () => {
    await mountDashboard();
    const table = document.getElementById("eb-followup-table") as HTMLElement;
    const filter = within(screen.getByRole("group", { name: "تصفية طلاب المتابعة" }));
    fireEvent.click(screen.getByRole("button", { name: "عرض الكل (14)" }));
    expect(shownRows(table)).toHaveLength(14);
    fireEvent.click(filter.getByRole("button", { name: /^متابعة/ }));
    expect(shownRows(table)).toHaveLength(5);
    const all = filter.getByRole("button", { name: /^الكل/ });
    all.focus();
    fireEvent.click(all);
    expect(document.activeElement).toBe(all);
    expect(table.querySelectorAll("tbody tr")).toHaveLength(14);
    expect(shownRows(table)).toHaveLength(6);
    expect(screen.getByRole("button", { name: "عرض الكل (14)" }).getAttribute("aria-expanded")).toBe("false");
  });
  it("the filter pills count each severity and show only its rows; the list starts again at six", async () => {
    await mountDashboard();
    const filter = screen.getByRole("group", { name: "تصفية طلاب المتابعة" });
    expect(within(filter).getAllByRole("button").map(b => b.textContent)).toEqual(["الكل14", "عاجل9", "متابعة5"]);
    fireEvent.click(within(filter).getByRole("button", { name: /^متابعة/ }));
    const table = document.getElementById("eb-followup-table") as HTMLElement;
    expect(table.querySelectorAll("tbody tr")).toHaveLength(5);
    expect(Array.from(table.querySelectorAll("tbody tr")).every(r => r.getAttribute("data-severity") === "medium")).toBe(true);
    expect(screen.queryByRole("group", { name: "طول القائمة: طلاب يحتاجون متابعة" })).toBeNull();   // five fit in one step
    expect(within(filter).getByRole("button", { name: /^متابعة/ }).getAttribute("aria-pressed")).toBe("true");
  });
  it("the avatar draws the initials from an attribute (no text added to the cell); the name still opens the profile", async () => {
    await mountDashboard();
    const first = (document.getElementById("eb-followup-table") as HTMLElement).querySelector("tbody tr") as HTMLElement;
    const avatar = first.querySelector(".eb-dc-avatar") as HTMLElement;
    expect(avatar.getAttribute("aria-hidden")).toBe("true");
    expect(avatar.textContent).toBe("");
    expect(avatar.getAttribute("data-initials")).toBe("طر");
    expect(within(first).getByRole("button", { name: "طالب رقم1" })).toBeTruthy();
  });
});

describe("DC2 — «متابعة الواجبات» is cut to six rows with a filter", () => {
  it("newest first, six shown, the review / missing filters keep their rows", async () => {
    await mountDashboard();
    const table = document.getElementById("eb-assignments-table") as HTMLElement;
    expect(table.querySelectorAll("tbody tr")).toHaveLength(13);
    expect(shownRows(table).map(r => r.querySelector("button")?.textContent)).toEqual(["واجب 13", "واجب 12", "واجب 11", "واجب 10", "واجب 9", "واجب 8"]);
    const filter = screen.getByRole("group", { name: "تصفية الواجبات" });
    fireEvent.click(within(filter).getByRole("button", { name: /^تنتظر المراجعة/ }));
    expect(Array.from(table.querySelectorAll("tbody tr")).map(r => r.querySelector("button")?.textContent)).toEqual(["واجب 10", "واجب 5"]);
    fireEvent.click(within(filter).getByRole("button", { name: /^لم يكتمل التسليم/ }));
    expect(table.querySelectorAll("tbody tr")).toHaveLength(10);                 // n % 4 !== 0 of 1..13
  });
  it("the score meters are decorative and add no text to their cells", async () => {
    await mountDashboard();
    const row = (document.getElementById("eb-assignments-table") as HTMLElement).querySelector("tbody tr") as HTMLElement;
    const meter = row.querySelector(".eb-dc-meter") as HTMLElement;
    expect(meter.getAttribute("aria-hidden")).toBe("true");
    expect(meter.getAttribute("data-level")).toBe("high");
    expect(row.querySelectorAll("td")[2].textContent).toBe("92%");
  });
});

describe("DC2 — «آخر نشاط في صفوفك» shows five events first", () => {
  const today = (n: number): TeacherToday => ({
    generatedAt: "2026-03-10T10:00:00.000Z", scope: { activeClasses: 1, students: 6, publishedAssignments: 1 },
    attention: { activeAttempts: { count: 0, items: [] }, notStarted: { count: 0, assignments: 0, items: [] }, pendingReview: { count: 0, assignments: 0, items: [] }, unreadMessages: { total: 0, capped: false } },
    recent: Array.from({ length: n }, (_, i) => ({ kind: i % 2 ? "started" : "submitted", at: "2026-03-10T09:0" + i + ":00.000Z", assignmentId: "P" + i, title: "واجب P" + i, className: "صف 1", studentId: "s" + i, studentName: "طالب s" + i, ...(i % 2 ? {} : { percentage: 90 }) })),
    partial: []
  } as unknown as TeacherToday);
  it("seven events: all in the list, five drawn, a toned edge per kind, the bar shows the rest", async () => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => ({ ok: true, status: 200, json: async () => (String(input).includes("/api/teacher-today") ? { ok: true, ...today(7) } : { ok: true }) } as Response)) as unknown as typeof fetch;
    render(<TeacherTodayHub token="tok" onNavigate={() => {}} />);
    const region = await screen.findByRole("region", { name: "آخر نشاط في صفوفك" });
    const items = within(region).getAllByRole("listitem");
    expect(items).toHaveLength(7);
    expect(items.filter(li => !li.classList.contains("eb-list-beyond"))).toHaveLength(5);
    expect(items.map(li => li.getAttribute("data-kind-tone")).slice(0, 2)).toEqual(["success", "info"]);
    expect(items[0].textContent).toContain("طالب s0 سلّم «واجب P0» · 90% · صف 1");
    const bar = within(region).getByRole("group", { name: "طول القائمة: آخر نشاط في صفوفك" });
    fireEvent.click(within(bar).getByRole("button", { name: "عرض الكل (7)" }));
    expect(within(region).getAllByRole("listitem").filter(li => li.classList.contains("eb-list-beyond"))).toHaveLength(0);
  });
});

describe("useShowMore — the hook on its own", () => {
  function Probe({ total, keyName }: { total: number; keyName: string }) {
    const s = useShowMore(total, 3, keyName);
    return <div><ul id="probe">{Array.from({ length: total }, (_, i) => <li key={i} className={"row" + s.beyondClass(i)}>{i}</li>)}</ul><ShowMoreBar state={s} label="probe" controls="probe" /></div>;
  }
  it("a list that fits in one step has no bar; a new key starts again from the first step", () => {
    const { rerender, container } = render(<Probe total={3} keyName="a" />);
    expect(screen.queryByRole("group")).toBeNull();
    rerender(<Probe total={8} keyName="a" />);
    fireEvent.click(screen.getByRole("button", { name: "عرض الكل (8)" }));
    expect(container.querySelectorAll(".eb-list-beyond")).toHaveLength(0);
    rerender(<Probe total={8} keyName="b" />);
    expect(container.querySelectorAll(".eb-list-beyond")).toHaveLength(5);
    rerender(<Probe total={8} keyName="a" />);
    expect(container.querySelectorAll(".eb-list-beyond")).toHaveLength(5);
  });
});

describe("DC2 / PD1 / PS1 / RV2 — the sheets", () => {
  const sheets = ["ui/show-more.css", "dashboard-lists.css", "teacher/today-recent-cards.css", "projects/project-dashboard-cards.css", "governance/review-inbox-cards.css"];
  it("a row past the limit is hidden on screen only (print keeps the whole list) and the bar is not printed", () => {
    const sm = css("ui/show-more.css");
    expect(sm).toMatch(/@media screen\s*\{\s*\.eb-list-beyond\s*\{\s*display:\s*none !important;\s*\}\s*\}/);
    expect(sm).toMatch(/@media print\s*\{\s*\.eb-show-more\s*\{\s*display:\s*none;\s*\}/);
  });
  it("logical sides only, design tokens only (no raw colours), reduced motion and forced colours covered", () => {
    for (const f of sheets) {
      const text = css(f);
      expect(text, f).not.toMatch(/(?:^|[\s;{-])(?:margin|padding|border)-(?:left|right)\s*:|(?:^|[\s;{])(?:left|right)\s*:|text-align:\s*(?:left|right)/);
      expect(text, f).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
      expect(text, f).toMatch(/@media \(forced-colors: active\)/);
    }
    for (const f of sheets.filter(f => !f.startsWith("governance"))) expect(css(f), f).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
  });
  it("the project pages take the tone of each project from projectLook (blue, rose, amber, else the primary colour)", () => {
    const text = css("projects/project-dashboard-cards.css");
    for (const tone of ["blue", "rose", "amber"]) expect(text).toContain('.eb-pc-dash[data-tone="' + tone + '"]');
    expect(text).toMatch(/\.eb-pc-dash \{\s*--pc-tone: var\(--eb-primary\)/);
  });
});

describe("PD1 / PS1 — «لوحة المشروع» and «الإحصائيات» in the project's tone, for every project", () => {
  const SUMMARY = { studentCount: 3, avgOverall: 50, trackAverages: { book: 50 }, completedCount: 1, studentsReadyForReview: 1, totalReadyStages: 2, staleCount: 0, staleDays: 7, notStartedCount: 1, totalSelfReportedStages: 0, studentsSelfReported: 0 };
  const ANALYTICS = { perStudent: [], trackAverages: { book: 50 }, stageCounts: {}, buckets: {}, statusDistribution: {} };
  function routeProject() {
    globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
      const resource = new URL(String(input), "http://x").searchParams.get("resource");
      if (resource === "summary") return res({ ok: true, summary: SUMMARY });
      if (resource === "analytics") return res({ ok: true, analytics: ANALYTICS, groups: [] });
      return res({ ok: true });
    }) as unknown as typeof fetch;
  }
  it.each([["794589", "blue"], ["883589", "rose"], ["899373", "amber"], ["111111", null]])("project %s: the dashboard's head, cover and figure icons (tone %s)", async (code, tone) => {
    routeProject();
    const { default: ProjectDashboard } = await import("./projects/ProjectDashboard");
    render(<ProjectDashboard token="t" projectCode={code} classId="c1" tracks={[{ trackId: "book", title: "الكتاب" }] as never} onOpenStudents={() => {}} />);
    const heading = await screen.findByRole("heading", { level: 2, name: "لوحة المشروع" });
    const section = heading.closest("section") as HTMLElement;
    expect(section.classList.contains("eb-pc-dash")).toBe(true);
    expect(section.getAttribute("data-tone")).toBe(tone);
    expect(section.querySelector(".eb-pc-dash-head .eb-pc-dash-cover")?.getAttribute("aria-hidden")).toBe("true");
    const tiles = Array.from(section.querySelectorAll(".eb-pc-stats .eb-stat-card"));
    expect(tiles.length).toBeGreaterThanOrEqual(4);
    for (const t of tiles) expect(t.querySelector(".eb-stat-icon")?.getAttribute("aria-hidden")).toBe("true");
    expect(within(section).getByRole("button", { name: /^الطلاب: 3 — / })).toBeTruthy();   // PC6's figure buttons are unchanged
  });
  it("the statistics page carries the same tone and a decorative cover beside its heading", async () => {
    routeProject();
    const { default: ProjectAnalytics } = await import("./projects/ProjectAnalytics");
    render(<ProjectAnalytics token="t" projectCode="883589" classId="c1" tracks={[{ trackId: "book", title: "الكتاب" }] as never} />);
    const heading = await screen.findByRole("heading", { level: 2, name: "الإحصائيات" });
    const section = heading.closest("section") as HTMLElement;
    expect(section.getAttribute("data-tone")).toBe("rose");
    expect(section.querySelector(".eb-analytics-head > .eb-pc-dash-cover")?.getAttribute("aria-hidden")).toBe("true");
  });
});
