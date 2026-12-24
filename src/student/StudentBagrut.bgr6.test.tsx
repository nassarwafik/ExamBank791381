// @vitest-environment happy-dom
/// <reference types="node" />
// BGR6 — «بطاقتي في البجروت»: acceptance of the student's screen (docs/enterprise-bagrut-bgr-plan.md §8, §12, §20). The REAL portal and
// the REAL page run against the REAL handlers of the module on the in-memory blob store (the platform of the API tests — synthetic
// names only): the browser's fetch for /api/student-bagrut and the staff's routes is routed to them, so the screen is answered by
// the server's own decisions.
//   1. a student sees their own grades, what is missing, the lowest grade still needed and the dates — the coordinator's very numbers
//   2. nothing of the manual estimate, the staff note or who entered a grade is on the page
//   3. a student of no Bagrut cohort sees the portal exactly as before: no entry, no page
//   4. a failed read shows nothing; a failed RE-read keeps the last card and says so; a card that is gone closes the page
//   5. «بطاقتي في البجروت» and «علاماتي» are two separate places: the card is its own view, «بجروتي+» (BGR19)
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { openStudentView } from "./portalViews.testkit";
import StudentPortal from "../StudentPortal";
import StudentBagrutPage, { StudentBagrutEntry } from "./StudentBagrut";
import { useStudentBagrut } from "./useStudentBagrut";
import { fx, request, routeFetch, storedRecord, studentToken, type Call, type Json, type Platform } from "../bagrutScreens/testing/bagrutServer";

const { ALIA, CARMEL, NAMES } = fx;
const NOTE = "ملاحظة-الطاقم-CANARY-5521";
const HISTORY = "היסטוריה", HISTORY_1 = "היסטוריה (הערכה חיצונית) 1", HISTORY_2 = "היסטוריה (הערכה חיצונית) 2", HISTORY_ALT = "היסטוריה (הערכה חלופית)", ICT = "מערכות תקשוב";

let p: Platform, cohortId: string;
let calls: Call[] = [];
const cardCalls = () => calls.filter(c => c.path === "/api/student-bagrut");

const withMagen = (seed: Json): Json => ({
  ...seed,
  questionnaires: (seed.questionnaires as Json[]).map(q => (q.key === "history.ext1" ? { ...q, magen: {} } : q)),
  tracks: [{ trackId: "ict", labels: { he: ICT, ar: "أنظمة الاتصالات" }, slots: [{ slotId: "major", labels: { he: "מגמה", ar: "التخصّص" }, anyOf: ["ict"] }, { slotId: "history", labels: { he: HISTORY }, anyOf: ["history"] }] }],
  eligibility: { ...(seed.eligibility as Json), minUnits: 7, schoolItems: [{ itemId: "community", labels: { he: "מעורבות חברתית", ar: "التداخل الاجتماعي" } }, { itemId: "sport", labels: { he: "חינוך גופני" } }] }
});
const SESSIONS = [
  { sessionId: "summer-2026", label: "صيف 2026", exams: [{ questionnaire: "history.ext2", date: "2026-06-10" }] },
  { sessionId: "winter-2027", label: "شتاء 2027", exams: [{ questionnaire: "history.ext2", date: "2027-01-22" }, { questionnaire: "history.ext1", date: "2027-01-20" }, { questionnaire: "ict.ext", date: "2027-01-25" }] }
];
const grade = (questionnaire: string, exam: number, extra: Json = {}) => ({ kind: "grade.set", questionnaire, status: "graded", exam, magen: null, sessionId: null, ...extra });
async function save(who: string, studentId: string, ops: Json[]) {
  const stored = storedRecord(p, cohortId, studentId);
  const scope = who === CARMEL ? { scope: "layer" } : { scope: "homeroom", classId: "cA" };
  const r = await request(p, p.token[who], "/api/bagrut-records/save", { cohortId, ...scope, students: [{ studentId, expectedRev: stored ? stored.rev : 0, ops }] });
  expect([r.status, ((r.jsonBody.results as Json[])[0] as Json).ok]).toEqual([200, true]);
}
const staffRequired = async (studentId: string, subjectId: string) => {
  const r = await request(p, p.token[CARMEL], "/api/bagrut-records?cohortId=" + cohortId + "&scope=layer&studentId=" + studentId);
  return (((r.jsonBody.results as Json).subjects as Record<string, Json>)[subjectId].required as { kind: string; grade?: number });
};

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: fx.T0 });   // BGR50: the page counts the days left on its own clock, the fixture's day
  p = fx.platform();
  ({ cohortId } = await fx.cohortWithCoordinator(p));
  await fx.activateSeedRules(p, cohortId, withMagen);
  const settings = (await request(p, p.token[CARMEL], "/api/bagrut-rules?cohortId=" + cohortId + "&scope=layer")).jsonBody.settings as Json;
  expect((await request(p, p.token[CARMEL], "/api/bagrut-rules/sessions-save", { cohortId, expectedRev: settings.rev, sessions: SESSIONS })).status).toBe(200);
  await save(ALIA, "s101", [
    { kind: "plan.set", trackId: "ict", subjects: ["ict", "history"], schoolItemsDone: ["community"] },
    grade("ict.ext", 80, { sessionId: "summer-2026" }), grade("ict.alt", 90),
    { kind: "grade.set", questionnaire: "history.ext1", status: "not_taken", exam: null, magen: 70, sessionId: null },
    grade("history.alt", 90), grade("math.35381", 85),
    { kind: "estimate.set", estimate: "slim" }, { kind: "note.set", staffNote: NOTE }
  ]);
  await save(ALIA, "s102", [{ kind: "plan.set", trackId: "ict", subjects: ["ict"], schoolItemsDone: [] }, grade("ict.ext", 97)]);
  calls = routeFetch(() => p);
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

