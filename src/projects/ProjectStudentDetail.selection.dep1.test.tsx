// @vitest-environment happy-dom
/// <reference types="node" />
// DEP1 Review Fix 1 — what a selection change of ProjectStudentDetail resets, now that the view's state is reset while
// rendering the new (project, class, student) and the refs follow when it is committed:
//   • a previous selection's profile read, settling between that commit and the new selection's effect, never touches the
//     new selection's loading state or error (the race runs outside act, as a promise continuation or a transition would);
//   • the profile shows its loading state on the first load and on every switch, and a previous student's load error never
//     shows on the next one;
//   • a switch of project with the same student id starts clean, and A → B → A never brings back A's discarded drafts;
//   • a single write still in flight for the previous selection never blocks the same write for the current one.
// The browser talks to the REAL project-tracker handler (in-memory container); a read or a write can be held.
import { createRequire } from "node:module";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import { render, cleanup, screen, fireEvent, waitFor, within, act } from "@testing-library/react";
import ProjectStudentDetail from "./ProjectStudentDetail";
import type { TrackMeta } from "./types";
beforeEach(() => { try { window.localStorage.setItem("eb.projects.approveOnSave", "0"); } catch { /* no storage: tests below fail loudly */ } });

const nodeRequire = createRequire(import.meta.url);
const { handler: tracker } = nodeRequire("../../api/src/functions/project-tracker.js");
const { getProjectDefinition } = nodeRequire("../../api/src/lib/project-tracker/registry.js");
const { createMemoryContainer } = nodeRequire("../../api/tests/fixtures/memory-container.js");

type Body = Record<string, unknown>;
const NOW = "2026-03-01T00:00:00.000Z";
const ALL = ["899373", "883589", "794589"];
const user = (id: string, cid: string) => ({ userId: id, role: "student", active: true, archived: false, authVersion: 1, classId: cid, displayName: "طالب " + id, code: "C" + id });
const room = (id: string, codes: string[]) => ({ classId: id, name: "صف " + id, active: true, status: "active", studentIds: [], programCodes: codes, schoolYear: "2026", updatedAt: NOW, createdAt: NOW });
const LOADING = "جارٍ تحميل ملف الطالب...";
const S1_ERROR = "تعذر قراءة ملف الطالب الأول";

/** The real server behind `fetch`. `holdRead(studentId, outcome)` holds the NEXT profile read of that student until released;
 *  `holdWrite()` holds the NEXT write. */
function server() {
  const ctx = createMemoryContainer({ "platform/classes/c1.json": room("c1", ALL), "platform/users/s1.json": user("s1", "c1"), "platform/users/s2.json": user("s2", "c1") });
  const deps = { requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-1" } }), container: ctx.container, getContainer: () => ctx.container, recordAuditEvent: async () => {}, recordProjectMilestones: async () => {} };
  const posts: Body[] = [];
  const reads: Record<string, { outcome: "ok" | "fail"; release: () => void; held: boolean } | undefined> = {};
  const write = { hold: false, release: () => {} };
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input), method = init?.method || "GET";
    const body = init?.body ? JSON.parse(String(init.body)) as Body : undefined;
    if (method === "GET") {
      const sid = new URL("https://x" + url).searchParams.get("studentId") || "";
      const gate = reads[sid];
      if (gate && !gate.held) {
        gate.held = true;
        await new Promise<void>(r => { gate.release = r; });
        reads[sid] = undefined;
        if (gate.outcome === "fail") return { ok: false, status: 503, json: async () => ({ ok: false, error: S1_ERROR }) } as Response;
      }
    } else {
      posts.push(body!);
      if (write.hold) { write.hold = false; await new Promise<void>(r => { write.release = r; }); }
    }
    const r = await tracker({ method, url: "https://x" + url, json: async () => body ?? {} }, deps);
    return { ok: r.status < 400, status: r.status, json: async () => r.jsonBody } as Response;
  }) as unknown as typeof fetch;
  const holdRead = (sid: string, outcome: "ok" | "fail" = "ok") => {
    const gate = { outcome, held: false, release: () => {} };
    reads[sid] = gate;
    return { release: () => gate.release(), held: () => gate.held };
  };
  const progressOf = async (code: string, sid: string) => {
    const r = await tracker({ method: "GET", url: "https://x/api/project-tracker?projectCode=" + code + "&resource=student&classId=c1&studentId=" + sid, json: async () => ({}) }, deps);
    return r.jsonBody as { progress: Record<string, { status: string; score?: number }> };
  };
  return { posts, write, holdRead, progressOf };
}

