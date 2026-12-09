// @vitest-environment happy-dom
/// <reference types="node" />
// «بجروتي+» — the owner's corrections of 2026-12-09 to the homeroom teacher's screens, against the REAL handlers on the in-memory
// platform (testing/bagrutServer.ts; synthetic names only):
//   • «تعديل» / «إضافة محاولة» open the attempt's form IN the questionnaire's own row, its grade field focused — not at the end of
//     every subject, out of sight (the buttons looked dead);
//   • «حالة الشهادة» lists what the student still has to complete, each with a button that takes the teacher to where it is done;
//   • social involvement is set «حصل / لم يحصل» in one click, without saving or losing the plan she is editing;
//   • physical education (041083) is a graded subject of the ready track;
//   • the change history is folded until she opens it;
//   • the class follow-up shows the students as cards, and the search finds a name by the START of its words.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { SEED_RULE_SET } from "../bagrut/seedRuleSet";
import BagrutPage from "./BagrutPage";
import { enterGrade, fx, request, routeFetch, storedRecord, type Json, type Platform } from "./testing/bagrutServer";

const { ALIA } = fx;
const S101 = "طالب تجريبي 101", S102 = "طالب تجريبي 102";
const HISTORY_1 = "היסטוריה (הערכה חיצונית) 1", HISTORY_2 = "היסטוריה (הערכה חיצונית) 2";
const HOMEROOM = { scope: "homeroom", classId: "cA" };

let p: Platform, cohortId: string;
const record = (studentId: string) => storedRecord(p, cohortId, studentId) as Json & { plan: { trackId: string | null; subjects: string[]; schoolItemsDone: string[] }; grades: Record<string, Array<{ exam: number | null; deleted?: boolean }>> };
const plan = (studentId: string, trackId: string | null, subjects: string[], expectedRev: number) =>
  request(p, p.token[ALIA], "/api/bagrut-records/save", { cohortId, ...HOMEROOM, students: [{ studentId, expectedRev, ops: [{ kind: "plan.set", trackId, subjects, schoolItemsDone: [] }] }] });
async function openCard(name = S101) {
  render(<BagrutPage token={p.token[ALIA]} />);
  fireEvent.click(await screen.findByRole("button", { name }));
  return screen.findByRole("article");
}
const statusPanel = () => screen.getByRole("heading", { name: "حالة الشهادة" }).closest("section") as HTMLElement;

