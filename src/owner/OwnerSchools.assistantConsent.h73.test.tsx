// @vitest-environment happy-dom
// H7-3a (owner decision H7-ق5) — «المدارس» in the Owner Console records or withdraws a school's consent to the student assistant, against
// a mocked API (test data only): each card shows the state the server reports; a consent asks first and cannot be sent before
// «أُبلغ الأهل» is ticked; a withdrawal asks first; a change asks for the second-factor code when needed and is retried; an older API
// answer without the field shows no control. The server decides everything.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, waitFor } from "@testing-library/react";
import OwnerApp from "./OwnerApp";
import { OWNER_TOKEN_KEY } from "./ownerApi";

type Call = { url: string; method: string; body: Record<string, unknown> | undefined };
let calls: Call[] = [];
let routes: Record<string, (c: Call) => { status: number; body: unknown }> = {};
const json = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body, blob: async () => new Blob(["x"]) }) as unknown as Response;
const VIEW = { ok: true, owner: { accountId: "own_0123456789abcdef", username: "tadris.owner", displayName: "مالك المنصة" }, session: { expiresAt: "2026-11-01T12:00:00.000Z", stepUpValidUntil: null }, recoveryCodesRemaining: 10 };
const NOUR = { schoolId: "sch_00112233445566aa", name: "مدرسة النور", logo: null, teachers: 1, assistantConsent: { state: "absent", recordedAt: "" } };
const AMAL = { schoolId: "sch_00112233445566bb", name: "مدرسة الأمل", logo: null, teachers: 0, assistantConsent: { state: "granted", recordedAt: "2026-12-20T09:00:00.000Z" } };

