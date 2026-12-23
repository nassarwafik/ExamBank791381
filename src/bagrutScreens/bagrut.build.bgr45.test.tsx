// @vitest-environment happy-dom
// BGR45 — what completes «بناء الطبقة» (design record §59): the real screens in front of the REAL handlers on the in-memory platform,
// synthetic names only. Nothing shown once is lost — not while its request runs, not by the browser's Back, not by the app around it.
import { createRequire } from "node:module";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act, render, cleanup, screen, fireEvent, within, waitFor } from "@testing-library/react";
import BagrutPage from "./BagrutPage";
import OwnerBagrut from "../owner/OwnerBagrut";
import { buildCredentialsCsv } from "../students/credentialSheets";
import { openCredentialBatch } from "../credentialBatch";
import { parseLayerStudents } from "../bulkStudentsParse";
import { parseBagrutRoute } from "./bagrutRoute";
import { fx, request, routeFetch, type Call, type Platform } from "./testing/bagrutServer";

const { CARMEL, DANA, BASIL } = fx;
let p: Platform, cohortId: string, calls: Call[] = [];
const posts = () => calls.filter(c => c.method === "POST").map(c => [c.path.replace("/api/bagrut-build/", ""), c.status]);
const type = (root: HTMLElement, label: string, value: string) => fireEvent.change(within(root).getByLabelText(label), { target: { value } });
const secretsPending = vi.fn();
const openBuild = async () => { render(<BagrutPage token={p.token[CARMEL]} onSecretsPending={secretsPending} />); fireEvent.click(await screen.findByRole("tab", { name: "بناء الطبقة" })); await screen.findByRole("form", { name: "صف جديد" }); };
const cohort = () => p.mem.getJson("platform/bagrut/cohorts/" + cohortId + ".json") as { homerooms: { classId: string }[] };
const user = (id: string) => p.mem.getJson("platform/users/" + id + ".json") as { classId: string; displayName: string };
const selected = (name: string) => screen.getByRole("tab", { name }).getAttribute("aria-selected") === "true";
/** Holds the answer of one action until released. */
function hold(action: string) {
  const real = globalThis.fetch;
  let release = () => {};
  const gate = new Promise<void>(r => { release = r; });
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => { const r = await real(input, init); if (String(input).includes("/" + action)) await gate; return r; }) as typeof fetch;
  return () => act(async () => { release(); await gate; });
}
const makeTeacher = (name = "معلّم جديد", username = "new.teacher") => { const f = screen.getByRole("form", { name: "معلم جديد" }); type(f, "اسم المعلم", name); type(f, "اسم المستخدم (بالإنجليزية)", username); fireEvent.submit(f); };

beforeEach(async () => {
  p = fx.platform();
  const { studentCodeHash } = createRequire(import.meta.url)("../../api/src/lib/student-auth.js") as { studentCodeHash: (code: string) => string };
  p.mem.setJson("platform/classes/cOut.json", { schemaVersion: 1, classId: "cOut", name: "صف قائم", ownerId: DANA, studentIds: [] });
  for (const id of ["101", "102", "201"]) p.mem.setJson("platform/auth/" + studentCodeHash("000000" + id) + ".json", { schemaVersion: 3, userId: "s" + id, authVersion: 1, salt: "x", passwordHash: "y" });
  ({ cohortId } = await fx.cohortWithCoordinator(p));
  await request(p, p.owner, "/api/owner-bagrut/coordinator-build", { cohortId, on: true }, true);
  secretsPending.mockClear();
  calls = routeFetch(() => p);
});
afterEach(() => { cleanup(); history.replaceState(null, "", "/"); vi.restoreAllMocks(); });

