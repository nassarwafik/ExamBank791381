// @vitest-environment happy-dom
// PS1 — «الخدمات المدفوعة» when a teacher's account is opened, and on a teacher's page (docs/enterprise-paid-services-ps1.md; owner
// decision 2026-12-11). Against a mocked API (test data only):
//   the wizard's access step names each service whose use the platform pays for (the registry's `paid` capabilities), each its own
//   switch, starting as the preset or the copied teacher has it; a switch the owner changes is sent as a grant or a deny against
//   the preset, with a note; nothing changes in the request when the owner changes nothing; the review says what is allowed and
//   what is not; outside the enforce mode the page says the refusal is not applied yet. On a teacher's page the same capabilities
//   carry a «خدمة مدفوعة» badge and what is paid for. PRESENTATION: the server decides (api/tests/paid-services-ps1.test.js).
// Fail-first: on the baseline the wizard has no such section, and a preset is the only choice at creation.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, waitFor } from "@testing-library/react";
import { findTeachersTable } from "./teacherTable.testkit";
import OwnerTeachers from "./OwnerTeachers";
import OwnerApp from "./OwnerApp";
import { OWNER_TOKEN_KEY, type AccessCapability, type ManagedTeacher } from "./ownerApi";
import { ownerTeacherHash } from "./ownerRoute";
import { paidCapabilities } from "./teacherShared";
import { openAccessSections } from "./accessEditor.testkit";

type Call = { url: string; method: string; body: Record<string, unknown> | undefined };
let calls: Call[] = [];
let routes: Record<string, (c: Call) => { status: number; body: unknown }> = {};
let mode: "observe" | "enforce" = "enforce";
const json = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as unknown as Response;
const SARA = "t_00112233445566aa";
const OMAR = "t_00112233445566bb";
const R_OMAR = "ar_000000001_00112233445566bb";
const R_SARA = "ar_000000002_00112233445566aa";
const LABELS: Record<string, string> = { classes: "الصفوف", examBank: "بنك الأسئلة", examBuilder: "منشئ الامتحانات", reports: "التقارير", platform: "المنصة (للمالك)" };
const cap = (id: string, label: string, extra: Partial<AccessCapability> = {}): AccessCapability => ({ id, module: id.split(".")[0], moduleLabel: LABELS[id.split(".")[0]], label, ownerOnly: false, requires: [], reserved: false, reservedNote: "", paid: false, paidNote: "", ...extra });
const NOTE = { import: "تحليل الملف أو الرابط المستورد إلى أسئلة يجري بالذكاء الاصطناعي.", ai: "تأليف الأسئلة والامتحانات بالذكاء الاصطناعي.", reports: "تحليل نتائج الطلاب بالذكاء الاصطناعي." };
const CAPS: AccessCapability[] = [
  cap("classes.class.view", "رؤية صفوفه"),
  cap("examBank.import.use", "استيراد أسئلة (HTML / ملف / رابط)", { paid: true, paidNote: NOTE.import }),
  cap("examBuilder.exam.create", "إنشاء امتحان"),
  cap("examBuilder.ai.use", "التأليف بالذكاء الاصطناعي", { paid: true, paidNote: NOTE.ai }),
  cap("reports.widget.view", "لوحات التقارير"),
  cap("reports.ai.use", "التقارير بالذكاء الاصطناعي", { paid: true, paidNote: NOTE.reports }),
  cap("platform.teachers.manage", "إدارة المعلمين", { ownerOnly: true })
];
const FULL = ["classes.class.view", "examBank.import.use", "examBuilder.exam.create", "examBuilder.ai.use", "reports.widget.view", "reports.ai.use"];
const LEARNING = ["classes.class.view", "reports.widget.view"];
const PRESETS = [
  { id: "legacy-full", version: 1, label: "الوصول الحالي", description: "كل ما يستطيعه المعلم اليوم.", capabilities: FULL, current: true },
  { id: "full-teaching", version: 2, label: "تدريس كامل", description: "كل أدوات التدريس.", capabilities: FULL, current: true },
  { id: "learning-only", version: 1, label: "التعلّم فقط", description: "المقررات فقط.", capabilities: LEARNING, current: true }
];
const T = (over: Partial<ManagedTeacher> = {}): ManagedTeacher => ({
  accountId: SARA, username: "t.sara", displayName: "سارة", fullName: "", email: "", phone: "", subjects: [], notes: "", organizationId: "default",
  status: "active", hasPassword: true, invitation: null, createdAt: "2026-11-01T10:00:00Z", updatedAt: "2026-11-01T10:00:00Z", lastLoginAt: "", origin: "console", access: null, ...over
});
const OMAR_T = T({ accountId: OMAR, username: "t.omar", displayName: "عمر", access: { revisionId: R_OMAR, preset: { id: "full-teaching", version: 2 }, grants: 0, denies: 1 } });
const OMAR_HEAD = { revisionId: R_OMAR, parentRevisionId: null, preset: { id: "full-teaching", version: 2 }, grants: [], denies: ["reports.ai.use"], reason: "", createdAt: "2026-10-01T10:00:00Z", createdBy: "owner:x", valid: true, capabilities: FULL.filter(c => c !== "reports.ai.use") };
const SARA_T = T({ access: { revisionId: R_SARA, preset: { id: "full-teaching", version: 2 }, grants: 0, denies: 0 } });
const SARA_HEAD = { ...OMAR_HEAD, revisionId: R_SARA, denies: [], capabilities: FULL };
const VIEW = { ok: true, owner: { accountId: "own_0123456789abcdef", username: "tadris.owner", displayName: "مالك المنصة" }, session: { expiresAt: "2026-11-01T12:00:00.000Z", stepUpValidUntil: null }, recoveryCodesRemaining: 10 };
const LINK = { invitationPath: "#/invite/" + "A".repeat(43), purpose: "invite", expiresAt: "2026-11-04T10:00:00Z" };
const NEXT = () => fireEvent.click(screen.getByRole("button", { name: "التالي" }));
const AI = "منشئ الامتحانات — التأليف بالذكاء الاصطناعي";
const IMPORT = "بنك الأسئلة — استيراد أسئلة (HTML / ملف / رابط)";
const REPORTS = "التقارير — التقارير بالذكاء الاصطناعي";