beforeEach(() => {
  calls = [];
  routes = {
    "GET /api/owner-session": () => ({ status: 200, body: VIEW }),
    "GET /api/owner-schools": () => ({ status: 200, body: { ok: true, schools: [AMAL, NOUR] } }),
    "GET /api/owner-teachers": () => ({ status: 200, body: { ok: true, teachers: [] } })
  };
  sessionStorage.clear();
  sessionStorage.setItem(OWNER_TOKEN_KEY, "owner-tok");
  window.location.hash = "#/owner/schools";
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit = {}) => {
    const c: Call = { url, method: String(init.method || "GET"), body: init.body ? JSON.parse(String(init.body)) : undefined };
    calls.push(c);
    const h = routes[c.method + " " + url];
    if (!h) return json(404, { ok: false, code: "NOT_FOUND", error: "غير موجود." });
    const r = h(c);
    return json(r.status, r.body);
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const open = async () => { render(<OwnerApp />); return screen.findByRole("list", { name: "المدارس" }); };
const consentBox = (name: string) => screen.getByRole("group", { name: "المساعد التعليمي — " + name });
const posted = () => calls.filter(c => c.method === "POST" && c.url === "/api/owner-schools/assistant-consent");

describe("H7-3a — the school's consent to the student assistant in «المدارس»", () => {
  it("each card shows the state the server reports", async () => {
    await open();
    expect(within(consentBox("مدرسة النور")).getByRole("status").textContent).toBe("لم تُسجَّل موافقة المدرسة على المساعد التعليمي بعد.");
    expect(within(consentBox("مدرسة الأمل")).getByRole("status").textContent).toMatch(/^موافقة المدرسة على المساعد التعليمي مسجّلة\. \(/);
    expect(within(consentBox("مدرسة الأمل")).getByRole("button", { name: "سحب موافقة المدرسة" })).toBeTruthy();
  });

  it("a consent asks first and cannot be sent before «أُبلغ الأهل» is ticked; then it is sent with the parents informed", async () => {
    routes["POST /api/owner-schools/assistant-consent"] = c => ({ status: 200, body: { ok: true, schoolId: c.body?.schoolId, assistantConsent: { state: "granted", recordedAt: "2026-12-26T10:00:00.000Z" } } });
    await open();
    fireEvent.click(within(consentBox("مدرسة النور")).getByRole("button", { name: "تسجيل موافقة المدرسة" }));
    const confirm = screen.getByRole("group", { name: "تأكيد موافقة مدرسة النور" });
    const send = within(confirm).getByRole("button", { name: "تأكيد: تسجيل الموافقة" }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    fireEvent.click(send);
    expect(posted()).toEqual([]);
    fireEvent.click(within(confirm).getByRole("checkbox", { name: "أُبلغ الأهل بالمساعد التعليمي" }));
    expect(send.disabled).toBe(false);
    fireEvent.click(send);
    await screen.findByText("سُجّلت موافقة مدرسة النور على المساعد التعليمي.");
    expect(posted().map(c => c.body)).toEqual([{ schoolId: NOUR.schoolId, granted: true, parentsInformed: true }]);
  });

  it("cancel sends nothing; a withdrawal asks first, then sends granted:false", async () => {
    routes["POST /api/owner-schools/assistant-consent"] = c => ({ status: 200, body: { ok: true, schoolId: c.body?.schoolId, assistantConsent: { state: "withdrawn", recordedAt: "2026-12-26T10:00:00.000Z" } } });
    await open();
    fireEvent.click(within(consentBox("مدرسة الأمل")).getByRole("button", { name: "سحب موافقة المدرسة" }));
    fireEvent.click(within(screen.getByRole("group", { name: "تأكيد سحب موافقة مدرسة الأمل" })).getByRole("button", { name: "إلغاء" }));
    expect(posted()).toEqual([]);
    fireEvent.click(within(consentBox("مدرسة الأمل")).getByRole("button", { name: "سحب موافقة المدرسة" }));
    fireEvent.click(within(screen.getByRole("group", { name: "تأكيد سحب موافقة مدرسة الأمل" })).getByRole("button", { name: "تأكيد: سحب الموافقة" }));
    await screen.findByText("سُحبت موافقة مدرسة الأمل على المساعد التعليمي.");
    expect(posted().map(c => c.body)).toEqual([{ schoolId: AMAL.schoolId, granted: false, parentsInformed: false }]);
  });

  it("a step-up is asked for and the same decision retried; a refusal shows the server's message", async () => {
    let n = 0;
    routes["POST /api/owner-schools/assistant-consent"] = c => (++n === 1 ? { status: 403, body: { ok: false, code: "STEP_UP_REQUIRED", error: "تحقق" } } : n === 2 ? { status: 200, body: { ok: true, schoolId: c.body?.schoolId, assistantConsent: { state: "granted", recordedAt: "" } } } : { status: 400, body: { ok: false, code: "ASSISTANT_PARENTS_NOT_INFORMED", error: "تُسجَّل موافقة المدرسة فقط بعد إبلاغ الأهل." } });
    routes["POST /api/owner-session/step-up"] = () => ({ status: 200, body: VIEW });
    await open();
    fireEvent.click(within(consentBox("مدرسة النور")).getByRole("button", { name: "تسجيل موافقة المدرسة" }));
    const confirm = screen.getByRole("group", { name: "تأكيد موافقة مدرسة النور" });
    fireEvent.click(within(confirm).getByRole("checkbox"));
    fireEvent.click(within(confirm).getByRole("button", { name: "تأكيد: تسجيل الموافقة" }));
    const form = await screen.findByRole("form", { name: "التحقق بخطوتين" });
    fireEvent.change(within(form).getByRole("textbox"), { target: { value: "123456" } });
    fireEvent.click(within(form).getByRole("button", { name: "تأكيد" }));
    await screen.findByText("سُجّلت موافقة مدرسة النور على المساعد التعليمي.");
    expect(posted().map(c => c.body)).toEqual([{ schoolId: NOUR.schoolId, granted: true, parentsInformed: true }, { schoolId: NOUR.schoolId, granted: true, parentsInformed: true }]);
    fireEvent.click(within(consentBox("مدرسة النور")).getByRole("button", { name: "تسجيل موافقة المدرسة" }));
    const again = screen.getByRole("group", { name: "تأكيد موافقة مدرسة النور" });
    fireEvent.click(within(again).getByRole("checkbox"));
    fireEvent.click(within(again).getByRole("button", { name: "تأكيد: تسجيل الموافقة" }));
    expect((await screen.findByRole("alert")).textContent).toContain("تُسجَّل موافقة المدرسة فقط بعد إبلاغ الأهل.");
  });

  it("RF1 I6 — after confirming (or cancelling), focus is on the card's status line, never lost to the page; the new state is read there", async () => {
    routes["POST /api/owner-schools/assistant-consent"] = c => ({ status: 200, body: { ok: true, schoolId: c.body?.schoolId, assistantConsent: { state: "granted", recordedAt: "2026-12-26T10:00:00.000Z" } } });
    await open();
    const status = () => within(consentBox("مدرسة النور")).getByRole("status");
    fireEvent.click(within(consentBox("مدرسة النور")).getByRole("button", { name: "تسجيل موافقة المدرسة" }));
    fireEvent.click(within(screen.getByRole("group", { name: "تأكيد موافقة مدرسة النور" })).getByRole("button", { name: "إلغاء" }));
    expect(document.activeElement).toBe(status());
    fireEvent.click(within(consentBox("مدرسة النور")).getByRole("button", { name: "تسجيل موافقة المدرسة" }));
    const confirm = screen.getByRole("group", { name: "تأكيد موافقة مدرسة النور" });
    fireEvent.click(within(confirm).getByRole("checkbox"));
    fireEvent.click(within(confirm).getByRole("button", { name: "تأكيد: تسجيل الموافقة" }));
    expect(document.activeElement).toBe(status());
    expect(document.activeElement).not.toBe(document.body);
    routes["GET /api/owner-schools"] = () => ({ status: 200, body: { ok: true, schools: [AMAL, { ...NOUR, assistantConsent: { state: "granted", recordedAt: "2026-12-26T10:00:00.000Z" } }] } });
    await screen.findByText("سُجّلت موافقة مدرسة النور على المساعد التعليمي.");
    await waitFor(() => expect(status().textContent).toMatch(/^موافقة المدرسة على المساعد التعليمي مسجّلة/));
    expect(document.activeElement).toBe(status());
    expect(status().getAttribute("tabindex")).toBe("-1");   // focusable by the page, not an extra Tab stop
  });

  it("H7-3b N2 — after confirming a WITHDRAWAL (and after cancelling one), focus is on the card's status line, never lost to the page", async () => {
    routes["POST /api/owner-schools/assistant-consent"] = c => ({ status: 200, body: { ok: true, schoolId: c.body?.schoolId, assistantConsent: { state: "withdrawn", recordedAt: "2026-12-26T10:00:00.000Z" } } });
    await open();
    const status = () => within(consentBox("مدرسة الأمل")).getByRole("status");
    // a click does not move focus in the test DOM: each button is focused first, as a keyboard user's would be, so a confirmation
    // that does not move focus leaves it on a removed button (the page), never on the status line by accident
    const press = (button: HTMLElement) => { button.focus(); expect(document.activeElement).toBe(button); fireEvent.click(button); };
    press(within(consentBox("مدرسة الأمل")).getByRole("button", { name: "سحب موافقة المدرسة" }));
    press(within(screen.getByRole("group", { name: "تأكيد سحب موافقة مدرسة الأمل" })).getByRole("button", { name: "إلغاء" }));
    expect(document.activeElement).toBe(status());
    expect(posted()).toEqual([]);
    press(within(consentBox("مدرسة الأمل")).getByRole("button", { name: "سحب موافقة المدرسة" }));
    press(within(screen.getByRole("group", { name: "تأكيد سحب موافقة مدرسة الأمل" })).getByRole("button", { name: "تأكيد: سحب الموافقة" }));
    expect(document.activeElement).toBe(status());
    expect(document.activeElement).not.toBe(document.body);
    await waitFor(() => expect(posted().map(c => c.body)).toEqual([{ schoolId: AMAL.schoolId, granted: false, parentsInformed: false }]));
  });

  it("H7-3b N1 — a DAMAGED record (it does not parse) says the operator must repair it, and offers no action the server would refuse", async () => {
    routes["GET /api/owner-schools"] = () => ({ status: 200, body: { ok: true, schools: [{ ...NOUR, assistantConsent: { state: "damaged", recordedAt: "" } }, AMAL] } });
    await open();
    const box = consentBox("مدرسة النور");
    expect(within(box).getByRole("status").textContent).toBe("سجل موافقة المدرسة تالف، فالمساعد التعليمي مغلق في صفوفها. لا يمكن تسجيل القرار من جديد من هذه اللوحة: يحتاج السجل إصلاحًا من المشغّل.");
    expect(within(box).queryAllByRole("button")).toEqual([]);
    expect(within(box).getByRole("status").textContent).not.toMatch(/سجّل القرار من جديد/);
  });

  it("an unreadable record says so; an older API answer without the field shows no control", async () => {
    routes["GET /api/owner-schools"] = () => ({ status: 200, body: { ok: true, schools: [{ ...NOUR, assistantConsent: { state: "invalid", recordedAt: "" } }, { schoolId: AMAL.schoolId, name: AMAL.name, logo: null, teachers: 0 }] } });
    await open();
    expect(within(consentBox("مدرسة النور")).getByRole("status").textContent).toMatch(/غير مقروء/);
    expect(screen.queryByRole("group", { name: "المساعد التعليمي — مدرسة الأمل" })).toBeNull();
  });
});
