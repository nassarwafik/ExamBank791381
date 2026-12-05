// @vitest-environment happy-dom
/// <reference types="node" />
// TV1 — «تطوعي+» in the Owner Console (#/owner/volunteer) against the REAL owner route of the module on the in-memory platform
// (src/volunteerScreens/testing/volunteerServer.ts; synthetic names only). The lists of teachers and schools are the console's other
// routes, answered here from the platform's own accounts. Proven: one center per school (a school with a center is not offered again);
// a class is added with its grade; adding an officer shows the one-time enrolment code ONCE and keeps it nowhere on screen afterwards;
// a change after the short window asks for the owner's second factor and is then retried; removing asks first; a 401 signs out.
import { createRequire } from "node:module";
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, waitFor } from "@testing-library/react";
import OwnerVolunteer from "./OwnerVolunteer";
import { defaultSchoolYear, yearProblem } from "./ownerVolunteerYear";
import { isOwnerLocation, ownerSectionHash, ownerViewFromHash } from "./ownerRoute";
import { fx, request, type Json, type Platform } from "../volunteerScreens/testing/volunteerServer";

const { OFFI, ALIA, BASIL, EMAD, DANA, NAMES, SCHOOL, OTHER_SCHOOL } = fx;
const { ownerSessionName } = createRequire(import.meta.url)("../../api/src/lib/identity/owner-store.js") as { ownerSessionName: (sid: string) => string };
const STALE_SID = "d".repeat(32);
const teacher = (accountId: string) => ({ accountId, username: "u." + accountId.slice(-2), displayName: NAMES[accountId], fullName: "", email: "", phone: "", subjects: [], notes: "", organizationId: "default", status: "active", hasPassword: true, invitation: null, createdAt: "", updatedAt: "", lastLoginAt: "", schoolId: SCHOOL });

let p: Platform;
let calls: Array<{ method: string; url: string; status: number; code: string; body: Json | null }> = [];
let unauthorized = false;
const onSignedOut = vi.fn();
const centers = async () => (await request(p, p.owner.fresh, "/api/owner-volunteer", undefined, "owner")).jsonBody.centers as Array<{ centerId: string; label: string; classes: Json[]; officers: Json[] }>;

