// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, screen, act } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import ReviewInboxPage from "./ReviewInboxPage";
import type { ReviewInboxClient, InboxTask, InboxPage } from "./reviewInboxClient";
import type { GovernanceService, GovernanceStatus, GovernanceManifestView, RevisionDocument } from "../examGovernance";
import type { StructuredExam } from "../examTypes";

// RV1 (owner request 2026-12-17) — «مراجعات النشر» in the toned card design: every task card carries its stage, a decorative
// round cover (hidden from assistive technology: the stage pill says it in words), and its title opens the task with the same
// handler as «فتح المهمة» (the same immutable revision is loaded; nothing else changes).
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const task = (over: Partial<InboxTask> = {}): InboxTask => ({ examId: "EX-A", cycleId: "cyc-A", revisionId: "rev-A3", revisionNumber: 3, stage: "review", title: "امتحان الشبكات", authorId: "teacher-author", submittedAt: "2026-10-06T08:00:00.000Z", createdAt: "2026-10-06T08:00:00.000Z", lifecycleState: "in-review", stateVersion: 4, reviewStatus: "pending", ...over });
const manifest = (examId: string): GovernanceManifestView => ({ examId, lifecycleState: "in-review", stateVersion: 4, latestRevisionId: "rev-A3", latestRevisionNumber: 3, reviewRevisionId: "rev-A3", reviewRevisionNumber: 3, createdAt: "", updatedAt: "", reviewWorkflow: { cycleId: "cyc-A", revisionId: "rev-A3", revisionNumber: 3, authorId: "teacher-author", reviewerId: "teacher-reviewer", submittedAt: "2026-10-06T08:00:00.000Z", submittedBy: "teacher-author", reviewStatus: "pending" } } as GovernanceManifestView);
const doc = (revisionId: string): RevisionDocument => ({ revisionId, revisionNumber: 3, createdAt: "2026-10-06T07:00:00.000Z", createdBy: "teacher-author", contentHash: "c".repeat(64), exam: { examId: "EX-A", title: "المجمّد", status: "draft", schemaVersion: 2, sections: [] } as unknown as StructuredExam });

function fakeClient(tasks: Partial<Record<string, InboxTask[]>>) {
  const loads: unknown[][] = [];
  const list = vi.fn(async (stage: string): Promise<InboxPage> => ({ items: tasks[stage] ?? [], nextCursor: null, counts: { review: (tasks.review ?? []).length, approve: (tasks.approve ?? []).length, publish: (tasks.publish ?? []).length }, actorId: "teacher-reviewer" }));
  const st = (examId: string): GovernanceStatus => ({ governed: true, manifest: manifest(examId), capabilities: ["review"], capabilitySource: "configured", workflowMode: "assigned", actorId: "teacher-reviewer" });
  const governance = {
    status: vi.fn(async (examId: string) => st(examId)), enable: vi.fn(), createRevision: vi.fn(),
    listRevisions: vi.fn(async () => ({ items: [], nextCursor: null })), listEvents: vi.fn(async () => ({ items: [], nextCursor: null })),
    loadRevision: vi.fn(async (examId: string, revisionId: string) => { loads.push([examId, revisionId]); return doc(revisionId); }),
    transition: vi.fn(), directory: vi.fn(async () => ({ mode: "assigned" as const, actors: [] })), decide: vi.fn(),
    listDecisions: vi.fn(async () => ({ items: [], nextCursor: null })), loadDecision: vi.fn()
  } as unknown as GovernanceService;
  return { client: { list, governance } as ReviewInboxClient, loads };
}
const tick = (ms = 30) => act(async () => { await new Promise(r => setTimeout(r, ms)); });

describe("RV1 — toned task cards", () => {
  it("each card carries its stage and a decorative cover (aria-hidden, outside every button) before its main column", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { client } = fakeClient({ review: [task(), task({ examId: "EX-B", cycleId: "cyc-B", title: "امتحان ب", revisionId: "rev-B1" })] });
    render(<ReviewInboxPage token="t" client={client} />);
    await tick();
    const rows = screen.getAllByTestId("inbox-task");
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row.getAttribute("data-stage")).toBe("review");
      const cover = row.querySelector(".gov-task-cover") as HTMLElement;
      expect(cover.getAttribute("aria-hidden")).toBe("true");
      expect(cover.closest("button")).toBeNull();
      expect(row.firstElementChild).toBe(cover);
      expect(cover.querySelector("svg")).not.toBeNull();
    }
  });

  it("the title is a button that opens the same immutable revision as «فتح المهمة»; the open button keeps its name", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { client, loads } = fakeClient({ review: [task()] });
    render(<ReviewInboxPage token="t" client={client} />);
    await tick();
    expect(screen.getByRole("button", { name: "فتح مهمة امتحان الشبكات" }).textContent).toBe("فتح المهمة");
    const title = screen.getByRole("button", { name: "امتحان الشبكات" });
    expect(title.classList.contains("gov-task-title")).toBe(true);
    expect(title.getAttribute("type")).toBe("button");
    fireEvent.click(title);
    await tick();
    expect(loads).toEqual([["EX-A", "rev-A3"]]);
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("the sheet is imported by the page, scoped to the inbox, token-only and logical-side only", () => {
    const page = readFileSync(path.join(process.cwd(), "src", "governance", "ReviewInboxPage.tsx"), "utf8");
    expect(page).toContain('import "./review-inbox-cards.css"');
    const css = readFileSync(path.join(process.cwd(), "src", "governance", "review-inbox-cards.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
    expect(css).not.toMatch(/(margin|padding|border)-(left|right)|\b(left|right)\s*:/);
    expect(css).toMatch(/prefers-reduced-motion/);
    expect(css).toMatch(/forced-colors/);
  });
});

// RV2 (owner request 2026-12-18) — the page's head is a toned band with a decorative cover around the unchanged heading and hint;
// each stage tab carries its stage; an empty stage is a card with that stage's cover and the same sentence as before.
describe("RV2 — the head, the tabs and the empty state", () => {
  it("the heading and hint sit in the head beside an aria-hidden cover; every tab names its stage", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { client } = fakeClient({});
    render(<ReviewInboxPage token="t" client={client} />);
    await tick();
    const heading = screen.getByRole("heading", { level: 2, name: "مراجعات النشر" });
    const head = heading.closest(".gov-inbox-head") as HTMLElement;
    expect(head.querySelector(".gov-inbox-cover")?.getAttribute("aria-hidden")).toBe("true");
    expect(head.querySelector(".sb-hint")?.textContent).toMatch(/^مهامك في دورات المراجعة المعيَّنة/);
    expect(screen.getAllByRole("tab").map(t => t.getAttribute("data-stage"))).toEqual(["review", "approve", "publish"]);
  });
  it("an empty stage: a card with the stage's cover, the same sentence, and a line on when tasks arrive", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { client } = fakeClient({});
    render(<ReviewInboxPage token="t" client={client} />);
    await tick();
    const card = document.querySelector(".gov-empty-card") as HTMLElement;
    expect(card.getAttribute("data-stage")).toBe("review");
    expect(card.querySelector(".gov-empty-cover")?.getAttribute("aria-hidden")).toBe("true");
    expect(card.querySelector("p")?.textContent).toBe("لا مهام في «بانتظار مراجعتي» حاليًا.");
    fireEvent.click(screen.getByRole("tab", { name: /بانتظار النشر/ }));
    await tick();
    expect((document.querySelector(".gov-empty-card") as HTMLElement).getAttribute("data-stage")).toBe("publish");
  });
});
