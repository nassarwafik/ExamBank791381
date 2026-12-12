// @vitest-environment happy-dom
/// <reference types="node" />
// BGR5 — «بجروتي+» in the Owner Console (#/owner/bagrut) against the REAL owner route of the module on the in-memory platform
// (src/bagrutScreens/testing/bagrutServer.ts; synthetic names only). The lists of teachers, schools and classes are the console's other routes, answered
// here by the platform's own accounts. Proven: a layer is created; a homeroom class is a class of a console teacher; adding a coordinator
// shows the one-time enrolment code ONCE and keeps it nowhere; a change after the short window asks for the owner's second factor and
// is then retried; removing asks first; a 401 signs the owner out; the owner reads no grade here.
import { createRequire } from "node:module";
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, waitFor } from "@testing-library/react";
import OwnerBagrut from "./OwnerBagrut";
import { isOwnerLocation, ownerSectionHash, ownerViewFromHash } from "./ownerRoute";
import { fx, request, type Json, type Platform } from "../bagrutScreens/testing/bagrutServer";

const { ALIA, BASIL, CARMEL, DANA, NAMES } = fx;
const { ownerSessionName } = createRequire(import.meta.url)("../../api/src/lib/identity/owner-store.js") as { ownerSessionName: (sid: string) => string };
const SID = "c".repeat(32);
const HOUR = 3600e3;
const teacher = (accountId: string) => ({ accountId, username: "u." + accountId.slice(-2), displayName: NAMES[accountId], fullName: "", email: "", phone: "", subjects: [], notes: "", organizationId: "default", status: "active", hasPassword: true, invitation: null, createdAt: "", updatedAt: "", lastLoginAt: "" });
const CLASSES: Record<string, Json[]> = {
  [ALIA]: [{ classId: "cA", name: "يب 01 تجريبي", grade: "12", schoolYear: "2027", status: "active", studentCount: 2, programCodes: [], createdAt: "", archivedAt: "" }, { classId: "cOld", name: "صف مؤرشف", grade: "12", schoolYear: "2020", status: "archived", studentCount: 0, programCodes: [], createdAt: "", archivedAt: "x" }],
  [BASIL]: [{ classId: "cB", name: "يب 02 تجريبي", grade: "12", schoolYear: "2027", status: "active", studentCount: 1, programCodes: [], createdAt: "", archivedAt: "" }]
};

let p: Platform;
let calls: Array<{ method: string; url: string; status: number; code: string; body: Json | null }> = [];
let unauthorized = false;
const onSignedOut = vi.fn();
const cohorts = async () => (await request(p, p.owner, "/api/owner-bagrut", undefined, true)).jsonBody.cohorts as Array<{ cohortId: string; label: string; graduationYear: number; homerooms: Json[]; coordinators: Json[] }>;
const posts = (action: string) => calls.filter(c => c.method === "POST" && c.url === "/api/owner-bagrut/" + action);

