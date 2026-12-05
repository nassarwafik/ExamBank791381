// @vitest-environment happy-dom
/// <reference types="node" />
// TV9 — «تطوعي+»: the teacher's «التطوع» page against the REAL handlers on the in-memory platform (testing/volunteerServer.ts; synthetic
// names only). Proven:
//   • what a teacher opens is the server's answer: the officer the center (after the second factor), the homeroom teacher their class,
//     the project's supervisor their project — and a teacher with no scope is told the module is not on for them;
//   • the officer: a place is created, approved after its requirement is checked, and its supervisor's code is shown ONCE (a WhatsApp
//     link) and kept nowhere; an attested session is opened (the drawing, the written name, the hints) and verified — only then counted;
//   • the homeroom teacher reads the class report (no identity number) and evaluates a reflection; no ministry file is offered;
//   • the project supervisor confirms a project session from their account — the officer then verifies it;
//   • the ministry file: a stale second factor asks for a fresh code, the file is built in the browser WITH the identity numbers and
//     the download is recorded in the audit log BEFORE any student was read; no identity number ever reaches the screen.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { createRequire } from "node:module";
import VolunteerPage from "./VolunteerPage";
import { useVolunteerEntry } from "./volunteerEntry";
import { fx, ledgerOf, request, routeFetch, totpAt, type Call, type Json, type Platform } from "./testing/volunteerServer";

const { OFFI, ALIA, EMAD, DANA } = fx;
const { AUDIT_PREFIX } = createRequire(import.meta.url)("../../api/src/lib/audit-log.js") as { AUDIT_PREFIX: string };
const MINUTE = 60e3;
const SESSION = { date: "2026-12-01", start: "15:00", end: "17:30", categoryCode: "Personal", description: "مساعدة في المكتبة" };

let p: Platform, centerId: string, secret: Uint8Array, place: { placeId: string; code: string; orgId: string };
let calls: Call[] = [];
const openTab = async (name: string) => { fireEvent.click(await screen.findByRole("tab", { name })); };
const officer = (path: string, body: Json) => request(p, p.token[OFFI], path, body);
const audits = () => [...p.mem.store.keys()].filter(n => n.startsWith(AUDIT_PREFIX) && !n.includes("/index/")).map(n => p.mem.getJson(n) as Json);

/** s101 applies to the place and is approved (OFFICIAL placement); a session is submitted and signed with the place's code. */
async function signedSession(studentId = "s101") {
  const applied = await fx.asStudent(p, studentId, "apply", { placeId: place.placeId, note: "" });
  await officer("/api/volunteer-applications/decide", { centerId, studentId, applicationId: (applied.jsonBody.application as Json).applicationId, decision: "approve" });
  const placementId = ((await fx.asStudent(p, studentId)).jsonBody.placements as Json[])[0].placementId;
  const created = await fx.asStudent(p, studentId, "session-create", { placementId, content: SESSION, submit: true, idemKey: "idem-tv9-" + studentId });
  const s = created.jsonBody.session as Json;
  const signed = await fx.asStudent(p, studentId, "sign", { sessionId: s.sessionId, version: s.version, code: place.code, supervisorName: "مشرفة المكان", drawing: "M 10 10 L 100 50 L 200 20" });
  expect(signed.status).toBe(200);
  return String(s.sessionId);
}