describe("BGR45 what is shown once is not lost", () => {
  it("leaving while its request runs asks first; staying shows it; the app around the page knows", async () => {
    await openBuild();
    const release = hold("create-teacher");
    makeTeacher();
    await waitFor(() => expect(secretsPending).toHaveBeenLastCalledWith(true));
    fireEvent.click(screen.getByRole("tab", { name: "لوحة الطبقة" }));
    fireEvent.click(await screen.findByRole("button", { name: "البقاء" }));
    expect(selected("بناء الطبقة")).toBe(true);
    await release();
    expect((await screen.findByRole("group", { name: "رابط الدعوة" })).textContent).toMatch(/#\/invite\/\S+/);
    expect(secretsPending).toHaveBeenLastCalledWith(true);
    fireEvent.click(screen.getByRole("button", { name: "سلّمتُ الرابط، أخفِه" }));
    await waitFor(() => expect(secretsPending).toHaveBeenLastCalledWith(false));
  });
  it("the browser's Back asks first and keeps the place in the URL; the tab is in the URL", async () => {
    await openBuild();
    await waitFor(() => expect(location.hash).toBe("#/bagrut/" + cohortId + "/layer/build"));
    expect(parseBagrutRoute(location.hash)).toMatchObject({ tab: "build" });
    makeTeacher();
    await screen.findByRole("group", { name: "رابط الدعوة" });
    const back = () => act(async () => { history.replaceState(null, "", "#/bagrut/" + cohortId + "/layer/dashboard"); window.dispatchEvent(new PopStateEvent("popstate")); });
    await back();
    fireEvent.click(await screen.findByRole("button", { name: "البقاء" }));
    expect(screen.getByRole("group", { name: "رابط الدعوة" })).toBeTruthy();
    expect(location.hash).toBe("#/bagrut/" + cohortId + "/layer/build");
    await back();
    fireEvent.click(await screen.findByRole("button", { name: "حفظتها، انتقل" }));
    await waitFor(() => expect(selected("لوحة الطبقة")).toBe(true));
  });
  it("a class form changed after a lost answer is another class, not a wrong name for the first", async () => {
    await openBuild();
    const real = globalThis.fetch;
    let lost = false;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => { const r = await real(input, init); if (!lost && String(input).includes("/create-class")) { lost = true; throw new TypeError("network"); } return r; }) as typeof fetch;
    const form = screen.getByRole("form", { name: "صف جديد" });
    type(form, "المربّي", BASIL); type(form, "اسم الصف", "الأول"); fireEvent.submit(form);
    await screen.findByRole("alert");
    type(form, "اسم الصف", "الثاني"); fireEvent.submit(form);
    await screen.findByRole("region", { name: "إدارة الثاني" });
    expect(cohort().homerooms).toHaveLength(4);
  });
});

