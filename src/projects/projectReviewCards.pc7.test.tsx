// @vitest-environment happy-dom
/// <reference types="node" />
// PC7–PC8 (owner request 2026-12-18) — «التقييم الجماعي» and «إعداد المراحل» in the projects' toned card design, for EVERY
// registered project (networks, web, databases), over the REAL project-tracker handler. Pins: each project's tone reaches both
// views; the view switch keeps its text and accessible name «… (n)» while the count is drawn as a pill; «حسب المرحلة» says
// where the chosen stage stands across the class and follows a bulk approval; every row carries its stage status; the stage
// settings show each group's weight (its ACTIVE stages) and say when changes are unsaved until they are saved. The sheet is
// scoped, token-only, logical-side only, with reduced-motion and forced-colours fallbacks.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";
import ProjectBulkReview from "./ProjectBulkReview";
import ProjectStageSettings from "./ProjectStageSettings";
import { projectLook } from "./projectLook";
import type { TrackMeta } from "./types";

const nodeRequire = createRequire(import.meta.url);
const { handler: tracker } = nodeRequire("../../api/src/functions/project-tracker.js");
const { getProjectDefinition, getStorageNamespace } = nodeRequire("../../api/src/lib/project-tracker/registry.js");
const { createMemoryContainer } = nodeRequire("../../api/tests/fixtures/memory-container.js");

type Body = Record<string, unknown>;
type Stage = { stageId: string; track: string; groupId: string; order: number; active?: boolean; weight?: number };
const PROJECTS = ["794589", "883589", "899373"];
const NOW = "2026-10-01T00:00:00.000Z";
const user = (id: string, name: string) => ({ userId: id, role: "student", active: true, archived: false, authVersion: 1, classId: "c1", displayName: name, code: "C" + id });

function setup(code: string) {
  const ns = getStorageNamespace(code);
  const book = (getProjectDefinition(code).stages as Stage[]).filter(s => s.active === true && s.track === "book").sort((a, b) => a.order - b.order);
  const progress = (sid: string, stages: Record<string, Body>) => ({ schemaVersion: 1, programCode: code, classId: "c1", studentId: sid, startedAt: NOW, updatedAt: NOW, stages, history: [] });
  const ctx = createMemoryContainer({
    "platform/classes/c1.json": { classId: "c1", name: "صف c1", active: true, status: "active", studentIds: [], programCodes: [code], schoolYear: "2026", updatedAt: NOW, createdAt: NOW },
    "platform/users/s1.json": user("s1", "أحمد نصار"), "platform/users/s2.json": user("s2", "بيان"), "platform/users/s3.json": user("s3", "جواد"),
    [ns.progressName("c1", "s1")]: progress("s1", { [book[0].stageId]: { status: "ready_for_review" } }),
    [ns.progressName("c1", "s2")]: progress("s2", { [book[0].stageId]: { status: "in_progress" } })
  });
  const deps = { requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-1" } }), container: ctx.container, getContainer: () => ctx.container, recordAuditEvent: async () => {}, recordProjectMilestones: async () => {} };
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const method = init?.method || "GET";
    const body = init?.body ? JSON.parse(String(init.body)) as Body : {};
    const r = await tracker({ method, url: "https://x" + String(input), json: async () => body }, deps);
    return { ok: r.status < 400, status: r.status, json: async () => r.jsonBody } as Response;
  }) as unknown as typeof fetch;
  return { book, tracks: getProjectDefinition(code).tracks as TrackMeta[] };
}

