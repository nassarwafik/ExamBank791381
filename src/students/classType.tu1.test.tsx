// @vitest-environment happy-dom
//
// Tadris+ TU1 — the class type in the teacher's «الطلاب والصفوف» page, through the REAL TeacherPlatform and a routed fetch mock:
// «إنشاء صف جديد» offers «صف عادي» (default) and «تعليم فردي» and sends the type only for a tutoring class (a regular class is created
// exactly as before); a tutoring class carries the «تعليم فردي» chip and its lessons panel; the class menu converts in both directions
// after a confirmation. TEST data only.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, waitFor } from "@testing-library/react";
import TeacherPlatform from "../TeacherPlatform";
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
  if (url.includes("/api/classrooms") && body?.action === "create") return json({ ok: true, classroom: cls("new1", String(body.name), { classType: body.classType === "tutoring" ? "tutoring" : "regular" }) });
  if (url.includes("/api/classrooms") && body?.action === "setClassType") return json({ ok: true, classType: body.classType });
  if (url.includes("/api/students") && method === "GET") return json({ ok: true, students: [] });
  if (url.startsWith("/api/tutoring-lessons")) return json({ ok: true, classId: "t1", lessons: [] });
  return json({ ok: true });
}
beforeEach(() => { calls = []; CLASSES = [cls("r1", "العاشر 1"), cls("t1", "حصص ليان", { classType: "tutoring" })]; globalThis.fetch = vi.fn(routedFetch) as unknown as typeof fetch; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const MOUNT = { timeout: 5000 };
const mount = async () => { render(<TeacherPlatform token="t" currentExam={null} workspaceTab="students" />); await screen.findAllByText("العاشر 1", undefined, MOUNT); };
const card = (name: string) => screen.getAllByText(name).map(n => n.closest("li")).find(Boolean) as HTMLElement;
const openMenuItem = async (name: string, item: string) => {
  fireEvent.click(within(card(name)).getByRole("button", { name: "إجراءات الصف " + name }));
  const menu = await waitFor(() => { const m = document.querySelector(".eb-menu-panel") as HTMLElement | null; if (!m) throw new Error("no menu"); return m; });
  fireEvent.click(within(menu).getByRole("button", { name: item }));
};
const confirmYes = async (label: string) => {
  const c = await waitFor(() => { const el = document.querySelector('.eb-confirm[role="dialog"]') as HTMLElement | null; if (!el) throw new Error("no confirm"); return el; });
  fireEvent.click(within(c).getByRole("button", { name: label }));
  return c;
};
const posts = () => calls.filter(c => c.method === "POST" && c.url.includes("/api/classrooms")).map(c => c.body);

async function createWith(name: string, chooseTutoring: boolean) {
  fireEvent.click(screen.getByRole("button", { name: "إنشاء صف" }));
  const dialog = await screen.findByRole("dialog", { name: "إنشاء صف جديد" });
  expect((within(dialog).getByRole("radio", { name: /صف عادي/ }) as HTMLInputElement).checked).toBe(true);
  fireEvent.change(within(dialog).getByLabelText("اسم الصف"), { target: { value: name } });
  if (chooseTutoring) fireEvent.click(within(dialog).getByRole("radio", { name: /تعليم فردي/ }));
  fireEvent.click(within(dialog).getByRole("button", { name: "إنشاء الصف" }));
  await waitFor(() => expect(posts().some(b => b?.action === "create")).toBe(true));
  return posts().find(b => b?.action === "create")!;
}

describe("TU1 — choosing the class type when creating a class", () => {
  it("a regular class (the default) is created exactly as before: no classType in the request", async () => {
    await mount();
    const body = await createWith("الحادي عشر 2", false);
    expect(body).not.toHaveProperty("classType");
    expect(body).toMatchObject({ action: "create", name: "الحادي عشر 2" });
  });

  it("«تعليم فردي» sends classType tutoring", async () => {
    await mount();
    const body = await createWith("حصص آدم", true);
    expect(body.classType).toBe("tutoring");
  });
});

describe("TU1 — a tutoring class in the page", () => {
  it("carries the «تعليم فردي» chip; a regular class does not", async () => {
    await mount();
    expect(within(card("حصص ليان")).getByText("تعليم فردي")).toBeTruthy();
    expect(within(card("العاشر 1")).queryByText("تعليم فردي")).toBeNull();
  });

  it("shows the lessons panel only when the selected class is a tutoring class", async () => {
    await mount();
    expect(calls.some(c => c.url.startsWith("/api/tutoring-lessons"))).toBe(false);
    fireEvent.click(card("حصص ليان").querySelector(".eb-class-select") as HTMLElement);
    expect(await screen.findByRole("heading", { name: "الحصص" }, MOUNT)).toBeTruthy();
    expect(calls.some(c => c.url === "/api/tutoring-lessons?classId=t1")).toBe(true);
  });

  it("the class menu converts after a confirmation, in both directions", async () => {
    await mount();
    await openMenuItem("العاشر 1", "تحويل إلى تعليم فردي");
    expect((await confirmYes("تحويل")).textContent).toContain("يُضاف إليه تبويب «الحصص»");
    await waitFor(() => expect(posts()).toContainEqual({ action: "setClassType", classId: "r1", classType: "tutoring" }));
    await openMenuItem("حصص ليان", "تحويل إلى صف عادي");
    expect((await confirmYes("تحويل")).textContent).toContain("ولا تُحذف");
    await waitFor(() => expect(posts()).toContainEqual({ action: "setClassType", classId: "t1", classType: "regular" }));
  });
});
