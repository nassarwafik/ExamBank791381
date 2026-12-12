// @vitest-environment happy-dom
/// <reference types="node" />
// BGR5 — «بجروتي+»: the screens beside the class table — the student's card, the dashboard, the rules and the Excel import — against the
// REAL handlers on the in-memory platform (testing/bagrutServer.ts; synthetic names and the synthetic workbook only).
//   • the card: the homeroom teacher adds an attempt, a plan, her estimate and a staff note, and is offered no delete; the coordinator
//     deletes a grade (recorded, the questionnaire is then MISSING — never a zero);
//   • the dashboard: every student counted by the server's status; the name search opens the card;
//   • the rules: a draft is edited and saved; a rule set with unstated facts is NOT published; publishing and activating need the
//     second factor and change what the layer is computed with; the exam dates are saved;
//   • the import: the synthetic class workbook is read in the browser, reported by the server, and applied once.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { TEACHER_SESSION_EXPIRED_EVENT } from "../teacherFetch";
import BagrutPage from "./BagrutPage";
import { MINUTE, enterGrade, fx, request, routeFetch, storedRecord, totpAt, type Call, type Json, type Platform } from "./testing/bagrutServer";

const { ALIA, BASIL, CARMEL, DANA } = fx;
const S101 = "طالب تجريبي 101", S201 = "طالب تجريبي 201";
const HISTORY_1 = "היסטוריה (הערכה חיצונית) 1", HISTORY_2 = "היסטוריה (הערכה חיצונית) 2";
const HOMEROOM = { scope: "homeroom", classId: "cA" };

let p: Platform, cohortId: string, secret: Uint8Array;
let calls: Call[] = [];
let expired = 0;
const onExpired = () => { expired++; };
const record = (studentId: string) => storedRecord(p, cohortId, studentId) as Json;
const settings = async () => (await request(p, p.token[CARMEL], "/api/bagrut-rules?cohortId=" + cohortId + "&scope=layer")).jsonBody as { settings: { ruleSetId: string; sessions: Json[] }; ruleSets: Array<{ ruleSetId: string; state: string; label: string }> };
const openTab = async (name: string) => { fireEvent.click(await screen.findByRole("tab", { name })); };
const posts = (path: string) => calls.filter(c => c.method === "POST" && c.path === path);

async function start(prepare: (p: Platform) => void = () => {}) {
  p = fx.platform();
  prepare(p);
  ({ cohortId, secret } = await fx.cohortWithCoordinator(p));
  await fx.activateSeedRules(p, cohortId);
  calls = routeFetch(() => p);
}
beforeEach(async () => {
  expired = 0;
  window.addEventListener(TEACHER_SESSION_EXPIRED_EVENT, onExpired);
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  await start();
});
afterEach(() => { cleanup(); window.removeEventListener(TEACHER_SESSION_EXPIRED_EVENT, onExpired); vi.restoreAllMocks(); });

