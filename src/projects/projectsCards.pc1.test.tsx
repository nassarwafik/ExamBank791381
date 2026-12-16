// @vitest-environment happy-dom
// PC1–PC3 — the projects pages in the learning library's card design (owner request 2026-12-16). Pins:
//   - the look table (each registered project names a known icon and a book tone; an unknown project falls back) and the
//     decorative initials;
//   - PC1: the hub card carries its tone, a decorative cover with the project's icon, the waiting strip only when something
//     waits; its name, code, tracks, waiting texts and «فتح المشروع» are unchanged;
//   - PC2: each student card carries a state (the same reading as its badge), a decorative initials avatar, and its counts
//     with the exact same texts (a zero count only marked, never hidden);
//   - PC3: the workspace header's decorative cover in the project's tone;
//   - the sheet: tokens only, logical sides only, a tone rule for every tone used, scoped, reduced motion and forced colours.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import ProjectHub from "./ProjectHub";
import ProjectStudentCards from "./ProjectStudentCards";
import { projectLook, nameInitials } from "./projectLook";
import type { ProjectMeta, StudentCard, TrackMeta } from "./types";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const css = readFileSync(path.join(process.cwd(), "src", "projects", "projects-cards.css"), "utf8");
const REGISTERED = ["794589", "883589", "899373"];

describe("PC — the look table", () => {
  it("every registered project has a known icon, a book tone and a topic; an unknown one falls back", () => {
    for (const code of REGISTERED) {
      const look = projectLook(code);
      expect(["network", "web", "database"], code).toContain(look.icon);
      expect(look.tone, code).toBeTruthy();
      expect(look.topic, code).toBeTruthy();
    }
    expect(new Set(REGISTERED.map(c => projectLook(c).tone)).size).toBe(REGISTERED.length);
    expect(projectLook("123456")).toEqual({ icon: "project", topic: "" });
  });
  it("the initials: first letters of the first and last words", () => {
    expect(nameInitials("أحمد نصار")).toBe("أن");
    expect(nameInitials("  منال  عبد  نصار ")).toBe("من");
    expect(nameInitials("بشير")).toBe("ب");
    expect(nameInitials("حمزة المصري")).toBe("حم");                                   // the article «ال» is skipped
    expect(nameInitials("آل")).toBe("آ");
    expect(nameInitials("")).toBe("?");
  });
});

const PROJECTS: ProjectMeta[] = [
  { projectCode: "794589", title: "مشروع 794589", tracks: [{ trackId: "book", title: "الكتاب" }, { trackId: "packetTracer", title: "Packet Tracer" }] },
  { projectCode: "883589", title: "مشروع 883589", tracks: [{ trackId: "book", title: "الكتاب" }, { trackId: "visualStudio", title: "Visual Studio" }] },
  { projectCode: "555555", title: "مشروع 555555", tracks: [{ trackId: "book", title: "الكتاب" }] }
];

describe("PC1 — the hub card", () => {
  it("carries its tone and a decorative cover; name, code, tracks, waiting texts and the button unchanged", () => {
    const onOpen = vi.fn();
    render(<ProjectHub projects={PROJECTS} status="ready" readyByProject={{ "794589": 2 }} selfReportedByProject={{ "883589": 1 }} onOpenProject={onOpen} />);
    const card = (title: string) => screen.getByRole("heading", { level: 2, name: title }).closest(".eb-project-card") as HTMLElement;
    const net = card("مشروع 794589"), web = card("مشروع 883589"), other = card("مشروع 555555");
    expect(net.getAttribute("data-tone")).toBe("blue");
    expect(web.getAttribute("data-tone")).toBe("rose");
    expect(other.hasAttribute("data-tone")).toBe(false);
    const cover = net.querySelector(".eb-pc-cover")!;
    expect(cover.getAttribute("aria-hidden")).toBe("true");
    expect(cover.querySelector("[data-project-icon]")?.getAttribute("data-project-icon")).toBe("network");
    expect(other.querySelector("[data-project-icon]")?.getAttribute("data-project-icon")).toBe("project");
    expect(within(net).getByText("الرمز 794589")).toBeTruthy();
    expect(within(within(net).getByRole("list", { name: "مسارات مشروع 794589" })).getAllByRole("listitem").map(li => li.textContent)).toEqual(["الكتاب", "Packet Tracer"]);
    expect(within(net).getByText("2 مراحل بانتظار الفحص")).toBeTruthy();
    expect(within(web).getByText("1 حدّدها الطلاب بانتظار تأكيدك")).toBeTruthy();
    expect(within(other).getByText("لا مراحل بانتظار الفحص")).toBeTruthy();
    // The warm strip only where something waits.
    expect([net, web, other].map(c => c.classList.contains("is-waiting"))).toEqual([true, true, false]);
    within(web).getByRole("button", { name: "فتح المشروع" }).click();
    expect(onOpen).toHaveBeenCalledWith("883589");
  });
});

