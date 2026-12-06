// @vitest-environment happy-dom
/// <reference types="node" />
// BGR10 — «بجروتي+»: the subjects in the school's own layout and the subjects of a class (design record §24), the REAL page against the
// REAL handlers on the in-memory store (synthetic names and synthetic questionnaire numbers only):
//   • the coordinator edits a draft subject by subject: main and sub questionnaire numbers, the magen and the share of each questionnaire;
//     an EMPTY share keeps the questionnaire listed but never weighed, an EMPTY magen is «no magen»; a new subject is added. The server
//     stores exactly that, and the engine computes the subject from the counted questionnaires alone;
//   • the homeroom teacher chooses her class's subjects ONCE: a subject she ticks is added to every student, one she unticks removed from
//     every student, one she leaves alone keeps each student's own choice; the track is kept; each student is saved with his revision;
//   • a subject's entry lists the students who learn it; «كل طلاب الصف» shows the others; the numbers are shown beside the names.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, waitFor } from "@testing-library/react";
import { compileRuleSet, subjectResult, type RuleSet } from "../bagrut/engine";
import BagrutPage from "./BagrutPage";
import { fx, request, routeFetch, storedRecord, type Call, type Json, type Platform } from "./testing/bagrutServer";

const { ALIA, CARMEL } = fx;
const HOMEROOM = { scope: "homeroom", classId: "cA" };
const S101 = "طالب تجريبي 101", S102 = "طالب تجريبي 102";

let p: Platform, cohortId: string;
let calls: Call[] = [];
const record = (studentId: string) => storedRecord(p, cohortId, studentId) as Json & { rev: number; plan: { trackId: string | null; subjects: string[] } };
const posts = (path: string) => calls.filter(c => c.method === "POST" && c.path === path);
const openTab = async (name: string) => { fireEvent.click(await screen.findByRole("tab", { name })); };
const view = async (value: string) => { fireEvent.change(await screen.findByLabelText("العرض"), { target: { value } }); };
const setPlan = (studentId: string, expectedRev: number, subjects: string[], trackId: string | null = null) =>
  request(p, p.token[ALIA], "/api/bagrut-records/save", { cohortId, ...HOMEROOM, students: [{ studentId, expectedRev, ops: [{ kind: "plan.set", trackId, subjects, schoolItemsDone: [] }] }] });
/** The stored rule set of that label, as the server wrote it. */
const storedRuleSet = (label: string) => p.mem.names("platform/bagrut/data/" + cohortId + "/rulesets/")
  .map((n: string) => p.mem.getJson(n) as { state: string; rules: RuleSet }).find(d => d.rules.label === label);

