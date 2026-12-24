// @vitest-environment happy-dom
// BGR44 — «بناء الطبقة» (design record §58): the real screens in front of the REAL handlers on the in-memory platform, synthetic names
// only. The owner opens a layer for its coordinator; the coordinator then builds it from «بجروتي+»: a teacher, a class, its students
// (new, or an existing account) and a subject teacher. What is shown once is not left without a question.
import { createRequire } from "node:module";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, waitFor } from "@testing-library/react";
import BagrutPage from "./BagrutPage";
import OwnerBagrut from "../owner/OwnerBagrut";
import { fx, request, routeFetch, totpAt, type Call, type Platform } from "./testing/bagrutServer";

const { ALIA, CARMEL, DANA, BASIL } = fx;
let p: Platform, cohortId: string, secret: Uint8Array, calls: Call[] = [];
const turn = (on: boolean) => request(p, p.owner, "/api/owner-bagrut/coordinator-build", { cohortId, on }, true);
const posts = () => calls.filter(c => c.method === "POST").map(c => [c.path.replace("/api/bagrut-build/", ""), c.status]);
const type = (root: HTMLElement, label: string, value: string) => fireEvent.change(within(root).getByLabelText(label), { target: { value } });
const openBuild = async () => { render(<BagrutPage token={p.token[CARMEL]} />); fireEvent.click(await screen.findByRole("tab", { name: "بناء الطبقة" })); await screen.findByRole("form", { name: "صف جديد" }); };
const cohort = () => p.mem.getJson("platform/bagrut/cohorts/" + cohortId + ".json") as { homerooms: { classId: string }[]; subjectTeachers?: unknown[] };

beforeEach(async () => {
  p = fx.platform();
  const { studentCodeHash } = createRequire(import.meta.url)("../../api/src/lib/student-auth.js") as { studentCodeHash: (code: string) => string };
  p.mem.setJson("platform/classes/cOut.json", { schemaVersion: 1, classId: "cOut", name: "صف خارج الطبقة", ownerId: DANA, studentIds: ["s999"] });
  p.mem.setJson("platform/users/s999.json", { schemaVersion: 3, role: "student", userId: "s999", displayName: "طالب موجود", classId: "cOut", ownerId: DANA, identityNumber: "000000999", code: "000000999" });
  p.mem.setJson("platform/auth/" + studentCodeHash("000000999") + ".json", { userId: "s999" });
  ({ cohortId, secret } = await fx.cohortWithCoordinator(p));
  calls = routeFetch(() => p);
});
afterEach(() => { cleanup(); history.replaceState(null, "", "/"); vi.restoreAllMocks(); });

describe("BGR44 who sees «بناء الطبقة»", () => {
  it("only a coordinator, and it builds only in a layer the owner opened; the owner opens and closes it from the layer's card", async () => {
    render(<BagrutPage token={p.token[CARMEL]} />);
    // BGR61: the tab is there, and says who opens the building; nothing of it can be reached
    fireEvent.click(await screen.findByRole("tab", { name: "بناء الطبقة" }));
    expect(await screen.findByText(/^أن يشغّل البناء لهذه الطبقة/)).toBeTruthy();
    expect(screen.queryByRole("form", { name: "معلم جديد" })).toBeNull();
    expect(calls.some(c => c.path.startsWith("/api/bagrut-build"))).toBe(false);
    cleanup();
    render(<OwnerBagrut token={p.owner} onSignedOut={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: /^تشغيل بناء المركّز/ }));
    await screen.findByText(/^صار مركّز الطبقة يبنيها/);
    fireEvent.click(await screen.findByRole("button", { name: /^إيقاف بناء المركّز/ }));
    await screen.findByText(/^توقف بناء المركّز للطبقة/);
    fireEvent.click(await screen.findByRole("button", { name: /^تشغيل بناء المركّز/ }));
    await screen.findByRole("button", { name: /^إيقاف بناء المركّز/ });
    cleanup();
    render(<BagrutPage token={p.token[CARMEL]} />);
    await screen.findByRole("tab", { name: "بناء الطبقة" });
    cleanup();
    render(<BagrutPage token={p.token[ALIA]} />);
    await screen.findByRole("tab", { name: "جدول الصف" });
    expect(screen.queryByRole("tab", { name: "بناء الطبقة" })).toBeNull();
  });
});

