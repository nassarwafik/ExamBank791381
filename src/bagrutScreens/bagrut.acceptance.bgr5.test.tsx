// @vitest-environment happy-dom
/// <reference types="node" />
// BGR5 — «بجروتي+»: acceptance of the teacher's screens (design record §12, §19). The REAL page runs against the REAL handlers of
// the module on the in-memory blob store (the platform of the API tests: api/tests/fixtures/bagrut-platform.js — synthetic names only).
// The browser's fetch is routed to the handlers, so every screen is answered by the server's own decisions:
//   1. «تعديل المربّي يظهر للمركّز فورًا باسمه ووقته» — the homeroom teacher types a grade in the class table and saves; the coordinator's
//      «آخر التغييرات» shows it with her name and the time, and (already open) shows it on its next silent refresh, with no click;
//   2. the homeroom teacher is offered none of the coordinator's tools — and the server refuses them whatever the screen shows;
//   3. the coordinator's layer opens only after the second factor; a wrong code is only a wrong code (the teacher stays signed in);
//   4. a sensitive action (a revert) asks for a fresh code, is then applied once, and is itself recorded;
//   5. a record that changed since the table was read is NOT overwritten: that student's cells stay typed, with the reason;
//   6. an account with no scope in the module is told so, and the shell's probe answers «not shown» for it.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, within, act } from "@testing-library/react";
import { TEACHER_SESSION_EXPIRED_EVENT } from "../teacherFetch";
import BagrutPage from "./BagrutPage";
import { useBagrutEntry } from "./bagrutEntry";
import { whenText } from "./bagrutText";
import { MINUTE, enterGrade, fx, request, routeFetch, storedRecord, totpAt, type Call, type Json, type Platform } from "./testing/bagrutServer";

const { ALIA, CARMEL, DANA, NAMES, T0 } = fx;

const S101 = "طالب تجريبي 101", S102 = "طالب تجريبي 102", S201 = "طالب تجريبي 201";
const HISTORY_1 = "היסטוריה (הערכה חיצונית) 1";
const cellLabel = (student: string, questionnaire = HISTORY_1) => "علامة " + student + " في «" + questionnaire + "»";

let p: Platform, cohortId: string, secret: Uint8Array;
let calls: Call[] = [];
let expired = 0;
const onExpired = () => { expired++; };

const api = (token: string, path: string, body?: unknown) => request(p, token, path, body);
const record = (studentId: string) => storedRecord(p, cohortId, studentId);
const gradesOf = async (studentId: string) => {
  const r = await api(p.token[CARMEL], "/api/bagrut-records?cohortId=" + cohortId + "&scope=layer&studentId=" + studentId);
  return ((r.jsonBody.record as Json).grades as Record<string, Array<{ exam: number | null; status: string; deleted?: boolean }>>);
};
const liveExam = async (studentId: string, questionnaire: string) => ((await gradesOf(studentId))[questionnaire] || []).filter(a => !a.deleted).map(a => a.exam);

beforeEach(async () => {
  p = fx.platform();
  ({ cohortId, secret } = await fx.cohortWithCoordinator(p));
  await fx.activateSeedRules(p, cohortId);
  expired = 0;
  window.addEventListener(TEACHER_SESSION_EXPIRED_EVENT, onExpired);
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  calls = routeFetch(() => p);
});
afterEach(() => { cleanup(); window.removeEventListener(TEACHER_SESSION_EXPIRED_EVENT, onExpired); vi.useRealTimers(); vi.restoreAllMocks(); });

const tab = (name: string) => screen.getByRole("tab", { name });
const openTab = async (name: string) => { fireEvent.click(await screen.findByRole("tab", { name })); };
const chooseHistory = async () => { fireEvent.change(await screen.findByLabelText("العرض"), { target: { value: "history" } }); };
const type = (label: string, text: string) => fireEvent.change(screen.getByLabelText(label), { target: { value: text } });
/** A code the server would refuse at this instant: none of the codes of the neighbouring time steps. */
const wrongCode = () => { const near = [-30e3, 0, 30e3].map(d => totpAt(secret, p.clock.t + d)); return ["000000", "111111", "222222", "333333"].find(c => !near.includes(c)) as string; };