/** The portal's own wiring, alone: the read, the entry and the page. */
function Card({ token }: { token: string }) {
  const bagrut = useStudentBagrut(token);
  return (
    <div>
      <StudentBagrutEntry card={bagrut.card} onOpen={() => bagrut.reload()} />
      {bagrut.card && <StudentBagrutPage card={bagrut.card} stale={bagrut.stale} token={token} onBack={() => undefined} />}
    </div>
  );
}
const subjectOf = (name: string) => screen.getByRole("article", { name });
const partsOf = (name: string) => Array.from(subjectOf(name).querySelectorAll(".eb-sbg-part-row")).map(row => Array.from(row.children).map(c => c.textContent));

describe("BGR6 the student's own card", () => {
  it("their grades, what is missing, the lowest grade still needed and the dates — the coordinator's very numbers", async () => {
    render(<Card token={studentToken(p, "s101")} />);
    const entry = await screen.findByRole("region", { name: "بطاقتي في البجروت" });
    expect(within(entry).getByText("ما زال ينقصك").className).toContain("eb-badge");
    expect(within(entry).getByText(/امتحانك القادم:/).textContent).toBe("امتحانك القادم: 20/01/2027 — " + HISTORY_1 + " (بعد 49 يومًا)");

    expect(screen.getByRole("heading", { level: 1, name: "بطاقتي في البجروت" })).toBeTruthy();
    expect(document.querySelector(".eb-sbg-sub")?.textContent).toBe("طبقة خريجي 2027 (تجريبية) · يب 01 تجريبي · المسار: أنظمة الاتصالات");
    // The certificate: the status in words, the counts, and every reason.
    const certificate = screen.getByRole("region", { name: "حالة الشهادة" });
    expect(within(certificate).getByText("ما زال ينقصك").className).toContain("eb-badge");
    expect(Array.from(certificate.querySelectorAll(".eb-sbg-counts > div")).map(d => d.textContent)).toEqual(["الوحدات المنجَزة5 من 7", "مواد 5 وحدات1 من 1"]);
    expect(Array.from(certificate.querySelectorAll(".eb-sbg-reasons li")).map(li => li.textContent)).toEqual([
      "«" + HISTORY + "» لم تكتمل.", "الوحدات: أنجزت 5 من 7 (الممكن بلوغه بخطتك 7).", "تقييم مدرسي لم يُنجَز: «חינוך גופני»."]);

    // A finished subject: its final; an open one: what is asked. A missing component is in words, never a zero.
    expect(within(subjectOf(ICT)).getByText("ناجح").className).toContain("eb-badge");
    expect(within(subjectOf(ICT)).getByLabelText("العلامة النهائية: 83")).toBeTruthy();
    expect(subjectOf(ICT).querySelector(".eb-sbg-subject-line")?.textContent).toBe("علامتك النهائية 83.");
    expect(partsOf(ICT)).toEqual([["מערכות תקשוב (הערכה חיצונית)791381", "70%", "80"], ["מערכות תקשוב (הערכה חלופית)791283 · 791282", "30%", "90"]]);
    expect(Array.from(subjectOf(ICT).querySelectorAll(".eb-sbg-attempts li")).map(li => li.textContent)).toEqual(["80صيف 2026"]);
    expect(within(subjectOf(HISTORY)).getByText("لم تكتمل").className).toContain("eb-badge");
    expect(subjectOf(HISTORY).querySelector(".eb-sbg-final")).toBeNull();
    expect(partsOf(HISTORY)).toEqual([[HISTORY_1, "35%", "لم تُمتحن بعد"], [HISTORY_2, "35%", "لم تُمتحن بعد"], [HISTORY_ALT + "23283 · 23282", "30%", "90"]]);
    expect(Array.from(subjectOf(HISTORY).querySelectorAll(".eb-sbg-attempts li")).map(li => li.textContent)).toEqual(["مجين 70 — لم تُمتحن بعد"]);

    // The lowest grade still needed is the coordinator's number, on the subject and on each coming exam.
    const required = await staffRequired("s101", "history");
    expect([required.kind, required.grade]).toEqual(["required", 34]);
    expect(subjectOf(HISTORY).querySelector(".eb-sbg-subject-line")?.textContent).toBe("يلزمك " + required.grade + " على الأقل في كل مكوّن متبقٍّ لتبلغ علامة النجاح (55).");
    const exams = screen.getByRole("region", { name: "امتحاناتي القادمة" });
    expect(Array.from(exams.querySelectorAll(".eb-sbg-exam")).map(li => Array.from(li.children).map(c => c.textContent))).toEqual([
      ["20/01/2027 · شتاء 2027بعد 49 يومًا", HISTORY_1, HISTORY + ": يلزمك " + required.grade + " على الأقل في الامتحان (مجينك 70)"],
      ["22/01/2027 · شتاء 2027بعد 51 يومًا", HISTORY_2, HISTORY + ": يلزمك " + required.grade + " على الأقل"]
    ]);
    // A grade no planned subject counts is still shown; the school's own items are listed.
    const others = screen.getByRole("region", { name: "علامات أخرى مسجَّلة" });
    expect(Array.from(others.querySelectorAll(".eb-sbg-part-row")).map(row => Array.from(row.children).map(c => c.textContent))).toEqual([["מתמטיקה 3 יח\"ל (הערכה חיצונית)35381 · 35371", "", "85"]]);
    expect(Array.from(screen.getByRole("region", { name: "التقييمات المدرسية" }).querySelectorAll("li")).map(li => li.textContent)).toEqual(["التداخل الاجتماعيأُنجز", "חינוך גופניلم يُنجَز بعد"]);
    expect(cardCalls().map(c => [c.method, c.status])).toEqual([["GET", 200]]);
  });

  it("a retake lists every attempt and marks the one that counts; a lone status is said once, in words", async () => {
    await save(CARMEL, "s101", [grade("history.alt", 60, { sessionId: "winter-2027" }), { kind: "grade.set", questionnaire: "history.ext2", status: "blocked", exam: null, magen: null, sessionId: null }]);
    render(<Card token={studentToken(p, "s101")} />);
    await screen.findByRole("heading", { level: 1, name: "بطاقتي في البجروت" });
    // The rule set keeps the highest attempt: 90 still counts, and the page says which.
    expect(partsOf(HISTORY)).toEqual([[HISTORY_1, "35%", "لم تُمتحن بعد"], [HISTORY_2, "35%", "محجوبة (חסם)"], [HISTORY_ALT + "23283 · 23282", "30%", "90"]]);
    expect(Array.from(subjectOf(HISTORY).querySelectorAll(".eb-sbg-attempts li")).map(li => li.textContent)).toEqual(["مجين 70 — لم تُمتحن بعد", "90المحتسبة", "60شتاء 2027"]);
    // A blocked component puts the certificate «at risk» — in words.
    expect(within(screen.getByRole("region", { name: "حالة الشهادة" })).getByText("في خطر").className).toContain("eb-badge");
    expect(Array.from(document.querySelectorAll(".eb-sbg-mark")).map(m => m.textContent)).not.toContain("0");
  });

  it("nothing of the manual estimate, the staff note or who entered a grade is on the page — nor another student's grade", async () => {
    render(<Card token={studentToken(p, "s101")} />);
    await screen.findByRole("heading", { level: 1, name: "بطاقتي في البجروت" });
    const text = document.body.textContent || "", html = document.body.innerHTML;
    for (const canary of [NOTE, "CANARY", "slim", "סיכוי", "فرصة ضعيفة", "التقدير", "ملاحظة الطاقم", ...Object.values(NAMES), ALIA, CARMEL, "000000101", "97", "أدخلها", "سجل التغييرات"]) {
      expect([canary, text.includes(canary), html.includes(canary)]).toEqual([canary, false, false]);
    }
    // The staff's own card does hold them (the canaries are real).
    const staff = await request(p, p.token[CARMEL], "/api/bagrut-records?cohortId=" + cohortId + "&scope=layer&studentId=s101");
    expect([(staff.jsonBody.record as Json).estimate, (staff.jsonBody.record as Json).staffNote]).toEqual(["slim", NOTE]);
    // Each student sees their own card only.
    cleanup();
    render(<Card token={studentToken(p, "s102")} />);
    await screen.findByRole("heading", { level: 1, name: "بطاقتي في البجروت" });
    expect(partsOf(ICT)).toEqual([["מערכות תקשוב (הערכה חיצונית)791381", "70%", "97"], ["מערכות תקשוב (הערכה חלופית)791283 · 791282", "30%", "لم تُمتحن بعد"]]);
    // None of s101's subjects, grades or magen: only the track's own requirement is named.
    expect([screen.queryByRole("article", { name: HISTORY }), screen.queryByRole("region", { name: "علامات أخرى مسجَّلة" })]).toEqual([null, null]);
    for (const theirs of ["مجين", "85", "90", "صيف 2026", HISTORY_1]) expect([theirs, (document.body.textContent || "").includes(theirs)]).toEqual([theirs, false]);
  });

  it("a grade the staff enter afterwards shows on the next read; a re-read that fails keeps the last card and says so", async () => {
    render(<Card token={studentToken(p, "s101")} />);
    await screen.findByRole("heading", { level: 1, name: "بطاقتي في البجروت" });
    await save(CARMEL, "s101", [grade("history.ext2", 100)]);
    fireEvent.click(screen.getByRole("button", { name: "افتح بطاقتي" }));
    await waitFor(() => expect(partsOf(HISTORY)[1]).toEqual([HISTORY_2, "35%", "100"]));
    const required = await staffRequired("s101", "history");
    expect(subjectOf(HISTORY).querySelector(".eb-sbg-subject-line")?.textContent).toBe("ضمنت النجاح في هذه المادة مهما كانت العلامات المتبقية.");
    expect(required.kind).toBe("guaranteed");
    expect(screen.queryByRole("status")).toBeNull();
    // The storage fails on the next read: the card stays, with the notice — nothing is emptied, nothing becomes a zero.
    const settingsName = "platform/bagrut/data/" + cohortId + "/settings.json";
    const settings = p.mem.getJson(settingsName);
    p.mem.setJson(settingsName, { ...settings, sessions: "unreadable" });
    fireEvent.click(screen.getByRole("button", { name: "افتح بطاقتي" }));
    expect((await screen.findByRole("status")).textContent).toBe("تعذّر تحديث البطاقة الآن. المعروض آخر ما قُرئ في هذه الجلسة.");
    expect(partsOf(HISTORY)[1]).toEqual([HISTORY_2, "35%", "100"]);
    expect(cardCalls().map(c => c.status)).toEqual([200, 200, 503]);
    // It reads again: the notice goes.
    p.mem.setJson(settingsName, settings);
    fireEvent.click(screen.getByRole("button", { name: "افتح بطاقتي" }));
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
    expect(cardCalls().map(c => c.status)).toEqual([200, 200, 503, 200]);
  });

  it("an answer that arrives late never replaces a newer one", async () => {
    render(<Card token={studentToken(p, "s101")} />);
    await screen.findByRole("heading", { level: 1, name: "بطاقتي في البجروت" });
    expect(partsOf(HISTORY)[1]).toEqual([HISTORY_2, "35%", "لم تُمتحن بعد"]);
    // The next read is answered by the server at once (the card as it is NOW) but reaches the screen late.
    const routed = globalThis.fetch;
    let release = () => {};
    const held = new Promise<void>(resolve => { release = resolve; });
    let slow = true;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const answer = await routed(input, init);
      if (slow && String(input) === "/api/student-bagrut") { slow = false; await held; }
      return answer;
    }) as typeof fetch;
    fireEvent.click(screen.getByRole("button", { name: "افتح بطاقتي" }));
    await waitFor(() => expect(cardCalls()).toHaveLength(2));
    // A grade is entered, and a newer read shows it.
    await save(CARMEL, "s101", [grade("history.ext2", 100)]);
    fireEvent.click(screen.getByRole("button", { name: "افتح بطاقتي" }));
    await waitFor(() => expect(partsOf(HISTORY)[1]).toEqual([HISTORY_2, "35%", "100"]));
    // The older answer lands now: the card on the screen stays the newer one.
    release();
    await new Promise(r => setTimeout(r, 0));
    await new Promise(r => setTimeout(r, 0));
    expect(partsOf(HISTORY)[1]).toEqual([HISTORY_2, "35%", "100"]);
    expect(cardCalls().map(c => c.status)).toEqual([200, 200, 200]);
    globalThis.fetch = routed;
  });

  it("a first read that fails, an expired session or a student of no cohort: nothing at all — and a new session never shows the last one's card", async () => {
    const settingsName = "platform/bagrut/data/" + cohortId + "/settings.json";
    const settings = p.mem.getJson(settingsName);
    p.mem.setJson(settingsName, { ...settings, sessions: "unreadable" });
    const first = render(<Card token={studentToken(p, "s101")} />);
    await waitFor(() => expect(cardCalls().map(c => c.status)).toEqual([503]));
    await new Promise(r => setTimeout(r, 0));
    expect(document.body.textContent).toBe("");
    p.mem.setJson(settingsName, settings);
    first.unmount();
    render(<Card token="not-a-token" />);
    await waitFor(() => expect(cardCalls().map(c => c.status)).toEqual([503, 401]));
    await new Promise(r => setTimeout(r, 0));
    expect(document.body.textContent).toBe("");
    cleanup();
    // s201's class is a homeroom, but nothing was entered and no plan chosen: an honest empty card. A class that is no homeroom: nothing.
    p.mem.setJson("platform/classes/cZ.json", { schemaVersion: 1, classId: "cZ", name: "صف آخر تجريبي", ownerId: ALIA, studentIds: ["s901"] });
    p.mem.setJson("platform/users/s901.json", { schemaVersion: 3, role: "student", userId: "s901", displayName: "طالب تجريبي 901", classId: "cZ", ownerId: ALIA, code: "000000901" });
    const view = render(<Card token={studentToken(p, "s901")} />);
    await waitFor(() => expect(cardCalls().map(c => c.status)).toEqual([503, 401, 200]));
    await new Promise(r => setTimeout(r, 0));
    expect(document.body.textContent).toBe("");
    // The same screen, a new session: s101's card appears; back to s901's session: it is gone at once (before any answer).
    view.rerender(<Card token={studentToken(p, "s101")} />);
    await screen.findByRole("heading", { level: 1, name: "بطاقتي في البجروت" });
    view.rerender(<Card token={studentToken(p, "s901")} />);
    expect(document.body.textContent).toBe("");
    await waitFor(() => expect(cardCalls()).toHaveLength(5));
    await new Promise(r => setTimeout(r, 0));
    expect(document.body.textContent).toBe("");
  });

  it("an honest empty card: no track, no subject, no exam — in words, with no zero grade anywhere", async () => {
    render(<Card token={studentToken(p, "s201")} />);
    await screen.findByRole("heading", { level: 1, name: "بطاقتي في البجروت" });
    expect(screen.getByText("لم تُحدَّد موادك بعد. راجع مربّي صفك.")).toBeTruthy();
    expect(screen.getByText("لا موعد امتحان قادم مسجَّل لمكوّن ينقصك.")).toBeTruthy();
    expect(Array.from(document.querySelectorAll(".eb-sbg-reasons li")).map(li => li.textContent)).toContain("لم يُحدَّد مسارك بعد. راجع مربّي صفك.");
    expect(document.querySelectorAll(".eb-sbg-mark, .eb-sbg-final").length).toBe(0);
    expect(screen.queryByRole("region", { name: "علامات أخرى مسجَّلة" })).toBeNull();
  });
});

