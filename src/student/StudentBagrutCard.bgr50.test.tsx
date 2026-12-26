// @vitest-environment happy-dom
// BGR50 — «بجروتي+»: the student's card on the screen (docs/enterprise-bagrut-bgr-plan.md §63): the quick look, the countdown and its
// calendar file, the development of the grades, and «ماذا لو؟» — the REAL page against the REAL handlers on the in-memory store.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import StudentBagrutPage from "./StudentBagrut";
import { useStudentBagrut } from "./useStudentBagrut";
import { fx, request, routeFetch, storedRecord, studentToken, type Call, type Json, type Platform } from "../bagrutScreens/testing/bagrutServer";

const { ALIA, CARMEL } = fx;
let p: Platform, cohortId: string, calls: Call[] = [];
const grade = (questionnaire: string, exam: number, extra: Json = {}): Json => ({ kind: "grade.set", questionnaire, status: "graded", exam, magen: null, sessionId: null, ...extra });
async function save(studentId: string, ops: Json[]) {
  const stored = storedRecord(p, cohortId, studentId);
  const r = await request(p, p.token[ALIA], "/api/bagrut-records/save", { cohortId, scope: "homeroom", classId: "cA", students: [{ studentId, expectedRev: stored ? stored.rev : 0, ops }] });
  expect([r.status, ((r.jsonBody.results as Json[])[0] as Json).ok]).toEqual([200, true]);
}
const SESSIONS = [
  { sessionId: "summer", label: "صيف 2026", exams: [{ questionnaire: "ict.ext", date: "2026-06-20" }] },
  { sessionId: "winter", label: "شتاء 2026", exams: [{ questionnaire: "ict.ext", date: "2026-01-25" }] },
  { sessionId: "next", label: "موعد قريب", exams: [{ questionnaire: "ict.alt", date: "2026-12-05" }] }
];
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: fx.T0 });   // 2026-12-02, the platform's own clock
  p = fx.platform();
  ({ cohortId } = await fx.cohortWithCoordinator(p));
  await fx.activateSeedRules(p, cohortId, (seed: Json) => ({ ...seed, tracks: [{ trackId: "ict", labels: { he: "מגמה" }, slots: [{ slotId: "major", labels: { he: "מגמה" }, anyOf: ["ict"] }] }], eligibility: { ...(seed.eligibility as Json), minUnits: 5, schoolItems: [] } }));
  const settings = (await request(p, p.token[CARMEL], "/api/bagrut-rules?cohortId=" + cohortId + "&scope=layer")).jsonBody.settings as Json;
  expect((await request(p, p.token[CARMEL], "/api/bagrut-rules/sessions-save", { cohortId, expectedRev: settings.rev, sessions: SESSIONS })).status).toBe(200);
  await save("s101", [{ kind: "plan.set", trackId: "ict", subjects: ["ict"], schoolItemsDone: [] }, grade("ict.ext", 60, { sessionId: "winter" })]);
  await save("s101", [{ ...grade("ict.ext", 74, { sessionId: "summer" }) }]);
  calls = routeFetch(() => p);
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

function Card({ token }: { token: string }) {
  const b = useStudentBagrut(token);
  return b.card ? <><button onClick={b.reload}>أعد القراءة</button><StudentBagrutPage card={b.card} stale={b.stale} token={token} /></> : null;
}
const asks = () => calls.filter(c => c.path === "/api/student-bagrut-what-if");
async function openWhatIf() {
  render(<Card token={studentToken(p, "s101")} />);
  await screen.findByRole("heading", { level: 1, name: "بطاقتي في البجروت" });
  fireEvent.click(within(screen.getByRole("navigation", { name: "أقسام البطاقة" })).getByText("ماذا لو؟"));
  return screen.findByRole("form", { name: "افتراض علامة" });
}
function assume(form: HTMLElement, questionnaire: string, value: string) {
  fireEvent.change(within(form).getByLabelText("الاستمارة"), { target: { value: questionnaire } });
  fireEvent.change(within(form).getByLabelText("علامة الامتحان المفترضة"), { target: { value } });
  fireEvent.submit(form);
}