beforeEach(() => {
  p = fx.platform();
  calls = []; unauthorized = false; onSignedOut.mockReset();
  sessionStorage.clear(); localStorage.clear();
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(input), method = String(init.method || "GET").toUpperCase();
    const body = init.body ? (JSON.parse(String(init.body)) as Json) : null;
    const token = (init.headers as Record<string, string>)["x-owner-token"] || "";
    let r: { status: number; jsonBody: Json };
    if (unauthorized) r = { status: 401, jsonBody: { ok: false, code: "UNAUTHORIZED", error: "انتهت الجلسة." } };
    else if (url === "/api/owner-teachers") r = { status: 200, jsonBody: { ok: true, teachers: [...[ALIA, BASIL, CARMEL, DANA].map(teacher), { ...teacher(ALIA), accountId: "t_legacy", displayName: "الحساب المستورد" }] } };
    else if (url === "/api/owner-schools") r = { status: 200, jsonBody: { ok: true, schools: [] } };
    else if (url.startsWith("/api/owner-classes?accountId=")) r = { status: 200, jsonBody: { ok: true, accountId: "", classes: CLASSES[decodeURIComponent(url.split("=")[1])] || [] } };
    else if (url === "/api/owner-session/step-up") {
      // the console's own route (not this module's): a correct code refreshes the session's step-up, as the real one does
      if (body && body.code === "123456") { p.mem.setJson(ownerSessionName(SID), { ...p.mem.getJson(ownerSessionName(SID)), stepUpAtMs: p.clock.t }); r = { status: 200, jsonBody: { ok: true } }; }
      else r = { status: 401, jsonBody: { ok: false, code: "TOTP_INVALID", error: "رمز غير صحيح." } };
    } else r = await request(p, token, url, body === null ? undefined : body, true);
    calls.push({ method, url, status: r.status, code: String(r.jsonBody.code || ""), body });
    return { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => JSON.parse(JSON.stringify(r.jsonBody)) } as unknown as Response;
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const mount = () => render(<OwnerBagrut token={p.owner} onSignedOut={onSignedOut} />);
async function createLayer(label = "طبقة تجريبية 2027") {
  fireEvent.click(await screen.findByRole("button", { name: "طبقة جديدة" }));
  const form = screen.getByRole("form", { name: "طبقة جديدة" });
  fireEvent.change(within(form).getByLabelText("اسم الطبقة"), { target: { value: label } });
  fireEvent.change(within(form).getByLabelText("سنة التخرّج"), { target: { value: "2027" } });
  fireEvent.click(within(form).getByRole("button", { name: "إنشاء الطبقة" }));
  return screen.findByRole("listitem", { name: label });
}

describe("BGR5 the owner's «بجروتي+» section", () => {
  it("has its own address in the console", () => {
    expect(ownerSectionHash("bagrut")).toBe("#/owner/bagrut");
    expect(isOwnerLocation("#/owner/bagrut")).toBe(true);
    expect(ownerViewFromHash("#/owner/bagrut")).toBe("bagrut");
    expect(isOwnerLocation("#/owner/bagrut/bc_0011223344556677")).toBe(false);                 // no deeper address: nothing of a layer is in a URL
  });

  it("nothing exists until the owner creates a layer; a bad year is not sent", async () => {
    mount();
    expect(await screen.findByText(/لا توجد طبقات بعد/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "طبقة جديدة" }));
    const form = screen.getByRole("form", { name: "طبقة جديدة" });
    fireEvent.change(within(form).getByLabelText("اسم الطبقة"), { target: { value: "طبقة تجريبية 2027" } });
    fireEvent.change(within(form).getByLabelText("سنة التخرّج"), { target: { value: "27" } });
    fireEvent.click(within(form).getByRole("button", { name: "إنشاء الطبقة" }));
    expect((await screen.findByRole("alert")).textContent).toContain("سنة التخرّج غير صالحة");
    expect(posts("create")).toEqual([]);
    fireEvent.change(within(form).getByLabelText("سنة التخرّج"), { target: { value: "2027" } });
    fireEvent.click(within(form).getByRole("button", { name: "إنشاء الطبقة" }));
    const card = await screen.findByRole("listitem", { name: "طبقة تجريبية 2027" });
    expect(card.textContent).toContain("2027");
    expect((await cohorts()).map(c => [c.label, c.graduationYear])).toEqual([["طبقة تجريبية 2027", 2027]]);
  });

  it("a homeroom class is an active class of a console teacher; the coordinator's enrolment code is shown once and kept nowhere", async () => {
    mount();
    const card = await createLayer();
    // only console accounts are offered (never the imported workspace account)
    const teacherSelect = within(card).getByLabelText("المربّي") as HTMLSelectElement;
    expect(Array.from(teacherSelect.options).map(o => o.textContent)).toEqual(["اختر المعلّم", NAMES[ALIA], NAMES[BASIL], NAMES[CARMEL], NAMES[DANA]]);
    fireEvent.change(teacherSelect, { target: { value: ALIA } });
    const classSelect = within(card).getByLabelText("صفّه التربوي") as HTMLSelectElement;
    await waitFor(() => expect(Array.from(classSelect.options).map(o => o.textContent)).toEqual(["اختر الصف", "يب 01 تجريبي"]));   // the archived class is not offered
    fireEvent.change(classSelect, { target: { value: "cA" } });
    fireEvent.click(within(card).getByRole("button", { name: "إضافة الصف" }));
    expect(await screen.findByText("أُضيف الصف التربوي.")).toBeTruthy();
    const rooms = await screen.findByRole("list", { name: "الصفوف التربوية في «طبقة تجريبية 2027»" });
    expect(rooms.textContent).toContain("يب 01 تجريبي");
    expect(rooms.textContent).toContain("المربّي: " + NAMES[ALIA]);

    fireEvent.change(within(screen.getByRole("listitem", { name: "طبقة تجريبية 2027" })).getByLabelText("المركّز"), { target: { value: CARMEL } });
    fireEvent.click(within(screen.getByRole("listitem", { name: "طبقة تجريبية 2027" })).getByRole("button", { name: "إضافة المركّز" }));
    const issued = await screen.findByRole("group", { name: "رمز تسجيل التحقق بخطوتين" });
    const code = (issued.querySelector("code") as HTMLElement).textContent || "";
    expect(code.length).toBeGreaterThanOrEqual(8);
    expect(issued.textContent).toContain(NAMES[CARMEL]);
    expect(issued.textContent).toContain("مرة واحدة");
    const people = await screen.findByRole("list", { name: "مركّزو «طبقة تجريبية 2027»" });
    expect(people.textContent).toContain(NAMES[CARMEL]);
    expect(people.textContent).toContain("لم يسجّل التحقق بخطوتين بعد");
    // kept nowhere: not in browser storage, not in the address, and gone for good once dismissed
    expect(JSON.stringify({ ...sessionStorage }) + JSON.stringify({ ...localStorage }) + window.location.href).not.toContain(code);
    fireEvent.click(within(issued).getByRole("button", { name: "سلّمتُ الرمز، أخفِه" }));
    expect(screen.queryByRole("group", { name: "رمز تسجيل التحقق بخطوتين" })).toBeNull();
    expect(document.body.textContent).not.toContain(code);
    cleanup();
    mount();
    await screen.findByRole("listitem", { name: "طبقة تجريبية 2027" });
    expect(document.body.textContent).not.toContain(code);                                     // the server never answers it again
    const stored = (await cohorts())[0];
    expect(stored.homerooms.map(h => h.classId)).toEqual(["cA"]);
    expect(stored.coordinators.map(c => c.accountId)).toEqual([CARMEL]);
  });

  it("a change after the short window asks for the owner's second factor, then is retried once", async () => {
    mount();
    const card = await createLayer();
    p.clock.t += HOUR;                                                                         // the step-up has run out
    fireEvent.click(within(card).getByRole("button", { name: "تعديل الاسم" }));
    const rename = screen.getByRole("form", { name: "تعديل اسم «طبقة تجريبية 2027»" });
    fireEvent.change(within(rename).getByLabelText("الاسم الجديد"), { target: { value: "طبقة الخرّيجين التجريبية" } });
    fireEvent.click(within(rename).getByRole("button", { name: "حفظ الاسم" }));
    const prompt = await screen.findByRole("form", { name: "التحقق بخطوتين" });
    expect(posts("rename").map(c => [c.status, c.code])).toEqual([[403, "STEP_UP_REQUIRED"]]);
    expect((await cohorts())[0].label).toBe("طبقة تجريبية 2027");                               // nothing changed before the code
    fireEvent.change(within(prompt).getByRole("textbox"), { target: { value: "123456" } });
    fireEvent.click(within(prompt).getByRole("button", { name: "تأكيد" }));
    expect(await screen.findByText("حُفظ اسم الطبقة.")).toBeTruthy();
    expect(posts("rename").map(c => c.status)).toEqual([403, 200]);
    expect((await cohorts())[0].label).toBe("طبقة الخرّيجين التجريبية");
    expect(onSignedOut).not.toHaveBeenCalled();
  });

  it("removing a coordinator or a class asks first; «إعادة ضبط» answers a new code", async () => {
    const cohortId = ((await fx.own(p, "create", { label: "طبقة تجريبية 2027", graduationYear: 2027 })).jsonBody.cohort as Json).cohortId as string;
    await fx.own(p, "add-homeroom", { cohortId, classId: "cA" });
    const first = (await fx.own(p, "add-coordinator", { cohortId, accountId: CARMEL })).jsonBody.enrolmentCode as string;
    mount();
    const card = await screen.findByRole("listitem", { name: "طبقة تجريبية 2027" });
    fireEvent.click(within(card).getByRole("button", { name: "إعادة ضبط التحقق بخطوتين لـ" + NAMES[CARMEL] }));
    expect(posts("reset-mfa")).toEqual([]);                                                    // asked first
    fireEvent.click(within(screen.getByRole("group", { name: "تأكيد الإجراء" })).getByRole("button", { name: "تأكيد" }));
    const issued = await screen.findByRole("group", { name: "رمز تسجيل التحقق بخطوتين" });
    const second = (issued.querySelector("code") as HTMLElement).textContent || "";
    expect(second.length).toBeGreaterThanOrEqual(8);
    expect(second).not.toBe(first);

    fireEvent.click(within(screen.getByRole("listitem", { name: "طبقة تجريبية 2027" })).getByRole("button", { name: "إزالة المركّز " + NAMES[CARMEL] + " من «طبقة تجريبية 2027»" }));
    expect(posts("remove-coordinator")).toEqual([]);
    fireEvent.click(within(screen.getByRole("group", { name: "تأكيد الإجراء" })).getByRole("button", { name: "إلغاء" }));
    expect((await cohorts())[0].coordinators).toHaveLength(1);                                  // cancelled: nothing removed
    fireEvent.click(within(screen.getByRole("listitem", { name: "طبقة تجريبية 2027" })).getByRole("button", { name: "إزالة المركّز " + NAMES[CARMEL] + " من «طبقة تجريبية 2027»" }));
    fireEvent.click(within(screen.getByRole("group", { name: "تأكيد الإجراء" })).getByRole("button", { name: "تأكيد" }));
    expect(await screen.findByText("أُزيل المركّز من الطبقة.")).toBeTruthy();
    expect((await cohorts())[0].coordinators).toEqual([]);

    fireEvent.click(within(await screen.findByRole("listitem", { name: "طبقة تجريبية 2027" })).getByRole("button", { name: "إزالة الصف يب 01 تجريبي من «طبقة تجريبية 2027»" }));
    fireEvent.click(within(screen.getByRole("group", { name: "تأكيد الإجراء" })).getByRole("button", { name: "تأكيد" }));
    expect(await screen.findByText(/أُزيل الصف من الطبقة/)).toBeTruthy();
    expect((await cohorts())[0].homerooms).toEqual([]);
  });

  it("the owner reads no grade here, and a 401 signs the owner out", async () => {
    const cohortId = ((await fx.own(p, "create", { label: "طبقة تجريبية 2027", graduationYear: 2027 })).jsonBody.cohort as Json).cohortId as string;
    await fx.own(p, "add-homeroom", { cohortId, classId: "cA" });
    mount();
    await screen.findByRole("listitem", { name: "طبقة تجريبية 2027" });
    expect(calls.map(c => c.url.split("?")[0]).filter(u => !["/api/owner-bagrut", "/api/owner-teachers", "/api/owner-schools"].includes(u))).toEqual([]);
    expect(document.body.textContent).not.toContain("طالب تجريبي");                            // no student, no grade
    cleanup();
    unauthorized = true;
    mount();
    await waitFor(() => expect(onSignedOut).toHaveBeenCalled());
  });
});

// BGR9 — «حذف الطبقة» (docs/enterprise-bagrut-bgr-plan.md §23): only an EMPTY layer, its name typed again, with the owner's second
// factor; a deletion that did not finish is listed and finished from here. The server decides; the button only reflects it.
const { markDeleting } = createRequire(import.meta.url)("../../api/src/lib/bagrut/cohort-delete.js") as { markDeleting: (container: unknown, id: string, ctx: { iso: string; actor: string }) => Promise<unknown> };
describe("BGR9 the owner deletes an empty layer", () => {
  const LABEL = "طبقة تجريبية 2027";
  const deleteButton = (card: HTMLElement) => within(card).getByRole("button", { name: "حذف الطبقة «" + LABEL + "»" }) as HTMLButtonElement;

  it("only an empty layer, its name typed again; the server deletes it and the list no longer shows it", async () => {
    const cohortId = ((await fx.own(p, "create", { label: LABEL, graduationYear: 2027 })).jsonBody.cohort as Json).cohortId as string;
    await fx.own(p, "add-homeroom", { cohortId, classId: "cA" });
    mount();
    let card = await screen.findByRole("listitem", { name: LABEL });
    expect(deleteButton(card).disabled).toBe(true);                                           // a homeroom remains
    expect(card.textContent).toContain("لحذف الطبقة أزل أولًا صفوفها التربوية ومركّزيها ومديريها ومعلّمي موادها.");
    await fx.own(p, "remove-homeroom", { cohortId, classId: "cA" });
    cleanup();
    mount();
    card = await screen.findByRole("listitem", { name: LABEL });
    expect(deleteButton(card).disabled).toBe(false);
    fireEvent.click(deleteButton(card));
    const form = screen.getByRole("form", { name: "تأكيد حذف «" + LABEL + "»" });
    expect(form.textContent).toContain("يبقى سجلّ تغييرات العلامات وسجلّ التدقيق");
    const confirm = within(form).getByRole("button", { name: "احذف الطبقة نهائيًّا" }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.change(within(form).getByLabelText("اكتب اسم الطبقة للتأكيد"), { target: { value: "طبقة أخرى" } });
    expect(confirm.disabled).toBe(true);
    fireEvent.submit(form);                                                                    // Enter in the field: the name still decides
    await Promise.resolve();
    expect(posts("delete-cohort")).toEqual([]);
    fireEvent.click(within(form).getByRole("button", { name: "إلغاء" }));
    expect(posts("delete-cohort")).toEqual([]);                                                // cancelled: nothing sent
    expect((await cohorts()).map(c => c.cohortId)).toEqual([cohortId]);

    fireEvent.click(deleteButton(screen.getByRole("listitem", { name: LABEL })));
    const again = screen.getByRole("form", { name: "تأكيد حذف «" + LABEL + "»" });
    fireEvent.change(within(again).getByLabelText("اكتب اسم الطبقة للتأكيد"), { target: { value: LABEL + " " } });
    fireEvent.click(within(again).getByRole("button", { name: "احذف الطبقة نهائيًّا" }));
    expect(await screen.findByText("حُذفت الطبقة. سجلّ تغييرات علاماتها وسجلّ التدقيق محفوظان.")).toBeTruthy();
    expect(posts("delete-cohort").map(c => [c.status, c.body])).toEqual([[200, { cohortId, confirmLabel: LABEL }]]);
    expect(await cohorts()).toEqual([]);
    await waitFor(() => expect(screen.queryByRole("listitem", { name: LABEL })).toBeNull());
  });

  it("after the short window the owner's second factor is asked, then the deletion is retried once", async () => {
    await fx.own(p, "create", { label: LABEL, graduationYear: 2027 });
    mount();
    const card = await screen.findByRole("listitem", { name: LABEL });
    p.clock.t += HOUR;
    fireEvent.click(deleteButton(card));
    const form = screen.getByRole("form", { name: "تأكيد حذف «" + LABEL + "»" });
    fireEvent.change(within(form).getByLabelText("اكتب اسم الطبقة للتأكيد"), { target: { value: LABEL } });
    fireEvent.click(within(form).getByRole("button", { name: "احذف الطبقة نهائيًّا" }));
    const prompt = await screen.findByRole("form", { name: "التحقق بخطوتين" });
    expect((await cohorts()).length).toBe(1);                                                  // nothing deleted before the code
    fireEvent.change(within(prompt).getByRole("textbox"), { target: { value: "123456" } });
    fireEvent.click(within(prompt).getByRole("button", { name: "تأكيد" }));
    expect(await screen.findByText(/حُذفت الطبقة/)).toBeTruthy();
    expect(posts("delete-cohort").map(c => [c.status, c.code])).toEqual([[403, "STEP_UP_REQUIRED"], [200, ""]]);
    expect(await cohorts()).toEqual([]);
  });

  it("a deletion that did not finish is listed, and finished from here", async () => {
    const cohortId = ((await fx.own(p, "create", { label: LABEL, graduationYear: 2027 })).jsonBody.cohort as Json).cohortId as string;
    await markDeleting((p.mem as unknown as { container: unknown }).container, cohortId, { iso: new Date(p.clock.t).toISOString(), actor: "owner:test" });
    mount();
    const group = await screen.findByRole("group", { name: "طبقات لم يكتمل حذفها" });
    expect(screen.queryByRole("listitem", { name: LABEL })).toBeNull();                        // hidden from the layers
    fireEvent.click(within(group).getByRole("button", { name: "أكمل حذف «" + LABEL + "»" }));
    expect(await screen.findByText(/حُذفت الطبقة/)).toBeTruthy();
    expect(posts("delete-cohort").map(c => [c.status, c.body])).toEqual([[200, { cohortId, confirmLabel: LABEL }]]);
    await waitFor(() => expect(screen.queryByRole("group", { name: "طبقات لم يكتمل حذفها" })).toBeNull());
  });
});