beforeEach(() => {
  calls = [];
  mode = "enforce";
  routes = {
    "GET /api/owner-session": () => ({ status: 200, body: VIEW }),
    "GET /api/owner-teachers": () => ({ status: 200, body: { ok: true, teachers: [OMAR_T, SARA_T] } }),
    "GET /api/owner-access": () => ({ status: 200, body: { ok: true, mode, presets: PRESETS, capabilities: CAPS } }),
    ["GET /api/owner-access/history?accountId=" + OMAR]: () => ({ status: 200, body: { ok: true, accountId: OMAR, currentRevisionId: R_OMAR, entries: [OMAR_HEAD], truncated: false, limit: 50 } }),
    ["GET /api/owner-access/history?accountId=" + SARA]: () => ({ status: 200, body: { ok: true, accountId: SARA, currentRevisionId: R_SARA, entries: [SARA_HEAD], truncated: false, limit: 50 } }),
    ["GET /api/owner-access/effective?accountId=" + SARA]: () => ({ status: 200, body: { ok: true, accountId: SARA, accountStatus: "active", mode: "enforce", enforced: true, access: { status: "ok", source: "revision", revisionId: R_SARA, preset: { id: "full-teaching", version: 2 }, capabilities: FULL } } }),
    "POST /api/owner-teachers/create": () => ({ status: 201, body: { ok: true, teacher: T({ status: "invited", hasPassword: false }), invitation: LINK } })
  };
  sessionStorage.clear();
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit = {}) => {
    const c: Call = { url, method: String(init.method || "GET"), body: init.body ? JSON.parse(String(init.body)) : undefined };
    calls.push(c);
    const h = routes[c.method + " " + url];
    if (!h) return json(404, { ok: false, code: "NOT_FOUND", error: "غير موجود." });
    const r = h(c);
    return json(r.status, r.body);
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); window.location.hash = ""; });