describe("BGR50 — the card at a glance", () => {
  it("the counts, the days left, the calendar file, and the development of the grades", async () => {
    render(<Card token={studentToken(p, "s101")} />);
    const glance = await screen.findByRole("region", { name: "نظرة سريعة" });
    expect(document.querySelector("#eb-sbg-whatif form")).toBeNull();                          // «ماذا لو؟» is folded, its form not even there
    expect(within(glance).getAllByRole("listitem").map(li => Array.from(li.children).slice(0, 2).map(c => c.textContent))).toEqual([["مواد نجحت فيها", "0 من 1"], ["استمارات لها علامة", "1 من 2"], ["امتحانك القادم", "بعد 3 أيام"]]);
    expect(glance.querySelectorAll(".is-soon").length).toBe(1);
    const exams = screen.getByRole("region", { name: "امتحاناتي القادمة" });
    expect(exams.querySelector(".eb-sbg-countdown")?.textContent).toBe("بعد 3 أيام");

    let blob: Blob | null = null, name = "";
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: (b: Blob) => { blob = b; return "blob:x"; }, revokeObjectURL: () => undefined }));
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { name = this.download; });
    fireEvent.click(within(exams).getByRole("button", { name: "أضف المواعيد إلى تقويمي" }));
    expect([name, (blob as unknown as Blob).type]).toEqual(["bagrut-exams.ics", "text/calendar;charset=utf-8"]);
    expect(await (blob as unknown as Blob).text()).toContain("DTSTART;VALUE=DATE:20261205");

    const development = screen.getByRole("region", { name: "تطوّر علاماتي" });
    expect(within(within(development).getByRole("list", { name: "امتحانات أعدتها" })).getAllByRole("listitem").map(li => li.textContent)).toEqual([expect.stringContaining("60، ثم 74ارتفعت 14")]);
    expect(Array.from(development.querySelectorAll(".eb-sbg-timeline-when")).map(e => e.textContent)).toEqual(["شتاء 2026 · 25/01/2026", "صيف 2026 · 20/06/2026"]);
  });

  it("the calendar file holds the exams still ahead on the day it is made, not one that passed since the card was read", async () => {
    const settings = (await request(p, p.token[CARMEL], "/api/bagrut-rules?cohortId=" + cohortId + "&scope=layer")).jsonBody.settings as Json;
    await request(p, p.token[CARMEL], "/api/bagrut-rules/sessions-save", { cohortId, expectedRev: settings.rev, sessions: [...SESSIONS, { sessionId: "soon", label: "أقرب", exams: [{ questionnaire: "ict.alt", date: "2026-12-03" }] }] });
    render(<Card token={studentToken(p, "s101")} />);
    const exams = await screen.findByRole("region", { name: "امتحاناتي القادمة" });
    expect(exams.querySelectorAll(".eb-sbg-exam").length).toBe(2);
    vi.setSystemTime(new Date("2026-12-04T09:00:00Z"));
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    let blob: Blob | null = null;
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: (b: Blob) => { blob = b; return "blob:x"; }, revokeObjectURL: () => undefined }));
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    fireEvent.click(within(exams).getByRole("button", { name: "أضف المواعيد إلى تقويمي" }));
    expect((await (blob as unknown as Blob).text()).match(/DTSTART[^\r]*/g)).toEqual(["DTSTART;VALUE=DATE:20261205"]);
  });

  it("BGR60: the calendar file asks the day when it is pressed, not when the page was last drawn", async () => {
    render(<Card token={studentToken(p, "s101")} />);
    const exams = await screen.findByRole("region", { name: "امتحاناتي القادمة" });
    vi.setSystemTime(new Date("2026-12-06T09:00:00Z"));   // the day after the only exam ahead, and nothing told the page
    let blob: Blob | null = null;
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: (b: Blob) => { blob = b; return "blob:x"; }, revokeObjectURL: () => undefined }));
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    fireEvent.click(within(exams).getByRole("button", { name: "أضف المواعيد إلى تقويمي" }));
    expect(await (blob as unknown as Blob).text()).not.toContain("DTSTART");
  });

  it("a page left open past the exam's day no longer lists it", async () => {
    render(<Card token={studentToken(p, "s101")} />);
    await screen.findByRole("region", { name: "نظرة سريعة" });
    vi.setSystemTime(new Date("2026-12-06T09:00:00Z"));
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(screen.getByText("لا موعد امتحان قادم مسجَّل لمكوّن ينقصك.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "أضف المواعيد إلى تقويمي" })).toBeNull();
  });
});