describe("BGR5 the homeroom teacher's change reaches the coordinator with her name and the time", () => {
  it("typed in the class table and saved → the coordinator's «آخر التغييرات» shows who, when, whom and what", async () => {
    const first = render(<BagrutPage token={p.token[ALIA]} />);
    await chooseHistory();
    type(cellLabel(S101), "88");
    const typedRow = screen.getByLabelText(cellLabel(S101)).closest("tr") as HTMLElement;
    expect(within(typedRow).getByText("ناقص")).toBeTruthy();                                    // one component of three: still no final, never a zero
    expect(screen.queryByText(/بعد الحفظ/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "حفظ العلامات (1)" }));
    expect(await screen.findByText("حُفظت علامات 1 طالب.")).toBeTruthy();
    expect(await liveExam("s101", "history.ext1")).toEqual([88]);
    // the table re-read the server's record: the cell now shows the saved grade, nothing is left typed
    await waitFor(() => expect((screen.getByLabelText(cellLabel(S101)) as HTMLInputElement).value).toBe("88"));
    expect(screen.queryByRole("button", { name: /^حفظ العلامات/ })).toBeNull();
    first.unmount();

    render(<BagrutPage token={p.token[CARMEL]} />);
    await openTab("آخر التغييرات");
    const feed = await screen.findByRole("region", { name: "آخر التغييرات" });
    const row = within(feed).getAllByRole("row")[1];
    expect(within(row).getByText(NAMES[ALIA])).toBeTruthy();                                   // her name
    expect(within(row).getByText(whenText(new Date(T0).toISOString()))).toBeTruthy();          // the time
    expect(within(row).getByText(S101)).toBeTruthy();                                          // the student
    expect(row.textContent).toContain(HISTORY_1);
    expect(row.textContent).toContain("88");
    expect(row.textContent).not.toContain(NAMES[CARMEL]);
  });

  it("an open feed shows a new change on its next silent refresh — no click, no reload", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<BagrutPage token={p.token[CARMEL]} />);
    await openTab("آخر التغييرات");
    expect(await screen.findByText("لا تغييرات بعد.", { exact: false })).toBeTruthy();
    // meanwhile the homeroom teacher saves, through the real route
    p.clock.t += 5 * MINUTE;
    const saved = await enterGrade(p, ALIA, cohortId, { scope: "homeroom", classId: "cA" }, "s102", "history.alt", 71);
    expect((saved.jsonBody.results as Json[])[0]).toMatchObject({ ok: true });
    expect(screen.queryByText(NAMES[ALIA])).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(31e3); });
    const feed = await screen.findByRole("region", { name: "آخر التغييرات" });
    expect(within(feed).getByText(NAMES[ALIA])).toBeTruthy();
    expect(within(feed).getByText(S102)).toBeTruthy();
    expect(within(feed).getByText(whenText(new Date(T0 + 5 * MINUTE).toISOString()))).toBeTruthy();
  });
});