async function atAccessStep() {
  render(<OwnerTeachers token="owner-tok" onSignedOut={vi.fn()} />);
  await findTeachersTable();
  await waitFor(() => expect(calls.some(c => c.url === "/api/owner-access")).toBe(true));
  fireEvent.click(screen.getByRole("button", { name: /إضافة معلم/ }));
  fireEvent.change(screen.getByLabelText(/^اسم المستخدم/), { target: { value: "t.new" } });
  fireEvent.change(screen.getByLabelText("اسم العرض"), { target: { value: "جديد" } });
  NEXT(); NEXT();
}
const presetSelect = () => screen.getByLabelText(/^حزمة الصلاحيات/) as HTMLSelectElement;
const paidGroup = () => screen.getByRole("group", { name: /^الخدمات المدفوعة/ });
const box = (name: string) => within(paidGroup()).getByRole("checkbox", { name: new RegExp("^" + name.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")) }) as HTMLInputElement;
const create = async () => { NEXT(); fireEvent.click(screen.getByRole("button", { name: "إنشاء الحساب وإصدار رابط الدعوة" })); await screen.findByRole("region", { name: "رابط الدعوة" }); return calls.filter(c => c.method === "POST" && c.url === "/api/owner-teachers/create")[0].body!; };

describe("PS1 the wizard: the paid services are the owner's choice when the account is opened", () => {
  it("fail-first: with a preset chosen, each paid service is named with what is paid for, as the preset has it (baseline: no such section)", async () => {
    await atAccessStep();
    expect(screen.queryByRole("group", { name: /^الخدمات المدفوعة/ })).toBeNull();          // nothing to choose before a preset
    fireEvent.change(presetSelect(), { target: { value: "full-teaching@2" } });
    expect(within(paidGroup()).getAllByRole("checkbox").map(b => (b as HTMLInputElement).checked)).toEqual([true, true, true]);
    expect(paidGroup().textContent).toContain("3/3 مسموحة");
    expect(paidGroup().textContent).toContain("يكلّف المنصة");
    for (const [name, note] of [[IMPORT, NOTE.import], [AI, NOTE.ai], [REPORTS, NOTE.reports]]) {
      expect(document.getElementById(String(box(name).getAttribute("aria-describedby")))?.textContent).toBe(note);
    }
    expect(within(paidGroup()).queryByRole("checkbox", { name: /إدارة المعلمين|إنشاء امتحان/ })).toBeNull();   // only what is paid
  });

  it("a preset without them: each is off and said to be outside the preset", async () => {
    await atAccessStep();
    fireEvent.change(presetSelect(), { target: { value: "learning-only@1" } });
    expect(within(paidGroup()).getAllByRole("checkbox").map(b => (b as HTMLInputElement).checked)).toEqual([false, false, false]);
    expect(paidGroup().textContent).toContain("0/3 مسموحة");
    expect(box(AI).closest("label")?.textContent).toContain("ليست في الحزمة");
  });

  it("fail-first: a service switched OFF is sent as a deny against the preset, with a note; the review names it (baseline: the preset only)", async () => {
    await atAccessStep();
    fireEvent.change(presetSelect(), { target: { value: "full-teaching@2" } });
    fireEvent.click(box(AI));
    expect(box(AI).checked).toBe(false);
    expect(paidGroup().textContent).toContain("2/3 مسموحة");
    expect(screen.getByRole("region", { name: "ما سيتمكن منه المعلم الجديد" }).textContent).toContain("5 صلاحية");
    NEXT();
    const review = screen.getByRole("region", { name: "مراجعة بيانات المعلم الجديد" }).textContent || "";
    expect(review).toContain("تدريس كامل (مع تعديل الخدمات المدفوعة)");
    expect(review).toContain("مسموحة: استيراد أسئلة (HTML / ملف / رابط)، التقارير بالذكاء الاصطناعي · ممنوعة: التأليف بالذكاء الاصطناعي");
    fireEvent.click(screen.getByRole("button", { name: "إنشاء الحساب وإصدار رابط الدعوة" }));
    await screen.findByRole("region", { name: "رابط الدعوة" });
    const body = calls.filter(c => c.method === "POST" && c.url === "/api/owner-teachers/create")[0].body!;
    expect(body).toMatchObject({ presetId: "full-teaching", presetVersion: 2, grants: [], denies: ["examBuilder.ai.use"], accessReason: "الخدمات المدفوعة عند الإنشاء" });
  });

  it("a service switched ON outside the preset is sent as a grant", async () => {
    await atAccessStep();
    fireEvent.change(presetSelect(), { target: { value: "learning-only@1" } });
    fireEvent.click(box(REPORTS));
    expect(await create()).toMatchObject({ presetId: "learning-only", presetVersion: 1, grants: ["reports.ai.use"], denies: [] });
  });

  it("nothing changed — or changed and put back: the request is the preset alone, exactly as before", async () => {
    await atAccessStep();
    fireEvent.change(presetSelect(), { target: { value: "full-teaching@2" } });
    fireEvent.click(box(IMPORT));
    fireEvent.click(box(IMPORT));
    const body = await create();
    expect(body).toMatchObject({ presetId: "full-teaching", presetVersion: 2 });
    expect([body.grants, body.denies, body.accessReason]).toEqual([undefined, undefined, undefined]);
  });

  it("another preset starts again from that preset: an earlier switch is not carried over", async () => {
    await atAccessStep();
    fireEvent.change(presetSelect(), { target: { value: "full-teaching@2" } });
    fireEvent.click(box(AI));
    fireEvent.change(presetSelect(), { target: { value: "learning-only@1" } });
    fireEvent.change(presetSelect(), { target: { value: "full-teaching@2" } });
    expect(box(AI).checked).toBe(true);
    const body = await create();
    expect(body.denies).toBeUndefined();
  });

  it("a copied teacher: the services start as that teacher has them, and a switch is added to the copy with both notes", async () => {
    mode = "observe";
    await atAccessStep();
    fireEvent.change(screen.getByLabelText("أو انسخ صلاحيات معلم موجود"), { target: { value: OMAR } });
    await screen.findByRole("group", { name: /^الخدمات المدفوعة/ });
    expect([box(IMPORT).checked, box(AI).checked, box(REPORTS).checked]).toEqual([true, true, false]);   // Omar's own deny
    fireEvent.click(box(IMPORT));
    const body = await create();
    expect(body).toMatchObject({ presetId: "full-teaching", presetVersion: 2, grants: [], denies: ["examBank.import.use", "reports.ai.use"], accessReason: "نسخ من t.omar · الخدمات المدفوعة عند الإنشاء" });
  });

  it("outside the enforce mode the page says the refusal is not applied yet; in the enforce mode it does not", async () => {
    mode = "observe";
    await atAccessStep();
    fireEvent.change(presetSelect(), { target: { value: "full-teaching@2" } });
    expect(within(paidGroup()).getByRole("note").textContent).toContain("وضع الصلاحيات الآن ليس «تطبيق»");
    cleanup();
    calls = [];
    mode = "enforce";
    await atAccessStep();
    fireEvent.change(presetSelect(), { target: { value: "full-teaching@2" } });
    expect(within(paidGroup()).queryByRole("note")).toBeNull();
  });

  it("a registry that marks nothing (an older server) shows no section, and the wizard works as before", async () => {
    routes["GET /api/owner-access"] = () => ({ status: 200, body: { ok: true, mode, presets: PRESETS, capabilities: CAPS.map(c => ({ ...c, paid: undefined, paidNote: undefined })) } });
    await atAccessStep();
    fireEvent.change(presetSelect(), { target: { value: "full-teaching@2" } });
    expect(screen.queryByRole("group", { name: /^الخدمات المدفوعة/ })).toBeNull();
    expect((await create()).grants).toBeUndefined();
  });

  it("what counts as a paid service is the registry's mark only: never an owner capability, never a reserved one", () => {
    expect(paidCapabilities(CAPS).map(c => c.id)).toEqual(["examBank.import.use", "examBuilder.ai.use", "reports.ai.use"]);
    expect(paidCapabilities([cap("platform.operations.run", "أدوات التشغيل", { ownerOnly: true, paid: true }), cap("reports.export.use", "تصدير", { reserved: true, paid: true })])).toEqual([]);
  });
});

describe("PS1 a teacher's page: a paid service is named as one", () => {
  it("fail-first: the capability carries a «خدمة مدفوعة» badge and what is paid for, and stays an ordinary choice (baseline: no badge)", async () => {
    sessionStorage.setItem(OWNER_TOKEN_KEY, "owner-tok");
    window.location.hash = ownerTeacherHash(SARA);
    render(<OwnerApp />);
    await screen.findByRole("heading", { name: "سارة" });
    fireEvent.click(screen.getByRole("tab", { name: "الصلاحيات" }));
    openAccessSections();
    const ai = screen.getByRole("checkbox", { name: "التأليف بالذكاء الاصطناعي" }) as HTMLInputElement;
    expect([ai.checked, ai.disabled]).toEqual([true, false]);
    expect(document.getElementById(String(ai.getAttribute("aria-describedby")))?.textContent).toBe("خدمة مدفوعة " + NOTE.ai);
    const plain = screen.getByRole("checkbox", { name: "إنشاء امتحان" });
    expect(plain.getAttribute("aria-describedby")).toBeNull();
    expect(document.querySelectorAll(".eb-owner-paid-note")).toHaveLength(3);
  });
});