describe("BGR50 — «ماذا لو؟»", () => {
  it("folded and silent until opened; then the server's answer, marked unofficial, and the card and the record as they were", async () => {
    const record = JSON.stringify(storedRecord(p, cohortId, "s101"));
    const form = await openWhatIf();
    expect(asks()).toEqual([]);
    expect(within(form).getAllByRole("option").map(o => (o as HTMLOptionElement).value)).toEqual(["", "ict.ext", "ict.alt"]);
    assume(form, "ict.alt", "٩٠");
    const result = await screen.findByRole("status", { name: "نتيجة الافتراض" });
    await within(result).findByText("نتيجة افتراضية غير رسمية");
    expect(asks().map(c => [c.method, c.status, c.body])).toEqual([["POST", 200, { assume: [{ questionnaire: "ict.alt", grade: 90 }] }]]);
    expect(result.textContent).toContain("حالة الشهادة الآن: ما زال ينقصك");
    expect(within(result).getByRole("list", { name: "المواد التي تتغيّر" }).textContent).toContain("الآن بلا علامة نهائية · مع افتراضك 79 (ناجح)");   // 0.7×74 + 0.3×90 = 78.8
    expect(JSON.stringify(storedRecord(p, cohortId, "s101"))).toBe(record);
    expect(screen.getByRole("region", { name: "نظرة سريعة" }).textContent).toContain("0 من 1");   // the card itself is not touched

    // The same paper again replaces its assumption; removing the last one takes the answer away and asks nothing.
    assume(form, "ict.alt", "10");
    await waitFor(() => expect(result.textContent).toContain("مع افتراضك 55"));
    expect(asks().at(-1)?.body).toEqual({ assume: [{ questionnaire: "ict.alt", grade: 10 }] });
    const sent = asks().length;
    fireEvent.click(screen.getByRole("button", { name: /^إزالة افتراض/ }));
    expect([screen.queryByRole("status", { name: "نتيجة الافتراض" }), asks().length]).toEqual([null, sent]);
  });

  it("no paper, or not a grade 0–100: said, and nothing is sent", async () => {
    const form = await openWhatIf();
    assume(form, "", "80");
    expect(screen.getByRole("alert").textContent).toBe("اختر الاستمارة أولًا.");
    for (const bad of ["", "101", "8.5", "-1", "abc"]) { assume(form, "ict.alt", bad); expect(screen.getByRole("alert").textContent).toBe("اكتب علامة من 0 إلى 100."); }
    expect(asks()).toEqual([]);
  });

  it("an answer that arrives late never stands under another assumption; a failure says so and can be tried again", async () => {
    const form = await openWhatIf();
    const real = globalThis.fetch, held: (() => void)[] = [];
    let mode: "hold" | "fail" | "real" = "hold";
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (mode === "fail") throw new TypeError("offline");
      if (mode === "hold") { const answer = real(input, init); await new Promise<void>(r => held.push(r)); return answer; }
      return real(input, init);
    }) as unknown as typeof fetch;
    assume(form, "ict.alt", "90");
    const result = await screen.findByRole("status", { name: "نتيجة الافتراض" });
    expect(result.textContent).toBe("جارٍ الحساب…");
    mode = "fail";
    assume(form, "ict.alt", "10");
    await within(result).findByText(/تعذّر الحساب الآن/);
    await act(async () => { held.forEach(r => r()); await new Promise(r => setTimeout(r, 0)); });
    expect(result.textContent).toContain("تعذّر الحساب الآن");                               // the late answer for 90 is dropped
    mode = "real";
    fireEvent.click(within(result).getByRole("button", { name: "أعد المحاولة" }));
    await waitFor(() => expect(result.textContent).toContain("مع افتراضك 55"));
  });

  it("a retake that changes nothing says why it may not", async () => {
    const form = await openWhatIf();
    assume(form, "ict.ext", "50");                                                               // the seed keeps the highest
    expect((await screen.findByText(/لا يتغيّر شيء في موادك/)).textContent).toContain("قواعد طبقتك هي التي تحدّد أي محاولة تُحتسب");
  });

  it("an ended session or a card that is gone is said as it is, with nothing to try again", async () => {
    const form = await openWhatIf();
    for (const [status, words] of [[401, "انتهت جلستك"], [404, "لا بطاقة بجروت لك الآن"]] as const) {
      globalThis.fetch = vi.fn(async () => ({ ok: false, status, json: async () => ({ ok: false }) }) as unknown as Response) as unknown as typeof fetch;
      assume(form, "ict.alt", String(status % 100));
      await waitFor(() => expect(screen.getByRole("status", { name: "نتيجة الافتراض" }).textContent).toContain(words));
      expect(screen.queryByRole("button", { name: "أعد المحاولة" })).toBeNull();
    }
  });

  it("a jump moves the keyboard to its section", async () => {
    await openWhatIf();
    expect(document.activeElement).toBe(document.querySelector("#eb-sbg-whatif > summary"));
    fireEvent.click(within(screen.getByRole("navigation", { name: "أقسام البطاقة" })).getByText("امتحاناتي"));
    expect(document.activeElement?.id).toBe("eb-sbg-exams");
  });

  it("a grade the staff enter meanwhile: the re-read card asks again, so «now» is never an old one", async () => {
    const form = await openWhatIf();
    assume(form, "ict.ext", "90");
    const result = await screen.findByRole("status", { name: "نتيجة الافتراض" });
    await within(result).findByText("نتيجة افتراضية غير رسمية");
    await save("s101", [grade("ict.alt", 80)]);
    // Until the server answers for the re-read card, the old «now» is not on the screen.
    const real = globalThis.fetch;
    // The hold exists before the request does: «جارٍ الحساب…» is drawn a moment before the request starts, so a release that waits for it
    // could come first and be lost (the gate failed once on it).
    let release = () => {};
    const held = new Promise<void>(r => { release = r; });
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => { if (String(input).includes("what-if")) await held; return real(input, init); }) as unknown as typeof fetch;
    fireEvent.click(screen.getByRole("button", { name: "أعد القراءة" }));
    await waitFor(() => expect(result.textContent).toBe("جارٍ الحساب…"));
    release();
    await waitFor(() => expect(result.textContent).toContain("الآن 76 · مع افتراضك 87"));   // 0.7×74+24 = 75.8 · 63+24
  });
});