describe("BGR5 the homeroom teacher: her class only, none of the coordinator's tools", () => {
  it("sees her own class and is offered no import, no layer dashboard, no revert, no rule management", async () => {
    await enterGrade(p, ALIA, cohortId, { scope: "homeroom", classId: "cA" }, "s101", "history.ext1", 64);
    render(<BagrutPage token={p.token[ALIA]} />);
    expect(await screen.findByRole("tab", { name: "جدول الصف" })).toBeTruthy();
    // BGR7 adds «تقارير الصف» (her class's report, its print and its Excel file — no identity number, no layer export).
    expect(screen.getAllByRole("tab").map(t => t.textContent)).toEqual(["جدول الصف", "متابعة الصف", "المهام والمواعيد", "الإنذار المبكر", "تقارير الصف", "آخر التغييرات", "القواعد والمواعيد"]);
    expect(screen.queryByRole("tab", { name: "الاستيراد من Excel" })).toBeNull();
    expect(screen.queryByRole("tab", { name: "لوحة الطبقة" })).toBeNull();
    expect(screen.getByText(S101)).toBeTruthy();
    expect(screen.queryByText(S201)).toBeNull();                                               // another homeroom's student
    expect(screen.queryByLabelText("الصف")).toBeNull();                                        // one class: nothing to choose

    fireEvent.click(tab("آخر التغييرات"));
    const feed = await screen.findByRole("region", { name: "آخر التغييرات" });
    expect(within(feed).getByText(S101)).toBeTruthy();
    expect(within(feed).queryByRole("button", { name: /تراجع/ })).toBeNull();
    expect(within(feed).queryByRole("columnheader", { name: "إجراء" })).toBeNull();

    fireEvent.click(tab("القواعد والمواعيد"));
    await waitFor(() => expect(screen.getByRole("tabpanel").textContent).toContain("القواعد"));
    for (const name of [/^نشر/, /^تفعيل/, /مسودة جديدة/, /^تعديل/, /حفظ المواعيد/]) expect(screen.queryByRole("button", { name })).toBeNull();
    expect(expired).toBe(0);
  });

  it("presentation is not protection: the server refuses the coordinator's actions with her token", async () => {
    const change = await enterGrade(p, ALIA, cohortId, { scope: "homeroom", classId: "cA" }, "s101", "history.ext1", 64);
    expect(change.status).toBe(200);
    const feed = await api(p.token[ALIA], "/api/bagrut-history?cohortId=" + cohortId + "&scope=homeroom&classId=cA");
    const changeKey = ((feed.jsonBody.changes as Json[])[0].key) as string;
    const refusals = [
      await api(p.token[ALIA], "/api/bagrut-history/revert", { cohortId, changeKey }),
      await api(p.token[ALIA], "/api/bagrut-records/delete-grade", { cohortId, studentId: "s101", expectedRev: 1, questionnaire: "history.ext1", attemptId: "x" }),
      await api(p.token[ALIA], "/api/bagrut-import/preview", { cohortId, grid: { sheets: [] }, sheetClasses: {} }),
      await api(p.token[ALIA], "/api/bagrut-rules/draft-create", { cohortId }),
      await api(p.token[ALIA], "/api/bagrut-records?cohortId=" + cohortId + "&scope=layer"),
      await api(p.token[ALIA], "/api/bagrut-records?cohortId=" + cohortId + "&scope=homeroom&classId=cB")
    ];
    // the layer and another teacher's class do not exist for her: the server does not even say they are there
    expect(refusals.map(r => [r.status, r.jsonBody.code])).toEqual(Array.from({ length: 6 }, () => [404, "BAGRUT_NOT_FOUND"]));
    expect(await liveExam("s101", "history.ext1")).toEqual([64]);
  });
});

