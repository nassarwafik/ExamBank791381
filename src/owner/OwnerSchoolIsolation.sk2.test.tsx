// @vitest-environment happy-dom
// Tadris+ SK2 (H8-3) — «عزل المدارس» under «المدارس» in the Owner Console, against a mocked API (test data only): the mode and its
// words; turning observe on and off asks first, then the second-factor code when the server wants it, then retries; the read-only list
// of «كان سيُرفض» / «غير معروف» per operation and teacher pair, two schools with the same name told apart by their ids; an unreadable
// mode is said plainly; there is never a button that refuses anything («التطبيق» is a later phase).
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, waitFor } from "@testing-library/react";
import OwnerApp from "./OwnerApp";
import { OWNER_TOKEN_KEY } from "./ownerApi";

type Call = { url: string; method: string; body: Record<string, unknown> | undefined };
let calls: Call[] = [];
let routes: Record<string, (c: Call) => { status: number; body: unknown }> = {};
const json = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body, blob: async () => new Blob(["x"]) }) as unknown as Response;
const VIEW = { ok: true, owner: { accountId: "own_0123456789abcdef", username: "tadris.owner", displayName: "مالك المنصة" }, session: { expiresAt: "2026-11-01T12:00:00.000Z", stepUpValidUntil: null }, recoveryCodesRemaining: 10 };
const A = "sch_00112233445566aa", B = "sch_00112233445566bb";
const ROW = (o: Record<string, unknown>) => ({ fromTeacher: "t_00112233445566aa", toTeacher: "t_00112233445566bb", fromSchool: A, toSchool: B, count: 3, firstAt: "2026-12-20T08:00:00.000Z", lastAt: "2026-12-24T09:30:00.000Z", lastClassId: "cB", fromTeacherName: "سارة التجريبية", toTeacherName: "عمر التجريبي", fromSchoolName: "مدرسة النور", toSchoolName: "مدرسة النور", ...o });
let isolation: { mode: string; state: string; observations: unknown[] };

