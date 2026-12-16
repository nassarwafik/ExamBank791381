// @vitest-environment happy-dom
/// <reference types="node" />
// PC4 — the teacher's view of one student's project file (owner request 2026-12-16), over the REAL project-tracker handler
// (in-memory container), like the G2 suite:
//   - the file carries the student's state (the student cards' reading) and a decorative initials avatar;
//   - the next step of each track is its own tile, with the same text as before («الكتاب: B02 — …» / «Access: مكتمل»), and
//     «قيّم الآن» opens that track and puts the cursor in the stage's score field — writing nothing;
//   - an archived class offers no «قيّم الآن»; a finished student's file is in the «complete» state.
import { createRequire } from "node:module";
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";
import ProjectStudentDetail from "./ProjectStudentDetail";
import type { TrackMeta } from "./types";

const nodeRequire = createRequire(import.meta.url);
const { handler: tracker } = nodeRequire("../../api/src/functions/project-tracker.js");
const { getProjectDefinition, getStorageNamespace } = nodeRequire("../../api/src/lib/project-tracker/registry.js");
const { createMemoryContainer } = nodeRequire("../../api/tests/fixtures/memory-container.js");

type Body = Record<string, unknown>;
const CODE = "899373";
const NS = getStorageNamespace(CODE);
const NOW = "2026-10-01T00:00:00.000Z";
const DEF = getProjectDefinition(CODE) as { tracks: TrackMeta[]; stages: { stageId: string; track: string; title: string; order: number; active?: boolean }[] };
const active = DEF.stages.filter(s => s.active === true);
const byTrack = (t: string) => active.filter(s => s.track === t).sort((a, b) => a.order - b.order);
const BOOK = byTrack("book"), ACCESS = byTrack("access");
const user = (id: string, cid: string, name: string) => ({ userId: id, role: "student", active: true, archived: false, authVersion: 1, classId: cid, displayName: name, code: "C" + id });
const room = (id: string, over: Body = {}) => ({ classId: id, name: "صف " + id, active: true, status: "active", studentIds: [], programCodes: [CODE], schoolYear: "2026", updatedAt: NOW, createdAt: NOW, ...over });
const doc = (cid: string, sid: string, stages: Record<string, Body>) => ({ schemaVersion: 1, programCode: CODE, classId: cid, studentId: sid, stages: Object.fromEntries(Object.entries(stages).map(([id, e]) => [id, { updatedAt: NOW, ...e }])), history: [], updatedAt: NOW, createdAt: NOW });
const allApproved = Object.fromEntries(active.map(s => [s.stageId, { status: "approved", score: 90, approvedAt: NOW }]));

let posts: Body[] = [];
function server() {
  const ctx = createMemoryContainer({
    "platform/classes/c1.json": room("c1"), "platform/users/s1.json": user("s1", "c1", "حمزة المصري"), "platform/users/s2.json": user("s2", "c1", "بسمة عودة"),
    "platform/classes/c9.json": room("c9", { status: "archived", active: false }), "platform/users/s9.json": user("s9", "c9", "رنا سليمان"),
    [NS.progressName("c1", "s1")]: doc("c1", "s1", { [BOOK[0].stageId]: { status: "approved", score: 40, approvedAt: NOW } }),
    [NS.progressName("c1", "s2")]: doc("c1", "s2", allApproved),
    [NS.progressName("c9", "s9")]: doc("c9", "s9", { [BOOK[0].stageId]: { status: "approved", score: 40, approvedAt: NOW } })
  });
  const deps = { requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-1" } }), container: ctx.container, getContainer: () => ctx.container, recordAuditEvent: async () => {}, recordProjectMilestones: async () => {} };
  posts = [];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input), method = init?.method || "GET";
    const body = init?.body ? JSON.parse(String(init.body)) as Body : undefined;
    if (method === "POST") posts.push(body!);
    const r = await tracker({ method, url: "https://x" + url, json: async () => body ?? {} }, deps);
    return { ok: r.status < 400, status: r.status, json: async () => r.jsonBody } as Response;
  }) as unknown as typeof fetch;
}
async function mount(studentId: string, classId = "c1", name = "") {
  render(<ProjectStudentDetail token="t" projectCode={CODE} classId={classId} studentId={studentId} tracks={DEF.tracks} onBack={() => {}} />);
  const heading = await screen.findByRole("heading", { level: 2, name: "ملف المشروع: " + name });
  await screen.findByRole("table");
  return heading.closest(".eb-student-profile") as HTMLElement;
}
const tracksGroup = () => within(screen.getByRole("group", { name: "مسارات المشروع" }));
const scoreOf = (stageId: string) => within(document.querySelector('[data-stage-id="' + stageId + '"]') as HTMLElement).getByRole("textbox");

beforeEach(() => {
  try { window.localStorage.clear(); } catch { /* no storage */ }
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, onchange: null, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("PC4 — the student's project file", () => {
  it("carries the state and a decorative initials avatar; the next steps are tiles with the same text", async () => {
    server();
    const profile = await mount("s1", "c1", "حمزة المصري");
    expect(profile.getAttribute("data-state")).toBe("stale");                           // started, unfinished, last update long ago
    const avatar = profile.querySelector(".eb-pc-avatar")!;
    expect(avatar.getAttribute("aria-hidden")).toBe("true");
    expect(avatar.textContent).toBe("حم");
    const next = within(screen.getByRole("group", { name: "الخطوة التالية" }));
    expect(next.getByText("الكتاب: " + BOOK[1].stageId + " — " + BOOK[1].title)).toBeTruthy();
    expect(next.getByText("Access: " + ACCESS[0].stageId + " — " + ACCESS[0].title)).toBeTruthy();
    expect(next.getAllByRole("listitem")).toHaveLength(DEF.tracks.length);
  });

  it("«قيّم الآن» opens the stage's track and focuses its score field, writing nothing", async () => {
    server();
    await mount("s1", "c1", "حمزة المصري");
    expect(tracksGroup().getByRole("button", { name: "الكتاب" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "قيّم الآن: " + ACCESS[0].stageId + " — " + ACCESS[0].title }));
    await waitFor(() => expect(document.activeElement).toBe(scoreOf(ACCESS[0].stageId)));
    expect(tracksGroup().getByRole("button", { name: "Access" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "قيّم الآن: " + BOOK[1].stageId + " — " + BOOK[1].title }));
    await waitFor(() => expect(document.activeElement).toBe(scoreOf(BOOK[1].stageId)));
    expect(posts).toEqual([]);
  });

  it("an archived class offers no «قيّم الآن»; a finished student's file is «complete» with every track done", async () => {
    server();
    await mount("s9", "c9", "رنا سليمان");
    expect(screen.queryByRole("button", { name: /^قيّم الآن/ })).toBeNull();
    cleanup();
    const profile = await mount("s2", "c1", "بسمة عودة");
    expect(profile.getAttribute("data-state")).toBe("complete");
    const next = within(screen.getByRole("group", { name: "الخطوة التالية" }));
    for (const t of DEF.tracks) expect(next.getByText(t.title + ": مكتمل").closest("li")!.classList.contains("is-done")).toBe(true);
    expect(screen.queryByRole("button", { name: /^قيّم الآن/ })).toBeNull();
  });
});
