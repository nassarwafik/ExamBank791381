// @vitest-environment happy-dom
/// <reference types="node" />
// BGR7 — «بجروتي+»: the reports tab against the REAL handlers of the module on the in-memory platform (synthetic names only).
//   · the homeroom teacher reads her class's report; its print, its Excel file and the students' printed cards are made from the
//     server's answer — the printed card of a student is the card the student's own screen is given; no identity number anywhere;
//   · the coordinator reads the layer; «Excel مع أرقام الهوية» asks a fresh second factor, then the server records the export and
//     answers the numbers; a cancelled code sends nothing more and records nothing.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";
import type { PrintReport } from "../reports/printReport";
import type { XlsxCell } from "../reports/xlsx";

const printed: PrintReport[] = [];
const downloaded: { filename: string; rows: XlsxCell[][] }[] = [];
vi.mock("../reports/printReport", async importOriginal => ({ ...(await importOriginal<typeof import("../reports/printReport")>()), printReport: (r: PrintReport) => { printed.push(r); return true; } }));
vi.mock("../reports/xlsx", async importOriginal => ({ ...(await importOriginal<typeof import("../reports/xlsx")>()), downloadXlsx: (filename: string, rows: XlsxCell[][]) => { downloaded.push({ filename, rows: rows.map(r => [...r]) }); } }));

const { default: BagrutPage } = await import("./BagrutPage");
const { MINUTE, enterGrade, fx, request, routeFetch, studentToken, totpAt } = await import("./testing/bagrutServer");
type Call = import("./testing/bagrutServer").Call;
type Json = import("./testing/bagrutServer").Json;
type Platform = import("./testing/bagrutServer").Platform;

const { ALIA, CARMEL } = fx;
const S101 = "طالب تجريبي 101", S102 = "طالب تجريبي 102", S201 = "طالب تجريبي 201";
let p: Platform, cohortId: string, secret: Uint8Array, calls: Call[] = [];