beforeEach(async () => {
  p = fx.platform();
  ({ cohortId } = await fx.cohortWithCoordinator(p));
  await fx.activateSeedRules(p, cohortId);
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  calls = routeFetch(() => p);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("BGR10 the subjects in the school's layout", () => {
  it("numbers, magen and shares per questionnaire; an empty share is listed and not counted; a new subject; the server keeps it all", async () => {
    render(<BagrutPage token={p.token[CARMEL]} />);
    await openTab("القواعد والمواعيد");
    fireEvent.click(await screen.findByRole("button", { name: /^مسودة جديدة من «/ }));
    const editor = await screen.findByRole("group", { name: "تعديل مسودة القواعد" });
    fireEvent.change(within(editor).getByLabelText("اسم مجموعة القواعد"), { target: { value: "قواعد BGR10" } });

    const history = within(editor).getByRole("region", { name: "توزيع «היסטוריה»" });
    const field = (label: string) => within(history).getByLabelText(label) as HTMLInputElement;
    fireEvent.change(field("النموذج الرئيسي «היסטוריה»"), { target: { value: "100100" } });
    fireEvent.change(field("رقم النموذج الفرعي «היסטוריה (הערכה חיצונית) 1»"), { target: { value: "100101" } });
    fireEvent.change(field("مجين «היסטוריה (הערכה חיצונית) 1»"), { target: { value: "30" } });
    fireEvent.change(field("مجين «היסטוריה (הערכה חיצונית) 2»"), { target: { value: "25" } });     // typed, then emptied: no magen
    expect((field("مجين «היסטוריה (הערכה חיצונית) 2»").closest("tr") as HTMLElement).textContent).toContain("75%");
    fireEvent.change(field("مجين «היסטוריה (הערכה חיצונית) 2»"), { target: { value: "" } });
    expect(field("مجين «היסטוריה (הערכה חיצונית) 2»").placeholder).toBe("لا يوجد");
    // the alternative assessment is emptied: it stays under the subject, and the two exams carry the subject
    fireEvent.change(field("نسبة «היסטוריה (הערכה חלופית)» من «היסטוריה»"), { target: { value: "" } });
    fireEvent.change(field("نسبة «היסטוריה (הערכה חיצונית) 1» من «היסטוריה»"), { target: { value: "50" } });
    fireEvent.change(field("نسبة «היסטוריה (הערכה חיצונית) 2» من «היסטוריה»"), { target: { value: "50" } });
    expect(field("نسبة «היסטוריה (הערכה חלופית)» من «היסטוריה»").placeholder).toBe("لا يُحتسب");
    const ext2Row = field("مجين «היסטוריה (הערכה חיצונית) 2»").closest("tr") as HTMLElement;
    expect(ext2Row.textContent).toContain("100%");                                               // no magen: the exam is the whole grade
    const ext1Row = field("مجين «היסטוריה (הערכה חיצונית) 1»").closest("tr") as HTMLElement;
    expect(ext1Row.textContent).toContain("70%");

    // a new subject in the same layout: its own number, units and first questionnaire
    fireEvent.change(within(editor).getByLabelText("موضوع جديد"), { target: { value: "موضوع تجريبي" } });
    fireEvent.click(within(editor).getByRole("button", { name: "إضافة موضوع" }));
    const added = within(editor).getByRole("region", { name: "توزيع «موضوع تجريبي»" });
    fireEvent.change(within(added).getByLabelText("النموذج الرئيسي «موضوع تجريبي»"), { target: { value: "200200" } });
    fireEvent.change(within(added).getByLabelText("وحدات «موضوع تجريبي»"), { target: { value: "5" } });
    fireEvent.change(within(added).getByLabelText("رقم النموذج الفرعي «موضوع تجريبي»"), { target: { value: "200201" } });
    fireEvent.change(within(added).getByLabelText("مجين «موضوع تجريبي»"), { target: { value: "40" } });

    expect(within(editor).queryByRole("alert")).toBeNull();                                       // nothing the engine refuses
    fireEvent.click(within(editor).getByRole("button", { name: "حفظ المسودة" }));
    expect(await screen.findByText("حُفظت المسودة.")).toBeTruthy();
    expect(posts("/api/bagrut-rules/draft-save").map(c => c.status)).toEqual([200]);

    const stored = storedRuleSet("قواعد BGR10");
    expect(stored?.state).toBe("draft");
    const rules = (stored as { rules: RuleSet }).rules;
    const subject = rules.subjects.find(s => s.subjectId === "history");
    expect(subject).toMatchObject({ mainCode: "100100", listed: ["history.alt"], components: [{ questionnaire: "history.ext1", weightPermille: 500 }, { questionnaire: "history.ext2", weightPermille: 500 }] });
    const q = (key: string) => rules.questionnaires.find(x => x.key === key);
    expect(q("history.ext1")).toMatchObject({ codes: ["100101"], magen: { ratioPermille: 300 } });
    expect(q("history.ext2")?.magen).toBeNull();
    expect(q("history.alt")).toBeTruthy();                                                          // listed: kept, never weighed
    const fresh = rules.subjects.find(s => s.labels.he === "موضوع تجريبي");
    expect(fresh).toMatchObject({ mainCode: "200200", units: 5, components: [{ weightPermille: 1000 }] });
    const freshKey = String(fresh && "questionnaire" in fresh.components[0] ? fresh.components[0].questionnaire : "");
    expect(q(freshKey)).toMatchObject({ codes: ["200201"], magen: { ratioPermille: 400 } });

    // the engine computes history from the two counted exams alone: an alternative grade changes nothing
    const compiled = compileRuleSet({ ...rules, ruleSetId: "rs_0000000000000010" } as RuleSet);
    const grades = { "history.ext1": [{ attemptId: "a1", status: "graded", exam: 80, magen: 90, sessionId: null }], "history.ext2": [{ attemptId: "a2", status: "graded", exam: 70, magen: null, sessionId: null }] };
    const without = subjectResult(compiled, "history", grades as never);
    const withAlt = subjectResult(compiled, "history", { ...grades, "history.alt": [{ attemptId: "a3", status: "graded", exam: 10, magen: null, sessionId: null }] } as never);
    expect(without.final).toBe(withAlt.final);
    expect(without.missing).toEqual([]);
  });

  it("a questionnaire shared by two subjects: its number, magen and name typed under one are shown at once under the other", async () => {
    render(<BagrutPage token={p.token[CARMEL]} />);
    await openTab("القواعد والمواعيد");
    fireEvent.click(await screen.findByRole("button", { name: /^مسودة جديدة من «/ }));
    const editor = await screen.findByRole("group", { name: "تعديل مسودة القواعد" });
    const three = within(editor).getByRole("region", { name: "توزيع «אנגלית 3 יח\"ל»" });
    const four = within(editor).getByRole("region", { name: "توزيع «אנגלית 4 יח\"ל»" });
    const input = (table: HTMLElement, label: string) => within(table).getByLabelText(label) as HTMLInputElement;
    expect(input(four, "رقم النموذج الفرعي «אנגלית C»").value).toBe("16382");
    fireEvent.change(input(three, "رقم النموذج الفرعي «אנגלית C»"), { target: { value: "300301" } });
    fireEvent.change(input(three, "مجين «אנגלית C»"), { target: { value: "30" } });
    expect(input(four, "رقم النموذج الفرعي «אנגלית C»").value).toBe("300301");
    expect(input(four, "مجين «אנגלית C»").value).toBe("30");
    expect((input(four, "مجين «אנגלית C»").closest("tr") as HTMLElement).textContent).toContain("70%");
    // what is being typed is never overwritten while it is typed: an unfinished number stays as typed
    fireEvent.change(input(three, "رقم النموذج الفرعي «אנגלית C»"), { target: { value: "30" } });
    expect(input(three, "رقم النموذج الفرعي «אנגלית C»").value).toBe("30");
    expect(input(four, "رقم النموذج الفرعي «אנגלית C»").value).toBe("300301");                   // not a valid number yet: unchanged
    fireEvent.change(input(three, "مجين «אנגלית C»"), { target: { value: "35.0" } });
    expect(input(three, "مجين «אנגלית C»").value).toBe("35.0");                                  // as typed
    expect(input(four, "مجين «אנגלית C»").value).toBe("35");                                     // the stored value
    // emptied under one: no magen under both
    fireEvent.change(input(four, "مجين «אנגלית C»"), { target: { value: "" } });
    expect(input(three, "مجين «אנגלית C»").value).toBe("");
    // the name, too
    fireEvent.change(within(three).getAllByLabelText("اسم النموذج في «אנגלית 3 יח\"ל»")[3], { target: { value: "אנגלית C חדש" } });
    expect(within(four).getAllByLabelText("اسم النموذج في «אנגלית 4 יח\"ל»").map(x => (x as HTMLInputElement).value)).toContain("אנגלית C חדש");
  });
});

describe("BGR10 a refused publication says what is missing", () => {
  it("the units not stated are named subject by subject, with what to do; nothing is published", async () => {
    render(<BagrutPage token={p.token[CARMEL]} />);
    await openTab("القواعد والمواعيد");
    fireEvent.click(await screen.findByRole("button", { name: "مسودة جديدة من الأوزان الأساسية" }));
    expect(await screen.findByText("أُنشئت مسودة جديدة.")).toBeTruthy();
    const publish = await screen.findByRole("button", { name: /^نشر «بذرة/ });
    fireEvent.click(publish);
    fireEvent.click(within(await screen.findByRole("dialog", { name: "نشر مجموعة القواعد" })).getByRole("button", { name: "نشر" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    const missing = await screen.findByText(/معلومة لم تُحدَّد بعد\. افتح المسودة بـ«تعديل»/);
    const box = missing.closest("div") as HTMLElement;
    const items = within(box).getAllByRole("listitem").map(li => li.textContent);
    // BGR11: the booklet states every subject's units but these three, which carry hours (30 / 90 שע), not units.
    expect(items).toEqual(["«השכלה כללית א'»: عدد الوحدات غير محدَّد", "«השכלה כללית ב'»: عدد الوحدات غير محدَّد", "«מבוא למדעים»: عدد الوحدات غير محدَّد"]);
    expect(missing.textContent).toMatch(/^3 معلومة/);
    expect(posts("/api/bagrut-rules/publish").map(c => [c.status, c.code])).toEqual([[409, "BAGRUT_RULES_UNCONFIRMED"]]);
  });
});

describe("BGR10 the subjects of a class", () => {
  it("ticked → added to every student; unticked → removed from every student; untouched → each student's own; the track is kept", async () => {
    await setPlan("s101", 0, ["history", "civics"], "ict");
    await setPlan("s102", 0, ["history", "heritage"]);
    render(<BagrutPage token={p.token[ALIA]} />);
    await view("_class-subjects");
    const panel = await screen.findByRole("region", { name: /^مواضيع الصف/ });
    const tick = (name: string) => within(panel).getByLabelText("«" + name + "» لكل طلاب الصف") as HTMLInputElement;
    expect(tick("היסטוריה").checked).toBe(true);                                                  // both have it
    expect(tick("אזרחות").indeterminate).toBe(true);                                              // one of two
    expect(tick("אזרחות").getAttribute("aria-checked")).toBe("mixed");
    expect(within(panel).getAllByText("1 من 2").length).toBe(2);                                  // civics and heritage
    expect(tick("עברית").checked).toBe(false);

    fireEvent.click(tick("עברית"));                                                               // add to all
    fireEvent.click(tick("היסטוריה"));                                                            // remove from all
    expect(within(panel).getByText("يُضاف للجميع")).toBeTruthy();
    expect(within(panel).getByText("يُزال من الجميع")).toBeTruthy();
    fireEvent.click(within(panel).getByRole("button", { name: "حفظ مواضيع الصف (2 طلاب)" }));
    expect(await screen.findByText("حُفظت مواضيع 2 طلاب.")).toBeTruthy();

    expect(record("s101").plan).toMatchObject({ trackId: "ict", subjects: ["civics", "hebrew"] });     // civics: his own, kept
    expect(record("s102").plan).toMatchObject({ trackId: null, subjects: ["heritage", "hebrew"] });   // heritage: his own, kept
    expect(record("s201")).toBeFalsy();                                                           // another class: untouched
    // read again: nothing left to save
    await waitFor(() => expect(within(panel).getByRole("button", { name: /^حفظ مواضيع الصف/ }).hasAttribute("disabled")).toBe(true));
  });

  it("a student changed elsewhere is refused alone, named, and saved on the next try", async () => {
    await setPlan("s101", 0, ["history"]);
    render(<BagrutPage token={p.token[ALIA]} />);
    await view("_class-subjects");
    const tickCivics = await screen.findByLabelText("«אזרחות» لكل طلاب الصف");
    await setPlan("s102", 0, ["heritage"]);                                                        // meanwhile, from another screen
    fireEvent.click(tickCivics);
    fireEvent.click(screen.getByRole("button", { name: "حفظ مواضيع الصف (2 طلاب)" }));
    expect(await screen.findByText("حُفظت مواضيع 1 طالب.")).toBeTruthy();
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText(S102)).toBeTruthy();
    expect(alert.textContent).toContain("تغيّر سجله منذ فتح الجدول");
    expect(record("s101").plan.subjects).toEqual(["history", "civics"]);
    expect(record("s102").plan.subjects).toEqual(["heritage"]);                                  // nothing overwritten
    // the class was read again: the choice is still on screen and now goes through
    fireEvent.click(await screen.findByRole("button", { name: "حفظ مواضيع الصف (1 طالب)" }));
    expect(await screen.findByText("حُفظت مواضيع 1 طالب.")).toBeTruthy();
    await waitFor(() => expect(record("s102").plan.subjects).toEqual(["civics", "heritage"]));
  });

  it("a subject's entry lists the students who learn it; «كل طلاب الصف» shows the others; numbers beside the names", async () => {
    await setPlan("s101", 0, ["history"]);
    await setPlan("s102", 0, ["civics"]);
    render(<BagrutPage token={p.token[ALIA]} />);
    const select = await screen.findByLabelText("العرض") as HTMLSelectElement;
    const offered = Array.from(select.options).map(o => o.value);
    expect(offered).toEqual(["overview", "_class-subjects", "history", "civics"]);               // the class's subjects only
    await view("history");
    expect(screen.getByRole("button", { name: S101 })).toBeTruthy();
    expect(screen.queryByRole("button", { name: S102 })).toBeNull();
    const all = screen.getByLabelText(/^كل طلاب الصف/) as HTMLInputElement;
    expect(all.parentElement?.textContent).toContain("1 لا يتعلّمون هذا الموضوع");
    fireEvent.click(all);
    expect(screen.getByRole("button", { name: S102 })).toBeTruthy();
    // a questionnaire's number is shown in its column (the seed's number of the alternative assessment)
    const header = screen.getByRole("columnheader", { name: /היסטוריה \(הערכה חלופית\)/ });
    expect(header.textContent).toContain("23283");
  });
});
