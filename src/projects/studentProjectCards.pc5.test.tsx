// @vitest-environment happy-dom
// PC5 — the student's «مشاريعي» in the projects' card design (owner request 2026-12-16): each project card carries the project's
// tone and topic cover over a dotted band and a slim progress line; a finished project (100%) is marked for its green look; the
// one-project page puts the rank hero on the toned band with the cover as a medallion. Presentation only: the cover, band and line
// are decorative (aria-hidden, no text), the texts, buttons and the single request are unchanged.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, within, fireEvent } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import StudentProjectPanel from "./StudentProjectPanel";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const TRACKS = [{ trackId: "book", title: "الكتاب" }];
const STAGES = [
  { stageId: "BK01", track: "book", groupId: "g1", title: "بداية الكتاب", order: 1, weight: 1, required: true, active: true },
  { stageId: "BK02", track: "book", groupId: "g1", title: "الجداول", order: 2, weight: 1, required: true, active: true }
];
const GROUPS = [{ groupId: "g1", track: "book", title: "الفصل الأول", order: 1 }];
function project(code: string, title: string, progress: number) {
  const complete = progress >= 100;
  return {
    projectCode: code, title, tracks: TRACKS, stages: STAGES, groups: GROUPS,
    summary: { studentId: "s1", displayName: "ليان", code: "P1", overallProgress: progress, trackProgress: { book: progress }, counts: { not_started: complete ? 0 : 1, in_progress: 0, ready_for_review: 0, approved: complete ? 2 : 1 }, readyForReviewCount: 0, complete, updatedAt: "2026-03-01T10:00:00.000Z", stale: false },
    progress: complete ? { BK01: { status: "approved" }, BK02: { status: "approved" } } : { BK01: { status: "approved" } },
    nextStages: { book: complete ? null : STAGES[1] }
  };
}
const NET = project("794589", "مشروع الشبكات", 45);
const DB = project("899373", "مشروع قواعد البيانات", 100);

function mount(projects: unknown[]) {
  const fetchMock = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ ok: true, enrolled: true, className: "الصف", projects }) }));
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  render(<StudentProjectPanel token="t" />);
  return { fetchMock, region: screen.findByRole("region", { name: /مشاريعي/ }) };
}

describe("PC5 — the student's project cards and project page", () => {
  it("each card carries its project's tone and a decorative cover, band and progress line; texts and the button are unchanged", async () => {
    const { region, fetchMock } = mount([NET, DB]);
    const r = await region;
    const cards = [...r.querySelectorAll("article.eb-sp-project-card")] as HTMLElement[];
    expect(cards).toHaveLength(2);
    const [net, db] = cards;
    expect(net.classList.contains("eb-pc-sp-card")).toBe(true);
    expect(net.dataset.tone).toBe("blue");
    expect(db.dataset.tone).toBe("amber");
    expect(net.hasAttribute("data-complete")).toBe(false);
    expect(db.hasAttribute("data-complete")).toBe(true);
    for (const card of cards) {
      for (const sel of [".eb-pc-sp-band", ".eb-pc-sp-cover", ".eb-pc-sp-meter"]) {
        const el = card.querySelector(sel) as HTMLElement;
        expect(el.getAttribute("aria-hidden")).toBe("true");
        expect(el.textContent).toBe("");
      }
    }
    expect((net.querySelector(".eb-pc-sp-meter > span") as HTMLElement).style.inlineSize).toBe("45%");
    expect((db.querySelector(".eb-pc-sp-meter > span") as HTMLElement).style.inlineSize).toBe("100%");
    expect(within(net).getByRole("heading", { name: "مشروع الشبكات" })).toBeTruthy();
    expect(within(net).getByRole("button", { name: "فتح المشروع" })).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("the one-project page: toned root, the hero wrapped with its decorative medallion; a finished project is marked", async () => {
    const { region } = mount([NET, DB]);
    const r = await region;
    fireEvent.click(within(r.querySelectorAll("article.eb-sp-project-card")[1] as HTMLElement).getByRole("button", { name: "فتح المشروع" }));
    const page = r.querySelector(".eb-sp-project") as HTMLElement;
    expect(page.classList.contains("eb-pc-sp")).toBe(true);
    expect(page.dataset.projectCode).toBe("899373");
    expect(page.dataset.tone).toBe("amber");
    expect(page.hasAttribute("data-complete")).toBe(true);
    const hero = page.querySelector(".eb-pc-sp-hero") as HTMLElement;
    const cover = hero.querySelector(":scope > .eb-pc-sp-cover") as HTMLElement;
    expect(cover.getAttribute("aria-hidden")).toBe("true");
    expect(cover.textContent).toBe("");
    expect(hero.querySelector(".eb-progress, .eb-prh")).toBeTruthy();
    expect(within(page).getByRole("button", { name: /العودة إلى المشاريع/ })).toBeTruthy();
  });

  it("a project still in progress is not marked complete", async () => {
    const { region } = mount([NET]);
    const page = (await region).querySelector(".eb-sp-project") as HTMLElement;
    expect(page.dataset.tone).toBe("blue");
    expect(page.hasAttribute("data-complete")).toBe(false);
    expect(page.querySelector(".eb-sp-next-card")).toBeTruthy();
  });

  it("the sheet: scoped, design tokens only, logical sides, the finished project's green, motion and forced colours handled", () => {
    const css = readFileSync(join(__dirname, "student-project-cards.css"), "utf8");
    const rules = css.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(rules).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
    expect(rules).not.toMatch(/(?:margin|padding|border)-(?:left|right)\b|(?:^|[\s;{])(?:left|right)\s*:|text-align:\s*(?:left|right)/m);
    const selectors = rules.replace(/@media[^{]+\{/g, "").split("}").map(b => b.split("{")[0].trim()).filter(Boolean)
      .flatMap(s => s.split(",").map(x => x.trim())).filter(Boolean);
    for (const sel of selectors) expect(sel).toMatch(/^\.eb-(pc-sp|sp-project(-card)?\.eb-pc-sp|sp-project-cards > li:has\(> \.eb-pc-sp-card\))/);
    expect(rules).toMatch(/\.eb-pc-sp-card\[data-complete\], \.eb-pc-sp\[data-complete\] \{\s*--pcs-tone: var\(--eb-success\)/);
    for (const tone of ["blue", "rose", "amber"]) expect(rules).toContain(`.eb-pc-sp-card[data-tone="${tone}"]`);
    expect(rules).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
    expect(rules).toMatch(/@media \(forced-colors: active\)/);
  });
});