describe("BGR5 the coordinator's second factor", () => {
  it("a new session opens the layer only after the code; a wrong code is only a wrong code", async () => {
    p.clock.t += 2 * MINUTE;
    const token = p.signIn(CARMEL);                                                            // a new sign-in: not checked yet
    render(<BagrutPage token={token} />);
    expect(await screen.findByRole("heading", { name: "التحقق بخطوتين" })).toBeTruthy();
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.queryByText(S101)).toBeNull();                                               // no record before the factor
    expect(calls.some(c => c.path === "/api/bagrut-records")).toBe(false);

    const code = screen.getByLabelText("الرمز من تطبيق المصادقة (6 أرقام)") as HTMLInputElement;
    fireEvent.change(code, { target: { value: wrongCode() } });
    fireEvent.click(screen.getByRole("button", { name: "تأكيد" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(calls.filter(c => c.path === "/api/bagrut-mfa/stepup").map(c => [c.status, c.code])).toEqual([[401, "MFA_CODE_REJECTED"]]);
    expect(expired).toBe(0);                                                                   // still signed in
    expect(screen.queryByRole("tab")).toBeNull();
    expect((screen.getByLabelText("الرمز من تطبيق المصادقة (6 أرقام)") as HTMLInputElement).value).toBe("");   // a code is never kept

    fireEvent.change(screen.getByLabelText("الرمز من تطبيق المصادقة (6 أرقام)"), { target: { value: totpAt(secret, p.clock.t) } });
    fireEvent.click(screen.getByRole("button", { name: "تأكيد" }));
    expect(await screen.findByRole("tab", { name: "لوحة الطبقة" })).toBeTruthy();
    // BGR7 adds «التقارير» (the layer's report, its print, its Excel file and the export with the identity numbers). BGR49 adds «الإنذار المبكر» for both roles.
    expect(screen.getAllByRole("tab").map(t => t.textContent)).toEqual(["لوحة الطبقة", "المهام والمواعيد", "الإنذار المبكر", "الصفوف والعلامات", "التقارير", "آخر التغييرات", "القواعد والمواعيد", "الاستيراد من Excel", "بناء الطبقة"]);
    expect(expired).toBe(0);
  });

  it("a revert after the short window asks for a fresh code, is applied once, and is itself recorded", async () => {
    await enterGrade(p, ALIA, cohortId, { scope: "homeroom", classId: "cA" }, "s101", "history.ext1", 64);
    p.clock.t += 20 * MINUTE;                                                                  // past the ten minutes of a sensitive action
    render(<BagrutPage token={p.token[CARMEL]} />);
    await openTab("آخر التغييرات");
    fireEvent.click(await screen.findByRole("button", { name: /^تراجع عن تغيير/ }));
    const confirm = await screen.findByRole("dialog", { name: "تراجع عن تغيير" });
    fireEvent.click(within(confirm).getByRole("button", { name: "تراجع" }));
    const ask = await screen.findByRole("form", { name: "التحقق بخطوتين" });
    expect(calls.filter(c => c.path === "/api/bagrut-history/revert").map(c => [c.status, c.code])).toEqual([[403, "BAGRUT_STEP_UP_REQUIRED"]]);
    expect(await liveExam("s101", "history.ext1")).toEqual([64]);                              // nothing reverted yet
    fireEvent.change(within(ask).getByLabelText("الرمز من تطبيق المصادقة (6 أرقام)"), { target: { value: totpAt(secret, p.clock.t) } });
    fireEvent.click(within(ask).getByRole("button", { name: "تأكيد" }));
    expect(await screen.findByText("تم التراجع.")).toBeTruthy();
    expect(calls.filter(c => c.path === "/api/bagrut-history/revert").map(c => c.status)).toEqual([403, 200]);
    expect(await liveExam("s101", "history.ext1")).toEqual([]);                                // the grade is gone again: missing, not a zero
    const feed = await screen.findByRole("region", { name: "آخر التغييرات" });
    await waitFor(() => expect(within(feed).getAllByRole("row").length).toBe(3));              // the change and its revert
    expect(within(feed).getAllByRole("row")[1].textContent).toContain(NAMES[CARMEL]);
    expect(expired).toBe(0);
  });
});

describe("BGR5 a cancelled second-factor dialog", () => {
  it("sends the action no second time, changes nothing and shows no error", async () => {
    await enterGrade(p, ALIA, cohortId, { scope: "homeroom", classId: "cA" }, "s101", "history.ext1", 64);
    p.clock.t += 20 * MINUTE;
    render(<BagrutPage token={p.token[CARMEL]} />);
    await openTab("آخر التغييرات");
    fireEvent.click(await screen.findByRole("button", { name: /^تراجع عن تغيير/ }));
    fireEvent.click(within(await screen.findByRole("dialog", { name: "تراجع عن تغيير" })).getByRole("button", { name: "تراجع" }));
    const ask = await screen.findByRole("form", { name: "التحقق بخطوتين" });
    fireEvent.click(within(ask).getByRole("button", { name: "إلغاء" }));
    await waitFor(() => expect(screen.queryByRole("form", { name: "التحقق بخطوتين" })).toBeNull());
    await waitFor(() => expect((screen.getByRole("button", { name: /^تراجع عن تغيير/ }) as HTMLButtonElement).disabled).toBe(false));
    expect(calls.filter(c => c.path === "/api/bagrut-history/revert").map(c => c.status)).toEqual([403]);   // the refused one only
    expect(await liveExam("s101", "history.ext1")).toEqual([64]);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText("تم التراجع.")).toBeNull();
    expect(expired).toBe(0);
  });
});

describe("BGR5 a save never overwrites what changed meanwhile", () => {
  it("the stale student is refused and keeps her typed cell; the other student of the same save is saved", async () => {
    render(<BagrutPage token={p.token[ALIA]} />);
    await chooseHistory();
    // the coordinator enters a grade for 101 after the teacher's table was read
    const other = await enterGrade(p, CARMEL, cohortId, { scope: "layer" }, "s101", "history.ext1", 90);
    expect((other.jsonBody.results as Json[])[0]).toMatchObject({ ok: true });
    type(cellLabel(S101), "40");
    type(cellLabel(S102), "75");
    fireEvent.click(screen.getByRole("button", { name: "حفظ العلامات (2)" }));
    expect(await screen.findByText("لم يُحفظ: تغيّر سجله منذ فتح الجدول")).toBeTruthy();
    expect(await liveExam("s101", "history.ext1")).toEqual([90]);                              // the coordinator's grade stands
    expect(await liveExam("s102", "history.ext1")).toEqual([75]);
    expect((record("s101") as Json).rev).toBe(1);
    // her typed 40 is still there to decide about, over the server's 90
    await waitFor(() => expect((screen.getByLabelText(cellLabel(S101)) as HTMLInputElement).value).toBe("40"));
    expect(screen.getByRole("button", { name: "حفظ العلامات (1)" })).toBeTruthy();
  });

  it("between her save and the table's next read, the cell never shows the old grade and cannot be typed over", async () => {
    await enterGrade(p, ALIA, cohortId, { scope: "homeroom", classId: "cA" }, "s101", "history.ext1", 64);
    render(<BagrutPage token={p.token[ALIA]} />);
    await chooseHistory();
    const cell = () => screen.getByLabelText(cellLabel(S101)) as HTMLInputElement;
    expect(cell().value).toBe("64");
    // from here the table's re-read of the class does not arrive
    const routed = globalThis.fetch;
    const waiting: Array<() => void> = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith("/api/bagrut-records?") && !url.includes("studentId=") && (init?.method || "GET") === "GET") await new Promise<void>(resolve => { waiting.push(resolve); });
      return routed(input, init);
    }) as typeof fetch;
    type(cellLabel(S101), "70");
    fireEvent.click(screen.getByRole("button", { name: "حفظ العلامات (1)" }));
    await waitFor(() => expect(waiting.length).toBe(1));                                       // the save was answered; the re-read is on its way
    expect(await liveExam("s101", "history.ext1")).toEqual([70]);
    expect({ value: cell().value, disabled: cell().disabled }).toEqual({ value: "70", disabled: true });
    globalThis.fetch = routed;
    waiting.forEach(resolve => resolve());
    expect(await screen.findByText("حُفظت علامات 1 طالب.")).toBeTruthy();
    await waitFor(() => expect({ value: cell().value, disabled: cell().disabled }).toEqual({ value: "70", disabled: false }));
    expect(screen.queryByRole("button", { name: /^حفظ العلامات/ })).toBeNull();
  });

  it("a cell typed again while that re-read is on its way is not dropped when it arrives", async () => {
    await enterGrade(p, ALIA, cohortId, { scope: "homeroom", classId: "cA" }, "s101", "history.ext1", 64);
    render(<BagrutPage token={p.token[ALIA]} />);
    await chooseHistory();
    const cell = () => screen.getByLabelText(cellLabel(S101)) as HTMLInputElement;
    const routed = globalThis.fetch;
    const waiting: Array<() => void> = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith("/api/bagrut-records?") && !url.includes("studentId=") && (init?.method || "GET") === "GET") await new Promise<void>(resolve => { waiting.push(resolve); });
      return routed(input, init);
    }) as typeof fetch;
    type(cellLabel(S101), "70");
    fireEvent.click(screen.getByRole("button", { name: "حفظ العلامات (1)" }));
    await waitFor(() => expect(waiting.length).toBe(1));
    // she leaves the table and comes back before the re-read arrived, and corrects the cell
    fireEvent.click(tab("متابعة الصف"));
    fireEvent.click(tab("جدول الصف"));
    await chooseHistory();
    expect({ value: cell().value, disabled: cell().disabled }).toEqual({ value: "70", disabled: false });
    type(cellLabel(S101), "75");
    const reads = () => calls.filter(c => c.method === "GET" && c.path === "/api/bagrut-records").length;
    const before = reads();
    globalThis.fetch = routed;
    waiting.forEach(resolve => resolve());
    await waitFor(() => expect(reads()).toBeGreaterThan(before));                              // the re-read was answered…
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });          // …and the save that waited for it finished
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
    expect(cell().value).toBe("75");                                                           // her correction is still typed
    fireEvent.click(screen.getByRole("button", { name: "حفظ العلامات (1)" }));
    await waitFor(async () => expect(await liveExam("s101", "history.ext1")).toEqual([75]));   // and saved as an edit of the same attempt
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("a cell the screen cannot read blocks the save: nothing is sent, nothing becomes a zero", async () => {
    render(<BagrutPage token={p.token[ALIA]} />);
    await chooseHistory();
    type(cellLabel(S101), "82.5");
    type(cellLabel(S102), "75");
    expect(screen.getByLabelText(cellLabel(S101)).getAttribute("aria-invalid")).toBe("true");
    expect((screen.getByRole("button", { name: /^حفظ العلامات/ }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /^حفظ العلامات/ }));
    expect(calls.some(c => c.method === "POST")).toBe(false);
    expect(record("s101")).toBeNull();
    expect(record("s102")).toBeNull();
  });
});

