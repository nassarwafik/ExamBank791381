// @vitest-environment happy-dom
//
// P4 — the assignment type through the REAL AssignmentsPanel: the label beside the title and in the calendar, the «النوع» filter of
// the toolbar (every type / one type / the untyped ones), and the edit dialog (the type sent only when it changed; "" removes it).
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";
import AssignmentsPanel from "./AssignmentsPanel";

const D = 24 * 3600 * 1000;
const NOW = new Date(2026, 9, 14, 10, 0, 0).getTime();
const at = (offset: number) => new Date(NOW + offset).toISOString();
const CLASSES = [{ classId: "c1", name: "الحادي عشر", grade: "11", active: true, status: "active" }];
const base = { classId: "c1", className: "الحادي عشر", instructions: "", status: "published", questionCount: 5, totalMarks: 10, maxAttempts: 1, durationMinutes: 0, openAt: at(-D) };
let ITEMS: Record<string, unknown>[] = [];
let calls: { url: string; method: string; body: Record<string, unknown> }[] = [];
const json = (body: unknown, status = 200) => Promise.resolve({ ok: status < 400, status, headers: new Headers(), json: async () => body } as unknown as Response);
function routed(input: RequestInfo | URL, init?: RequestInit) {
  const url = String(input), method = (init?.method || "GET").toUpperCase(), body = init?.body ? JSON.parse(String(init.body)) : {};
  calls.push({ url, method, body });
  if (url === "/api/assignment-progress") return json({ ok: true, progress: [] });
  if (url.startsWith("/api/assignments") && method === "GET") return json({ ok: true, assignments: ITEMS });
  if (url === "/api/assignments" && body.action === "updateDetails") {
    const item = ITEMS.find(x => x.assignmentId === body.assignmentId)!;
    const updated = { ...item, title: body.title, instructions: body.instructions, ...("assignmentType" in body ? { assignmentType: body.assignmentType || "" } : {}) };
    ITEMS = ITEMS.map(x => (x.assignmentId === body.assignmentId ? updated : x));
    return json({ ok: true, assignment: updated });
  }
  if (url.startsWith("/api/saved-exams")) return json({ ok: true, exams: [] });
  return json({ ok: true });
}
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(NOW); calls = []; localStorage.clear();
  (window as unknown as { scrollTo: () => void }).scrollTo = () => {};
  ITEMS = [
    { ...base, assignmentId: "h1", title: "واجب الكسور", dueAt: at(2 * D), assignmentType: "homework" },
    { ...base, assignmentId: "e1", title: "اختبار الوحدة", dueAt: at(3 * D), assignmentType: "exam" },
    { ...base, assignmentId: "n1", title: "واجب قديم", dueAt: at(4 * D) }
  ];
  globalThis.fetch = vi.fn(routed) as unknown as typeof fetch;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

async function mount() {
  render(<AssignmentsPanel token="t" classes={CLASSES as never} currentExam={null} />);
  await screen.findByText("واجب الكسور");
}
const list = () => document.querySelector(".eb-assign-rows") as HTMLElement;
const rowTitles = () => [...list().querySelectorAll(".eb-assign-row-title strong")].map(x => x.textContent);
const typeOf = (title: string) => within(list()).getByText(title).closest(".eb-assign-row-title")!.querySelector(".eb-assign-type")?.textContent ?? null;
const filter = () => screen.getByLabelText("النوع") as HTMLSelectElement;
const updates = () => calls.filter(c => c.method === "POST" && c.body.action === "updateDetails").map(c => c.body);

describe("P4 assignment type — the teacher's list", () => {
  it("each typed row shows its type beside the title; an untyped one shows none", async () => {
    await mount();
    expect(typeOf("واجب الكسور")).toBe("واجب بيتي");
    expect(typeOf("اختبار الوحدة")).toBe("اختبار");
    expect(typeOf("واجب قديم")).toBeNull();
  });

  it("the «النوع» filter: one type, the untyped ones, then every type again", async () => {
    await mount();
    expect([...filter().options].map(o => o.textContent)).toEqual(["كل الأنواع", "واجب بيتي", "اختبار قصير", "اختبار", "تدريب", "بلا نوع"]);
    fireEvent.change(filter(), { target: { value: "exam" } });
    await waitFor(() => expect(rowTitles()).toEqual(["اختبار الوحدة"]));
    fireEvent.change(filter(), { target: { value: "none" } });
    await waitFor(() => expect(rowTitles()).toEqual(["واجب قديم"]));
    fireEvent.change(filter(), { target: { value: "quiz" } });
    await waitFor(() => expect(list().querySelectorAll(".assignment-row").length).toBe(0));
    fireEvent.change(filter(), { target: { value: "" } });
    await waitFor(() => expect(rowTitles().sort()).toEqual(["اختبار الوحدة", "واجب الكسور", "واجب قديم"].sort()));
  });

  it("the calendar names the type of each assignment", async () => {
    await mount();
    fireEvent.click(screen.getByRole("button", { name: "التقويم" }));
    const exam = await screen.findByRole("button", { name: /اختبار الوحدة/ });
    expect(exam.querySelector(".eb-cal-item-meta")!.textContent!.startsWith("اختبار · ")).toBe(true);
    const old = screen.getByRole("button", { name: /واجب قديم/ });
    expect(old.querySelector(".eb-cal-item-meta")!.textContent!.startsWith("اختبار")).toBe(false);
  });
});

describe("P4 assignment type — the edit dialog", () => {
  async function openDetails(title: string) {
    const row = within(list()).getByText(title).closest(".assignment-row") as HTMLElement;
    fireEvent.click(within(row).getByRole("button", { name: /المزيد|إجراءات/ }));
    fireEvent.click(await screen.findByRole("button", { name: "تعديل العنوان والتعليمات" }));
    return screen.findByRole("dialog", { name: "تعديل العنوان والتعليمات" });
  }

  it("changing only the type enables «حفظ» and sends it; the row shows the new type", async () => {
    await mount();
    const d = await openDetails("واجب قديم");
    const save = within(d).getByRole("button", { name: "حفظ التغييرات" }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.change(within(d).getByLabelText("نوع الواجب"), { target: { value: "practice" } });
    expect(save.disabled).toBe(false);
    fireEvent.click(save);
    await waitFor(() => expect(updates()).toEqual([{ action: "updateDetails", assignmentId: "n1", title: "واجب قديم", instructions: "", assignmentType: "practice" }]));
    await screen.findByText("✓ تم تحديث بيانات الواجب.");
    expect(typeOf("واجب قديم")).toBe("تدريب");
  });

  it("removing the type sends \"\"; a title-only edit sends no type at all", async () => {
    await mount();
    let d = await openDetails("اختبار الوحدة");
    fireEvent.change(within(d).getByLabelText("نوع الواجب"), { target: { value: "" } });
    fireEvent.click(within(d).getByRole("button", { name: "حفظ التغييرات" }));
    await waitFor(() => expect(updates().at(-1)).toMatchObject({ assignmentId: "e1", assignmentType: "" }));
    await waitFor(() => expect(typeOf("اختبار الوحدة")).toBeNull());
    d = await openDetails("واجب الكسور");
    fireEvent.change(within(d).getByLabelText("عنوان الواجب"), { target: { value: "واجب الكسور ٢" } });
    fireEvent.click(within(d).getByRole("button", { name: "حفظ التغييرات" }));
    await waitFor(() => expect(updates().length).toBe(2));
    expect("assignmentType" in updates()[1]).toBe(false);
  });
});