describe("BGR5 the student's card", () => {
  it("the homeroom teacher: adds an attempt, the plan, her estimate and a staff note — and is offered no delete", async () => {
    await enterGrade(p, ALIA, cohortId, HOMEROOM, "s101", "history.ext1", 64);
    render(<BagrutPage token={p.token[ALIA]} />);
    fireEvent.click(await screen.findByRole("button", { name: S101 }));
    expect(await screen.findByRole("heading", { level: 2, name: S101 })).toBeTruthy();
    expect(screen.queryByRole("tablist")).toBeNull();                                          // the card replaces the tabs
    expect(screen.getByRole("button", { name: "تعديل 64 في «" + HISTORY_1 + "»" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^حذف 64/ })).toBeNull();

    // a second questionnaire of the same subject
    fireEvent.click(screen.getByRole("button", { name: "إدخال علامة في «" + HISTORY_2 + "»" }));
    const form = screen.getByRole("form", { name: "محاولة جديدة في «" + HISTORY_2 + "»" });
    fireEvent.change(within(form).getByLabelText("علامة الامتحان"), { target: { value: "abc" } });
    fireEvent.click(within(form).getByRole("button", { name: "حفظ المحاولة" }));
    expect((await screen.findByRole("alert")).textContent).toContain("اكتب علامة صحيحة");
    expect(posts("/api/bagrut-records/save")).toEqual([]);                                     // an unreadable grade is never sent
    fireEvent.change(within(form).getByLabelText("علامة الامتحان"), { target: { value: "77" } });
    fireEvent.click(within(form).getByRole("button", { name: "حفظ المحاولة" }));
    expect(await screen.findByText("حُفظت العلامة.")).toBeTruthy();
    expect((record("s101").grades as Record<string, Array<{ exam: number }>>)["history.ext2"].map(a => a.exam)).toEqual([77]);

    // the plan
    fireEvent.change(screen.getByLabelText("المسار"), { target: { value: "ict" } });
    fireEvent.click(within(screen.getByRole("group", { name: "مواد الطالب" })).getByLabelText(/^היסטוריה/)   /* BGR11: the main number (23250) follows the name */);
    fireEvent.click(screen.getByRole("button", { name: "حفظ المسار والمواد" }));
    expect(await screen.findByText("حُفظ المسار والمواد.")).toBeTruthy();
    expect(record("s101").plan).toMatchObject({ trackId: "ict", subjects: ["history"] });

    // her estimate and the staff note
    fireEvent.change(await screen.findByLabelText("التقدير اليدوي"), { target: { value: "chance" } });
    fireEvent.change(screen.getByLabelText("ملاحظة الطاقم"), { target: { value: "ملاحظة تجريبية" } });
    fireEvent.click(screen.getByRole("button", { name: "حفظ التقدير والملاحظة" }));
    expect(await screen.findByText("حُفظ التقدير والملاحظة.")).toBeTruthy();
    expect(record("s101")).toMatchObject({ estimate: "chance", staffNote: "ملاحظة تجريبية" });
    // every one of those writes is in the student's history, with who made it
    const history = (await request(p, p.token[CARMEL], "/api/bagrut-records?cohortId=" + cohortId + "&scope=layer&studentId=s101")).jsonBody.history as Array<{ kind: string; actor: string }>;
    expect(history.map(h => h.kind).sort()).toEqual(["estimate.set", "grade.set", "grade.set", "note.set", "plan.set"]);
    expect(new Set(history.map(h => h.actor))).toEqual(new Set([ALIA]));
    expect(expired).toBe(0);
  });

  it("what she changed and has not saved yet survives the card being read again after another save", async () => {
    await enterGrade(p, ALIA, cohortId, HOMEROOM, "s101", "history.ext1", 64);
    render(<BagrutPage token={p.token[ALIA]} />);
    fireEvent.click(await screen.findByRole("button", { name: S101 }));
    await screen.findByRole("heading", { level: 2, name: S101 });
    const subject = () => within(screen.getByRole("group", { name: "مواد الطالب" })).getByLabelText(/^היסטוריה/)   /* BGR11: the main number (23250) follows the name */ as HTMLInputElement;
    const track = () => screen.getByLabelText("المسار") as HTMLSelectElement;
    const note = () => screen.getByLabelText("ملاحظة الطاقم") as HTMLTextAreaElement;
    // typed, not saved: a track, a subject, an estimate and a staff note
    fireEvent.change(track(), { target: { value: "ict" } });
    fireEvent.click(subject());
    fireEvent.change(screen.getByLabelText("التقدير اليدوي"), { target: { value: "chance" } });
    fireEvent.change(note(), { target: { value: "ملاحظة لم تُحفظ بعد" } });
    // another save on the same card: an attempt
    fireEvent.click(screen.getByRole("button", { name: "إدخال علامة في «" + HISTORY_2 + "»" }));
    const form = screen.getByRole("form", { name: "محاولة جديدة في «" + HISTORY_2 + "»" });
    fireEvent.change(within(form).getByLabelText("علامة الامتحان"), { target: { value: "77" } });
    fireEvent.click(within(form).getByRole("button", { name: "حفظ المحاولة" }));
    expect(await screen.findByText("حُفظت العلامة.")).toBeTruthy();
    expect(await screen.findByRole("button", { name: "تعديل 77 في «" + HISTORY_2 + "»" })).toBeTruthy();   // the card was read again
    // …and nothing she typed was replaced by the stored values, nor saved by the other save
    expect({ track: track().value, subject: subject().checked, estimate: (screen.getByLabelText("التقدير اليدوي") as HTMLSelectElement).value, note: note().value })
      .toEqual({ track: "ict", subject: true, estimate: "chance", note: "ملاحظة لم تُحفظ بعد" });
    expect(record("s101").plan).toMatchObject({ trackId: null, subjects: [] });
    expect(record("s101").staffNote || "").toBe("");
    // the plan is saved as she set it; the note is still hers to save, after that reload too
    fireEvent.click(screen.getByRole("button", { name: "حفظ المسار والمواد" }));
    expect(await screen.findByText("حُفظ المسار والمواد.")).toBeTruthy();
    expect(record("s101").plan).toMatchObject({ trackId: "ict", subjects: ["history"] });
    await waitFor(() => expect(screen.queryByText(/لم يُحدَّد مسار الطالب بعد/)).toBeNull());               // read again, with the plan
    expect({ track: track().value, subject: subject().checked, note: note().value }).toEqual({ track: "ict", subject: true, note: "ملاحظة لم تُحفظ بعد" });
    expect(record("s101").staffNote || "").toBe("");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("a second save right after the first is sent with the revision the first one answered — never refused as her own stale copy", async () => {
    await enterGrade(p, ALIA, cohortId, HOMEROOM, "s101", "history.ext1", 64);
    render(<BagrutPage token={p.token[ALIA]} />);
    fireEvent.click(await screen.findByRole("button", { name: S101 }));
    await screen.findByRole("heading", { level: 2, name: S101 });
    // from here the card's re-reads do not arrive: what the card knows of the record is what it read first and what its saves answered
    const routed = globalThis.fetch;
    const waiting: Array<() => void> = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes("studentId=") && (init?.method || "GET") === "GET") await new Promise<void>(resolve => { waiting.push(resolve); });
      return routed(input, init);
    }) as typeof fetch;
    fireEvent.click(screen.getByRole("button", { name: "إدخال علامة في «" + HISTORY_2 + "»" }));
    const form = screen.getByRole("form", { name: "محاولة جديدة في «" + HISTORY_2 + "»" });
    fireEvent.change(within(form).getByLabelText("علامة الامتحان"), { target: { value: "77" } });
    fireEvent.click(within(form).getByRole("button", { name: "حفظ المحاولة" }));
    expect(await screen.findByText("حُفظت العلامة.")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("المسار"), { target: { value: "ict" } });
    fireEvent.click(screen.getByRole("button", { name: "حفظ المسار والمواد" }));
    expect(await screen.findByText("حُفظ المسار والمواد.")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(record("s101")).toMatchObject({ rev: 3, plan: { trackId: "ict" } });
    expect(waiting.length).toBeGreaterThan(0);                                                 // the re-reads really were held back
    globalThis.fetch = routed;
    waiting.forEach(resolve => resolve());
    expect(await screen.findByRole("button", { name: "تعديل 77 في «" + HISTORY_2 + "»" })).toBeTruthy();
  });

  it("the coordinator deletes a grade: recorded, and the questionnaire is then missing — never a zero", async () => {
    await enterGrade(p, ALIA, cohortId, HOMEROOM, "s101", "history.ext1", 64);
    render(<BagrutPage token={p.token[CARMEL]} />);
    await openTab("الصفوف والعلامات");
    fireEvent.click(await screen.findByRole("button", { name: S101 }));
    fireEvent.click(await screen.findByRole("button", { name: "حذف 64 من «" + HISTORY_1 + "»" }));
    const confirm = await screen.findByRole("dialog", { name: "حذف علامة" });
    fireEvent.click(within(confirm).getByRole("button", { name: "حذف العلامة" }));
    expect(await screen.findByText("حُذفت العلامة.")).toBeTruthy();
    expect(posts("/api/bagrut-records/delete-grade").map(c => c.status)).toEqual([200]);
    const attempts = (record("s101").grades as Record<string, Array<{ exam: number | null; deleted?: boolean }>>)["history.ext1"];
    expect(attempts.filter(a => !a.deleted)).toEqual([]);
    await waitFor(() => expect(screen.queryByRole("button", { name: "حذف 64 من «" + HISTORY_1 + "»" })).toBeNull());
    // the subject held nothing else and is not in the plan: the card says so, and the history keeps the deletion with who made it
    expect(screen.getByText(/لا مادة في خطة الطالب ولا علامة مسجَّلة بعد/)).toBeTruthy();
    const log = screen.getByRole("heading", { name: "سجل تغييرات الطالب" }).closest("details") as HTMLElement;
    await waitFor(() => expect(within(log).getAllByRole("listitem")).toHaveLength(2));
    const deletion = within(log).getAllByRole("listitem").find(li => (li.textContent || "").includes("64 ← محذوفة"));
    expect(deletion?.textContent).toContain(fx.NAMES[CARMEL]);
  });
});