beforeEach(async () => {
  p = fx.platform();
  ({ centerId, secret } = await fx.centerWithOfficer(p));
  await fx.publishTemplates(p, centerId);
  place = await fx.approvedPlace(p, centerId);
  calls = routeFetch(() => p);
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("TV9 what a teacher opens is the server's answer", () => {
  it("a teacher with no scope: the module is not on; the shell's quiet question answers «not shown»", async () => {
    render(<VolunteerPage token={p.token[DANA]} />);
    expect(await screen.findByRole("heading", { name: "«تطوعي+» غير مفعَّل لحسابك" })).toBeTruthy();
    function Probe({ token }: { token: string }) { return <p>{useVolunteerEntry(token, true) ? "shown" : "hidden"}</p>; }
    const { rerender } = render(<Probe token={p.token[DANA]} />);
    await waitFor(() => expect(calls.filter(c => c.path === "/api/volunteer-scope").length).toBeGreaterThanOrEqual(2));
    expect(screen.getByText("hidden")).toBeTruthy();
    rerender(<Probe token={p.token[ALIA]} />);
    expect(await screen.findByText("shown")).toBeTruthy();
  });

  it("an officer in a NEW session passes the second factor before the center opens", async () => {
    p.clock.t += MINUTE;
    const token = p.signIn(OFFI);
    render(<VolunteerPage token={token} />);
    const form = await screen.findByRole("form", { name: "التحقق بخطوتين" });
    expect(screen.queryByRole("tablist")).toBeNull();
    fireEvent.change(within(form).getByRole("textbox"), { target: { value: totpAt(secret, p.clock.t) } });
    fireEvent.click(within(form).getByRole("button", { name: "تأكيد" }));
    expect(await screen.findByRole("tab", { name: "اعتماد الساعات" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "الأماكن والجهات" })).toBeTruthy();
  });

  it("the homeroom teacher: the class's tabs only — no places, no applications, no ministry file", async () => {
    render(<VolunteerPage token={p.token[ALIA]} />);
    expect(await screen.findByRole("tab", { name: "تقرير الصف" })).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "الأماكن والجهات" })).toBeNull();
    expect(screen.queryByRole("tab", { name: "الطلبات والتنسيبات" })).toBeNull();
    expect(await screen.findByRole("button", { name: "بطاقة طالبة تجريبية 101" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /ملف الوزارة/ })).toBeNull();
    expect(document.body.textContent).not.toMatch(/012345/);                                 // no identity number on the class report
    expect(calls.every(c => !c.path.startsWith("/api/volunteer-applications") && !c.path.startsWith("/api/volunteer-places"))).toBe(true);
  });
});