describe("BGR44 the coordinator builds the layer", () => {
  it("an empty layer opens on its building and stays there: a teacher and his link, his class, a student and his password", async () => {
    await turn(true);
    for (const classId of ["cA", "cB"]) await fx.own(p, "remove-homeroom", { cohortId, classId });
    render(<BagrutPage token={p.token[CARMEL]} />);
    const teacher = await screen.findByRole("form", { name: "معلم جديد" });
    type(teacher, "اسم المعلم", "معلّم جديد"); type(teacher, "اسم المستخدم (بالإنجليزية)", "new.teacher");
    fireEvent.submit(teacher);
    const link = await screen.findByRole("group", { name: "رابط الدعوة" });
    expect(link.textContent).toMatch(/#\/invite\/\S+/);
    const room = screen.getByRole("form", { name: "صف جديد" });
    await waitFor(() => expect((within(room).getByLabelText("المربّي") as HTMLSelectElement).selectedOptions[0]?.textContent).toBe("معلّم جديد"));   // ready for his class
    type(room, "اسم الصف", "يب 09 تجريبي");
    fireEvent.submit(room);
    const panel = await screen.findByRole("region", { name: "إدارة يب 09 تجريبي" });
    expect(screen.getByRole("tab", { name: "بناء الطبقة" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("group", { name: "رابط الدعوة" })).toBeTruthy();   // still there after the layer was read again
    const one = within(panel).getByRole("form", { name: "إضافة طالب" });
    type(one, "الاسم الشخصي", "طالب"); type(one, "اسم العائلة", "جديد"); type(one, "رقم الهوية", "000000501");
    fireEvent.submit(one);
    expect((await screen.findByRole("group", { name: "كلمات المرور المؤقتة" })).textContent).toContain("000000501");
    await waitFor(() => expect(within(screen.getByRole("list", { name: "طلاب الصف" })).getAllByRole("listitem").map(li => li.querySelector("bdi")?.textContent)).toEqual(["طالب جديد"]));
    expect(posts()).toEqual([["create-teacher", 201], ["create-class", 201], ["add-student", 201]]);

    // passwords and a link are on screen: leaving asks first
    fireEvent.click(screen.getByRole("tab", { name: "لوحة الطبقة" }));
    fireEvent.click(await screen.findByRole("button", { name: "البقاء" }));
    expect(screen.getByRole("group", { name: "كلمات المرور المؤقتة" })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "لوحة الطبقة" }));
    fireEvent.click(await screen.findByRole("button", { name: "حفظتها، انتقل" }));
    await waitFor(() => expect(screen.getByRole("tab", { name: "لوحة الطبقة" }).getAttribute("aria-selected")).toBe("true"));
  });

  it("a number already in use offers that account, which joins the class as it is and can leave it again", async () => {
    await turn(true);
    await openBuild();
    fireEvent.click(screen.getByRole("button", { name: "إدارة الصف يب 01 تجريبي" }));
    const one = await screen.findByRole("form", { name: "إضافة طالب" });
    type(one, "الاسم الشخصي", "اسم"); type(one, "اسم العائلة", "آخر"); type(one, "رقم الهوية", "000000999");
    fireEvent.submit(one);
    const preview = await screen.findByRole("group", { name: "معاينة القائمة" });
    expect(preview.textContent).toContain("له حساب مسبقًا باسم طالب موجود");
    expect(preview.textContent).not.toContain("صف خارج الطبقة");
    fireEvent.click(within(preview).getByRole("button", { name: "إضافة 1 بحساباتهم نفسها" }));
    fireEvent.click(await screen.findByRole("button", { name: "إزالة طالب موجود من الصف" }));
    fireEvent.click(await screen.findByRole("button", { name: "إزالة" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "إزالة طالب موجود من الصف" })).toBeNull());
    expect(posts()).toEqual([["add-student", 409], ["preview-import", 200], ["enroll-students", 200], ["unenroll-student", 200]]);
  });

  it("a list from a file is previewed first; only «إنشاء» creates its students", async () => {
    await turn(true);
    await openBuild();
    fireEvent.click(screen.getByRole("button", { name: "إدارة الصف يب 01 تجريبي" }));
    const file = new File(["الاسم,اسم العائلة,رقم الهوية\r\nأول,طالب,000000501\r\nثان,طالب,000000502\r\nثالث,,000000503\r\n"], "list.csv", { type: "text/csv" });
    fireEvent.change(await screen.findByLabelText("ملف الطلاب"), { target: { files: [file] } });
    const preview = await screen.findByRole("group", { name: "معاينة القائمة" });
    expect(posts()).toEqual([["preview-import", 200]]);
    fireEvent.click(within(preview).getByRole("button", { name: "إنشاء 2 طالبًا جديدًا" }));
    expect((await screen.findByRole("group", { name: "كلمات المرور المؤقتة" })).textContent).toContain("000000502");
    await waitFor(() => expect(screen.getAllByText(/^(أول|ثان) طالب$/, { selector: "ul[aria-label='طلاب الصف'] bdi" })).toHaveLength(2));
  });

  it("asks a fresh second factor for a change, then sends the same one; a subject teacher gets his code", async () => {
    await turn(true);
    await fx.activateSeedRules(p, cohortId);
    p.clock.t += 11 * 60e3;
    await openBuild();
    const form = screen.getByRole("form", { name: "تعيين معلّم مادة" });
    type(form, "المعلّم", BASIL);
    fireEvent.click(within(within(form).getByRole("group", { name: "مواد المعلّم" })).getAllByRole("checkbox")[0]);
    fireEvent.submit(form);
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByRole("textbox"), { target: { value: totpAt(secret, p.clock.t) } });
    fireEvent.submit(within(dialog).getByRole("textbox").closest("form") as HTMLFormElement);
    await screen.findByRole("group", { name: "رمز تسجيل التحقق بخطوتين" });
    expect(posts().filter(([path]) => path === "set-subject-teacher")).toEqual([["set-subject-teacher", 403], ["set-subject-teacher", 200]]);
    expect(cohort().subjectTeachers).toHaveLength(1);
    fireEvent.click(await screen.findByRole("button", { name: "إزالة معلّم المادة " + fx.NAMES[BASIL] }));
    fireEvent.click(await screen.findByRole("button", { name: "إزالة" }));
    await waitFor(() => expect(cohort().subjectTeachers).toHaveLength(0));
  });
});
