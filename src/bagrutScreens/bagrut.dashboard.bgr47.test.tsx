// @vitest-environment happy-dom
/// <reference types="node" />
// BGR47 — «بجروتي+»: the dashboard (design record §61): shares beside the counts, what holds the certificate back, a pressed number
// shows its students, and the follow-ups that are due while searching and after midnight. Synthetic students only.
import { describe, it, expect, afterEach, vi } from "vitest";
import { act, render, cleanup, screen, waitFor, within, fireEvent } from "@testing-library/react";
import { certificateStatus, compileRuleSet, type CertificateReason, type CertificateStatus, type StudentGrades } from "../bagrut/engine";
import { SEED_RULE_SET } from "../bagrut/seedRuleSet";
import type { BagrutHomeroom, BagrutIntervention, BagrutStudent } from "./bagrutApi";
import BagrutDashboard from "./BagrutDashboard";
import BagrutPage from "./BagrutPage";
import { fx, routeFetch } from "./testing/bagrutServer";
import { holdsOf, pickedRows, shareText, studentHolds } from "./bagrutDashboardView";
import { reasonText } from "./bagrutText";
import { dashboardRows, questionnairesOf } from "./bagrutView";

const C = compileRuleSet(SEED_RULE_SET);
const track = C.rules.tracks[0], [slotA, slotB] = track.slots, item = C.rules.eligibility.schoolItems[0];
const open = (slot: typeof slotA): CertificateReason => ({ kind: "slotOpen", slotId: slot.slotId, subjectId: slot.anyOf[0] });
const track0: CertificateReason = { kind: "schoolItemMissing", itemId: item.itemId };        // one reason with no units behind it
const student = (id: string, name: string, status: CertificateStatus | null, reasons: CertificateReason[] = [], interventions: BagrutIntervention[] = []): BagrutStudent => ({
  userId: id, displayName: name, classId: "cA", record: { rev: 1, plan: { trackId: track.trackId, subjects: [], schoolItemsDone: [] }, grades: {}, estimate: null, staffNote: "", interventions },
  results: status && { subjects: {}, certificate: { status, reasons, risks: [], units: { earned: 0, reachable: 0, min: 21 }, fiveUnitSubjects: { earned: 0, reachable: 0, min: 1 } }, estimateDisagrees: false }
} as unknown as BagrutStudent);
const followUp = (day: string) => [{ interventionId: "i1", type: "meeting", date: "2026-01-01", followUp: day, status: "open" } as unknown as BagrutIntervention];
const A: BagrutHomeroom = { classId: "cA", name: "يب 01", students: [
  student("a1", "سامي تجريبي", "eligible"), student("a2", "جنى تجريبي", "missing", [track0, open(slotA)]), student("a3", "آدم تجريبي", "missing", [track0]), student("a4", "رامي تجريبي", null)
] } as BagrutHomeroom;
const B: BagrutHomeroom = { classId: "cB", name: "يب 02", students: [student("b1", "ليلى تجريبي", "missing", [open(slotA), open(slotB)])] } as BagrutHomeroom;
const HOLD = holdsOf(C, dashboardRows([A]))[0];
const names = () => [...document.querySelectorAll(".eb-bg-status-section .eb-bg-tile-open")].map(b => b.textContent);
const counts = () => within(screen.getByRole("list", { name: "الطلاب بحسب حالة الشهادة" })).getAllByRole("button").map(b => b.textContent);
const show = (rooms = [A, B], compiled: typeof C | null = C) => render(<BagrutDashboard compiled={compiled} homerooms={rooms} onOpenStudent={() => {}} />);

afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe("BGR47 the numbers", () => {
  it("a share is a whole number, never «0%» for somebody nor «100%» while one is left out", () => {
    expect([shareText(1, 4), shareText(1, 3), shareText(0, 4), shareText(4, 4), shareText(1, 300), shareText(299, 300), shareText(0, 0)]).toEqual(["25%", "33%", "0%", "100%", "أقل من 1%", "99%", ""]);
  });

  it("each student counts once under a reason, and «only» when nothing else holds him", () => {
    const holds = holdsOf(C, dashboardRows([A, B]));
    const [open1, open2] = studentHolds(C, B.students[0]);
    expect(Object.fromEntries(holds.map(h => [h.key, [h.waiting, h.students, h.only]]))).toEqual({
      [open1.key]: [true, ["a2", "b1"], []], [open2.key]: [true, ["b1"], []], [HOLD.key]: [false, ["a2", "a3"], ["a3"]]
    });
    expect(holds.map(h => h.key)).toEqual([HOLD.key, open1.key, open2.key]);   // the most students first; as many: the engine's order
    expect(holdsOf(C, dashboardRows([{ ...B, students: [student("q", "طالب", "missing", [open(slotB), open(slotA)])] }])).map(h => h.key)).toEqual([open2.key, open1.key]);
    expect(pickedRows(dashboardRows([A, B]), holds, { hold: HOLD.key, only: true }).map(r => r.student.userId)).toEqual(["a3"]);
  });

  // The real engine, a full plan of the seed's track: every requirement passed, then ONE thing wrong.
  const PLAN = ["history", "civics", "heritage", "hebrew", "english3", "math3", "arabic3", "cs5", "physicalEducation"];
  const items = C.rules.eligibility.schoolItems.map(i => i.itemId);
  const real = (subjects: string[], change: (grades: StudentGrades & Record<string, unknown>) => void = () => {}, trackId: string | null = track.trackId, c = C): BagrutStudent => {
    const grades = Object.fromEntries(PLAN.concat(subjects).flatMap(id => questionnairesOf(c, id)).map(key => [key, [{ attemptId: "x", status: "graded", exam: 90, magen: null }]])) as StudentGrades & Record<string, unknown>;
    change(grades);
    const plan = { trackId, subjects, schoolItemsDone: items }, result = certificateStatus(c, plan, grades);
    return { ...student("r", "طالب تجريبي", "missing"), record: { ...student("r", "x", null).record, plan, grades }, results: { subjects: Object.fromEntries(result.subjects.map(x => [x.subjectId, x])), certificate: result, estimateDisagrees: false } } as unknown as BagrutStudent;
  };
  const without = (id: string) => PLAN.filter(x => x !== id);
  const set = (id: string, status: string, exam: number | null) => (g: Record<string, unknown>) => { for (const key of questionnairesOf(C, id)) g[key] = [{ attemptId: "x", status, exam, magen: null }]; };
  const labels = (s: BagrutStudent, c = C) => studentHolds(c, s).map(h => h.label);

  it("one cause is one hold, though the engine also says the units it lacks; then «only» names him", () => {
    expect(real(PLAN).results?.certificate.status).toBe("eligible");
    for (const [s, label] of [
      [real(without("cs5")), "«التخصّص»: لا مادة في الخطة لهذا المطلب"], [real(PLAN, set("cs5", "graded", 10)), "«التخصّص»: لا يُبلَغ النجاح بالعلامات المسجَّلة"],
      [real(PLAN, set("cs5", "exempt", null)), "إعفاء يحتاج قرار المركّز"], [real(PLAN, set("cs5", "not_taken", null)), "«التخصّص»: لم تكتمل"],
      [real(without("math3")), "«الرياضيات»: لا مادة في الخطة لهذا المطلب"], [real(PLAN, set("math3", "graded", 10)), "«الرياضيات»: لا يُبلَغ"], [real(PLAN, set("math3", "exempt", null)), "إعفاء"]
    ] as const) {
      expect(s.results?.certificate.reasons.map(r => r.kind)).toContain("unitsShort");
      expect(labels(s)).toEqual([expect.stringContaining(label)]);
      expect(holdsOf(C, dashboardRows([{ ...A, students: [s] }]))[0].only).toEqual(["r"]);
    }
  });

  it("units short whatever else is settled are a hold of their own; those of an open subject outside the track wait for its exam", () => {
    const strict = compileRuleSet({ ...SEED_RULE_SET, eligibility: { ...SEED_RULE_SET.eligibility, minUnits: 27 } });
    const units = PLAN.reduce((n, id) => n + (C.subject.get(id)?.units ?? 0), 0);
    expect(units).toBeLessThan(27);
    expect(labels(real(PLAN, undefined, undefined, strict), strict)).toEqual(["الوحدات الممكن بلوغها أقل من المطلوب"]);
    expect(labels(real(without("cs5"), undefined, undefined, strict), strict)).toEqual(["«التخصّص»: لا مادة في الخطة لهذا المطلب", "الوحدات الممكن بلوغها أقل من المطلوب"]);
    const extra = real([...PLAN, "physics"], set("physics", "not_taken", null));                // a second major, open: the track's own is passed
    expect(extra.results?.certificate.status).toBe("eligible");
    const slotless = compileRuleSet({ ...SEED_RULE_SET, eligibility: { ...SEED_RULE_SET.eligibility, minUnits: 27 }, tracks: SEED_RULE_SET.tracks.map(t => ({ ...t, slots: t.slots.map(s => ({ ...s, anyOf: s.anyOf.filter(x => x !== "physics") })) })) });
    const holds = studentHolds(slotless, real([...PLAN, "physics"], set("physics", "not_taken", null), undefined, slotless));
    expect(holds.map(h => [h.label, Boolean(h.waiting)])).toEqual([["وحدات من مواد لم تكتمل", true]]);
  });

  it("a subject that stands in two requirements brings its units once", () => {
    const major = SEED_RULE_SET.tracks[0].slots.find(s => s.slotId === "major")!;
    const twice = compileRuleSet({ ...SEED_RULE_SET, eligibility: { ...SEED_RULE_SET.eligibility, minUnits: 27, minFiveUnitSubjects: 2 }, tracks: SEED_RULE_SET.tracks.map(t => ({ ...t, slots: [...t.slots, { ...major, slotId: "major2", labels: { he: "מגמה 2", ar: "التخصّص الثاني" } }] })) });
    for (const s of [real(without("cs5"), undefined, undefined, twice), real(PLAN, set("cs5", "graded", 10), undefined, twice), real(PLAN, set("cs5", "not_taken", null), undefined, twice)])
      expect(labels(s, twice).slice(2)).toEqual(["الوحدات الممكن بلوغها أقل من المطلوب", "مواد 5 وحدات الممكن بلوغها أقل من المطلوب"]);
  });

  it("no track: that is the hold, the units are not judged, and nobody is told that nothing else holds him", () => {
    const s = real(without("cs5"), undefined, null), [hold, ...more] = holdsOf(C, dashboardRows([{ ...A, students: [s] }]));
    expect([hold.label, hold.students, hold.only, more]).toEqual(["لم يُحدَّد المسار", ["r"], [], []]);
  });

  it("two tracks that give one id to different requirements: each by its own name, never one count", () => {
    const [first] = SEED_RULE_SET.tracks, slot = (he: string, ar: string, anyOf: string[]) => ({ slotId: "slot-1", labels: { he, ar }, anyOf });
    const two = compileRuleSet({ ...SEED_RULE_SET, tracks: [{ ...first, trackId: "t1", slots: [slot("א", "التاريخ", ["history"])] }, { ...first, trackId: "t2", slots: [slot("ב", "الرياضيات", ["math3"])] }] });
    const none = (id: string, trackId: string) => ({ ...real(["civics"], undefined, trackId, two), userId: id });
    const holds = holdsOf(two, dashboardRows([{ ...A, students: [none("x", "t1"), none("y", "t2")] }])).filter(h => h.key.startsWith("slotNotChosen"));
    expect(holds.map(h => [h.label.split(":")[0], h.students])).toEqual([["«التاريخ»", ["x"]], ["«الرياضيات»", ["y"]]]);
    expect(reasonText(two, { kind: "slotNotChosen", slotId: "slot-1" }, "t2")).toContain("الرياضيات");
  });

  it("every other reason of the engine is named in words, and none of them waits for an exam", () => {
    const s = student("z", "طالب", "needs_decision", [{ kind: "trackUnknown", trackId: "gone" }, { kind: "subjectUnknown", subjectId: "gone" }, { kind: "subjectInvalid", subjectId: "history" }, { kind: "unitsUnknown", subjectId: "history" }, { kind: "schoolItemMissing", itemId: item.itemId }, { kind: "slotUnreachable", slotId: slotA.slotId, subjectIds: [] }]);
    expect(studentHolds(C, s).map(h => [/[ء-ي]/.test(h.label), Boolean(h.waiting)])).toEqual(Array(6).fill([true, false]));
  });
});