const TRACKS: TrackMeta[] = [{ trackId: "book", title: "الكتاب" }, { trackId: "pt", title: "Packet Tracer" }];
const counts = (in_progress: number, ready_for_review: number, approved: number) => ({ not_started: 10 - in_progress - ready_for_review - approved, in_progress, ready_for_review, approved });
const student = (studentId: string, displayName: string, over: Partial<StudentCard>): StudentCard => ({
  studentId, displayName, code: "C" + studentId, overallProgress: 0, trackProgress: { book: 0, pt: 0 }, counts: counts(0, 0, 0),
  readyForReviewCount: 0, complete: false, updatedAt: "", stale: false, ...over
});
const STUDENTS = [
  student("n1", "منال نصار", { stale: true }),
  student("s1", "يوسف نصار", { overallProgress: 30, counts: counts(2, 0, 1), stale: true, updatedAt: "2026-09-01T10:00:00.000Z" }),
  student("r1", "أمل", { overallProgress: 60, counts: counts(1, 3, 4), readyForReviewCount: 3, selfReportedCount: 2, updatedAt: "2026-10-18T10:00:00.000Z" }),
  student("d1", "بشير", { overallProgress: 100, counts: counts(0, 0, 10), complete: true, updatedAt: "2026-10-10T10:00:00.000Z" }),
  student("p1", "جواد", { overallProgress: 20, counts: counts(2, 0, 0), updatedAt: "2026-10-18T10:00:00.000Z" })
];

describe("PC2 — the student card", () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes("resource=students")) return { ok: true, status: 200, json: async () => ({ students: STUDENTS, config: { lateThreshold: 40 } }) } as Response;
      return { ok: true, status: 200, json: async () => ({}) } as Response;
    }) as unknown as typeof fetch;
  });

  it("carries the state its badge reads, a decorative initials avatar, and the same counts (zero marked, never hidden)", async () => {
    render(<ProjectStudentCards token="t" projectCode="794589" classId="c1" tracks={TRACKS} onOpenStudent={vi.fn()} />);
    await screen.findByText("منال نصار");
    const cardOf = (name: string) => screen.getByText(name, { selector: ".eb-student-card-name strong" }).closest(".eb-student-card") as HTMLElement;
    expect(["منال نصار", "يوسف نصار", "أمل", "بشير", "جواد"].map(n => cardOf(n).getAttribute("data-state"))).toEqual(["not-started", "stale", "ready", "complete", "progress"]);
    const avatar = cardOf("منال نصار").querySelector(".eb-pc-avatar")!;
    expect(avatar.getAttribute("aria-hidden")).toBe("true");
    expect(avatar.textContent).toBe("من");
    const amal = cardOf("أمل");
    for (const text of ["تم الاعتماد 4", "جاهز للفحص 3", "حدّدها الطالب 2", "قيد التنفيذ 1", "لم يبدأ 2"]) expect(within(amal).getByText(text)).toBeTruthy();
    const zero = within(cardOf("بشير")).getByText("جاهز للفحص 0");
    expect(zero.hasAttribute("data-zero")).toBe(true);
    expect(within(amal).getByText("تم الاعتماد 4").hasAttribute("data-zero")).toBe(false);
    expect(within(amal).getAllByRole("progressbar").length).toBe(3);
    expect(within(amal).getByRole("button", { name: "فتح ملف الطالب" })).toBeTruthy();
  });
});

describe("PC — the sheet", () => {
  it("uses design tokens only, logical sides only, and handles reduced motion, forced colours and focus", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/);
    expect(css).not.toMatch(/(?:margin|padding|border)-(?:left|right)\s*:|\b(?:left|right)\s*:/);
    expect(css).toContain("prefers-reduced-motion: reduce");
    expect(css).toContain("forced-colors: active");
    expect(css).toContain(":focus-visible");
    expect(css).not.toMatch(/outline\s*:\s*(none|0)/);
  });
  it("a finished student's card stands apart: tinted green as a whole, green bars, a ticked avatar (and a double frame in forced colours)", () => {
    const flat = css.replace(/\/\*[\s\S]*?\*\//g, "");
    const rule = (sel: string) => { const i = flat.indexOf(sel + " {"); expect(i, sel).toBeGreaterThan(-1); return flat.slice(i, flat.indexOf("}", i)); };
    expect(rule('.eb-project-students .eb-student-card.eb-pc-student[data-state="complete"]')).toMatch(/background:[\s\S]*var\(--eb-success-bg\)/);
    expect(rule('.eb-pc-student[data-state="complete"] .eb-progress-fill')).toContain("var(--eb-success)");
    expect(flat).toMatch(/\.eb-pc-student\[data-state="complete"\] \.eb-pc-avatar::after,\s*\.eb-student-profile\.eb-pc-profile\[data-state="complete"\] \.eb-pc-avatar::after \{[^}]*content: "\\2713"/);
    expect(flat).toContain('.eb-project-students .eb-student-card.eb-pc-student[data-state="complete"] { border: 3px double CanvasText; }');
  });
  it("has a tone rule for every tone the look table uses, from the book palette", () => {
    for (const tone of new Set(REGISTERED.map(c => projectLook(c).tone))) {
      expect(css, tone).toContain(`.eb-pc-hub[data-tone="${tone}"]`);
      expect(css, tone).toContain(`var(--eb-book-${tone})`);
    }
  });
  it("is scoped to the PC parts of the projects pages", () => {
    for (const sel of css.replace(/\/\*[\s\S]*?\*\//g, "").match(/^[^{}@\n][^{}\n]*(?=\{)/gm) || []) {
      for (const part of sel.split(",")) expect(part.trim()).toMatch(/^\.eb-(pc-|projects-hub \.eb-(pc-|project-c)|project-students \.eb-(pc-|student-card\.eb-pc)|project-context\.eb-pc|student-profile\.eb-pc-profile)/);
    }
  });
});
