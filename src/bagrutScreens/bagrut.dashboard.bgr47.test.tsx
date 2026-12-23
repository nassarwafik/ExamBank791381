// @vitest-environment happy-dom
/// <reference types="node" />
// BGR47 — «بجروتي+»: the dashboard (design record §61): shares beside the counts, what holds the certificate back, a pressed number
// shows its students, and the follow-ups that are due while searching and after midnight. Synthetic students only.
import { describe, it, expect, afterEach, vi } from "vitest";
import { act, render, cleanup, screen, waitFor, within, fireEvent } from "@testing-library/react";
import { certificateStatus, compileRuleSet, type CertificateReason, type CertificateStatus } from "../bagrut/engine";
import { SEED_RULE_SET } from "../bagrut/seedRuleSet";
import type { BagrutHomeroom, BagrutIntervention, BagrutStudent } from "./bagrutApi";
import BagrutDashboard from "./BagrutDashboard";
import BagrutPage from "./BagrutPage";
import { fx, routeFetch } from "./testing/bagrutServer";
import { holdsOf, pickedRows, shareText, studentHolds } from "./bagrutDashboardView";
import { dashboardRows } from "./bagrutView";

const C = compileRuleSet(SEED_RULE_SET);
const track = C.rules.tracks[0], [slotA, slotB] = track.slots, item = C.rules.eligibility.schoolItems[0];
const open = (slot: typeof slotA): CertificateReason => ({ kind: "slotOpen", slotId: slot.slotId, subjectId: slot.anyOf[0] });
const track0: CertificateReason = { kind: "trackNotChosen" };
const student = (id: string, name: string, status: CertificateStatus | null, reasons: CertificateReason[] = [], interventions: BagrutIntervention[] = []): BagrutStudent => ({
  userId: id, displayName: name, classId: "cA", record: { rev: 1, plan: { trackId: null, subjects: [], schoolItemsDone: [] }, grades: {}, estimate: null, staffNote: "", interventions },
  results: status && { subjects: {}, certificate: { status, reasons, risks: [], units: { earned: 0, reachable: 0, min: 21 }, fiveUnitSubjects: { earned: 0, reachable: 0, min: 1 } }, estimateDisagrees: false }
} as unknown as BagrutStudent);
const followUp = (day: string) => [{ interventionId: "i1", type: "meeting", date: "2026-01-01", followUp: day, status: "open" } as unknown as BagrutIntervention];
const A: BagrutHomeroom = { classId: "cA", name: "يب 01", students: [
  student("a1", "سامي تجريبي", "eligible"), student("a2", "جنى تجريبي", "missing", [track0, open(slotA)]), student("a3", "آدم تجريبي", "missing", [track0]), student("a4", "رامي تجريبي", null)
] } as BagrutHomeroom;
const B: BagrutHomeroom = { classId: "cB", name: "يب 02", students: [student("b1", "ليلى تجريبي", "missing", [open(slotA), open(slotB)])] } as BagrutHomeroom;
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
    expect(Object.fromEntries(holds.map(h => [h.key, [h.waiting, h.students, h.only]]))).toEqual({
      ["slotOpen:" + slotA.slotId]: [true, ["a2", "b1"], []], ["slotOpen:" + slotB.slotId]: [true, ["b1"], []], trackNotChosen: [false, ["a2", "a3"], ["a3"]]
    });
    expect(holds.map(h => h.key)).toEqual(["trackNotChosen", "slotOpen:" + slotA.slotId, "slotOpen:" + slotB.slotId]);   // the most students first; as many: the engine's order
    expect(pickedRows(dashboardRows([A, B]), holds, { hold: "trackNotChosen", only: true }).map(r => r.student.userId)).toEqual(["a3"]);
  });

  it("units: not said twice when the open requirements bring them; short whatever he passes is a hold of its own", () => {
    const units = C.subject.get(slotA.anyOf[0])!.units as number;
    const short = (earned: number, reachable: number, more: CertificateReason[] = [open(slotA)]) => studentHolds(C, [...more, { kind: "unitsShort", earned, reachable, min: 21 }]).map(h => [h.key, Boolean(h.waiting)]);
    const slot = ["slotOpen:" + slotA.slotId, true];
    expect(short(21 - units, 30)).toEqual([slot]);
    expect(short(20 - units, 30)).toEqual([slot, ["unitsOpen", true]]);
    expect(short(0, 20)).toEqual([slot, ["unitsPlan", false]]);
    const five = C.rules.tracks.flatMap(t => t.slots).flatMap(s => s.anyOf.map(id => ({ kind: "slotOpen" as const, slotId: s.slotId, subjectId: id }))).find(r => C.subject.get(r.subjectId)?.units === 5);
    const fives = (more: CertificateReason[], reachable: number) => studentHolds(C, [...more, { kind: "fiveUnitShort", earned: 0, reachable, min: 1 }]).map(h => h.key).filter(k => k.startsWith("five"));
    expect([fives([], 1), fives([], 0), five ? fives([five], 1) : []]).toEqual([["fiveOpen"], ["fivePlan"], []]);
  });

  it("the engine's reasons for an empty plan and for a chosen track are all named in words", () => {
    for (const trackId of [null, track.trackId, "gone"]) {
      const real = certificateStatus(C, { trackId, subjects: ["gone"], schoolItemsDone: [] }, {});
      const holds = studentHolds(C, real.reasons);
      expect(holds.length).toBeGreaterThan(1);
      for (const h of holds) expect(h.label).toMatch(/[ء-ي]/);
      if (item) expect(holds.map(h => h.key)).toContain("schoolItemMissing:" + item.itemId);
    }
    expect(studentHolds(C, [{ kind: "slotUnreachable", slotId: slotA.slotId, subjectIds: [] }, { kind: "subjectNeedsDecision", subjectId: "history" }, { kind: "subjectInvalid", subjectId: "history" }, { kind: "unitsUnknown", subjectId: "history" }]).some(h => h.waiting)).toBe(false);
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
    expect(screen.getByText("لم يُحدَّد المسار").closest("li")?.textContent).toContain("2 من 4 (50%)");
    fireEvent.click(screen.getByRole("button", { name: "كل الصفوف" }));
    expect(counts()[0]).toBe("5كل الطلاب");
    expect(names()).toHaveLength(3);                                                           // «ينقصه» of the whole layer
  });

  it("a reason shows whom it holds back, and whom it alone holds back; what waits for exams is apart", () => {
    show();
    const region = screen.getByRole("region", { name: "ما يعيق الاستحقاق" });
    expect(within(region).getAllByRole("heading", { level: 4 }).map(h => h.textContent)).toEqual(["يحتاج قرارًا أو عملًا", "بانتظار إكمال الامتحانات"]);
    expect(within(region).getAllByRole("list").map(l => l.children.length)).toEqual([1, 2]);        // every reason in one group only
    fireEvent.click(screen.getByRole("button", { name: "لم يُحدَّد المسار" }));
    expect(names().sort()).toEqual(["آدم تجريبي", "جنى تجريبي"]);
    fireEvent.click(screen.getByRole("button", { name: /^لا يعيقهم غيره: 1/ }));
    expect(names()).toEqual(["آدم تجريبي"]);
    expect(screen.getByRole("status").textContent).toContain("لم يُحدَّد المسار (لا يعيقهم غيره) (1 من 5)");
  });

  it("a choice whose last student was put right is dropped: everyone is shown, never an empty page", () => {
    const view = show([A]);
    fireEvent.click(screen.getByRole("button", { name: "لم يُحدَّد المسار" }));
    view.rerender(<BagrutDashboard compiled={C} homerooms={[{ ...A, students: [A.students[0]] }]} onOpenStudent={() => {}} />);
    expect(names()).toEqual(["سامي تجريبي"]);
    expect(screen.queryByRole("button", { name: "عرض كل الطلاب" })).toBeNull();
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

describe("BGR47 the follow-ups that are due", () => {
  const room = (day: string) => ({ ...A, students: [student("a1", "سامي تجريبي", "eligible", [], followUp(day)), A.students[1]] });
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
