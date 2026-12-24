// @vitest-environment happy-dom
//
// Tadris+ O4 — «وضع مختبر المدرسة» in the teacher's «الطلاب والصفوف» page (docs/enterprise-school-lab-mode-o4.md), through the REAL
// TeacherPlatform and a routed fetch mock: the class menu offers the toggle (to a teacher who may manage classes — presentation only, the
// server decides), a confirmation says what the mode does before anything is sent, the request carries a boolean, the list is reloaded,
// and a class with the mode on carries the «مختبر المدرسة» chip. TEST data only.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import type { ReactNode } from "react";
import { render, cleanup, screen, fireEvent, within, waitFor } from "@testing-library/react";
import TeacherPlatform from "../TeacherPlatform";
import { TeacherAccessContext } from "../shell/teacherAccessContext";
import type { Classroom } from "./types";

const cls = (classId: string, name: string, over: Partial<Classroom> = {}): Classroom => ({ classId, name, grade: "11", schoolYear: "2026", active: true, status: "active", studentCount: 0, createdAt: "2026-01-01", ...over } as Classroom);
let CLASSES: Classroom[] = [];
let calls: { url: string; method: string; body: Record<string, unknown> | null }[] = [];
const json = (data: unknown, status = 200) => ({ ok: status < 400, status, headers: new Headers(), json: async () => data } as unknown as Response);
async function routedFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = String(input), method = (init?.method || "GET").toUpperCase();
  const body = init?.body ? JSON.parse(String(init.body)) : null;
  calls.push({ url, method, body });
  if (url.includes("/api/project-tracker")) return json({ ok: true, projects: [] });
  if (url.includes("/api/classrooms") && method === "GET") return json({ ok: true, classes: CLASSES });
  if (url.includes("/api/classrooms") && body?.action === "setLabMode") {
    CLASSES = CLASSES.map(c => (c.classId === body.classId ? { ...c, ...(body.labMode ? { labMode: true } : {}), ...(body.labMode ? {} : { labMode: undefined }) } : c));
    return json({ ok: true, classId: body.classId, labMode: body.labMode });
  }
  if (url.includes("/api/students") && method === "GET") return json({ ok: true, students: [] });
  return json({ ok: true });
}
beforeEach(() => { calls = []; CLASSES = [cls("r1", "العاشر 1"), cls("l1", "مختبر الحادي عشر", { labMode: true }), cls("old", "صف قديم", { active: false, status: "archived" })]; globalThis.fetch = vi.fn(routedFetch) as unknown as typeof fetch; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const MOUNT = { timeout: 5000 };
const withAccess = (capabilities: string[] | null, ui: ReactNode) => <TeacherAccessContext.Provider value={capabilities ? { status: "ok" as const, enforced: true, capabilities } : null}>{ui}</TeacherAccessContext.Provider>;
const mount = async (capabilities: string[] | null = null) => { render(withAccess(capabilities, <TeacherPlatform token="t" currentExam={null} workspaceTab="students" />)); await screen.findAllByText("العاشر 1", undefined, MOUNT); };
const card = (name: string) => screen.getAllByText(name).map(n => n.closest("li")).find(Boolean) as HTMLElement;
const openMenu = async (name: string) => {
  fireEvent.click(within(card(name)).getByRole("button", { name: "إجراءات الصف " + name }));
  return waitFor(() => { const m = document.querySelector(".eb-menu-panel") as HTMLElement | null; if (!m) throw new Error("no menu"); return m; });
};
const confirmDialog = () => waitFor(() => { const el = document.querySelector('.eb-confirm[role="dialog"]') as HTMLElement | null; if (!el) throw new Error("no confirm"); return el; });
const posts = () => calls.filter(c => c.method === "POST" && c.url.includes("/api/classrooms")).map(c => c.body);
const classGets = () => calls.filter(c => c.method === "GET" && c.url.includes("/api/classrooms")).length;

describe("O4 — the class menu's «وضع مختبر المدرسة»", () => {
  it("off → the teacher ticks it, reads what it does, confirms: setLabMode true is sent and the list is reloaded", async () => {
    await mount();
    const menu = await openMenu("العاشر 1");
    const box = within(menu).getByRole("checkbox", { name: "وضع مختبر المدرسة" }) as HTMLInputElement;
    expect(box.checked).toBe(false);
    expect(within(menu).getByRole("group", { name: "أجهزة مشتركة" })).toBeTruthy();
    const before = classGets();
    fireEvent.click(box);
    const c = await confirmDialog();
    expect(c.textContent).toContain("تفعيل وضع مختبر المدرسة للصف العاشر 1");
    expect(c.textContent).toContain("تُحفظ في تبويب المتصفح فقط");
    expect(c.textContent).toContain("لا يتغيّر شيء في الحفظ على الخادم ولا في التصحيح");
    expect(c.textContent).toContain("ويسري ذلك على كل طالب حين يفتح الواجب في المرة التالية");   // Review Fix 1 (I4)
    fireEvent.click(within(c).getByRole("button", { name: "تفعيل" }));
    await waitFor(() => expect(posts()).toContainEqual({ action: "setLabMode", classId: "r1", labMode: true }));
    await waitFor(() => expect(classGets()).toBeGreaterThan(before));
    expect(await screen.findByText("✓ فُعِّل وضع مختبر المدرسة للصف.")).toBeTruthy();
    await waitFor(() => expect(within(card("العاشر 1")).getByText("مختبر المدرسة")).toBeTruthy());
  });

  it("on → unticking asks and sends setLabMode false; cancelling the question sends nothing", async () => {
    await mount();
    let menu = await openMenu("مختبر الحادي عشر");
    let box = within(menu).getByRole("checkbox", { name: "وضع مختبر المدرسة" }) as HTMLInputElement;
    expect(box.checked).toBe(true);
    fireEvent.click(box);
    let c = await confirmDialog();
    expect(c.textContent).toContain("إيقاف وضع مختبر المدرسة");
    fireEvent.click(within(c).getByRole("button", { name: "إلغاء" }));
    await waitFor(() => expect(document.querySelector('.eb-confirm[role="dialog"]')).toBeNull());
    expect(posts().filter(b => b?.action === "setLabMode")).toEqual([]);
    menu = await openMenu("مختبر الحادي عشر");
    box = within(menu).getByRole("checkbox", { name: "وضع مختبر المدرسة" }) as HTMLInputElement;
    fireEvent.click(box);
    c = await confirmDialog();
    fireEvent.click(within(c).getByRole("button", { name: "إيقاف" }));
    await waitFor(() => expect(posts()).toContainEqual({ action: "setLabMode", classId: "l1", labMode: false }));
  });

  // Review Fix 1 (R29) — an archived class is read-only (the server answers 403): its menu offers no toggle (presentation only)
  it("an archived class's menu offers no toggle; an active class's does", async () => {
    await mount();
    fireEvent.click(screen.getByRole("button", { name: /^الأرشيف/ }));
    await screen.findAllByText("صف قديم", undefined, MOUNT);
    const menu = await openMenu("صف قديم");
    expect(within(menu).queryByRole("checkbox", { name: "وضع مختبر المدرسة" })).toBeNull();
    expect(within(menu).queryByRole("group", { name: "أجهزة مشتركة" })).toBeNull();
  });

  it("the chip shows only on a class with the mode on", async () => {
    await mount();
    expect(within(card("مختبر الحادي عشر")).getByText("مختبر المدرسة")).toBeTruthy();
    expect(within(card("العاشر 1")).queryByText("مختبر المدرسة")).toBeNull();
  });

  it("a teacher who may not manage classes gets no toggle (presentation only — the server refuses anyway); one who may, does", async () => {
    await mount(["classes.class.view", "students.student.view"]);
    const menu = await openMenu("العاشر 1");
    expect(within(menu).queryByRole("checkbox", { name: "وضع مختبر المدرسة" })).toBeNull();
    cleanup();
    await mount(["classes.class.view", "classes.class.manage"]);
    expect(within(await openMenu("العاشر 1")).getByRole("checkbox", { name: "وضع مختبر المدرسة" })).toBeTruthy();
  });
});
