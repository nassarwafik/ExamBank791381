// @vitest-environment happy-dom
// The student cards and the exam form (owner request 2026-12-17). Through the REAL ProjectStudentCards over a routed fetch:
//   - each card shows a ring with how much of the form is filled (answered / total) and the form's state;
//   - green («complete») only when every stage is done AND the form is handed in (submitted / approved);
//   - every stage done but the form not handed in → «form-pending», its own colour and badge, never green;
//   - a class whose form was never opened (the list is refused) keeps the stages-only reading: no ring, green as before.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, within, fireEvent } from "@testing-library/react";
import ProjectStudentCards from "./ProjectStudentCards";
import { cardLook, formsByStudent } from "./studentCardsView";
import { filterStudentCards } from "./helpers";
import type { StudentCard, TrackMeta } from "./types";

const TRACKS: TrackMeta[] = [{ trackId: "book", title: "الكتاب" }] as TrackMeta[];
const card = (studentId: string, displayName: string, over: Partial<StudentCard>): StudentCard => ({
  studentId, displayName, code: "C" + studentId, overallProgress: 0, trackProgress: { book: 0 },
  counts: { not_started: 10, in_progress: 0, ready_for_review: 0, approved: 0 }, readyForReviewCount: 0, complete: false, updatedAt: "", stale: false, ...over
});
const DONE = { overallProgress: 100, trackProgress: { book: 100 }, counts: { not_started: 0, in_progress: 0, ready_for_review: 0, approved: 10 }, complete: true, updatedAt: "2026-12-16T10:00:00.000Z" };
const ALL_DONE = card("a", "سيرين", DONE);          // stages done, form submitted
const FORM_LEFT = card("b", "طارق", DONE);          // stages done, form a draft
const WORKING = card("c", "سعيد", { overallProgress: 40, trackProgress: { book: 40 }, counts: { not_started: 5, in_progress: 3, ready_for_review: 0, approved: 2 }, updatedAt: "2026-12-16T10:00:00.000Z" });
const row = (studentId: string, status: string, answered: number, total = 20) => ({ studentId, displayName: studentId, status, answered, total, rated: 0, toRate: 3, mark: null, submittedAt: "", updatedAt: "" });

function route(formResponse: () => Response) {
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("resource=students")) return { ok: true, status: 200, json: async () => ({ ok: true, students: [ALL_DONE, FORM_LEFT, WORKING], config: { lateThreshold: 40 } }) } as Response;
    if (url.includes("resource=exam-form-students")) return formResponse();
    return { ok: true, status: 200, json: async () => ({}) } as Response;
  }) as unknown as typeof fetch;
}
const mount = () => render(<ProjectStudentCards token="t" projectCode="899373" classId="c1" tracks={TRACKS} onOpenStudent={vi.fn()} />);
const cardOf = (name: string) => screen.getByText(name, { selector: ".eb-student-card-name strong" }).closest(".eb-student-card") as HTMLElement;
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("student cards — the exam form ring and the finished colour", () => {
  it("the view model: green needs the form handed in; a class without a form keeps the stages-only reading", () => {
    const forms = formsByStudent({ students: [row("a", "submitted", 18), row("b", "draft", 20), row("c", "approved", 5, 0), { status: "draft" }] });
    expect(forms.get("a")).toEqual({ percent: 90, status: "submitted", done: true });
    expect(forms.get("b")).toEqual({ percent: 100, status: "draft", done: false });   // full but not handed in: not done
    expect(forms.get("c")).toEqual({ percent: 0, status: "approved", done: true });   // no countable question: 0%, never NaN
    expect(forms.size).toBe(3);
    expect(cardLook(ALL_DONE, forms.get("a"))).toBe("complete");
    expect(cardLook(FORM_LEFT, forms.get("b"))).toBe("form-pending");
    expect(cardLook(FORM_LEFT, { percent: 100, status: "returned", done: false })).toBe("form-pending");
    expect(cardLook(FORM_LEFT, undefined)).toBe("complete");
    expect(cardLook(WORKING, forms.get("a"))).toBe("progress");
    // «مكتملون»: every stage done AND the form handed in; without a form entry, the stages alone (as before).
    const ids = (f?: Map<string, never> | ReturnType<typeof formsByStudent>) => filterStudentCards([ALL_DONE, FORM_LEFT, WORKING], "complete", "", 40, f).map(c => c.studentId);
    expect(ids(formsByStudent({ students: [row("a", "submitted", 20), row("b", "draft", 20), row("c", "draft", 3)] }))).toEqual(["a"]);
    expect(ids(formsByStudent({ students: [row("a", "approved", 20), row("b", "returned", 20)] }))).toEqual(["a"]);
    expect(ids(formsByStudent({ students: [row("a", "submitted", 20)] }))).toEqual(["a", "b"]);   // no entry for b: stages only
    expect(ids(undefined)).toEqual(["a", "b"]);
    expect(formsByStudent(null).size).toBe(0);
    expect(formsByStudent({}).size).toBe(0);
  });

  it("each card shows the form's fill as a ring; only the student who finished everything is green", async () => {
    route(() => ({ ok: true, status: 200, json: async () => ({ ok: true, state: "open", students: [row("a", "submitted", 20), row("b", "draft", 7), row("c", "not_started", 0)] }) } as Response));
    mount();
    await screen.findByText("سيرين");
    const ring = (name: string) => within(cardOf(name)).getByRole("progressbar", { name: "تعبئة الاستمارة" });
    expect(await within(cardOf("طارق")).findByRole("progressbar", { name: "تعبئة الاستمارة" })).toBeTruthy();
    expect(ring("سيرين").getAttribute("aria-valuenow")).toBe("100");
    expect(ring("طارق").getAttribute("aria-valuenow")).toBe("35");
    expect(ring("سعيد").getAttribute("aria-valuenow")).toBe("0");
    expect(cardOf("سيرين").dataset.state).toBe("complete");
    expect(cardOf("سيرين").className).toContain("is-complete");
    expect(cardOf("سيرين").textContent).toContain("مكتمل");
    expect(cardOf("طارق").dataset.state).toBe("form-pending");
    expect(cardOf("طارق").className).not.toContain("is-complete");
    expect(cardOf("طارق").textContent).toContain("بانتظار الاستمارة");
    expect(cardOf("طارق").textContent).toContain("قيد التعبئة");
    expect(cardOf("سعيد").dataset.state).toBe("progress");
    // «مكتملون» lists only the student who finished everything, the form included.
    fireEvent.click(within(screen.getByRole("group", { name: "تصفية الطلاب" })).getByRole("button", { name: "مكتملون" }));
    expect(Array.from(document.querySelectorAll(".eb-student-card-name strong")).map(x => x.textContent)).toEqual(["سيرين"]);
  });

  it("a class whose form was never opened: no ring, and a student with every stage done stays green", async () => {
    route(() => ({ ok: false, status: 404, json: async () => ({ ok: false, error: "الاستمارة لم تُفتح لهذا الصف.", code: "FORM_NOT_OPENED" }) } as Response));
    mount();
    await screen.findByText("سيرين");
    expect(document.querySelector(".eb-pc-form")).toBeNull();
    expect(cardOf("سيرين").dataset.state).toBe("complete");
    expect(cardOf("طارق").dataset.state).toBe("complete");
    fireEvent.click(within(screen.getByRole("group", { name: "تصفية الطلاب" })).getByRole("button", { name: "مكتملون" }));
    expect(Array.from(document.querySelectorAll(".eb-student-card-name strong")).map(x => x.textContent).sort()).toEqual(["سيرين", "طارق"].sort());
  });
});