describe("BGR6/BGR19 in the student's portal: the «بجروتي+» view, apart from «علاماتي»", () => {
  const dashboard = (studentId: string) => ({
    ok: true, student: { userId: studentId, code: "C", displayName: "طالب تجريبي", classId: "cA", avatarId: "a1", shareAchievements: true },
    classroom: { classId: "cA", name: "يب 01 تجريبي", grade: "12", schoolYear: "2026" }, assignments: [],
    stats: { assigned: 0, completed: 0, average: null, pendingReview: 0, finalized: 0, inProgress: 0, averageFinalized: null }
  });
  const GRADEBOOK = { ok: true, classes: [{ classId: "cA", className: "يب 01 تجريبي", final: null, parts: [{ categoryId: "m", title: "الشهري", weight: 30, approvedAt: "x", value: 72.5, display: 72.5, items: [{ itemId: "hw", title: "الوظيفة 1", weight: 100, kind: "assignment", state: "graded", display: 72.5 }] }] }] };
  /** The portal with its other reads stubbed; /api/student-bagrut goes to the real handler. */
  function mountPortal(studentId: string) {
    const real = globalThis.fetch;
    const others: string[] = [];
    globalThis.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/api/student-bagrut")) return real(input, init);
      others.push(url.replace(/\?.*$/, ""));
      const body = url.includes("/api/student-dashboard") ? dashboard(studentId) : url.includes("/api/student-gradebook") ? GRADEBOOK : url.includes("/api/achievement-feed") ? { ok: true, posts: [] }
        : url.includes("/api/student-project-tracker") ? { ok: true, enrolled: false } : url.includes("/api/student-learning-materials") ? { ok: true, materials: [] } : null;
      return Promise.resolve({ status: body ? 200 : 404, ok: Boolean(body), json: async () => body || { ok: false } } as Response);
    }) as unknown as typeof fetch;
    const onLogout = vi.fn();
    const view = render(<StudentPortal token={studentToken(p, studentId)} displayName="طالب تجريبي" onLogout={onLogout} />);
    const signInAs = (other: string) => view.rerender(<StudentPortal token={studentToken(p, other)} displayName="طالب تجريبي" onLogout={onLogout} />);
    return { onLogout, others, signInAs };
  }

  // BGR19 (owner decision 2026-12-09, design record §33): the card is no longer a page over the portal but the highlighted view
  // «بجروتي+», right after «التقدم». These three tests replace BGR6's «a page of its own» tests; what they prove is kept: the entry
  // stays in «التقدم» apart from «علاماتي», opening reads the card afresh, a card that is gone takes the destination away without
  // signing the student out, and a new session never shows the previous one's card.
  const viewBar = () => Array.from(screen.getByRole("navigation", { name: "أقسام بوابة الطالب" }).querySelectorAll("button")).map(b => [b.textContent, b.classList.contains("is-emphasis")]);
  const phoneBar = () => Array.from(document.querySelectorAll(".eb-sp-quicknav-item")).map(b => [b.getAttribute("data-view"), b.classList.contains("is-emphasis")]);
  const shownView = () => Array.from(document.querySelectorAll("[data-view]")).filter(v => v.classList.contains("eb-sp-view") && !(v as HTMLElement).hidden).map(v => v.getAttribute("data-view"));

  it("«بجروتي+» is a highlighted view right after «التقدم» (view bar and phone bar); the entry in «التقدم» opens it", async () => {
    const { onLogout } = mountPortal("s101");
    await screen.findByText(/مرحبًا/);
    await openStudentView("بجروتي+");
    expect(viewBar()).toEqual([["اليوم", false], ["المواد", false], ["الواجبات", false], ["التقدم", false], ["بجروتي+", true]]);
    expect(phoneBar()).toEqual([["today", false], ["learning", false], ["tasks", false], ["progress", false], ["bagrut", true], ["projects", false]]);
    // The view: the card, inside the portal (its view bar stays); «علاماتي» is in another, hidden view.
    const title = await screen.findByRole("heading", { level: 2, name: "بطاقتي في البجروت" });
    expect([title.closest("[data-view]")?.getAttribute("data-view"), shownView(), window.location.hash]).toEqual(["bagrut", ["bagrut"], "#/s/bagrut"]);
    expect(screen.queryByRole("region", { name: "علاماتي" })).toBeNull();
    expect(within(subjectOf(ICT)).getByLabelText("العلامة النهائية: 83")).toBeTruthy();
    expect(screen.getByRole("region", { name: "خطتي للبجروت الكامل" })).toBeTruthy();
    await waitFor(() => expect(cardCalls().map(c => c.status)).toEqual([200, 200]));   // read when the portal opened, and again when the view did

    // From «التقدم»: the entry still sits beside «علاماتي», never inside it, and «افتح بطاقتي» opens the view.
    await openStudentView("التقدم");
    const entry = await screen.findByRole("region", { name: "بطاقتي في البجروت" });
    const marks = await screen.findByRole("region", { name: "علاماتي" });
    expect([marks.contains(entry), entry.contains(marks), entry.closest("[data-view]")?.getAttribute("data-view")]).toEqual([false, false, "progress"]);
    expect([marks.textContent?.includes("البجروت"), entry.textContent?.includes("الشهري")]).toEqual([false, false]);
    fireEvent.click(within(entry).getByRole("button", { name: "افتح بطاقتي" }));
    await waitFor(() => expect(shownView()).toEqual(["bagrut"]));
    await waitFor(() => expect(cardCalls().map(c => c.status)).toEqual([200, 200, 200]));
    expect(onLogout).not.toHaveBeenCalled();
  });

  it("a link to #/s/bagrut opens the view once the card is read; a card that is gone takes the view away — the student stays signed in", async () => {
    window.history.replaceState(null, "", "#/s/bagrut");
    const { onLogout } = mountPortal("s101");
    expect(await screen.findByRole("heading", { level: 2, name: "بطاقتي في البجروت" })).toBeTruthy();
    expect(shownView()).toEqual(["bagrut"]);
    expect((await fx.own(p, "remove-homeroom", { cohortId, classId: "cA" })).status).toBe(200);
    await openStudentView("التقدم");
    fireEvent.click(within(await screen.findByRole("region", { name: "بطاقتي في البجروت" })).getByRole("button", { name: "افتح بطاقتي" }));
    await waitFor(() => expect(cardCalls().map(c => c.status)).toEqual([200, 200]));
    await waitFor(() => expect(shownView()).toEqual(["today"]));
    expect([screen.queryByRole("heading", { name: "بطاقتي في البجروت" }), screen.queryByRole("region", { name: "بطاقتي في البجروت" })]).toEqual([null, null]);
    expect(viewBar().map(([label]) => label)).not.toContain("بجروتي+");
    expect(phoneBar().map(([key]) => key)).not.toContain("bagrut");
    expect(onLogout).not.toHaveBeenCalled();
    window.history.replaceState(null, "", "#");
  });

  it("a new session never shows the previous one's card: the view is empty until its own read, then holds its own card", async () => {
    const { signInAs } = mountPortal("s101");
    await screen.findByText(/مرحبًا/);
    await openStudentView("بجروتي+");
    await screen.findByRole("heading", { level: 2, name: "بطاقتي في البجروت" });
    await waitFor(() => expect(cardCalls()).toHaveLength(2));
    signInAs("s102");
    expect(document.body.textContent).not.toContain("طبقة خريجي 2027 (تجريبية) · يب 01 تجريبي · المسار");
    expect(document.querySelector("[aria-label='العلامة النهائية: 83']")).toBeNull();
    await waitFor(() => expect(cardCalls()).toHaveLength(3));
    await waitFor(() => expect(partsOf(ICT)[0]).toEqual(["מערכות תקשוב (הערכה חיצונית)791381", "70%", "97"]));
    expect(document.querySelector("[aria-label='العلامة النهائية: 83']")).toBeNull();
    window.history.replaceState(null, "", "#");
  });

  it("a student of no Bagrut cohort: the portal exactly as before — one read, no entry, no page", async () => {
    p.mem.setJson("platform/classes/cZ.json", { schemaVersion: 1, classId: "cZ", name: "صف آخر تجريبي", ownerId: ALIA, studentIds: ["s901"] });
    p.mem.setJson("platform/users/s901.json", { schemaVersion: 3, role: "student", userId: "s901", displayName: "طالب تجريبي 901", classId: "cZ", ownerId: ALIA, code: "000000901" });
    const { onLogout } = mountPortal("s901");
    await screen.findByText(/مرحبًا/);
    await openStudentView("التقدم");
    await screen.findByRole("region", { name: "علاماتي" });
    await waitFor(() => expect(cardCalls().map(c => [c.method, c.status, c.body])).toEqual([["GET", 200, null]]));
    await new Promise(r => setTimeout(r, 0));
    expect([screen.queryByRole("region", { name: "بطاقتي في البجروت" }), screen.queryByRole("button", { name: "افتح بطاقتي" }), document.body.textContent?.includes("البجروت")]).toEqual([null, null, false]);
    // BGR19 — no «بجروتي+» in either bar: the five views exactly as before.
    expect([viewBar().map(([label]) => label), phoneBar().map(([key]) => key)]).toEqual([["اليوم", "المواد", "الواجبات", "التقدم"], ["today", "learning", "tasks", "progress", "projects"]]);
    // A failing card route never signs the student out and never shows an error on the portal.
    cleanup();
    const settingsName = "platform/bagrut/data/" + cohortId + "/settings.json";
    p.mem.setJson(settingsName, { ...p.mem.getJson(settingsName), sessions: "unreadable" });
    calls.length = 0;
    const again = mountPortal("s101");
    await screen.findByText(/مرحبًا/);
    await openStudentView("التقدم");
    await waitFor(() => expect(cardCalls().map(c => c.status)).toEqual([503]));
    await new Promise(r => setTimeout(r, 0));
    expect([screen.queryByRole("region", { name: "بطاقتي في البجروت" }), screen.queryByRole("alert"), document.body.textContent?.includes("البجروت")]).toEqual([null, null, false]);
    expect([onLogout.mock.calls.length, again.onLogout.mock.calls.length]).toEqual([0, 0]);
  });
});