beforeEach(() => {
  p = fx.platform();
  calls = []; unauthorized = false; onSignedOut.mockReset();
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(input), method = String(init.method || "GET").toUpperCase();
    const body = init.body ? (JSON.parse(String(init.body)) as Json) : null;
    const token = (init.headers as Record<string, string>)["x-owner-token"] || "";
    let r: { status: number; jsonBody: Json };
    if (unauthorized) r = { status: 401, jsonBody: { ok: false, code: "UNAUTHORIZED", error: "انتهت الجلسة." } };
    else if (url === "/api/owner-teachers") r = { status: 200, jsonBody: { ok: true, teachers: [OFFI, ALIA, BASIL, EMAD, DANA].map(teacher) } };
    else if (url === "/api/owner-schools") r = { status: 200, jsonBody: { ok: true, schools: [{ schoolId: SCHOOL, name: "مدرسة تجريبية", logo: null, teachers: 5 }, { schoolId: OTHER_SCHOOL, name: "مدرسة تجريبية أخرى", logo: null, teachers: 0 }] } };
    else if (url === "/api/owner-session/step-up") {
      // the console's own route (not this module's): a correct code refreshes the session's step-up, as the real one does
      if (body && body.code === "123456") { p.mem.setJson(ownerSessionName(STALE_SID), { ...p.mem.getJson(ownerSessionName(STALE_SID)), stepUpAtMs: p.clock.t }); r = { status: 200, jsonBody: { ok: true } }; }
      else r = { status: 401, jsonBody: { ok: false, code: "TOTP_INVALID", error: "رمز غير صحيح." } };
    } else r = await request(p, token, url, body === null ? undefined : body, "owner");
    calls.push({ method, url, status: r.status, code: String(r.jsonBody.code || ""), body });
    return { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => JSON.parse(JSON.stringify(r.jsonBody)) } as unknown as Response;
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const mount = (which: "fresh" | "stale" = "fresh") => render(<OwnerVolunteer token={p.owner[which]} onSignedOut={onSignedOut} />);
async function createCenter(label = "مركز التطوع التجريبي") {
  fireEvent.click(await screen.findByRole("button", { name: "مركز تطوع جديد" }));
  const form = screen.getByRole("form", { name: "مركز تطوع جديد" });
  await waitFor(() => expect(within(form).getAllByRole("option").length).toBeGreaterThan(1));
  fireEvent.change(within(form).getByLabelText("المدرسة"), { target: { value: SCHOOL } });
  fireEvent.change(within(form).getByLabelText("اسم المركز"), { target: { value: label } });
  fireEvent.click(within(form).getByRole("button", { name: "إنشاء المركز" }));
  return screen.findByRole("listitem", { name: label });
}

describe("TV1 the owner's «تطوعي+» section", () => {
  it("has its own address in the console, and no deeper one", () => {
    expect(ownerSectionHash("volunteer")).toBe("#/owner/volunteer");
    expect(isOwnerLocation("#/owner/volunteer")).toBe(true);
    expect(ownerViewFromHash("#/owner/volunteer")).toBe("volunteer");
    expect(isOwnerLocation("#/owner/volunteer/vc_0011223344556677")).toBe(false);
  });

  it("the school year: the default is the year that holds today; a bad one is not sent", () => {
    expect(defaultSchoolYear(new Date(2026, 11, 5))).toEqual({ label: "2026-2027", startsOn: "2026-09-01", endsOn: "2027-06-30" });
    expect(defaultSchoolYear(new Date(2027, 2, 1)).label).toBe("2026-2027");
    expect(yearProblem({ label: "x", startsOn: "2027-06-30", endsOn: "2026-09-01" })).toMatch(/بعد البداية/);
    expect(yearProblem({ label: "x", startsOn: "2026-01-01", endsOn: "2027-06-30" })).toMatch(/أطول/);
  });

  it("a center per school: created, then the school is no longer offered; classes added with their grade", async () => {
    mount();
    expect(await screen.findByText(/لا توجد مراكز تطوع بعد/)).toBeTruthy();
    const card = await createCenter();
    expect((await centers()).map(c => c.label)).toEqual(["مركز التطوع التجريبي"]);
    fireEvent.click(screen.getByRole("button", { name: "مركز تطوع جديد" }));
    const options = within(screen.getByRole("form", { name: "مركز تطوع جديد" })).getAllByRole("option").map(o => o.textContent);
    expect(options).not.toContain("مدرسة تجريبية");
    expect(options).toContain("مدرسة تجريبية أخرى");
    fireEvent.click(within(screen.getByRole("form", { name: "مركز تطوع جديد" })).getByRole("button", { name: "إلغاء" }));

    fireEvent.click(within(card).getByRole("button", { name: "إضافة صفوف" }));
    const picker = await screen.findByRole("form", { name: "إضافة صفوف إلى «مركز التطوع التجريبي»" });
    fireEvent.click(await within(picker).findByRole("checkbox", { name: /عاشر 1 تجريبي/ }));
    fireEvent.click(within(picker).getByRole("checkbox", { name: /حادي عشر 1 تجريبي/ }));
    fireEvent.change(within(picker).getByLabelText("طبقة حادي عشر 1 تجريبي"), { target: { value: "11" } });
    fireEvent.click(within(picker).getByRole("button", { name: "إضافة (2)" }));
    expect(await screen.findByText("أُضيفت الصفوف إلى المركز.")).toBeTruthy();
    const stored = (await centers())[0].classes as Array<{ classId: string; gradeLevel: number }>;
    expect(stored.map(c => [c.classId, c.gradeLevel]).sort()).toEqual([["cA", 10], ["cB", 11]]);
  });

  it("adding an officer shows the one-time enrolment code ONCE; removing asks first", async () => {
    mount();
    const card = await createCenter();
    const form = within(card).getByRole("form", { name: "إضافة مسؤول تطوع إلى «مركز التطوع التجريبي»" });
    fireEvent.change(within(form).getByLabelText("مسؤول التطوع"), { target: { value: OFFI } });
    fireEvent.click(within(form).getByRole("button", { name: "إضافة المسؤول" }));
    const secretBox = await screen.findByRole("group", { name: "رمز تسجيل التحقق بخطوتين" });
    const code = within(secretBox).getByText((_, el) => el?.tagName === "CODE").textContent || "";
    expect(code.length).toBeGreaterThan(8);
    fireEvent.click(within(secretBox).getByRole("button", { name: "سلّمتُ الرمز، أخفِه" }));
    expect(document.body.textContent).not.toContain(code);
    const officerCard = await screen.findByRole("listitem", { name: "مركز التطوع التجريبي" });
    expect(within(officerCard).getByText("لم يسجّل التحقق بخطوتين بعد")).toBeTruthy();

    const removals = () => calls.filter(c => c.url === "/api/owner-volunteer/remove-officer").length;
    fireEvent.click(within(officerCard).getByRole("button", { name: "إزالة مسؤول التطوع " + NAMES[OFFI] + " من «مركز التطوع التجريبي»" }));
    expect(removals()).toBe(0);
    fireEvent.click(within(screen.getByRole("group", { name: "تأكيد الإجراء" })).getByRole("button", { name: "تأكيد" }));
    expect(await screen.findByText("أُزيل مسؤول التطوع من المركز.")).toBeTruthy();
    expect(removals()).toBe(1);
    expect((await centers())[0].officers).toEqual([]);
  });

  it("a change after the short window asks for the owner's second factor and is then retried; a 401 signs out", async () => {
    await request(p, p.owner.fresh, "/api/owner-volunteer/create", { schoolId: SCHOOL, label: "مركز قائم", year: fx.YEAR }, "owner");
    mount("stale");
    const card = await screen.findByRole("listitem", { name: "مركز قائم" });
    fireEvent.click(within(card).getByRole("button", { name: "تعديل الاسم" }));
    fireEvent.change(within(card).getByLabelText("الاسم الجديد"), { target: { value: "مركز بعد التعديل" } });
    fireEvent.click(within(card).getByRole("button", { name: "حفظ الاسم" }));
    const code = await screen.findByLabelText(/رمز/, { selector: "input" });
    fireEvent.change(code, { target: { value: "123456" } });
    fireEvent.submit(code.closest("form") as HTMLFormElement);
    expect(await screen.findByText("حُفظ اسم المركز.")).toBeTruthy();
    expect(calls.filter(c => c.url === "/api/owner-volunteer/rename").map(c => c.code)).toEqual(["STEP_UP_REQUIRED", ""]);
    expect((await centers())[0].label).toBe("مركز بعد التعديل");
    unauthorized = true;
    cleanup();
    mount();
    await waitFor(() => expect(onSignedOut).toHaveBeenCalled());
  });
});