beforeEach(() => {
  calls = [];
  isolation = { mode: "off", state: "absent", observations: [] };
  routes = {
    "GET /api/owner-session": () => ({ status: 200, body: VIEW }),
    "GET /api/owner-schools": () => ({ status: 200, body: { ok: true, schools: [] } }),
    "GET /api/owner-teachers": () => ({ status: 200, body: { ok: true, teachers: [] } }),
    "GET /api/owner-schools/isolation": () => ({ status: 200, body: { ok: true, updatedAt: "", ...isolation } })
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

const panel = async () => { render(<OwnerApp />); return screen.findByRole("region", { name: "ما سجّلته مراقبة عزل المدارس" }); };
const posted = () => calls.filter(c => c.method === "POST" && c.url === "/api/owner-schools/isolation-mode");

describe("SK2 «عزل المدارس»", () => {
  it("off by default: the words of the mode, no list, and nothing that could refuse", async () => {
    await panel();
    expect(screen.getByRole("heading", { name: "عزل المدارس" })).toBeTruthy();
    expect(screen.getByText("إيقاف: لا يُحسب شيء ولا يُسجَّل. كل عملية تعمل كما اليوم.")).toBeTruthy();
    expect(screen.getByText("في هذه المرحلة لا تُرفض أي عملية بسبب المدرسة. التطبيق مرحلة لاحقة، ويحوّله المالك وحده من لوحته.")).toBeTruthy();
    expect(screen.getByRole("list", { name: "مراحل عزل المدارس" }).querySelector("[aria-current='step']")?.textContent).toBe("إيقاف");
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByRole("button", { name: /تطبيق|تفعيل/ })).toBeNull();
    expect(calls.some(c => c.url === "/api/owner-schools/isolation")).toBe(true);
  });

  it("turning observe on: a confirmation first, then the second-factor code, then the same request again", async () => {
    let n = 0;
    routes["POST /api/owner-schools/isolation-mode"] = () => (++n === 1
      ? { status: 403, body: { ok: false, code: "STEP_UP_REQUIRED", error: "هذا الإجراء يتطلب إدخال رمز التحقق مرة أخرى." } }
      : (isolation = { ...isolation, mode: "observe", state: "ok" }, { status: 200, body: { ok: true, mode: "observe", updatedAt: "2026-12-24T10:00:00.000Z" } }));
    routes["POST /api/owner-session/step-up"] = () => ({ status: 200, body: { ok: true, stepUpValidUntil: "2026-12-24T10:10:00.000Z" } });
    await panel();
    fireEvent.click(screen.getByRole("button", { name: "تشغيل مراقبة عزل المدارس" }));
    expect(posted()).toHaveLength(0);                                   // nothing is sent before the confirmation
    const confirm = screen.getByRole("group", { name: "تأكيد تغيير وضع عزل المدارس" });
    expect(confirm.textContent).toContain("لا تُرفض أي عملية");
    fireEvent.click(within(confirm).getByRole("button", { name: "تأكيد: تشغيل مراقبة عزل المدارس" }));
    const code = await screen.findByRole("textbox");
    fireEvent.change(code, { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "تأكيد" }));
    await screen.findByText("مراقبة: يُسجَّل ما كان سيُرفض بين المدارس، دون أن يُرفض شيء.");
    expect(posted().map(c => c.body)).toEqual([{ mode: "observe" }, { mode: "observe" }]);
    expect(calls.filter(c => c.url === "/api/owner-session/step-up").map(c => c.body)).toEqual([{ code: "123456" }]);
    expect(screen.getByRole("button", { name: "إيقاف مراقبة عزل المدارس" })).toBeTruthy();
  });

  it("turning it off asks first; cancelling sends nothing", async () => {
    isolation = { mode: "observe", state: "ok", observations: [] };
    routes["POST /api/owner-schools/isolation-mode"] = () => ({ status: 200, body: { ok: true, mode: "off", updatedAt: "" } });
    await panel();
    fireEvent.click(screen.getByRole("button", { name: "إيقاف مراقبة عزل المدارس" }));
    fireEvent.click(within(screen.getByRole("group", { name: "تأكيد تغيير وضع عزل المدارس" })).getByRole("button", { name: "إلغاء" }));
    expect(posted()).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "إيقاف مراقبة عزل المدارس" }));
    fireEvent.click(screen.getByRole("button", { name: "تأكيد: إيقاف مراقبة عزل المدارس" }));
    await screen.findByText("إيقاف: لا يُحسب شيء ولا يُسجَّل. كل عملية تعمل كما اليوم.");
    expect(posted().map(c => c.body)).toEqual([{ mode: "off" }]);
  });

  it("the list: per operation and teacher pair, «كان سيُرفض» and «غير معروف», counts and the last time; two schools with one name told apart", async () => {
    isolation = { mode: "observe", state: "ok", observations: [
      ROW({ operation: "shared-enrollment", outcome: "would-refuse" }),
      ROW({ operation: "class-transfer", outcome: "unknown", toSchool: "unknown", toSchoolName: "", count: 1 })
    ] };
    const region = await panel();
    expect(region.textContent).toContain("كان سيُرفض: 3 مرة بين مدرستين مختلفتين.");
    expect(region.textContent).toContain("غير معروف: 1 مرة.");
    const table = screen.getByRole("table", { name: "ما كان سيُرفض بين المدارس" });
    // on a phone the table scrolls inside a named region that the keyboard reaches (axe scrollable-region-focusable)
    const scroller = screen.getByRole("region", { name: "جدول ما كان سيُرفض بين المدارس" });
    expect(scroller.getAttribute("tabindex")).toBe("0");
    expect(scroller.contains(table)).toBe(true);
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain("تسجيل طالب في صف معلم آخر");
    expect(rows[0].textContent).toContain("سارة التجريبية");
    expect(rows[0].textContent).toContain("مدرسة النور (66aa)");     // the same name: the end of the id tells them apart
    expect(rows[0].textContent).toContain("مدرسة النور (66bb)");
    expect(rows[0].textContent).toContain("كان سيُرفض");
    expect(rows[0].textContent).toContain("3 مرة");
    expect(rows[1].textContent).toContain("نقل صف إلى معلم آخر");
    expect(rows[1].textContent).toContain("بلا مدرسة معروفة");
    expect(rows[1].textContent).toContain("غير معروف");
    expect(screen.queryByRole("button", { name: /حذف|مسح/ })).toBeNull();   // read only
  });

  it("an unreadable mode is said plainly: treated as off, nothing recorded", async () => {
    isolation = { mode: "off", state: "invalid", observations: [] };
    await panel();
    expect(screen.getByText("إعداد عزل المدارس على الخادم غير صالح، فيُعامل كأنه إيقاف ولا يُسجَّل شيء. اختر الوضع من جديد.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "تشغيل مراقبة عزل المدارس" })).toBeTruthy();
  });

  it("a refused switch shows the server's words; a 401 signs out", async () => {
    routes["POST /api/owner-schools/isolation-mode"] = () => ({ status: 503, body: { ok: false, code: "AUDIT_UNAVAILABLE", error: "تعذّر تسجيل العملية، فلم تُنفَّذ. أعد المحاولة." } });
    await panel();
    fireEvent.click(screen.getByRole("button", { name: "تشغيل مراقبة عزل المدارس" }));
    fireEvent.click(screen.getByRole("button", { name: "تأكيد: تشغيل مراقبة عزل المدارس" }));
    expect((await screen.findByRole("alert")).textContent).toContain("تعذّر تسجيل العملية، فلم تُنفَّذ.");
    expect(screen.getByText("إيقاف: لا يُحسب شيء ولا يُسجَّل. كل عملية تعمل كما اليوم.")).toBeTruthy();
    routes["GET /api/owner-schools/isolation"] = () => ({ status: 401, body: { ok: false, code: "OWNER_SESSION_REQUIRED", error: "x" } });
    cleanup();
    render(<OwnerApp />);
    await waitFor(() => expect(sessionStorage.getItem(OWNER_TOKEN_KEY)).toBeNull());
  });
});