describe("BGR5 the layer dashboard", () => {
  it("counts every student of the layer and opens a student from the name search", async () => {
    render(<BagrutPage token={p.token[CARMEL]} />);
    const counts = await screen.findByRole("list", { name: "الطلاب بحسب حالة الشهادة" });
    expect(within(counts).getAllByRole("listitem")[0].textContent).toBe("3كل الطلاب");
    const total = within(counts).getAllByRole("listitem").slice(1).reduce((n, li) => n + Number(li.querySelector("strong")?.textContent), 0);
    expect(total).toBe(3);                                                                    // each student is in exactly one status
    fireEvent.change(screen.getByLabelText("بحث عن طالب بالاسم"), { target: { value: "تجريبي 201" } });
    const found = await screen.findByRole("region", { name: "نتائج البحث" });
    expect(within(found).getAllByRole("button").map(b => b.textContent)).toEqual([S201]);
    fireEvent.click(within(found).getByRole("button", { name: S201 }));
    expect(await screen.findByRole("heading", { level: 2, name: S201 })).toBeTruthy();
  });
});

describe("BGR5 the rules and the exam dates", () => {
  it("a draft is edited and saved; publishing and activating need the second factor and change what the layer is computed with", async () => {
    const before = await settings();
    render(<BagrutPage token={p.token[CARMEL]} />);
    await openTab("القواعد والمواعيد");
    fireEvent.click(await screen.findByRole("button", { name: /^مسودة جديدة من «/ }));
    const editor = await screen.findByRole("group", { name: "تعديل مسودة القواعد" });
    fireEvent.change(within(editor).getByLabelText("اسم مجموعة القواعد"), { target: { value: "قواعد تجريبية 2" } });
    fireEvent.click(within(editor).getByRole("button", { name: "حفظ المسودة" }));
    expect(await screen.findByText("حُفظت المسودة.")).toBeTruthy();
    expect((await settings()).ruleSets.map(s => [s.label, s.state])).toContainEqual(["قواعد تجريبية 2", "draft"]);

    p.clock.t += 20 * MINUTE;                                                                  // past the short window of a sensitive action
    fireEvent.click(await screen.findByRole("button", { name: "نشر «قواعد تجريبية 2»" }));
    fireEvent.click(within(await screen.findByRole("dialog", { name: "نشر مجموعة القواعد" })).getByRole("button", { name: "نشر" }));
    const ask = await screen.findByRole("form", { name: "التحقق بخطوتين" });
    expect((await settings()).ruleSets.find(s => s.label === "قواعد تجريبية 2")?.state).toBe("draft");   // nothing published before the code
    fireEvent.change(within(ask).getByLabelText("الرمز من تطبيق المصادقة (6 أرقام)"), { target: { value: totpAt(secret, p.clock.t) } });
    fireEvent.click(within(ask).getByRole("button", { name: "تأكيد" }));
    expect(await screen.findByText("نُشرت المجموعة. فعّلها لتُحسب بها نتائج الطبقة.")).toBeTruthy();
    expect(posts("/api/bagrut-rules/publish").map(c => [c.status, c.code])).toEqual([[403, "BAGRUT_STEP_UP_REQUIRED"], [200, ""]]);
    expect(screen.queryByRole("group", { name: "تعديل مسودة القواعد" })).toBeNull();           // a published set is never edited

    fireEvent.click(await screen.findByRole("button", { name: "تفعيل «قواعد تجريبية 2»" }));
    fireEvent.click(within(await screen.findByRole("dialog", { name: "تفعيل مجموعة القواعد" })).getByRole("button", { name: "تفعيل" }));
    expect(await screen.findByText("فُعِّلت المجموعة.")).toBeTruthy();
    const after = await settings();
    expect(after.settings.ruleSetId).not.toBe(before.settings.ruleSetId);
    expect(after.ruleSets.find(s => s.ruleSetId === after.settings.ruleSetId)?.label).toBe("قواعد تجريبية 2");
    expect(expired).toBe(0);
  });

  it("a rule set whose facts are not all stated is NOT published: the server's refusal is shown", async () => {
    render(<BagrutPage token={p.token[CARMEL]} />);
    await openTab("القواعد والمواعيد");
    fireEvent.click(await screen.findByRole("button", { name: "مسودة جديدة من الأوزان الأساسية" }));
    expect(await screen.findByText("أُنشئت مسودة جديدة.")).toBeTruthy();
    const seed = (await settings()).ruleSets.filter(s => s.state === "draft");
    expect(seed).toHaveLength(1);
    fireEvent.click(await screen.findByRole("button", { name: "نشر «" + seed[0].label + "»" }));
    fireEvent.click(within(await screen.findByRole("dialog", { name: "نشر مجموعة القواعد" })).getByRole("button", { name: "نشر" }));
    await waitFor(() => expect(posts("/api/bagrut-rules/publish").map(c => [c.status, c.code])).toEqual([[409, "BAGRUT_RULES_UNCONFIRMED"]]));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect((await settings()).ruleSets.find(s => s.ruleSetId === seed[0].ruleSetId)?.state).toBe("draft");
  });

  it("the exam dates are saved by the coordinator", async () => {
    render(<BagrutPage token={p.token[CARMEL]} />);
    await openTab("القواعد والمواعيد");
    fireEvent.click(await screen.findByRole("button", { name: "إضافة موعد" }));
    fireEvent.change(screen.getByLabelText("اسم الموعد"), { target: { value: "موعد الشتاء" } });
    fireEvent.click(screen.getByRole("button", { name: "إضافة امتحان" }));
    fireEvent.change(screen.getByLabelText("استمارة الامتحان 1 في موعد الشتاء"), { target: { value: "history.ext1" } });
    fireEvent.change(screen.getByLabelText("تاريخ الامتحان 1 في موعد الشتاء"), { target: { value: "2027-01-20" } });
    fireEvent.click(screen.getByRole("button", { name: "حفظ المواعيد" }));
    expect(await screen.findByText("حُفظت المواعيد.")).toBeTruthy();
    expect((await settings()).settings.sessions).toEqual([{ sessionId: "moed-1", label: "موعد الشتاء", exams: [{ questionnaire: "history.ext1", date: "2027-01-20" }] }]);
  });
});

