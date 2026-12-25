// @vitest-environment happy-dom
/// <reference types="node" />
// BGR56 — «بجروتي+» on a phone (design record §70). The style sheet turns each table into a list of cards, where a value stands after the
// name in its cell's `data-label`: here, on the REAL pages in front of the real handlers, every cell has its name (the column's own), and
// a list of students shows its first ten. The widths themselves are checked in a real browser (scripts/check-bagrut-browser-bgr28.mjs §18).
import fs from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import BagrutPage from "./BagrutPage";
import BagrutFirstTen from "./BagrutFirstTen";
import BagrutReportView from "./BagrutReportView";
import { OpenLists } from "./openLists";
import type { BagrutReport } from "./bagrutApi";
import { whenText } from "./bagrutText";
import { base32Decode, enterGrade, fx, request, routeFetch, totpAt, type Json, type Platform } from "./testing/bagrutServer";

const { ALIA, CARMEL, DANA } = fx;
let p: Platform, cohortId: string;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: fx.T0 });
  p = fx.platform();
  ({ cohortId } = await fx.cohortWithCoordinator(p));
  await fx.activateSeedRules(p, cohortId);
  const plan = await request(p, p.token[ALIA], "/api/bagrut-records/save", { cohortId, scope: "homeroom", classId: "cA", students: [{ studentId: "s101", expectedRev: 0, ops: [{ kind: "plan.set", trackId: "ict", subjects: ["ict", "history"], schoolItemsDone: [] }] }] });
  expect(((plan.jsonBody.results as Json[])[0] as Json).ok).toBe(true);
  await enterGrade(p, ALIA, cohortId, { scope: "homeroom", classId: "cA" }, "s101", "history.ext1", 70, 1);
  const name = "platform/bagrut/data/" + cohortId + "/settings.json";
  p.mem.setJson(name, { ...p.mem.getJson(name), sessions: [{ sessionId: "winter", label: "شتاء 2027", exams: [{ questionnaire: "ict.ext", date: "2027-01-20" }] }] });
  routeFetch(() => p);
});
afterEach(() => { cleanup(); history.replaceState(null, "", "/"); vi.useRealTimers(); vi.restoreAllMocks(); });

const open = (who: string, hash: string) => { history.replaceState(null, "", "/#/bagrut/" + cohortId + hash); return render(<BagrutPage token={p.token[who]} />); };
const clean = (t: string | null | undefined) => (t || "").replace(/\s+/g, " ").trim();

/** Every cell of every table that becomes cards says what it is; where the head is one row, in the words of its own column. */
function namedCells(root: ParentNode): number {
  const tables = [...root.querySelectorAll("table")].filter(t => t.classList.contains("eb-bg-table") && !t.classList.contains("is-compare"));
  let cells = 0;
  for (const table of tables) {
    expect(table.classList.contains("is-cards")).toBe(true);
    const headRows = [...table.querySelectorAll(":scope > thead > tr")], heads = headRows.length === 1 ? [...headRows[0].children].map(c => clean(c.textContent)) : null;
    for (const row of [...table.querySelectorAll(":scope > tbody > tr")]) ([...row.children] as HTMLElement[]).forEach((cell, i) => {
      if (cell.tagName === "TH" || ["is-head", "is-none", "is-blank"].some(c => cell.classList.contains(c))) return;
      if (!cell.dataset.label) { expect(cell.textContent === "" || (cell.children.length === 1 && cell.querySelector("button") !== null)).toBe(true); return; }   // a button says it itself
      cells++;
      // the grade columns are headed by a short word («خارجي 1»): the card gives the paper's full name, which the head keeps for a reader
      if (heads && !table.classList.contains("is-rules")) expect(heads[i]).toContain(cell.dataset.label);
    });
  }
  return cells;
}

describe("BGR56 a table as cards", () => {
  it.each([["table", "نظرة عامة على المواد"], ["dashboard", ""], ["reports", ""], ["changes", ""], ["rules", ""]])("the coordinator's «%s»: every cell carries its column's name", async tab => {
    open(CARMEL, "/layer/" + tab);
    await waitFor(() => expect(namedCells(document)).toBeGreaterThan(1), { timeout: 5000 });
  });

  it("the grade sheet, one subject and the finals: a cell says the paper's full name, the final its subject", async () => {
    open(ALIA, "/class/cA/table");
    const cell = await screen.findByRole("textbox", { name: /^علامة طالب تجريبي 101 في «היסטוריה.*1»/ });
    expect(cell.closest("td")!.dataset.label).toBe(/«(.*)»/.exec(cell.getAttribute("aria-label")!)![1]);
    expect([...cell.closest("tr")!.querySelectorAll<HTMLElement>("td.is-final")].map(c => c.dataset.label)).toContain("النهائي: היסטוריה");
    expect(namedCells(document)).toBeGreaterThan(4);
    fireEvent.click(screen.getByRole("button", { name: "عرض النهائيات فقط" }));
    expect(namedCells(document)).toBeGreaterThan(1);
    fireEvent.change(screen.getByLabelText("العرض"), { target: { value: "history" } });
    expect(await screen.findByRole("columnheader", { name: "المطلوب" })).toBeTruthy();
    expect(namedCells(document)).toBeGreaterThan(4);
  });

  it("a subject teacher's sheet", async () => {
    const code = (await request(p, p.owner, "/api/owner-bagrut/add-subject-teacher", { cohortId, accountId: DANA, subjectIds: ["history"] }, true)).jsonBody.enrolmentCode as string;
    const start = await request(p, p.token[DANA], "/api/bagrut-mfa/enrol-start", { enrolmentCode: code });
    await request(p, p.token[DANA], "/api/bagrut-mfa/enrol-confirm", { code: totpAt(base32Decode(String(start.jsonBody.secret)), p.clock.t) });
    open(DANA, "/subject");
    await screen.findByRole("region", { name: "علامات موادي" });
    expect(namedCells(document)).toBeGreaterThan(3);
  });

  it("the rule editor: every field of a paper is named; an empty cell is left out", async () => {
    open(CARMEL, "/layer/rules");
    fireEvent.click(await screen.findByRole("button", { name: /^مسودة جديدة من «/ }));
    const table = within(await screen.findByRole("group", { name: "تعديل مسودة القواعد" })).getByRole("region", { name: "توزيع «היסטוריה»" });
    expect(namedCells(table)).toBeGreaterThan(6);
    for (const cell of table.querySelectorAll<HTMLElement>("td.is-blank")) expect(["", "—"]).toContain(clean(cell.textContent));
    for (const field of table.querySelectorAll<HTMLElement>("td input, td select")) expect(field.closest("td")!.dataset.label).toBeTruthy();
  });

  it("the scope is the page's heading, once, above the sections' own", async () => {
    open(ALIA, "/class/cA/dashboard");
    const heading = await screen.findByRole("heading", { level: 2 });
    expect(heading.textContent).toContain("صفي التربوي");
    expect((await screen.findAllByRole("heading", { level: 3 })).length).toBeGreaterThan(0);
  });
});

