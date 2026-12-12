// @vitest-environment happy-dom
/// <reference types="node" />
// BGR35 — «بجروتي+»: the layer's principal (design record §49), the real page and the owner's card in front of the REAL handlers on the
// in-memory platform (synthetic names only). The owner assigns him and his one-time enrolment code is shown; on his page he passes his
// second factor and reads the layer's counts — no student name, no tab, no grade — and the page asks nothing of the records or the rules.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import BagrutPage from "./BagrutPage";
import OwnerBagrut from "../owner/OwnerBagrut";
import { MINUTE, base32Decode, enterGrade, fx, request, routeFetch, totpAt, type Call, type Platform } from "./testing/bagrutServer";

const { ALIA, DANA, NAMES } = fx;
let p: Platform, cohortId: string, calls: Call[] = [];

/** DANA is made the layer's principal through the owner's route and enrols (this session is then checked). → her TOTP secret. */
async function danaPrincipal(): Promise<Uint8Array> {
  const code = (await request(p, p.owner, "/api/owner-bagrut/add-principal", { cohortId, accountId: DANA }, true)).jsonBody.enrolmentCode as string;
  const start = await request(p, p.token[DANA], "/api/bagrut-mfa/enrol-start", { enrolmentCode: code });
  const secret = base32Decode(String(start.jsonBody.secret));
  expect((await request(p, p.token[DANA], "/api/bagrut-mfa/enrol-confirm", { code: totpAt(secret, p.clock.t) })).status).toBe(200);
  return secret;
}
const studentNames = ["طالب تجريبي 101", "طالب تجريبي 102", "طالب تجريبي 201"];

beforeEach(async () => {
  p = fx.platform();
  ({ cohortId } = await fx.cohortWithCoordinator(p));
  await fx.activateSeedRules(p, cohortId);
  await enterGrade(p, ALIA, cohortId, { scope: "homeroom", classId: "cA" }, "s101", "history.ext1", 88);
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  calls = routeFetch(() => p);
});
afterEach(() => { cleanup(); history.replaceState(null, "", "/"); vi.restoreAllMocks(); });

describe("BGR35 the principal's page", () => {
  it("counts only: the layer's totals and its classes, no student name, no tab; nothing asked of the records or the rules", async () => {
    await danaPrincipal();
    render(<BagrutPage token={p.token[DANA]} />);
    expect(await screen.findByRole("heading", { name: "ملخّص الطبقة" })).toBeTruthy();
    const counts = await screen.findByRole("list", { name: "الطلاب بحسب حالة الشهادة" });
    expect(within(counts).getAllByRole("listitem")[0].textContent).toBe("3كل الطلاب");
    const byClass = screen.getByRole("region", { name: "الحالة بحسب الصف" });
    expect(within(byClass).getAllByRole("row").map(r => r.querySelector("th")?.textContent)).toEqual(["الصف", "يب 01 تجريبي", "يب 02 تجريبي"]);
    for (const name of studentNames) expect(document.body.textContent).not.toContain(name);
    expect(screen.queryByRole("tab")).toBeNull();
    expect(location.hash).toBe("#/bagrut/" + cohortId + "/summary");
    const fold = screen.getByRole("heading", { name: "الطبقة عبر الزمن" }).closest("details") as HTMLDetailsElement;
    fold.open = true;
    fireEvent(fold, new Event("toggle"));
    expect(await within(fold).findByText("لا لقطات بعد.")).toBeTruthy();
    expect(within(fold).queryByRole("button", { name: "احفظ لقطة اليوم" })).toBeNull();
    expect(calls.filter(c => c.path !== "/api/bagrut-scope" && c.path !== "/api/bagrut-reports").map(c => c.path)).toEqual([]);
    expect(calls.filter(c => c.path === "/api/bagrut-reports").map(c => c.status)).toEqual([200, 200]);
  });

  it("a new sign-in passes his second factor first; nothing of the layer is asked before", async () => {
    const secret = await danaPrincipal();
    p.clock.t += 2 * MINUTE;
    const token = p.signIn(DANA);
    render(<BagrutPage token={token} />);
    expect(await screen.findByRole("heading", { name: "التحقق بخطوتين" })).toBeTruthy();
    expect(calls.some(c => c.path === "/api/bagrut-reports")).toBe(false);
    fireEvent.change(screen.getByLabelText("الرمز من تطبيق المصادقة (6 أرقام)"), { target: { value: totpAt(secret, p.clock.t) } });
    fireEvent.click(screen.getByRole("button", { name: "تأكيد" }));
    expect(await screen.findByRole("heading", { name: "ملخّص الطبقة" })).toBeTruthy();
    expect(calls.filter(c => c.path === "/api/bagrut-reports").map(c => c.status)).toEqual([200]);
  });
});

describe("BGR35 the owner assigns a principal", () => {
  it("the card adds him and shows his one-time code; removing him asks first", async () => {
    const routed = globalThis.fetch;
    const teacher = (accountId: string) => ({ accountId, username: "u." + accountId.slice(-2), displayName: NAMES[accountId], status: "active" });
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/owner-teachers") return { ok: true, status: 200, json: async () => ({ ok: true, teachers: [teacher(DANA)] }), headers: new Headers() } as unknown as Response;
      if (url === "/api/owner-schools") return { ok: true, status: 200, json: async () => ({ ok: true, schools: [] }), headers: new Headers() } as unknown as Response;
      return routed(input, init);
    }) as typeof fetch;
    const name = ((await fx.own(p, "", {})).jsonBody.cohorts as Array<{ cohortId: string; label: string }>).find(c => c.cohortId === cohortId)!.label;
    render(<OwnerBagrut token={p.owner} onSignedOut={() => {}} />);
    const card = await screen.findByRole("listitem", { name });
    const form = within(card).getByRole("form", { name: "إضافة مدير إلى «" + name + "»" });
    await within(form).findByRole("option", { name: NAMES[DANA] });
    fireEvent.change(within(form).getByLabelText("المدير"), { target: { value: DANA } });
    fireEvent.click(within(form).getByRole("button", { name: "إضافة المدير" }));
    const issued = await screen.findByRole("group", { name: "رمز تسجيل التحقق بخطوتين" });
    expect(issued.textContent).toContain(NAMES[DANA]);
    const list = await screen.findByRole("list", { name: "مديرو «" + name + "»" });
    expect(list.textContent).toContain(NAMES[DANA]);
    fireEvent.click(within(list).getByRole("button", { name: "إزالة المدير " + NAMES[DANA] + " من «" + name + "»" }));
    const ask = screen.getByRole("group", { name: "تأكيد الإجراء" });
    expect(ask.textContent).toContain("لن يرى أعدادها بعدها");
    fireEvent.click(within(ask).getByRole("button", { name: "تأكيد" }));
    expect(await screen.findByText("أُزيل المدير من الطبقة.")).toBeTruthy();
    expect(calls.filter(c => c.method === "POST").map(c => [c.path, c.status])).toEqual([["/api/owner-bagrut/add-principal", 200], ["/api/owner-bagrut/remove-principal", 200]]);
    expect(((await fx.own(p, "", {})).jsonBody.cohorts as Array<{ cohortId: string; principals: unknown[] }>).find(c => c.cohortId === cohortId)!.principals).toEqual([]);
  });
});