const tracksOf = (code: string): TrackMeta[] => getProjectDefinition(code).tracks;
const el = (code: string, sid: string) => <ProjectStudentDetail token="t" projectCode={code} classId="c1" studentId={sid} tracks={tracksOf(code)} onBack={() => {}} />;
const heading = (sid: string) => screen.findByRole("heading", { level: 2, name: "ملف المشروع: طالب " + sid });
const row = (stageId: string) => document.querySelector('[data-stage-id="' + stageId + '"]') as HTMLElement;
const scoreInput = (stageId: string) => within(row(stageId)).getByRole("textbox") as HTMLInputElement;
const type = (stageId: string, v: string) => fireEvent.change(scoreInput(stageId), { target: { value: v } });
const saveBtn = () => within(screen.getByRole("region", { name: "حفظ تغييرات الطالب" })).getByRole("button", { name: /^(حفظ التغييرات|جارٍ الحفظ)/ }) as HTMLButtonElement;
const flush = () => act(async () => { await new Promise(r => setTimeout(r, 0)); });
async function menuItem(stageId: string, label: string) {
  fireEvent.click(within(row(stageId)).getByRole("button", { name: "إجراءات المرحلة " + stageId }));
  const panel = await screen.findByRole("group", { name: "إجراءات المرحلة " + stageId });
  return (within(panel).getAllByRole("button") as HTMLButtonElement[]).find(b => b.textContent === label)!;
}
async function mount(code: string, sid: string) {
  const view = render(el(code, sid));
  await heading(sid); await screen.findByRole("table");
  return { rerender: (c: string, s: string) => view.rerender(el(c, s)) };
}
afterEach(() => { cleanup(); vi.restoreAllMocks(); document.body.innerHTML = ""; });

// ---------------------------------------------------------------------------------------------------------------
describe("DEP1-RF1 a previous selection's read settling in the new selection's commit", () => {
  const tick = (ms = 0) => new Promise(r => setTimeout(r, ms));
  for (const outcome of ["fail", "ok"] as const) {
    it("s1's read " + (outcome === "fail" ? "failing" : "succeeding") + " between s2's commit and s2's effect: s2 stays loading until its own profile, then shows it with no alert", async () => {
      const g = globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean };
      const prev = g.IS_REACT_ACT_ENVIRONMENT; g.IS_REACT_ACT_ENVIRONMENT = false;   // React's own scheduling, as in the browser
      const host = document.createElement("div"); document.body.appendChild(host);
      const root = createRoot(host);
      try {
        const srv = server();
        const s1 = srv.holdRead("s1", outcome);
        function Selection({ sid }: { sid: string }) {
          useLayoutEffect(() => { if (sid === "s2") s1.release(); }, [sid]);       // s1's response arrives right after s2's commit
          return el("899373", sid);
        }
        root.render(<Selection sid="s1" />);
        for (let i = 0; i < 100 && !(s1.held() && host.textContent!.includes(LOADING)); i++) await tick(1);
        expect(s1.held()).toBe(true);
        expect(host.textContent).toContain(LOADING);
        root.render(<Selection sid="s2" />);                                         // a default-lane update: its passive effect runs later
        const seen: string[] = [];
        for (let i = 0; i < 300 && !host.querySelector("table"); i++) {
          seen.push(host.textContent!.includes(LOADING) ? "loading" : "NOT LOADING");
          await tick(1);
        }
        expect(host.querySelector("table")).toBeTruthy();
        expect(host.querySelector("h2")?.textContent).toBe("ملف المشروع: طالب s2");
        const alerts = Array.from(host.querySelectorAll('[role="alert"]')).map(a => a.textContent);
        // the spinner never cleared before s2's profile, and s1's error never shows on s2
        expect({ notLoading: seen.filter(s => s !== "loading"), alerts }).toEqual({ notLoading: [], alerts: [] });
      } finally {
        root.unmount();
        g.IS_REACT_ACT_ENVIRONMENT = prev;
      }
    });
  }
});