describe("BGR47 the screen", () => {
  it("every count has its share of all the students, and a student without a status has a card too", () => {
    show();
    expect(counts()).toEqual(["5كل الطلاب", "1مستحق20%", "3ينقصه60%", "0في خطر0%", "0غير ممكن بالعلامات الحالية0%", "0يحتاج قرارًا0%", "1لم تُحسب حالته20%"]);
  });

  it("without active rules there is no status, not a row of zeros; the classes stay", () => {
    show([A, B], null);
    expect(counts()).toEqual(["5كل الطلاب"]);
    expect(screen.getAllByRole("columnheader").map(h => h.textContent)).toEqual(["الصف", "الطلاب"]);
    expect(screen.queryByRole("heading", { name: "ما يعيق الاستحقاق" })).toBeNull();
    expect(screen.queryByRole("button", { name: "يب 01" })).toBeNull();                         // no student is drawn, so there is nothing to open
  });

  it("a pressed count shows its students; pressed again, or «عرض كل الطلاب», shows everyone", () => {
    show();
    const card = () => screen.getByRole("button", { name: /^3\s*ينقصه/ });
    fireEvent.click(card());
    expect(card().getAttribute("aria-pressed")).toBe("true");
    expect(names().sort()).toEqual(["آدم تجريبي", "جنى تجريبي", "ليلى تجريبي"]);
    expect(screen.getByRole("status").textContent).toBe("المعروض: ينقصه (3 من 5)");
    fireEvent.click(card());
    expect(names()).toHaveLength(5);
    fireEvent.click(card());
    fireEvent.click(screen.getByRole("button", { name: "عرض كل الطلاب" }));
    expect(names()).toHaveLength(5);
    expect(document.activeElement?.textContent).toBe("5كل الطلاب");
    fireEvent.click(screen.getByRole("button", { name: /لم تُحسب حالته/ }));
    expect(names()).toEqual(["رامي تجريبي"]);
  });

  it("a cell of the class table shows that class's students, and the counts and reasons are the class's", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "يب 01، ينقصه: 2 (50%)" }));
    expect(names().sort()).toEqual(["آدم تجريبي", "جنى تجريبي"]);
    expect(counts()[0]).toBe("4كل الطلاب");
    expect(screen.getByText(HOLD.label, { selector: "bdi" }).closest("li")?.textContent).toContain("2 من 4 (50%)");
    fireEvent.click(screen.getByRole("button", { name: "كل الصفوف" }));
    expect(counts()[0]).toBe("5كل الطلاب");
    expect(names()).toHaveLength(3);                                                           // «ينقصه» of the whole layer
  });

  it("a reason shows whom it holds back, and whom it alone holds back; what waits for exams is apart", () => {
    show();
    const region = screen.getByRole("region", { name: "ما يعيق الاستحقاق" });
    expect(within(region).getAllByRole("heading", { level: 4 }).map(h => h.textContent)).toEqual(["يحتاج قرارًا أو عملًا", "بانتظار إكمال الامتحانات"]);
    expect(within(region).getAllByRole("list").map(l => l.children.length)).toEqual([1, 2]);        // every reason in one group only
    fireEvent.click(screen.getByRole("button", { name: HOLD.label }));
    expect(names().sort()).toEqual(["آدم تجريبي", "جنى تجريبي"]);
    fireEvent.click(screen.getByRole("button", { name: /^لا يعيقهم غيره: 1/ }));
    expect(names()).toEqual(["آدم تجريبي"]);
    expect(screen.getByRole("status").textContent).toContain(HOLD.label + " (لا يعيقهم غيره) (1 من 5)");
  });

  it("a choice whose last student was put right is dropped: everyone is shown, never an empty page", () => {
    const view = show([A]);
    fireEvent.click(screen.getByRole("button", { name: HOLD.label }));
    view.rerender(<BagrutDashboard compiled={C} homerooms={[{ ...A, students: [A.students[0]] }]} onOpenStudent={() => {}} />);
    expect(names()).toEqual(["سامي تجريبي"]);
    expect(screen.queryByRole("button", { name: "عرض كل الطلاب" })).toBeNull();
  });

  it("a class's name or cell pressed again takes the choice off; the status line names the class; the keyboard goes to the students", async () => {
    show();
    const name = () => screen.getByRole("button", { name: "يب 01" }), missing = () => screen.getByRole("button", { name: /^يب 01، ينقصه/ });
    fireEvent.click(name());
    expect(screen.getByRole("status").textContent).toBe("المعروض: كل الطلاب في يب 01 (4 من 4)");
    await waitFor(() => expect(document.activeElement?.className).toBe("eb-bg-shown"));
    fireEvent.click(name());
    expect(names()).toHaveLength(5);
    fireEvent.click(missing());
    expect(screen.getByRole("button", { name: "عرض كل طلاب الصف" })).toBeTruthy();
    fireEvent.click(missing());
    expect(names()).toHaveLength(5);
  });

  it("a class that is gone or empty takes its choice with it, for good; it never widens to the layer", () => {
    const view = show(), draw = (rooms: BagrutHomeroom[]) => view.rerender(<BagrutDashboard compiled={C} homerooms={rooms} onOpenStudent={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "يب 02، ينقصه: 1 (100%)" }));
    draw([A, { ...B, students: [] }]);
    expect(names()).toHaveLength(4);
    expect(screen.getByRole("status").textContent).toBe("");
    draw([A, B]);
    expect(names()).toHaveLength(5);
  });

  it("«كل الطلاب» ends a search too", () => {
    show();
    fireEvent.change(screen.getByLabelText("بحث عن طالب بالاسم"), { target: { value: "ليلى" } });
    fireEvent.click(screen.getByRole("button", { name: /كل الطلاب$/ }));
    expect(names()).toHaveLength(5);
  });

  it("a student in two of the classes is one student: one card with both names, and every number agrees with what it shows", () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    show([A, { ...B, students: [...B.students, A.students[2]] }]);
    expect(counts()[0]).toBe("5كل الطلاب");
    expect(screen.getByText(HOLD.label, { selector: "bdi" }).closest("li")?.textContent).toContain("2 من 5 (40%)");
    fireEvent.click(screen.getByRole("button", { name: HOLD.label }));
    expect(names().sort()).toEqual(["آدم تجريبي", "جنى تجريبي"]);
    expect(screen.getByText("يب 01، يب 02")).toBeTruthy();
    expect(errors).not.toHaveBeenCalled();
  });

  it("a search looks in every class, whatever is pressed", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "يب 01" }));
    fireEvent.change(screen.getByLabelText("بحث عن طالب بالاسم"), { target: { value: "ليلى" } });
    expect(within(screen.getByRole("region", { name: "نتائج البحث" })).getAllByRole("button").map(b => b.textContent)).toEqual(["ليلى تجريبي"]);
  });
});

