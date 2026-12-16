// @vitest-environment happy-dom
// P4 — the type a library item sets in the create form (owner request 2026-12-16), through the REAL AssignmentsPanel: the item's
// own activityType first, else its exam's cover («امتحان» → «اختبار», «تدريب» → «تدريب», neither → no type); the teacher's own
// choice always wins; moving to the teacher's own content clears it and coming back restores it.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";
import AssignmentsPanel from "../AssignmentsPanel";
import { libraryAssignmentType, libraryTypeNote } from "./libraryAssignmentType";

const CLASSES = [{ classId: "c1", name: "الحادي عشر", grade: "11", active: true, status: "active" }];
const meta = (id: string, title: string) => ({ libraryItemId: id, title, category: "infra", description: "", tags: [], questionCount: 1, totalMarks: 10, conversionStatus: "ready", publishable: true });
const CATALOG = [meta("L1", "بلا غلاف"), meta("L2", "غلاف امتحان"), meta("L3", "تدريب مستورد")];
const exam = (title: string, coverPage?: unknown) => ({ title, totalMarks: 10, questions: [{ examQuestionId: "q1", text: "س", marks: 10 }], ...(coverPage ? { coverPage } : {}) });
const ITEMS: Record<string, unknown> = {
  L1: { examSnapshot: exam("بلا غلاف") },
  L2: { examSnapshot: exam("غلاف امتحان", { enabled: true, activityType: "exam" }) },
  L3: { activityType: "training", examSnapshot: exam("تدريب مستورد", { enabled: true, activityType: "exam" }) }   // the record wins over the cover
};
let calls: { url: string; method: string; body: Record<string, unknown> }[] = [];
const json = (body: unknown, status = 200) => Promise.resolve({ ok: status < 400, status, json: async () => body } as Response);
function routed(input: RequestInfo | URL, init?: RequestInit) {
  const url = String(input), method = (init?.method || "GET").toUpperCase(), body = init?.body ? JSON.parse(String(init.body)) : {};
  calls.push({ url, method, body });
  if (url.startsWith("/api/assignments") && method === "GET") return json({ ok: true, assignments: [] });
  if (url.startsWith("/api/assignments")) return json({ ok: true, assignment: { assignmentId: "a9", classId: "c1", className: "الحادي عشر", title: String(body.title), instructions: "", status: "draft", openAt: "", dueAt: "", maxAttempts: 1, durationMinutes: 0, questionCount: 1, totalMarks: 10 } });
  if (url === "/api/exam-library") return json({ ok: true, catalog: CATALOG });
  if (url.startsWith("/api/exam-library/")) return json({ ok: true, item: ITEMS[decodeURIComponent(url.split("/").pop()!)] });
  if (url.startsWith("/api/saved-exams")) return json({ ok: true, exams: [] });
  return json({ ok: true });
}
beforeEach(() => { calls = []; (window as unknown as { scrollTo: () => void }).scrollTo = () => {}; globalThis.fetch = vi.fn(routed) as unknown as typeof fetch; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

async function openLibrary() {
  render(<AssignmentsPanel token="t" classes={CLASSES as never} currentExam={null} />);
  await waitFor(() => expect(calls.some(c => c.url.startsWith("/api/assignments"))).toBe(true));
  fireEvent.click((await screen.findAllByRole("button", { name: "إنشاء واجب" }))[0]);
  const composer = await screen.findByRole("region", { name: "إنشاء واجب جديد" });
  fireEvent.click(within(composer).getByRole("button", { name: "المكتبة الرسمية" }));
  const list = await within(composer).findByRole("list", { name: "عناصر المكتبة" });
  const type = () => within(composer).getByLabelText("نوع الواجب") as HTMLSelectElement;
  const choose = async (id: string, title: string) => {
    fireEvent.click(within(list).getByRole("button", { name: new RegExp("^" + id + " " + title) }));
    await screen.findByText("✓ تم اختيار «" + title + "» من المكتبة الرسمية.");
  };
  return { composer, type, choose };
}

describe("P4 library items set the type", () => {
  it("the rule: the library record first, else the exam's cover", () => {
    expect(libraryAssignmentType(ITEMS.L1 as never)).toBe("");
    expect(libraryAssignmentType(ITEMS.L2 as never)).toBe("exam");
    expect(libraryAssignmentType(ITEMS.L3 as never)).toBe("practice");
    expect(libraryAssignmentType({ activityType: "exam", examSnapshot: exam("x") })).toBe("exam");
    expect(libraryTypeNote("exam")).toBe("حُدّد النوع «اختبار» تلقائيًا لأن عنصر المكتبة امتحان، ويمكنك تغييره.");
    expect(libraryTypeNote("practice")).toBe("حُدّد النوع «تدريب» تلقائيًا لأن عنصر المكتبة تدريب، ويمكنك تغييره.");
  });

  it("choosing an item sets its type (with the exam suggestions and a note) and the create sends it with the libraryRef", async () => {
    const { composer, type, choose } = await openLibrary();
    expect(type().value).toBe("");
    await choose("L2", "غلاف امتحان");
    expect(type().value).toBe("exam");
    const note = document.getElementById("eb-composer-type-note")!;
    expect(note.textContent).toContain("حُدّد النوع «اختبار» تلقائيًا لأن عنصر المكتبة امتحان");
    expect(note.textContent).toContain("محاولة واحدة");
    await choose("L3", "تدريب مستورد");
    expect(type().value).toBe("practice");
    await choose("L1", "بلا غلاف");                                       // an item without a type leaves the form without one
    expect(type().value).toBe("");
    expect(document.getElementById("eb-composer-type-note")).toBeNull();
    for (let i = 0; i < 4; i++) fireEvent.click(within(composer).getByRole("button", { name: "التالي" }));
    fireEvent.click(within(composer).getByRole("button", { name: "إنشاء الواجب" }));
    await waitFor(() => expect(calls.filter(c => c.method === "POST" && c.body.action === "create")).toHaveLength(1));
    const created = calls.find(c => c.body.action === "create")!.body;
    expect(created).toMatchObject({ libraryRef: { itemId: "L1" } });
    expect("assignmentType" in created).toBe(false);
  });

  it("the teacher's own choice wins — also «بدون نوع» — and is never replaced by an item", async () => {
    const { type, choose } = await openLibrary();
    fireEvent.change(type(), { target: { value: "quiz" } });
    await choose("L2", "غلاف امتحان");
    expect(type().value).toBe("quiz");
    fireEvent.change(type(), { target: { value: "" } });
    await choose("L3", "تدريب مستورد");
    expect(type().value).toBe("");
  });

  it("moving to «امتحاناتي» clears the item's type; coming back to the library restores it", async () => {
    const { composer, type, choose } = await openLibrary();
    await choose("L3", "تدريب مستورد");
    expect(type().value).toBe("practice");
    fireEvent.click(within(composer).getByRole("button", { name: "امتحاناتي" }));
    await waitFor(() => expect(type().value).toBe(""));
    fireEvent.click(within(composer).getByRole("button", { name: "المكتبة الرسمية" }));
    await waitFor(() => expect(type().value).toBe("practice"));
  });
});