describe("BGR45 the coordinator completes his layer", () => {
  it("«ما ينقص الطبقة» names what is missing and opens it; a class made by mistake is taken back", async () => {
    await openBuild();
    makeTeacher();
    fireEvent.click(within(await screen.findByRole("group", { name: "رابط الدعوة" })).getByRole("button", { name: "سلّمتُ الرابط، أخفِه" }));
    const form = screen.getByRole("form", { name: "صف جديد" });
    type(form, "اسم الصف", "صف بالخطأ"); fireEvent.submit(form);
    await screen.findByRole("region", { name: "إدارة صف بالخطأ" });
    fireEvent.click(screen.getByRole("button", { name: "إدارة الصف صف بالخطأ" }));
    const missing = () => within(screen.getByRole("list", { name: "ما ينقص الطبقة" })).getAllByRole("listitem").map(li => li.firstChild?.textContent);
    await waitFor(() => expect(missing()).toEqual(["لم تُفعَّل مواضيع الطبقة.", "لا طلاب في الصف «صف بالخطأ».", "لم يفعّل حسابه بعد: «معلّم جديد»."]));
    fireEvent.click(screen.getByRole("button", { name: "إضافة طلاب صف بالخطأ" }));
    fireEvent.click(await screen.findByRole("button", { name: "إلغاء هذا الصف" }));
    fireEvent.click(await screen.findByRole("button", { name: "إلغاء الصف" }));
    await waitFor(() => expect(cohort().homerooms.map(h => h.classId)).toEqual(["cA", "cB"]));
    fireEvent.click(await screen.findByRole("button", { name: "رابط دعوة جديد لـمعلّم جديد" }));
    fireEvent.click(await screen.findByRole("button", { name: "إصدار الرابط" }));
    await screen.findByRole("group", { name: "رابط الدعوة" });
    expect(posts().map(([a]) => a)).toEqual(["create-teacher", "create-class", "cancel-class", "reinvite-teacher"]);
  });
  it("moves a student after a preview and corrects a name", async () => {
    await openBuild();
    fireEvent.click(screen.getByRole("button", { name: "إدارة الصف يب 01 تجريبي" }));
    fireEvent.click(await screen.findByRole("button", { name: "تصحيح اسم طالب تجريبي 102" }));
    const name = screen.getByRole("form", { name: "تصحيح اسم طالب تجريبي 102" });
    type(name, "الاسم الشخصي", "اسم"); type(name, "اسم العائلة", "مصحّح"); fireEvent.submit(name);
    await screen.findByRole("button", { name: "نقل اسم مصحّح" });
    fireEvent.click(screen.getByRole("button", { name: "نقل طالب تجريبي 101" }));
    const move = screen.getByRole("form", { name: "نقل طالب تجريبي 101" });
    type(move, "إلى الصف", "cB"); fireEvent.submit(move);
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("من «يب 01 تجريبي» إلى «يب 02 تجريبي»");
    expect(user("s101").classId).toBe("cA");
    fireEvent.click(within(dialog).getByRole("button", { name: "نقل" }));
    await waitFor(() => expect(user("s101").classId).toBe("cB"));
    expect(user("s102").displayName).toBe("اسم مصحّح");
  });
  it("one file fills every class after a preview of each; an unknown class or a number in two classes is said and not created", async () => {
    await openBuild();
    const file = new File(["الصف,الاسم,اسم العائلة,رقم الهوية\r\nيب 01 تجريبي,أول,طالب,000000501\r\nيب  02 تجريبي,ثان,طالب,000000502\r\nصف مجهول,ثالث,طالب,000000503\r\nيب 01 تجريبي,رابع,طالب,000000504\r\nيب 02 تجريبي,رابع,طالب,000000504\r\nيب 01 تجريبي,موجود,طالب,000000201\r\n"], "layer.csv", { type: "text/csv" });
    fireEvent.change(screen.getByLabelText("ملف الطبقة"), { target: { files: [file] } });
    const preview = await screen.findByRole("group", { name: "معاينة ملف الطبقة" });
    expect(posts()).toEqual([["preview-import", 200], ["preview-import", 200]]);
    expect(preview.textContent).toContain("في صف آخر من الطبقة");
    const said = screen.getByRole("alert").textContent;
    expect(said).toContain("«صف مجهول»: لا صف بهذا الاسم في الطبقة"); expect(said).toContain("مكتوب في أكثر من صف في الملف");
    fireEvent.click(within(preview).getByRole("button", { name: "إنشاء 2 طالبًا جديدًا في صفوفهم" }));
    await waitFor(() => { const shown = screen.getByRole("group", { name: "كلمات المرور المؤقتة" }).textContent; expect(shown).toContain("000000501"); expect(shown).toContain("000000502"); });
    const homes = [...p.mem.names("platform/users/")].map(n => p.mem.getJson(n) as { classId: string; identityNumber: string }).filter(u => /50\d$/.test(u.identityNumber)).map(u => [u.identityNumber, u.classId]).sort();
    expect(homes).toEqual([["000000501", "cA"], ["000000502", "cB"]]);
  });
  it("asks for an existing class; the owner approves it in one press", async () => {
    await openBuild();
    const form = screen.getByRole("form", { name: "طلب ضمّ صف قائم" });
    type(form, "معلم الصف", DANA); type(form, "اسم الصف عند معلمه", "صف قائم"); fireEvent.submit(form);
    expect((await screen.findByRole("list", { name: "طلبات ضمّ الصفوف" })).textContent).toContain("ينتظر موافقة المالك");
    expect(cohort().homerooms).toHaveLength(2);
    cleanup();
    render(<OwnerBagrut token={p.owner} onSignedOut={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: "موافقة على ضمّ صف قائم" }));
    await waitFor(() => expect(cohort().homerooms.map(h => h.classId)).toEqual(["cA", "cB", "cOut"]));
    await waitFor(() => expect(screen.queryByRole("button", { name: "موافقة على ضمّ صف قائم" })).toBeNull());
  });
  it("a declined request is shown declined; a name no class has is the owner's to resolve", async () => {
    await fx.own(p, "coordinator-build", { cohortId, on: true });
    await openBuild();
    const form = screen.getByRole("form", { name: "طلب ضمّ صف قائم" });
    type(form, "معلم الصف", DANA); type(form, "اسم الصف عند معلمه", "اسم غير مطابق"); fireEvent.submit(form);
    await screen.findByRole("list", { name: "طلبات ضمّ الصفوف" });
    cleanup();
    render(<OwnerBagrut token={p.owner} onSignedOut={() => {}} />);
    const approve = await screen.findByRole("button", { name: "موافقة على ضمّ اسم غير مطابق" }) as HTMLButtonElement;
    expect(approve.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("صف الطلب اسم غير مطابق"), { target: { value: "cOut" } });
    expect(approve.disabled).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "رفض ضمّ اسم غير مطابق" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "رفض ضمّ اسم غير مطابق" })).toBeNull());
    cleanup();
    await openBuild();
    expect((await screen.findByRole("list", { name: "طلبات ضمّ الصفوف" })).textContent).toContain("رفضه المالك");
  });
});

describe("BGR45 the files", () => {
  it("reads the class column wherever it stands, refuses a file without it, and writes each batch's own class", () => {
    expect(parseLayerStudents("رقم الهوية;الاسم;الصف;اسم العائلة\n12;أ; يب  1 ;ب\n;;;\n")).toEqual([{ firstName: "أ", familyName: "ب", identityNumber: "000000012", className: "يب 1" }]);
    expect(() => parseLayerStudents("الاسم,رقم الهوية\nأ,1\n")).toThrow(/لا عمود باسم «الصف»/);
    const batch = (id: string) => openCredentialBatch(id, "صف " + id, [{ firstName: "أ", familyName: "ب", code: id, password: "p" + id }]);
    expect(buildCredentialsCsv([batch("1"), batch("2")]).split("\r\n").slice(1)).toEqual(['"أ","ب","صف 1","1","p1"', '"أ","ب","صف 2","2","p2"']);
  });
});