describe("BGR47 the page", () => {
  it("keeps what the dashboard shows while a student's card is open", async () => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    const p = fx.platform(), { cohortId } = await fx.cohortWithCoordinator(p);
    await fx.activateSeedRules(p, cohortId);
    routeFetch(() => p);
    render(<BagrutPage token={p.token[fx.ALIA]} />);
    fireEvent.click(await screen.findByRole("tab", { name: "متابعة الصف" }));
    fireEvent.click(screen.getByRole("button", { name: "لم يُحدَّد المسار" }));
    fireEvent.click(document.querySelector(".eb-bg-status-section .eb-bg-tile-open") as HTMLElement);
    await waitFor(() => expect(document.querySelector(".eb-bg-dashboard")).toBeNull());
    fireEvent.click(await screen.findByRole("button", { name: /رجوع|العودة/ }));
    expect((await screen.findByRole("button", { name: "لم يُحدَّد المسار" })).getAttribute("aria-pressed")).toBe("true");
  });
});

describe("BGR47 another scope", () => {
  it("opens with every student, not with what was pressed in the one before", async () => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    const p = fx.platform();
    p.mem.setJson("platform/classes/cB.json", { ...p.mem.getJson("platform/classes/cB.json"), ownerId: fx.ALIA });
    const { cohortId } = await fx.cohortWithCoordinator(p);
    await fx.activateSeedRules(p, cohortId);
    routeFetch(() => p);
    render(<BagrutPage token={p.token[fx.ALIA]} />);
    fireEvent.click(await screen.findByRole("tab", { name: "متابعة الصف" }));
    fireEvent.click(screen.getByRole("button", { name: "لم يُحدَّد المسار" }));
    const door = screen.getByLabelText("النطاق") as HTMLSelectElement;
    fireEvent.change(door, { target: { value: [...door.options].find(o => !o.selected)!.value } });
    fireEvent.click(await screen.findByRole("tab", { name: "متابعة الصف" }));
    expect((await screen.findByRole("button", { name: "لم يُحدَّد المسار" })).getAttribute("aria-pressed")).toBe("false");
  });
});