beforeEach(async () => {
  p = fx.platform();
  ({ cohortId, secret } = await fx.cohortWithCoordinator(p));
  await fx.activateSeedRules(p, cohortId);
  await enterGrade(p, ALIA, cohortId, { scope: "homeroom", classId: "cA" }, "s101", "history.ext1", 88);
  await enterGrade(p, ALIA, cohortId, { scope: "homeroom", classId: "cA" }, "s102", "history.ext1", 41);
  await enterGrade(p, CARMEL, cohortId, { scope: "layer" }, "s201", "history.alt", 77);
  printed.length = 0; downloaded.length = 0;
  calls = routeFetch(() => p);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const openTab = async (name: string) => { fireEvent.click(await screen.findByRole("tab", { name })); };
const auditActions = () => p.mem.names("platform/audit/").map(n => (p.mem.getJson(n) as Json).action);
const flat = (rows: XlsxCell[][]) => JSON.stringify(rows);

describe("BGR7 the homeroom teacher's «تقارير الصف»", () => {
  it("shows her class only: the counts, «يحتاج متابعة» with the reasons, the subjects — and nothing of another class", async () => {
    render(<BagrutPage token={p.token[ALIA]} />);
    await openTab("تقارير الصف");
    const counts = await screen.findByRole("list", { name: "الطلاب بحسب حالة الشهادة" });
    expect(counts.textContent).toContain("2كل الطلاب");
    const followUp = screen.getByRole("heading", { name: /^يحتاج متابعة/ }).closest("section") as HTMLElement;
    expect(within(followUp).getByText(S101)).toBeTruthy();
    expect(within(followUp).getByText(S102)).toBeTruthy();
    expect(followUp.textContent).toContain("لم يُحدَّد مسار الطالب بعد.");                       // the server's reason, in words
    expect(document.body.textContent).not.toContain(S201);
    expect(document.body.textContent).not.toMatch(/000000\d{3}/);
    expect(screen.queryByRole("button", { name: "Excel مع أرقام الهوية" })).toBeNull();        // the layer export is the coordinator's
    expect(calls.filter(c => c.path === "/api/bagrut-reports").map(c => c.status)).toEqual([200]);
  });

  it("the Excel file and the print are the server's report: the grade that counts, a missing one in words, no identity number", async () => {
    render(<BagrutPage token={p.token[ALIA]} />);
    await openTab("تقارير الصف");
    fireEvent.click(await screen.findByRole("button", { name: "تنزيل Excel" }));
    expect(await screen.findByText("نُزّل ملف Excel (بلا أرقام هوية).")).toBeTruthy();
    expect(downloaded).toHaveLength(1);
    const rows = downloaded[0].rows;
    expect(downloaded[0].filename).toMatch(/^TadrisPlus-تقرير-البجروت-/);
    const gradesAt = rows.findIndex(r => r[0] === "العلامات المحتسبة");
    const header = rows[gradesAt + 1] as string[];
    const col = header.findIndex(h => String(h).startsWith("היסטוריה (הערכה חיצונית) 1"));
    const row101 = rows.slice(gradesAt + 2).find(r => r[0] === S101) as XlsxCell[];
    const row102 = rows.slice(gradesAt + 2).find(r => r[0] === S102) as XlsxCell[];
    expect([row101[col], row102[col]]).toEqual([88, 41]);
    expect(flat(rows)).not.toMatch(/000000\d{3}|رقم الهوية|S201|طالب تجريبي 201/);
    expect([row101, row102].map(r => r.includes(0))).toEqual([false, false]);                  // a missing grade is words, never a zero
    fireEvent.click(screen.getByRole("button", { name: "طباعة التقرير" }));
    await waitFor(() => expect(printed).toHaveLength(1));
    expect(printed[0].sections?.map(s => s.title)).toEqual(["الطلاب بحسب حالة الشهادة", "يحتاج متابعة", "الامتحانات القادمة", "المواد"]);
    expect(JSON.stringify(printed[0])).not.toMatch(/000000\d{3}|رقم الهوية/);
  });

  it("the students' printed cards are what each student's own screen is given", async () => {
    render(<BagrutPage token={p.token[ALIA]} />);
    await openTab("تقارير الصف");
    fireEvent.click(await screen.findByRole("button", { name: "طباعة بطاقات الطلاب" }));
    await waitFor(() => expect(printed).toHaveLength(1));
    expect(calls.filter(c => c.path === "/api/bagrut-reports").length).toBe(2);
    const titles = (printed[0].sections || []).map(s => s.title);
    for (const [studentId, name] of [["s101", S101], ["s102", S102]] as const) {
      const own = (await request(p, studentToken(p, studentId), "/api/student-bagrut", undefined, "student")).jsonBody.card as Json;
      const certificate = own.certificate as { status: string; units: { earned: number; min: number }; reasons: unknown[] };
      const head = titles.find(t => t.startsWith(name + " — ")) as string;
      expect(head).toContain("الوحدات " + certificate.units.earned + " من " + certificate.units.min);
      const section = (printed[0].sections || []).find(s => s.title === head)!;
      expect(section.rows.length).toBe((own.subjects as unknown[]).length);
      const missing = (printed[0].sections || []).find(s => s.title === name + ": ما زال ينقص");
      expect(missing ? missing.rows.length : 0).toBe(certificate.reasons.length);
    }
    expect(JSON.stringify(printed[0])).not.toMatch(/000000\d{3}|التقدير|ملاحظة/);
  });
});

describe("BGR7 the coordinator's «التقارير» and the export with the identity numbers", () => {
  it("reads the whole layer; the export after the ten minutes asks a fresh code, then the server records it and answers the numbers", async () => {
    p.clock.t += 20 * MINUTE;
    render(<BagrutPage token={p.token[CARMEL]} />);
    await openTab("التقارير");
    const counts = await screen.findByRole("list", { name: "الطلاب بحسب حالة الشهادة" });
    expect(counts.textContent).toContain("3كل الطلاب");
    expect(screen.getByRole("region", { name: "الحالة بحسب الصف" }).textContent).toContain("يب 02 تجريبي");
    expect(document.body.textContent).not.toMatch(/000000\d{3}/);                               // never on the screen (ق4)
    fireEvent.click(screen.getByRole("button", { name: "Excel مع أرقام الهوية" }));
    const ask = await screen.findByRole("form", { name: "التحقق بخطوتين" });
    expect(calls.filter(c => c.path === "/api/bagrut-reports/export").map(c => [c.status, c.code])).toEqual([[403, "BAGRUT_STEP_UP_REQUIRED"]]);
    expect(auditActions()).not.toContain("bagrut.report.exported");
    expect(downloaded).toEqual([]);
    fireEvent.change(within(ask).getByLabelText("الرمز من تطبيق المصادقة (6 أرقام)"), { target: { value: totpAt(secret, p.clock.t) } });
    fireEvent.click(within(ask).getByRole("button", { name: "تأكيد" }));
    expect(await screen.findByText("نُزّل ملف Excel مع أرقام الهوية. سُجّل التصدير باسمك.")).toBeTruthy();
    expect(calls.filter(c => c.path === "/api/bagrut-reports/export").map(c => c.status)).toEqual([403, 200]);
    expect(auditActions().filter(a => a === "bagrut.report.exported")).toHaveLength(1);
    const rows = downloaded[0].rows;
    const studentsAt = rows.findIndex(r => r[0] === "الطلاب");
    expect(rows[studentsAt + 1].slice(0, 3)).toEqual(["الطالب", "الصف", "رقم الهوية"]);
    expect(rows.slice(studentsAt + 2, studentsAt + 5).map(r => [r[0], r[2]])).toEqual([[S101, "000000101"], [S102, "000000102"], [S201, "000000201"]]);
    expect(document.body.textContent).not.toMatch(/000000\d{3}/);                               // the numbers went to the file only
  });

  it("a cancelled code exports nothing and records nothing; the plain Excel needs no code and carries no number", async () => {
    p.clock.t += 20 * MINUTE;
    render(<BagrutPage token={p.token[CARMEL]} />);
    await openTab("التقارير");
    fireEvent.click(await screen.findByRole("button", { name: "Excel مع أرقام الهوية" }));
    const ask = await screen.findByRole("form", { name: "التحقق بخطوتين" });
    fireEvent.click(within(ask).getByRole("button", { name: "إلغاء" }));
    await waitFor(() => expect(screen.queryByRole("form", { name: "التحقق بخطوتين" })).toBeNull());
    expect(calls.filter(c => c.path === "/api/bagrut-reports/export").map(c => c.status)).toEqual([403]);
    expect([downloaded.length, auditActions().includes("bagrut.report.exported"), screen.queryByRole("alert")]).toEqual([0, false, null]);
    fireEvent.click(screen.getByRole("button", { name: "تنزيل Excel" }));
    await waitFor(() => expect(downloaded).toHaveLength(1));
    expect(flat(downloaded[0].rows)).not.toMatch(/000000\d{3}|رقم الهوية/);
    expect(auditActions()).not.toContain("bagrut.report.exported");
  });

  it("the students' cards of the layer are printed one chosen class at a time", async () => {
    render(<BagrutPage token={p.token[CARMEL]} />);
    await openTab("التقارير");
    const print = await screen.findByRole("button", { name: "طباعة بطاقات الطلاب" });
    expect((print as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("بطاقات صف"), { target: { value: "cB" } });
    fireEvent.click(print);
    await waitFor(() => expect(printed).toHaveLength(1));
    const titles = (printed[0].sections || []).map(s => s.title).join("|");
    expect(titles).toContain(S201);
    expect(titles).not.toMatch(/طالب تجريبي 10[12]/);
    expect(printed[0].title).toBe("بطاقات البجروت — يب 02 تجريبي");
  });
});