// ---------------------------------------------------------------------------------------------------------------
describe("DEP1-RF1 loading state and errors across selections", () => {
  it("the first load shows the loading state until the profile arrives", async () => {
    const srv = server();
    const s1 = srv.holdRead("s1");
    render(el("899373", "s1"));
    await waitFor(() => expect(s1.held()).toBe(true));
    expect(screen.getByRole("status").textContent).toBe(LOADING);
    s1.release();
    await screen.findByRole("table");
    expect(screen.queryByText(LOADING)).toBeNull();
  });
  it("switching away from a loaded student shows the loading state until the next student's profile arrives", async () => {
    const srv = server();
    const m = await mount("899373", "s1");
    const s2 = srv.holdRead("s2");
    m.rerender("899373", "s2");
    await waitFor(() => expect(s2.held()).toBe(true));
    expect(screen.queryByRole("table")).toBeNull();                                // never s1's table under s2's name
    expect(screen.getByText(LOADING)).toBeTruthy();
    s2.release();
    await heading("s2"); await screen.findByRole("table");
    expect(screen.queryByText(LOADING)).toBeNull();
  });
  it("a load error for student A never shows on student B", async () => {
    const srv = server();
    const s1 = srv.holdRead("s1", "fail");
    const view = render(el("899373", "s1"));
    await waitFor(() => expect(s1.held()).toBe(true));
    s1.release();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(S1_ERROR);
    view.rerender(el("899373", "s2"));
    await heading("s2"); await screen.findByRole("table");
    expect(screen.queryByText(S1_ERROR, { exact: false })).toBeNull();
    expect(screen.queryAllByRole("alert")).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------
describe("DEP1-RF1 drafts and in-flight writes across selections", () => {
  it("a switch of project for the same student id starts clean: no score draft, nothing to save", async () => {
    server();
    const m = await mount("899373", "s1");
    type("BK01", "55");
    expect(saveBtn().disabled).toBe(false);
    m.rerender("883589", "s1");                                                     // BK01 exists in both projects
    await waitFor(() => expect(screen.getByRole("group", { name: "مسارات المشروع" }).textContent).toContain("Visual Studio"));
    await screen.findByRole("table");
    expect(scoreInput("BK01").value).toBe("");
    expect(saveBtn().disabled).toBe(true);
  });
  it("A → B → A never brings back A's discarded drafts", async () => {
    server();
    const m = await mount("899373", "s1");
    type("BK01", "55");
    m.rerender("899373", "s2");
    await heading("s2"); await screen.findByRole("table");
    expect(scoreInput("BK01").value).toBe("");
    m.rerender("899373", "s1");
    await heading("s1"); await screen.findByRole("table");
    expect(scoreInput("BK01").value).toBe("");
    expect(saveBtn().disabled).toBe(true);
  });
  it("a status write still in flight for the previous student never blocks the same write for the current one", async () => {
    const srv = server();
    const m = await mount("899373", "s1");
    srv.write.hold = true;
    fireEvent.click(await menuItem("BK03", "جاهز للفحص"));
    await waitFor(() => expect(srv.posts).toHaveLength(1));
    m.rerender("899373", "s2");
    await heading("s2"); await screen.findByRole("table");
    fireEvent.click(await menuItem("BK03", "جاهز للفحص"));                          // queued behind s1's held write, not refused
    srv.write.release();
    await waitFor(() => expect(srv.posts).toHaveLength(2));
    expect(srv.posts[1]).toMatchObject({ studentId: "s2", stageId: "BK03" });
    await screen.findByText("تم تحديث حالة المرحلة.");
    await flush();
    expect((await srv.progressOf("899373", "s2")).progress.BK03.status).toBe((await srv.progressOf("899373", "s1")).progress.BK03.status);
  });
});