describe("BGR47 the follow-ups that are due", () => {
  const room = (day: string) => ({ ...A, students: [student("a1", "سامي تجريبي", "eligible", [], followUp(day)), A.students[1]] });
  it("are listed once for a student in two of the classes", () => {
    const one = room("2026-01-02");
    show([one, { ...B, students: one.students }]);
    expect(screen.getByRole("heading", { name: "متابعات حان موعدها (1)" })).toBeTruthy();
  });
  it("stay on the page while a student is searched for", () => {
    show([room("2026-01-02")]);
    fireEvent.change(screen.getByLabelText("بحث عن طالب بالاسم"), { target: { value: "جنى" } });
    expect(screen.getByRole("heading", { name: "متابعات حان موعدها (1)" })).toBeTruthy();
  });
  it("appear when the school's day changes while the page is open", () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-23T21:58:30Z"));                      // 23:58:30 in Jerusalem
    show([room("2026-12-24")]);
    expect(screen.queryByRole("heading", { name: /^متابعات/ })).toBeNull();
    act(() => { vi.advanceTimersByTime(2 * 60_000); });
    expect(screen.getByRole("heading", { name: "متابعات حان موعدها (1)" })).toBeTruthy();
  });
  it("and when a computer that slept wakes", () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-23T12:00:00Z"));
    show([room("2026-12-24")]);
    vi.setSystemTime(new Date("2026-12-24T06:00:00Z"));
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(screen.getByRole("heading", { name: "متابعات حان موعدها (1)" })).toBeTruthy();
  });
});