describe("BGR5 an account with no scope in the module", () => {
  function Probe({ token, enabled = true }: { token: string; enabled?: boolean }) { return <p data-testid="probe">{String(useBagrutEntry(token, enabled))}</p>; }
  it("the page says so, and reads no record", async () => {
    render(<BagrutPage token={p.token[DANA]} />);
    expect(await screen.findByRole("heading", { name: "«بجروتي+» غير مفعَّل لحسابك" })).toBeTruthy();
    expect(calls.some(c => c.path === "/api/bagrut-records")).toBe(false);
    expect(expired).toBe(0);
  });
  it("the shell's probe: shown for a homeroom teacher and a coordinator, not for an account without a scope, a bad token or before the session is ready", async () => {
    for (const [token, shown] of [[p.token[ALIA], "true"], [p.token[CARMEL], "true"], [p.token[DANA], "false"], ["not-a-token", "false"]] as const) {
      const { unmount } = render(<Probe token={token} />);
      await waitFor(() => expect(calls.filter(c => c.path === "/api/bagrut-scope").length).toBeGreaterThan(0));
      await waitFor(() => expect(screen.getByTestId("probe").textContent).toBe(shown));
      calls.length = 0;
      unmount();
    }
    // another session never inherits the answer: the moment the token changes, the old answer is not shown
    const switched = render(<Probe token={p.token[ALIA]} />);
    await waitFor(() => expect(screen.getByTestId("probe").textContent).toBe("true"));
    switched.rerender(<Probe token={p.token[DANA]} />);
    expect(screen.getByTestId("probe").textContent).toBe("false");
    await waitFor(() => expect(calls.filter(c => c.path === "/api/bagrut-scope").length).toBe(2));
    expect(screen.getByTestId("probe").textContent).toBe("false");
    calls.length = 0;
    switched.unmount();
    render(<Probe token={p.token[ALIA]} enabled={false} />);
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByTestId("probe").textContent).toBe("false");
    expect(calls).toEqual([]);
    expect(expired).toBe(0);                                                                   // the quiet probe never signs anyone out
  });
});

describe("BGR23 grades typed and not saved", () => {
  const leaving = () => { const e = new Event("beforeunload", { cancelable: true }) as BeforeUnloadEvent; window.dispatchEvent(e); return e.defaultPrevented; };
  it("closing or reloading the tab asks first while a typed grade is unsaved, and no longer once it is saved", async () => {
    render(<BagrutPage token={p.token[ALIA]} />);
    await chooseHistory();
    expect(leaving()).toBe(false);                                                               // nothing typed: leave freely
    type(cellLabel(S101), "77");
    expect(leaving()).toBe(true);                                                                // typed, not saved: the browser asks
    fireEvent.click(screen.getByRole("button", { name: "حفظ العلامات (1)" }));
    expect(await screen.findByText("حُفظت علامات 1 طالب.")).toBeTruthy();
    await waitFor(() => expect(leaving()).toBe(false));                                          // saved: leave freely again
  });
});