describe("TV9 the officer", () => {
  it("a place: created, its requirement checked, approved; its supervisor's code shown ONCE with a WhatsApp link", async () => {
    await officer("/api/volunteer-places/requirement", { centerId, appliesTo: "place", title: "فحص السلامة", active: true });
    render(<VolunteerPage token={p.token[OFFI]} />);
    await openTab("الأماكن والجهات");
    fireEvent.click(await screen.findByRole("button", { name: "مكان جديد" }));
    const form = screen.getByRole("form", { name: "مكان جديد" });
    fireEvent.change(within(form).getByLabelText("اسم المكان"), { target: { value: "مكتبة الحي التجريبية" } });
    fireEvent.change(within(form).getByLabelText("هاتف المشرف"), { target: { value: "0507654321" } });
    fireEvent.click(within(form).getByRole("button", { name: "حفظ المكان" }));
    const card = await screen.findByRole("listitem", { name: "مكان مكتبة الحي التجريبية" });
    expect(within(card).getByText("مقدَّم")).toBeTruthy();
    fireEvent.click(within(card).getByRole("button", { name: "بدء الفحص" }));
    await waitFor(() => expect(within(screen.getByRole("listitem", { name: "مكان مكتبة الحي التجريبية" })).getByText("قيد الفحص")).toBeTruthy());
    const reviewing = screen.getByRole("listitem", { name: "مكان مكتبة الحي التجريبية" });
    expect((within(reviewing).getByRole("button", { name: "اعتماد المكان" }) as HTMLButtonElement).disabled).toBe(true);   // the requirement first
    fireEvent.click(within(reviewing).getByRole("button", { name: "تسجيل الفحص" }));
    fireEvent.click(within(screen.getByRole("form", { name: "تسجيل فحص المتطلب" })).getByRole("button", { name: "حفظ الفحص" }));
    await waitFor(() => expect((within(screen.getByRole("listitem", { name: "مكان مكتبة الحي التجريبية" })).getByRole("button", { name: "اعتماد المكان" }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(within(screen.getByRole("listitem", { name: "مكان مكتبة الحي التجريبية" })).getByRole("button", { name: "اعتماد المكان" }));
    await waitFor(() => expect(within(screen.getByRole("listitem", { name: "مكان مكتبة الحي التجريبية" })).getByText("معتمد")).toBeTruthy());
    fireEvent.click(within(screen.getByRole("listitem", { name: "مكان مكتبة الحي التجريبية" })).getByRole("button", { name: "إصدار رمز للمشرف" }));
    const secretBox = await screen.findByRole("group", { name: "رمز المشرف" });
    const code = within(secretBox).getByText(/^\d{4}$/).textContent || "";
    const link = within(secretBox).getByRole("link", { name: "إرسال للمشرف عبر واتساب" }) as HTMLAnchorElement;
    expect(link.href).toMatch(/^https:\/\/wa\.me\/972507654321\?text=/);
    expect(decodeURIComponent(link.href)).toContain(code);
    // Kept nowhere: not in the place's document, not in any audit event; hidden once handed over.
    const placeId = String((calls.find(c => c.path === "/api/volunteer-places/issue-code")?.body || {}).placeId);
    expect(JSON.stringify(p.mem.getJson("platform/volunteer/data/" + centerId + "/places/" + placeId + ".json"))).not.toContain('"' + code + '"');
    expect(JSON.stringify(audits())).not.toContain('"' + code + '"');
    fireEvent.click(within(secretBox).getByRole("button", { name: "أرسلتُه، أخفِه" }));
    expect(screen.queryByText(code)).toBeNull();
  });

  it("an attested session is opened — the drawing, the written name, the supervisor — then verified; only then counted", async () => {
    const sessionId = await signedSession();
    render(<VolunteerPage token={p.token[OFFI]} />);
    fireEvent.click(await screen.findByRole("button", { name: "فتح ساعات طالبة تجريبية 101 2026-12-01" }));
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByRole("img", { name: "التوقيع المرسوم" })).toBeTruthy();
    expect(within(dialog).getByText("مشرفة المكان", { selector: "strong bdi" })).toBeTruthy();
    expect(within(dialog).getByRole("link", { name: "0501234567" })).toBeTruthy();
    // Returning needs a reason the student reads; nothing is sent without it.
    const before = calls.length;
    fireEvent.click(within(dialog).getByRole("button", { name: "إعادة للطالب للتصحيح" }));
    expect(await within(dialog).findByText("اكتب سببًا يراه الطالب.")).toBeTruthy();
    expect(calls.slice(before).some(c => c.path === "/api/volunteer-sessions/step")).toBe(false);
    fireEvent.click(within(dialog).getByRole("button", { name: "اعتماد" }));
    expect(await screen.findByText("اعتُمدت الساعات.")).toBeTruthy();
    const stored = (ledgerOf(p, centerId, "s101") as { sessions: Array<{ sessionId: string; status: string; minutes: number }> }).sessions.find(s => s.sessionId === sessionId);
    expect(stored?.status).toBe("Verified");
    const mine = await fx.asStudent(p, "s101");
    expect(((mine.jsonBody.summary as Json).totals as Json).verifiedHours).toBe(2.5);          // the same one number the student sees
  });

  it("several attested sessions verified at once, each through the server's own verify", async () => {
    await signedSession("s101");
    await signedSession("s102");
    render(<VolunteerPage token={p.token[OFFI]} />);
    fireEvent.click(await screen.findByRole("button", { name: "تحديد كل المعروض (2)" }));
    fireEvent.click(screen.getByRole("button", { name: "اعتماد المحدَّد (2)" }));
    expect(await screen.findByText("اعتُمدت 2 من 2.")).toBeTruthy();
    for (const id of ["s101", "s102"]) expect((ledgerOf(p, centerId, id) as { sessions: Array<{ status: string }> }).sessions[0].status).toBe("Verified");
  });

  it("the ministry file: a stale factor asks a fresh code; the file carries the identity numbers, recorded BEFORE any student is read; none reaches the screen", async () => {
    await signedSession();
    const made: Blob[] = [];
    vi.spyOn(URL, "createObjectURL").mockImplementation(b => { made.push(b as Blob); return "blob:x"; });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    p.clock.t += 11 * MINUTE;                                                                // past the ten-minute window of a sensitive action
    render(<VolunteerPage token={p.token[OFFI]} />);
    await openTab("التقارير");
    fireEvent.click(await screen.findByRole("button", { name: "ملف الوزارة (مع أرقام الهوية)" }));
    fireEvent.click(within(screen.getByRole("group", { name: "تأكيد ملف الوزارة" })).getByRole("button", { name: "تنزيل الملف" }));
    const dialog = await screen.findByRole("dialog", { name: "تأكيد بالتحقق بخطوتين" });
    expect(made).toHaveLength(0);
    fireEvent.change(within(dialog).getByRole("textbox"), { target: { value: totpAt(secret, p.clock.t) } });
    fireEvent.click(within(dialog).getByRole("button", { name: "تأكيد" }));
    expect(await screen.findByText(/نُزّل ملف الوزارة/)).toBeTruthy();
    expect(made).toHaveLength(1);
    const text = new TextDecoder().decode(new Uint8Array(await made[0].arrayBuffer()));
    expect(text).toContain("012345101");
    expect(audits().filter(e => e.action === "volunteer.report.ministry")).toHaveLength(1);
    expect(document.body.textContent).not.toMatch(/012345\d{3}/);
    expect(calls.filter(c => c.path === "/api/volunteer-reports/ministry").map(c => c.status)).toEqual([403, 200]);
  });
});

describe("TV9 the homeroom teacher and the project supervisor", () => {
  it("the homeroom teacher evaluates a reflection with the published form", async () => {
    const reflectionForm = ((await fx.asStudent(p, "s101")).jsonBody.forms as Json).reflection as { criteria: Array<{ id: string; required: boolean }> };
    const answers = reflectionForm.criteria.filter(c => c.required).map(c => ({ id: c.id, text: "تجربة غنية تعلّمت منها الكثير" }));
    expect((await fx.asStudent(p, "s101", "reflect", { answers })).status).toBe(200);
    render(<VolunteerPage token={p.token[ALIA]} />);
    await openTab("التأملات والتقييمات");
    fireEvent.click(await screen.findByRole("button", { name: "تقييم تأمل طالبة تجريبية 101" }));
    const form = screen.getByRole("form", { name: "تقييم تأمل طالبة تجريبية 101" });
    expect(within(form).getAllByText("تجربة غنية تعلّمت منها الكثير").length).toBeGreaterThan(0);
    for (const group of within(form).getAllByRole("group")) fireEvent.click(within(group).getByLabelText("3"));
    fireEvent.click(within(form).getByRole("button", { name: "حفظ التقييم" }));
    expect(await screen.findByText("حُفظ تقييم تأمل طالبة تجريبية 101.")).toBeTruthy();
    const evaluation = (ledgerOf(p, centerId, "s101") as { evaluations: Array<{ kind: string; result: { band: string }; by: string }> }).evaluations.find(e => e.kind === "reflectionEval");
    expect(evaluation?.result.band).toBe("Excellence");
    expect(evaluation?.by).toBe(ALIA);
  });

  it("the project supervisor confirms a member's session from their account; the officer then verifies it", async () => {
    const projectId = (await officer("/api/volunteer-projects/create", { centerId, title: "مشروع الحديقة", description: "", supervisorId: EMAD })).jsonBody.projectId as string;
    await officer("/api/volunteer-projects/add-members", { centerId, projectId, studentIds: ["s101"] });
    await fx.asStudent(p, "s101", "session-create", { projectId, content: { date: "2026-11-25", start: "10:00", end: "12:00", description: "زراعة" }, submit: true, idemKey: "idem-project" });
    render(<VolunteerPage token={p.token[EMAD]} />);
    fireEvent.click(await screen.findByRole("button", { name: "تأكيد ساعات طالبة تجريبية 101 2026-11-25" }));
    expect(await screen.findByText(/أُكّدت ساعات طالبة تجريبية 101/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^اعتماد/ })).toBeNull();                    // the supervisor never verifies
    const s = (ledgerOf(p, centerId, "s101") as { sessions: Array<{ status: string; sessionId: string; version: number }> }).sessions[0];
    expect(s.status).toBe("SupervisorAttested");
    cleanup();
    render(<VolunteerPage token={p.token[OFFI]} />);
    fireEvent.click(await screen.findByRole("button", { name: "فتح ساعات طالبة تجريبية 101 2026-11-25" }));
    fireEvent.click(await within(await screen.findByRole("dialog")).findByRole("button", { name: "اعتماد" }));
    expect(await screen.findByText("اعتُمدت الساعات.")).toBeTruthy();
    expect((ledgerOf(p, centerId, "s101") as { sessions: Array<{ status: string }> }).sessions[0].status).toBe("Verified");
  });
});