beforeEach(() => {
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, onchange: null, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe.each(PROJECTS)("PC7 — «التقييم الجماعي» of project %s", code => {
  it("takes the project's tone; the view switch keeps «… (n)» as its name with the count drawn as a pill", async () => {
    const { tracks } = setup(code);
    render(<ProjectBulkReview token="t" projectCode={code} classId="c1" tracks={tracks} readOnly={false} />);
    const modes = await screen.findByRole("group", { name: "طريقة العرض" });
    const section = modes.closest("section") as HTMLElement;
    expect(section.className).toContain("eb-pc-bulk");
    expect(section.getAttribute("data-tone")).toBe(projectLook(code).tone);
    const ready = within(modes).getByRole("button", { name: "بانتظار الاعتماد (1)" });
    expect(ready.textContent).toBe("بانتظار الاعتماد (1)");
    const pill = ready.querySelector(".eb-pc-count") as HTMLElement;
    expect(pill.getAttribute("data-n")).toBe("1");
    expect(pill.hasAttribute("data-zero")).toBe(false);
    const self = within(modes).getByRole("button", { name: "حدّدها الطلاب (0)" });
    expect(self.querySelector(".eb-pc-count")?.hasAttribute("data-zero")).toBe(true);
    // The waiting group shows the student's initials beside the unchanged title.
    const list = screen.getByRole("list", { name: "مراحل بانتظار الاعتماد" });
    expect(list.querySelector(".eb-review-group-title")?.textContent).toBe("أحمد نصار Cs1 (1)");
    expect(list.querySelector(".eb-review-group-head .eb-pc-avatar")?.textContent).toBe("أن");
  });

  it("«حسب المرحلة» says where the chosen stage stands and follows a bulk approval; every row carries its status", async () => {
    const { tracks, book } = setup(code);
    render(<ProjectBulkReview token="t" projectCode={code} classId="c1" tracks={tracks} readOnly={false} />);
    fireEvent.click(await screen.findByRole("button", { name: "حسب المرحلة" }));
    const chips = await screen.findByRole("list", { name: "حالة المرحلة " + book[0].stageId + " في الصف" });
    const counts = () => within(chips).getAllByRole("listitem").map(li => li.getAttribute("data-status") + "=" + li.querySelector("strong")?.textContent);
    expect(counts()).toEqual(["approved=0", "ready_for_review=1", "in_progress=1", "not_started=1"]);
    expect(screen.getByText(/اعتُمدت لـ/).textContent).toBe("اعتُمدت لـ 0 من 3 طالب");
    const rows = screen.getByRole("list", { name: "طلاب المرحلة " + book[0].stageId });
    expect(within(rows).getAllByRole("listitem").map(li => li.getAttribute("data-status"))).toEqual(["ready_for_review", "in_progress", "not_started"]);

    const bar = screen.getByRole("region", { name: "إجراءات التقييم الجماعي" });
    expect(bar.hasAttribute("data-selected")).toBe(false);
    fireEvent.click(within(bar).getByRole("button", { name: "تحديد الجاهزين" }));
    expect(bar.hasAttribute("data-selected")).toBe(true);
    fireEvent.click(within(bar).getByRole("button", { name: /اعتماد المحدد/ }));
    await waitFor(() => expect(counts()).toEqual(["approved=1", "ready_for_review=0", "in_progress=1", "not_started=1"]));
    expect(screen.getByText(/اعتُمدت لـ/).textContent).toBe("اعتُمدت لـ 1 من 3 طالب");
    const meter = document.querySelector(".eb-pc-stage-meter") as HTMLElement;
    expect(meter.getAttribute("aria-hidden")).toBe("true");
    expect((meter.firstElementChild as HTMLElement).style.inlineSize).toBe("33%");
  });
});

describe.each(PROJECTS)("PC8 — «إعداد المراحل» of project %s", code => {
  it("takes the project's tone, shows each group's active weight, and says when changes are unsaved until saved", async () => {
    const { tracks, book } = setup(code);
    render(<ProjectStageSettings token="t" projectCode={code} classId="c1" tracks={tracks} readOnly={false} />);
    const heading = await screen.findByRole("heading", { level: 2, name: "إعداد المراحل" });
    const section = heading.closest("section") as HTMLElement;
    expect(section.className).toContain("eb-pc-settings");
    expect(section.getAttribute("data-tone")).toBe(projectLook(code).tone);

    const groupId = book[1].groupId;
    const inGroup = book.filter(s => s.groupId === groupId);
    const title = (getProjectDefinition(code).groups as { groupId: string; title: string }[]).find(g => g.groupId === groupId)!.title;
    const group = screen.getByRole("region", { name: title });
    const sum = () => within(group).getByText(/وزن المجموعة/).querySelector("strong")?.textContent;
    const weight = (s: Stage) => (Number.isFinite(s.weight) ? s.weight as number : 1);
    expect(sum()).toBe(String(inGroup.reduce((n, s) => n + weight(s), 0)));
    expect(screen.queryByText("تغييرات غير محفوظة")).toBeNull();

    // Raising one weight raises the group's weight; switching a stage off takes it out.
    const row = (stageId: string) => within(group).getByText(stageId).closest("li") as HTMLElement;
    const first = inGroup[0];
    fireEvent.change(within(row(first.stageId)).getByRole("spinbutton", { name: "الوزن" }), { target: { value: String(weight(first) + 5) } });
    expect(sum()).toBe(String(inGroup.reduce((n, s) => n + weight(s), 0) + 5));
    expect(screen.getByText("تغييرات غير محفوظة")).toBeTruthy();
    fireEvent.click(within(row(first.stageId)).getByRole("checkbox", { name: "مفعّلة" }));
    expect(sum()).toBe(String(inGroup.slice(1).reduce((n, s) => n + weight(s), 0)));
    expect(row(first.stageId).className).toContain("is-inactive");

    fireEvent.click(screen.getByRole("button", { name: "حفظ التغييرات" }));
    await screen.findByText("✓ تم حفظ إعداد المراحل.");
    await waitFor(() => expect(screen.queryByText("تغييرات غير محفوظة")).toBeNull());
  });
});

describe("PC7–PC8 — the sheet", () => {
  const read = (...p: string[]) => readFileSync(path.join(process.cwd(), "src", ...p), "utf8");
  const css = read("projects", "project-review-cards.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = Array.from(css.matchAll(/([^{}@]+)\{([^{}]*)\}/g)).map(m => ({ sel: m[1].trim(), body: m[2] }));

  it("is loaded by both views", () => {
    expect(read("projects", "ProjectBulkReview.tsx")).toContain('import "./project-review-cards.css"');
    expect(read("projects", "ProjectStageSettings.tsx")).toContain('import "./project-review-cards.css"');
  });

  it("scopes every rule to the two views", () => {
    expect(rules.length).toBeGreaterThan(40);
    for (const { sel } of rules) for (const part of sel.split(/,(?![^(]*\))/)) {
      expect(part.trim(), sel).toMatch(/^(\.eb-project-workspace )?\.eb-pc-(bulk|settings)\b/);
    }
  });

  it("draws the count with an empty alternative text, so it is never read twice", () => {
    const before = rules.find(r => r.sel === ".eb-pc-bulk .eb-pc-count::before");
    expect(before?.body).toMatch(/content:\s*attr\(data-n\)\s*\/\s*""/);
  });

  it("uses tokens only and logical sides only", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
    expect(css).not.toMatch(/(margin|padding|border)-(left|right)|\b(left|right)\s*:|\b(top|bottom)\s*:/);
  });

  it("falls back under reduced motion and forced colours", () => {
    const rm = css.slice(css.indexOf("prefers-reduced-motion"));
    expect(rm).toMatch(/transition:\s*none/);
    expect(rm).toMatch(/transform:\s*none/);
    expect(css).toMatch(/forced-colors:\s*active[\s\S]*CanvasText/);
  });
});
