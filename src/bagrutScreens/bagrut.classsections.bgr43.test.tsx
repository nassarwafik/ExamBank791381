// @vitest-environment happy-dom
// BGR43 — «بجروتي+»: «متابعة الصف» in one section per status (owner request 2026-12-13): «مستحق» first and shown, then «في خطر»,
// «يحتاج قرارًا», «ينقصه» and «غير ممكن بالعلامات الحالية»; within a section the highest required grade first, then the name. A student
// whose status was not computed is its own last section — shown, never dropped. Empty sections are not drawn. Synthetic students only.
import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup, screen, within, fireEvent } from "@testing-library/react";
import { compileRuleSet } from "../bagrut/engine";
import { SEED_RULE_SET } from "../bagrut/seedRuleSet";
import type { BagrutHomeroom, BagrutResults, BagrutStudent } from "./bagrutApi";
import BagrutDashboard from "./BagrutDashboard";
import { dashboardRows, statusSections } from "./bagrutView";

const C = compileRuleSet(SEED_RULE_SET);
const results = (status: BagrutResults["certificate"]["status"], required: number | null): BagrutResults => ({
  subjects: { history: { standing: "open", state: "incomplete", final: null, passed: null, missing: [], required: required === null ? { kind: "none" } : { kind: "required", grade: required } } },
  certificate: { status, reasons: [], risks: [], units: { earned: 0, reachable: 0, min: 21 }, fiveUnitSubjects: { earned: 0, reachable: 0, min: 1 } },
  estimateDisagrees: false
} as unknown as BagrutResults);
const student = (n: number, name: string, r: BagrutResults | null): BagrutStudent =>
  ({ userId: "s" + n, displayName: name, classId: "cA", record: { rev: 1, plan: { trackId: null, subjects: [], schoolItemsDone: [] }, grades: {}, estimate: null, staffNote: "" }, results: r });
const ROOM: BagrutHomeroom = { classId: "cA", name: "يب 01 تجريبي", students: [
  student(1, "يوسف تجريبي", results("at_risk", 70)), student(2, "جنى تجريبي", results("needs_decision", null)),
  student(3, "إياد تجريبي", results("missing", 55)), student(4, "سامي تجريبي", results("eligible", null)),
  student(5, "باسل تجريبي", results("at_risk", 90)), student(6, "آدم تجريبي", results("missing", 55)),
  student(7, "رامي تجريبي", null)
] } as BagrutHomeroom;

afterEach(cleanup);

describe("BGR43 the sections of «متابعة الصف»", () => {
  it("one section per status in the owner's order, the eligible first; within one the highest required grade, then the name", () => {
    const sections = statusSections(dashboardRows([ROOM]));
    expect(sections.map(s => [s.status, s.rows.map(r => r.student.userId)])).toEqual([
      ["eligible", ["s4"]], ["at_risk", ["s5", "s1"]], ["needs_decision", ["s2"]], ["missing", ["s6", "s3"]], [null, ["s7"]]
    ]);   // «غير ممكن» has nobody: not returned; «آدم» before «إياد» at the same 55
    expect(sections.reduce((n, s) => n + s.rows.length, 0)).toBe(ROOM.students.length);   // nobody dropped
  });

  it("the screen draws the sections in that order — the eligible student is shown — and every student once", () => {
    render(<BagrutDashboard compiled={C} homerooms={[ROOM]} onOpenStudent={() => {}} />);
    const headings = screen.getAllByRole("heading", { level: 3 }).map(h => h.textContent);
    expect(headings).toEqual(["مستحق (1)", "في خطر (2)", "يحتاج قرارًا (1)", "ينقصه (2)", "لم تُحسب حالته (1)"]);
    expect(screen.queryByRole("heading", { name: /^يحتاج متابعة/ })).toBeNull();
    const eligible = screen.getByRole("heading", { name: "مستحق (1)" }).closest("section") as HTMLElement;
    expect(within(eligible).getByRole("button", { name: "سامي تجريبي" })).toBeTruthy();
    const risk = screen.getByRole("heading", { name: "في خطر (2)" }).closest("section") as HTMLElement;
    expect(within(risk).getAllByRole("button").map(b => b.textContent)).toEqual(["باسل تجريبي", "يوسف تجريبي"]);
    expect(screen.getAllByRole("listitem").filter(li => li.classList.contains("eb-bg-tile"))).toHaveLength(ROOM.students.length);
  });

  it("a search shows its results only; without active rules no section is drawn", () => {
    render(<BagrutDashboard compiled={C} homerooms={[ROOM]} onOpenStudent={() => {}} />);
    fireEvent.change(screen.getByLabelText("بحث عن طالب بالاسم"), { target: { value: "سامي" } });
    expect(screen.queryAllByRole("heading", { level: 3 })).toEqual([]);
    expect(within(screen.getByRole("region", { name: "نتائج البحث" })).getAllByRole("button").map(b => b.textContent)).toEqual(["سامي تجريبي"]);
    cleanup();
    render(<BagrutDashboard compiled={null} homerooms={[ROOM]} onOpenStudent={() => {}} />);
    expect(screen.queryAllByRole("heading", { level: 3 })).toEqual([]);
  });
});