describe("BGR5 the Excel import", () => {
  const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "api", "tests", "fixtures", "bagrut");
  const expected = JSON.parse(readFileSync(join(FIXTURES, "expected.json"), "utf8")) as { students: Array<{ identity: string; sheet: string; grades: Record<string, number> }> };
  const SHEETS: Record<string, string> = { "יב 01": "cA", "יב 02": "cB", "יב 03": "cC" };
  const NOBODY = "000000136", OUTSIDE = "000000135", MOVED = "000000113";
  const userIdOf = (identity: string) => "u" + identity.slice(-3);

  /** The school of the API's import tests: three homeroom classes and an account for every identity number of the workbook but three. */
  async function school() {
    const { studentCodeHash } = createRequire(import.meta.url)("../../api/src/lib/student-auth.js") as { studentCodeHash: (code: string) => string };
    await start(q => {
      q.mem.setJson("platform/classes/cC.json", { schemaVersion: 1, classId: "cC", name: "يب 03 تجريبي", ownerId: BASIL, studentIds: [] });
      q.mem.setJson("platform/classes/cOut.json", { schemaVersion: 1, classId: "cOut", name: "صف خارج الطبقة", ownerId: DANA, studentIds: [] });
      const byClass: Record<string, string[]> = { cA: [], cB: [], cC: [], cOut: [] };
      const seen = new Set<string>();
      for (const s of expected.students) {
        if (seen.has(s.identity) || s.identity === NOBODY) continue;
        seen.add(s.identity);
        const classId = s.identity === OUTSIDE ? "cOut" : s.identity === MOVED ? "cA" : SHEETS[s.sheet];
        const userId = userIdOf(s.identity), ownerId = classId === "cA" ? ALIA : classId === "cOut" ? DANA : BASIL;
        q.mem.setJson("platform/users/" + userId + ".json", { schemaVersion: 3, role: "student", userId, displayName: "حساب " + userId, classId, ownerId, identityNumber: s.identity, code: s.identity });
        q.mem.setJson("platform/auth/" + studentCodeHash(s.identity) + ".json", { userId });
        byClass[classId].push(userId);
      }
      for (const [classId, ids] of Object.entries(byClass)) q.mem.setJson("platform/classes/" + classId + ".json", { ...q.mem.getJson("platform/classes/" + classId + ".json"), studentIds: ids });
    });
    expect((await fx.own(p, "add-homeroom", { cohortId, classId: "cC" })).status).toBe(200);
  }

  it("the synthetic workbook is read in the browser, reported by the server and applied once", async () => {
    await school();
    const bytes = readFileSync(join(FIXTURES, "sample-class-workbook.xlsx"));
    const file = new File([new Uint8Array(bytes)], "sample-class-workbook.xlsx", { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    render(<BagrutPage token={p.token[CARMEL]} />);
    await openTab("الاستيراد من Excel");
    fireEvent.change(await screen.findByLabelText("اختيار ملف Excel"), { target: { files: [file] } });
    expect((await screen.findByText(/^الملف:/, undefined, { timeout: 20000 })).textContent).toContain("3 ورقة");
    expect(posts("/api/bagrut-import/preview")).toEqual([]);                                   // choosing a file sends nothing
    for (const [sheet, classId] of Object.entries(SHEETS)) fireEvent.change(screen.getByLabelText("صف الورقة «" + sheet + "»"), { target: { value: classId } });
    fireEvent.click(screen.getByRole("button", { name: "معاينة" }));
    expect(await screen.findByRole("heading", { name: "3. التقرير قبل الاستيراد" }, { timeout: 20000 })).toBeTruthy();
    expect(storedRecord(p, cohortId, "u101")).toBeNull();                                      // the report writes nothing of a student
    // lines that are not imported by themselves are listed for a decision; the others are counted on the button
    const attention = screen.getByRole("region", { name: "أسطر تحتاج قرارك" });
    expect(within(attention).getAllByText("لا يُستورد").length).toBeGreaterThan(0);
    const applyButton = screen.getByRole("button", { name: /^تطبيق الاستيراد \(\d+ طالب\)$/ });
    const ready = Number(/\((\d+)/.exec(applyButton.textContent || "")?.[1]);
    expect(ready).toBeGreaterThan(30);
    fireEvent.click(applyButton);
    expect((await screen.findByText(/^طُبِّق الاستيراد:/, undefined, { timeout: 20000 })).textContent).toContain("طالب تغيّرت علاماته");
    expect(posts("/api/bagrut-import/apply").map(c => c.status)).toEqual([200]);
    expect(posts("/api/bagrut-import/apply")[0].body).toMatchObject({ acceptOtherClass: [], acceptConflicts: [] });   // nothing ticked, nothing accepted
    // a student of the workbook now holds the workbook's raw grades (compared with the fixture's own expectation)
    const sample = expected.students.find(s => s.identity === "000000102" && Object.keys(s.grades).length > 0);
    expect(sample).toBeTruthy();
    const stored = record(userIdOf("000000102")).grades as Record<string, Array<{ exam: number | null; source?: string }>>;
    for (const [questionnaire, grade] of Object.entries((sample as { grades: Record<string, number> }).grades)) if (typeof grade === "number") expect(stored[questionnaire]?.map(a => a.exam), questionnaire).toEqual([grade]);
    expect(storedRecord(p, cohortId, userIdOf(OUTSIDE))).toBeNull();                           // a student outside the layer is never written
    expect(expired).toBe(0);
  }, 60000);

  // BGR21 — a layer too large for one request: the server applies a slice per request, and the screen asks again until none remain.
  it("the application is asked for slice after slice until nothing remains, and says how far it went", async () => {
    await school();
    (p.deps as Record<string, unknown>).importSlice = { maxStudents: 8 };                      // the server's slice, made small for the test
    const bytes = readFileSync(join(FIXTURES, "sample-class-workbook.xlsx"));
    const file = new File([new Uint8Array(bytes)], "sample-class-workbook.xlsx", { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    render(<BagrutPage token={p.token[CARMEL]} />);
    await openTab("الاستيراد من Excel");
    fireEvent.change(await screen.findByLabelText("اختيار ملف Excel"), { target: { files: [file] } });
    await screen.findByText(/^الملف:/, undefined, { timeout: 20000 });
    for (const [sheet, classId] of Object.entries(SHEETS)) fireEvent.change(screen.getByLabelText("صف الورقة «" + sheet + "»"), { target: { value: classId } });
    fireEvent.click(screen.getByRole("button", { name: "معاينة" }));
    await screen.findByRole("heading", { name: "3. التقرير قبل الاستيراد" }, { timeout: 20000 });
    fireEvent.click(screen.getByRole("button", { name: /^تطبيق الاستيراد \(\d+ طالب\)$/ }));
    expect((await screen.findByText(/^طُبِّق الاستيراد:/, undefined, { timeout: 30000 })).textContent).toContain("34 طالب تغيّرت علاماته");
    const slices = posts("/api/bagrut-import/apply");
    expect(slices.map(c => c.status)).toEqual([200, 200, 200, 200, 200]);                       // 34 students, 8 a request
    expect(new Set(slices.map(c => JSON.stringify(c.body))).size).toBe(1);                      // every slice asks for the same report
    expect(expired).toBe(0);
  }, 60000);

  it("a slice that fails mid-way is reported, and the past imports show the batch still being applied", async () => {
    await school();
    let applied = 0;
    Object.assign(p.deps as Record<string, unknown>, { importSlice: { maxStudents: 8 }, afterStudent: async () => { if (++applied === 11) throw new Error("the function host was recycled"); } });
    const bytes = readFileSync(join(FIXTURES, "sample-class-workbook.xlsx"));
    const file = new File([new Uint8Array(bytes)], "sample-class-workbook.xlsx", { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    render(<BagrutPage token={p.token[CARMEL]} />);
    await openTab("الاستيراد من Excel");
    expect(await screen.findByText("لا استيراد بعد.")).toBeTruthy();
    fireEvent.change(await screen.findByLabelText("اختيار ملف Excel"), { target: { files: [file] } });
    await screen.findByText(/^الملف:/, undefined, { timeout: 20000 });
    for (const [sheet, classId] of Object.entries(SHEETS)) fireEvent.change(screen.getByLabelText("صف الورقة «" + sheet + "»"), { target: { value: classId } });
    fireEvent.click(screen.getByRole("button", { name: "معاينة" }));
    await screen.findByRole("heading", { name: "3. التقرير قبل الاستيراد" }, { timeout: 20000 });
    fireEvent.click(screen.getByRole("button", { name: /^تطبيق الاستيراد \(\d+ طالب\)$/ }));
    expect((await screen.findByRole("alert", undefined, { timeout: 30000 })).textContent).toBeTruthy();
    expect(posts("/api/bagrut-import/apply").map(c => c.status)).toEqual([200, 503]);
    expect(await screen.findByText("قيد التطبيق")).toBeTruthy();                                  // the list was read again after the slices that wrote
    expect(screen.getByText(/^طُبِّق جزء من الاستيراد، وبقي 26 سطر/)).toBeTruthy();                 // the last answer that arrived
  }, 60000);
});

describe("BGR24 the activation shows its effect on the layer first", () => {
  /** A published copy of the active set without civics: what a coordinator would activate. */
  async function withoutCivics() {
    const active = (await settings()).settings.ruleSetId;
    const created = (await request(p, p.token[CARMEL], "/api/bagrut-rules/draft-create", { cohortId, fromRuleSetId: active })).jsonBody.ruleSet as { ruleSetId: string; rev: number; rules: Json & { questionnaires: Array<{ key: string }>; subjects: Array<{ subjectId: string }> } };
    const rules = { ...created.rules, label: "بلا مدنيات", questionnaires: created.rules.questionnaires.filter(q => !q.key.startsWith("civics.")), subjects: created.rules.subjects.filter(s => s.subjectId !== "civics") };
    const saved = await request(p, p.token[CARMEL], "/api/bagrut-rules/draft-save", { cohortId, ruleSetId: created.ruleSetId, expectedRev: created.rev, rules });
    expect((await request(p, p.token[CARMEL], "/api/bagrut-rules/publish", { cohortId, ruleSetId: created.ruleSetId, expectedRev: (saved.jsonBody.ruleSet as { rev: number }).rev })).status).toBe(200);
    return created.ruleSetId;
  }

  it("the confirmation says how many statuses change and which grades would no longer count — before anything is activated", async () => {
    expect((await enterGrade(p, BASIL, cohortId, { scope: "homeroom", classId: "cB" }, "s201", "civics.ext1", 60)).status).toBe(200);
    const candidate = await withoutCivics();
    render(<BagrutPage token={p.token[CARMEL]} />);
    await openTab("القواعد والمواعيد");
    fireEvent.click(await screen.findByRole("button", { name: "تفعيل «بلا مدنيات»" }));
    const dialog = await screen.findByRole("dialog", { name: "تفعيل مجموعة القواعد" });
    expect(dialog.textContent).toContain("لا تتغيّر حالة أي طالب من 3. علامات في استمارات ليست في المجموعة تبقى مسجَّلة ولا تُحسب: civics.ext1 (1).");
    expect([posts("/api/bagrut-rules/impact").length, posts("/api/bagrut-rules/activate").length]).toEqual([1, 0]);   // read first, nothing activated
    expect((await settings()).settings.ruleSetId).not.toBe(candidate);
    fireEvent.click(within(dialog).getByRole("button", { name: "تفعيل" }));
    expect(await screen.findByText("فُعِّلت المجموعة.")).toBeTruthy();
    expect((await settings()).settings.ruleSetId).toBe(candidate);
  });

  it("when the effect cannot be read, the confirmation says so and the coordinator still decides", async () => {
    await withoutCivics();
    render(<BagrutPage token={p.token[CARMEL]} />);
    await openTab("القواعد والمواعيد");
    const button = await screen.findByRole("button", { name: "تفعيل «بلا مدنيات»" });
    p.mem.setJson("platform/bagrut/data/" + cohortId + "/students/s101.json", { schemaVersion: 1, broken: true });   // a record now unreadable
    fireEvent.click(button);
    const dialog = await screen.findByRole("dialog", { name: "تفعيل مجموعة القواعد" });
    expect(dialog.textContent).toContain("تعذّر حساب أثر التفعيل على الطلاب.");
    expect(posts("/api/bagrut-rules/impact").map(c => c.status)).toEqual([503]);
    fireEvent.click(within(dialog).getByRole("button", { name: "تفعيل" }));
    expect(await screen.findByText("فُعِّلت المجموعة.")).toBeTruthy();
  });
});