describe("BGR56 the first ten", () => {
  const list = (n: number) => <BagrutFirstTen count={n} of="ينقصه"><ul>{Array.from({ length: n }, (_, i) => <li key={i}><button type="button">طالب {i + 1}</button></li>)}</ul></BagrutFirstTen>;
  it("a long list is marked short until the button is pressed; the focus goes to the first name it uncovered", async () => {
    const { container } = render(list(12));
    const box = container.querySelector(".eb-bg-first")!;
    expect(box.classList.contains("is-short")).toBe(true);
    const more = screen.getByRole("button", { name: "عرض الكل (12): ينقصه" });
    expect(more.textContent).toBe("عرض الكل (12)");
    fireEvent.click(more);
    expect(box.classList.contains("is-short")).toBe(false);
    expect(screen.queryByRole("button", { name: /^عرض الكل/ })).toBeNull();
    await waitFor(() => expect(document.activeElement?.textContent).toBe("طالب 11"));
  });
  it("the owner's report: its names open nothing, so the student uncovered takes the focus himself", async () => {
    const byStatus = { eligible: 0, missing: 12, at_risk: 0, impossible: 0, needs_decision: 0, other: 0 };
    const students = Array.from({ length: 12 }, (_, i) => ({ studentId: "s" + i, displayName: "طالب تجريبي " + (i + 1), classId: "a", status: "missing", reasons: [], subjects: [], estimate: null, estimateDisagrees: false }));
    const { container } = render(<BagrutReportView report={{ passMark: 55, today: "2026-12-24", totals: { students: 12, byStatus }, classes: [{ classId: "a", name: "يب 01", students: 12, byStatus }], students, subjects: [], exams: [], questionnaires: [], schoolItems: [] } as unknown as BagrutReport} />);
    fireEvent.click(screen.getByRole("button", { name: "عرض الكل (12): يحتاج متابعة" }));
    await waitFor(() => expect(document.activeElement).toBe(container.querySelector(".eb-bg-first > ul > li:nth-child(11)")));
  });
  it("a list that was opened stays open when the page comes back from a student's card", () => {
    const names = new Set<string>(), page = (card: boolean) => <OpenLists.Provider value={names}>{card ? <p>بطاقة</p> : list(12)}</OpenLists.Provider>;
    const { container, rerender } = render(page(false));
    fireEvent.click(screen.getByRole("button", { name: /^عرض الكل/ }));
    rerender(page(true)); rerender(page(false));
    expect(container.querySelector(".eb-bg-first")!.classList.contains("is-short")).toBe(false);
  });
  it("a page that keeps nothing (the owner's) starts each report with its first ten", () => {
    const first = render(list(12));
    fireEvent.click(screen.getByRole("button", { name: /^عرض الكل/ }));
    first.unmount();
    const { container } = render(list(12));
    expect(container.querySelector(".is-short")).toBeTruthy();
  });
  it("ten or fewer: whole, no button", () => {
    const { container } = render(list(10));
    expect(container.querySelector(".is-short")).toBeNull();
    expect(within(container).getAllByRole("button")).toHaveLength(10);
  });
  it("every student is in the page either way: only a phone's style hides the rest", () => {
    render(list(12));
    expect(screen.getByRole("button", { name: "طالب 12" })).toBeTruthy();
    const css = fs.readFileSync("src/bagrutScreens/bagrut.css", "utf8"), rule = css.indexOf(".eb-bg-first.is-short > ul > li:nth-child(n+11){ display:none; }");
    expect(rule).toBeGreaterThan(0);
    expect(css.slice(0, rule).split("@media").at(-1)).toMatch(/^ \(max-width: 640px\)\{\s*$/);
    expect(css).toContain(".eb-bg-more{ display:none; }");
  });
});

it("BGR56: a moment is written day first, like the rest of the module", () => {
  expect(whenText(new Date(2026, 11, 5, 7, 3).toISOString())).toBe("05/12/2026 07:03");
  expect([whenText(""), whenText("x")]).toEqual(["", ""]);
});