beforeEach(async () => {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  p = fx.platform();
  ({ cohortId } = await fx.cohortWithCoordinator(p));
  // the seed as it is, with its ready track (the shared fixture puts a test track in its place)
  await fx.activateSeedRules(p, cohortId, (rules: Json) => ({ ...rules, tracks: SEED_RULE_SET.tracks }));
  routeFetch(() => p);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("the student's card: the attempt form opens where it was asked for", () => {
  it("«تعديل» opens the form in the questionnaire's own row, focused, and saves the grade", async () => {
    await enterGrade(p, ALIA, cohortId, HOMEROOM, "s101", "history.ext1", 64);
    await openCard();
    const row = screen.getByRole("rowheader", { name: HISTORY_1 }).closest("tr") as HTMLTableRowElement;
    fireEvent.click(within(row).getByRole("button", { name: "تعديل 64 في «" + HISTORY_1 + "»" }));
    const form = screen.getByRole("form", { name: "تعديل محاولة في «" + HISTORY_1 + "»" });
    expect(row.nextElementSibling?.contains(form)).toBe(true);                                 // the very next row, not the end of the card
    const exam = within(form).getByLabelText("علامة الامتحان") as HTMLInputElement;
    await waitFor(() => expect(document.activeElement).toBe(exam));
    expect(exam.value).toBe("64");
    fireEvent.change(exam, { target: { value: "71" } });
    fireEvent.click(within(form).getByRole("button", { name: "حفظ المحاولة" }));
    expect(await screen.findByText("حُفظت العلامة.")).toBeTruthy();
    expect(record("s101").grades["history.ext1"].filter(a => !a.deleted).map(a => a.exam)).toEqual([71]);
    expect(screen.queryByRole("form")).toBeNull();
  });

  it("«إدخال علامة» on a questionnaire with no grade opens a new attempt in its row; a second questionnaire moves the form there", async () => {
    await enterGrade(p, ALIA, cohortId, HOMEROOM, "s101", "history.ext1", 64);
    await openCard();
    fireEvent.click(screen.getByRole("button", { name: "إضافة محاولة في «" + HISTORY_1 + "»" }));
    expect(screen.getAllByRole("form").map(f => f.getAttribute("aria-label"))).toEqual(["محاولة جديدة في «" + HISTORY_1 + "»"]);
    const row2 = screen.getByRole("rowheader", { name: HISTORY_2 }).closest("tr") as HTMLTableRowElement;
    fireEvent.click(within(row2).getByRole("button", { name: "إدخال علامة في «" + HISTORY_2 + "»" }));
    const forms = screen.getAllByRole("form");
    expect(forms.map(f => f.getAttribute("aria-label"))).toEqual(["محاولة جديدة في «" + HISTORY_2 + "»"]);   // one form at a time
    expect(row2.nextElementSibling?.contains(forms[0])).toBe(true);
  });
});

describe("the student's card: «حالة الشهادة» leads to what is missing", () => {
  it("no track yet → «اختيار المسار» focuses the track", async () => {
    await enterGrade(p, ALIA, cohortId, HOMEROOM, "s101", "history.ext1", 64);
    await openCard();
    fireEvent.click(within(statusPanel()).getByRole("button", { name: "اختيار المسار: لم يُحدَّد مسار الطالب بعد." }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("المسار")));
  });

  it("a subject of the track not complete → «إدخال العلامة» opens the form of its first questionnaire with no grade", async () => {
    await plan("s101", "main", ["history"], 0);
    await enterGrade(p, ALIA, cohortId, HOMEROOM, "s101", "history.ext1", 64, 1);
    await openCard();
    const reason = within(statusPanel()).getByText(/«التاريخ»: «היסטוריה» لم تكتمل/).closest("li") as HTMLElement;
    fireEvent.click(within(reason).getByRole("button", { name: /^إدخال العلامة/ }));
    const form = await screen.findByRole("form", { name: "محاولة جديدة في «" + HISTORY_2 + "»" });
    await waitFor(() => expect(document.activeElement).toBe(within(form).getByLabelText("علامة الامتحان")));
  });

  it("physical education (041083) is a graded subject the ready track asks for; it adds no units", async () => {
    await plan("s101", "main", ["history"], 0);
    await openCard();
    const planBox = screen.getByRole("heading", { name: "المسار والمواد" }).closest("details") as HTMLDetailsElement;
    expect(planBox.open).toBe(false);                                                          // a track and a subject: folded
    const missing = within(statusPanel()).getByText("«التربية البدنية»: لا مادة في خطة الطالب لهذا المطلب.").closest("li") as HTMLElement;
    fireEvent.click(within(missing).getByRole("button", { name: /^اختيار المادة/ }));
    await waitFor(() => expect(planBox.open).toBe(true));
    const subjects = screen.getByRole("group", { name: "مواد الطالب" });
    await waitFor(() => expect(document.activeElement).toBe(subjects));
    const pe = within(subjects).getByLabelText(/^חינוך גופני/) as HTMLInputElement;
    expect(pe.closest("label")?.textContent).toContain("041083");
    fireEvent.click(pe);
    fireEvent.click(screen.getByRole("button", { name: "حفظ المسار والمواد" }));
    expect(await screen.findByText("حُفظ المسار والمواد.")).toBeTruthy();
    expect(record("s101").plan.subjects).toEqual(["history", "physicalEducation"]);
    const block = await screen.findByRole("heading", { level: 4, name: /^חינוך גופני/ });
    expect(block.textContent).toContain("بلا وحدات");
    fireEvent.click(screen.getByRole("button", { name: "إدخال علامة في «חינוך גופני»" }));
    const form = screen.getByRole("form", { name: "محاولة جديدة في «חינוך גופני»" });
    fireEvent.change(within(form).getByLabelText("علامة الامتحان"), { target: { value: "90" } });
    fireEvent.click(within(form).getByRole("button", { name: "حفظ المحاولة" }));
    expect(await screen.findByText("حُفظت العلامة.")).toBeTruthy();
    await waitFor(() => expect(statusPanel().textContent).not.toContain("التربية البدنية"));
    expect(statusPanel().textContent).toContain("الوحدات: 0 من 21");                            // passed, and still no unit
  });
});

describe("the student's card: social involvement in one click, the history folded", () => {
  it("«حصل» is saved at once and keeps the track she is choosing as her draft", async () => {
    await enterGrade(p, ALIA, cohortId, HOMEROOM, "s101", "history.ext1", 64);
    await openCard();
    const missing = within(statusPanel()).getByText("تقييم مدرسي لم يُنجَز: «التداخل الاجتماعي».").closest("li") as HTMLElement;
    fireEvent.change(screen.getByLabelText("المسار"), { target: { value: "main" } });           // a draft, not saved
    fireEvent.click(within(missing).getByRole("button", { name: /^تسجيل الإنجاز/ }));
    const group = screen.getByRole("radiogroup", { name: "التداخل الاجتماعي" });
    const got = within(group).getByLabelText("حصل") as HTMLInputElement;
    await waitFor(() => expect(document.activeElement).toBe(got));
    fireEvent.click(got);
    expect(await screen.findByText("سُجّل: حصل.")).toBeTruthy();
    expect(record("s101").plan).toEqual({ trackId: null, subjects: [], schoolItemsDone: ["socialInvolvement"] });
    await waitFor(() => expect(statusPanel().textContent).not.toContain("التداخل الاجتماعي"));
    expect((screen.getByLabelText("المسار") as HTMLSelectElement).value).toBe("main");      // her draft is still there
    fireEvent.click(within(group).getByLabelText("لم يحصل"));
    expect(await screen.findByText("سُجّل: لم يحصل.")).toBeTruthy();
    expect(record("s101").plan.schoolItemsDone).toEqual([]);
  });

  it("the change history is folded and says how many changes it holds", async () => {
    await enterGrade(p, ALIA, cohortId, HOMEROOM, "s101", "history.ext1", 64);
    await openCard();
    const log = screen.getByRole("heading", { name: "سجل تغييرات الطالب" }).closest("details") as HTMLDetailsElement;
    expect(log.open).toBe(false);
    await waitFor(() => expect(log.querySelector("summary")?.textContent).toContain("1 تغييرات"));
  });
});

describe("the class follow-up: cards and a search by the start of a name", () => {
  it("each found student is a card with a round student picture; a letter inside a name finds nothing", async () => {
    render(<BagrutPage token={p.token[ALIA]} />);
    fireEvent.click(await screen.findByRole("tab", { name: "متابعة الصف" }));
    const search = screen.getByLabelText("بحث عن طالب بالاسم");
    fireEvent.change(search, { target: { value: "ط" } });
    const found = await screen.findByRole("region", { name: "نتائج البحث" });
    expect(within(found).getAllByRole("button").map(b => b.textContent)).toEqual([S101, S102]);
    const tile = within(found).getByRole("button", { name: S101 }).closest("li") as HTMLElement;
    expect(tile.className).toContain("eb-bg-tile");
    expect(tile.querySelector(".eb-bg-avatar svg")).toBeTruthy();
    fireEvent.change(search, { target: { value: "ج" } });                                    // «تجريبي» holds a «ج» inside it
    expect(await screen.findByText("لا طالب بهذا الاسم.")).toBeTruthy();
    fireEvent.change(search, { target: { value: "تج 102" } });
    await waitFor(() => expect(within(screen.getByRole("region", { name: "نتائج البحث" })).getAllByRole("button").map(b => b.textContent)).toEqual([S102]));
  });
});
