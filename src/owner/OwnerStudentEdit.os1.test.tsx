// @vitest-environment happy-dom
// Tadris+ OS1 — owner request (2026-12-09): «في صفحة المالك اضف امكانية تعديل للطالب بحيث بالامكان ان يقوم المالك بتغيير تفاصيل او الرقم
// السري للطالب». Against a mocked API (test data only, synthetic 9-digit identities and passwords): «تعديل» on a row of the class
// roster opens the student's names and identity number; saving posts them (and a new password only when one was typed) with the
// profile revision the form opened with; a refused input never reaches the server; the roster reloads after a save.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, waitFor } from "@testing-library/react";
import OwnerClassRoster from "./OwnerClassRoster";
import type { ApiResult } from "./ownerApi";

type Call = { url: string; method: string; body: Record<string, unknown> | undefined };
let calls: Call[] = [];
let roster: unknown[] = [];
const json = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as unknown as Response;
const S1 = "11111111-1111-1111-1111-111111111111", S2 = "22222222-2222-2222-2222-222222222222";
const send = async <T,>(call: () => Promise<ApiResult<T>>, onOk: (data: T) => void) => { const r = await call(); if (r.ok) onOk(r.data); };

beforeEach(() => {
  calls = [];
  roster = [
    { userId: S1, displayName: "ليان سعيد", firstName: "ليان", familyName: "سعيد", identityNumber: "300000001", active: true, archived: false, profileRevision: 2 },
    { userId: S2, displayName: "آدم ناصر الدين", identityNumber: "300000002", active: true, archived: false }   // an older document: display name only
  ];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit = {}) => {
    const c: Call = { url, method: String(init.method || "GET"), body: init.body ? JSON.parse(String(init.body)) : undefined };
    calls.push(c);
    if (c.method === "GET" && url.startsWith("/api/owner-classes/students?classId=cA")) return json(200, { ok: true, classId: "cA", students: roster });
    if (c.method === "POST" && url === "/api/owner-classes/update-student") {
      const b = c.body || {};
      return json(200, { ok: true, passwordChanged: !!b.password, student: { userId: b.userId, firstName: b.firstName, familyName: b.familyName, displayName: b.firstName + " " + b.familyName, identityNumber: b.identityNumber } });
    }
    return json(404, { ok: false, code: "NOT_FOUND", error: "غير موجود." });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const updates = () => calls.filter(c => c.method === "POST" && c.url === "/api/owner-classes/update-student");
const rosterReads = () => calls.filter(c => c.method === "GET").length;

async function openEdit(name: string, onChanged = vi.fn()) {
  render(<OwnerClassRoster token="owner-tok" classId="cA" className="ثاني عشر 1" ownerAccountId="own_1" busy={false} send={send} onChanged={onChanged} />);
  const row = await screen.findByRole("listitem", { name });
  fireEvent.click(within(row).getByRole("button", { name: "تعديل" }));
  return { form: within(row).getByRole("group", { name: "تعديل " + name }), onChanged };
}

describe("OS1 «تعديل الطالب» on the owner's class roster", () => {
  it("opens with the stored names and identity; saves the changed details with the revision it opened with, without a password", async () => {
    const { form, onChanged } = await openEdit("ليان سعيد");
    expect((within(form).getByLabelText("الاسم الشخصي") as HTMLInputElement).value).toBe("ليان");
    expect((within(form).getByLabelText("اسم العائلة") as HTMLInputElement).value).toBe("سعيد");
    expect((within(form).getByLabelText("رقم الهوية (يدخل به الطالب)") as HTMLInputElement).value).toBe("300000001");
    expect((within(form).getByLabelText("كلمة مرور جديدة (اتركها فارغة للإبقاء على الحالية)") as HTMLInputElement).value).toBe("");
    fireEvent.change(within(form).getByLabelText("اسم العائلة"), { target: { value: "سعيدي" } });
    const reads = rosterReads();
    fireEvent.click(within(form).getByRole("button", { name: "حفظ التعديل" }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith("حُفظت بيانات الطالب ليان سعيدي."));
    expect(updates().map(c => c.body)).toEqual([{ classId: "cA", userId: S1, firstName: "ليان", familyName: "سعيدي", identityNumber: "300000001", expectedProfileRevision: 2 }]);
    await waitFor(() => expect(rosterReads()).toBe(reads + 1));   // the roster is read again
    expect(screen.queryByRole("group", { name: "تعديل ليان سعيد" })).toBeNull();
  });

  it("a new password is sent only when typed; the owner may reveal it or take a suggested one", async () => {
    const { form, onChanged } = await openEdit("ليان سعيد");
    const pw = within(form).getByLabelText("كلمة مرور جديدة (اتركها فارغة للإبقاء على الحالية)") as HTMLInputElement;
    expect(pw.type).toBe("password");
    fireEvent.click(within(form).getByRole("button", { name: "اقتراح كلمة مرور" }));
    expect(pw.type).toBe("text");
    expect(pw.value).toMatch(/^[a-zA-Z2-9]{10}$/);
    fireEvent.change(pw, { target: { value: "new-pass-77" } });
    expect(within(form).getByText(/أبلغه بها بنفسك/)).toBeTruthy();
    fireEvent.click(within(form).getByRole("button", { name: "حفظ التعديل" }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith("حُفظت بيانات الطالب ليان سعيد، وكلمة المرور الجديدة تعمل من الآن (القديمة لم تعد تعمل)."));
    expect(updates()[0].body).toMatchObject({ userId: S1, password: "new-pass-77" });
  });

  it("refuses an empty name, an identity that is not 9 digits and a short password, without a request", async () => {
    const { form } = await openEdit("ليان سعيد");
    const save = () => fireEvent.click(within(form).getByRole("button", { name: "حفظ التعديل" }));
    fireEvent.change(within(form).getByLabelText("الاسم الشخصي"), { target: { value: " " } });
    save();
    expect(within(form).getByRole("alert").textContent).toContain("يجب إدخال الاسم الشخصي واسم العائلة.");
    fireEvent.change(within(form).getByLabelText("الاسم الشخصي"), { target: { value: "ليان" } });
    fireEvent.change(within(form).getByLabelText("رقم الهوية (يدخل به الطالب)"), { target: { value: "12345" } });
    save();
    expect(within(form).getByRole("alert").textContent).toContain("رقم الهوية يجب أن يتكوّن من 9 أرقام.");
    fireEvent.change(within(form).getByLabelText("رقم الهوية (يدخل به الطالب)"), { target: { value: "300000001" } });
    fireEvent.change(within(form).getByLabelText("كلمة مرور جديدة (اتركها فارغة للإبقاء على الحالية)"), { target: { value: "12345" } });
    save();
    expect(within(form).getByRole("alert").textContent).toContain("6 محارف على الأقل");
    expect(updates()).toHaveLength(0);
    fireEvent.click(within(form).getByRole("button", { name: "إلغاء" }));
    expect(screen.queryByRole("group", { name: "تعديل ليان سعيد" })).toBeNull();
    expect(updates()).toHaveLength(0);
  });

  it("an older document with the display name only opens split into first name and family name, and sends no revision", async () => {
    const { form } = await openEdit("آدم ناصر الدين");
    expect((within(form).getByLabelText("الاسم الشخصي") as HTMLInputElement).value).toBe("آدم");
    expect((within(form).getByLabelText("اسم العائلة") as HTMLInputElement).value).toBe("ناصر الدين");
    fireEvent.click(within(form).getByRole("button", { name: "حفظ التعديل" }));
    await waitFor(() => expect(updates()).toHaveLength(1));
    expect(updates()[0].body).toEqual({ classId: "cA", userId: S2, firstName: "آدم", familyName: "ناصر الدين", identityNumber: "300000002" });
  });
});
