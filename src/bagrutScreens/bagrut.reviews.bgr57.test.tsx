// @vitest-environment happy-dom
/// <reference types="node" />
// BGR57 — grade review requests on the screen (design record §65): the REAL student card and the REAL staff page in front of the real handlers
// on the in-memory store (synthetic data only).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import BagrutPage from "./BagrutPage";
import { alertsText, alertsTotal } from "./bagrutEntry";
import StudentBagrutPage from "../student/StudentBagrut";
import { reviewDay } from "../student/studentBagrutReviewWords";
import { useStudentBagrut } from "../student/useStudentBagrut";
import { fx, request, routeFetch, storedRecord, studentToken, totpAt, type Call, type Json, type Platform } from "./testing/bagrutServer";

const { ALIA, CARMEL, NAMES } = fx;
let p: Platform, cohortId: string, calls: Call[], secret: Uint8Array;
type Stored = { reviews: { reviewId: string; questionnaire: string; status: string; answer?: string; expected: number | null }[] } | null;
const stored = (id: string) => p.mem.getJson("platform/bagrut/data/" + cohortId + "/reviews/" + id + ".json") as Stored;
const grades = (id: string) => (storedRecord(p, cohortId, id) as { rev: number; grades: Record<string, { attemptId: string }[]> } | null);
async function save(studentId: string, ops: Json[]) {
  const r = await request(p, p.token[ALIA], "/api/bagrut-records/save", { cohortId, scope: "homeroom", classId: "cA", students: [{ studentId, expectedRev: grades(studentId)?.rev ?? 0, ops }] });
  expect(((r.jsonBody.results as Json[])[0] as Json).ok).toBe(true);
}
const mark = (questionnaire: string, exam: number, extra: Json = {}): Json => ({ kind: "grade.set", questionnaire, status: "graded", exam, magen: null, ...extra });
const ask = async (body: Json) => expect((await request(p, studentToken(p, "s101"), "/api/student-bagrut-review", body, "student")).status).toBe(200);
const posts = (path: string) => calls.filter(c => c.path === path && c.method === "POST");

beforeEach(async () => {
  p = fx.platform();
  ({ cohortId, secret } = await fx.cohortWithCoordinator(p));
  await fx.activateSeedRules(p, cohortId);
  await save("s101", [{ kind: "plan.set", trackId: "ict", subjects: ["ict"], schoolItemsDone: [] }, mark("ict.ext", 60)]);
  calls = routeFetch(() => p);
});
afterEach(() => { cleanup(); history.replaceState(null, "", "/"); vi.restoreAllMocks(); });

function Card() {
  const token = studentToken(p, "s101"), b = useStudentBagrut(token);
  return b.card ? <StudentBagrutPage card={b.card} stale={b.stale} token={token} /> : null;
}
const beside = async (key: string) => { render(<Card />); const all = await screen.findAllByRole("button", { name: /^اطلب مراجعة العلامة: / }); fireEvent.click(all[key === "ict.ext" ? 0 : 1]); return screen.findByRole("form", { name: "طلب مراجعة علامة" }); };
/** The student's list of requests is held until `release()`: «اطلب مراجعة» is pressed before it is read, as on a slow network (T3). */
function holdList() {
  const routed = globalThis.fetch;
  let release!: () => void;
  const gate = new Promise<void>(r => { release = r; });
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => { if (String(input).includes("/api/student-bagrut-review") && !init?.method) await gate; return routed(input, init); }) as unknown as typeof fetch;
  return release;
}
const pickEarly = async () => {
  const release = holdList();
  render(<Card />);
  const all = await screen.findAllByRole("button", { name: /^اطلب مراجعة العلامة: / });
  fireEvent.click(all[0]);
  const summary = document.querySelector("#eb-sbg-reviews summary") as HTMLElement;
  expect([document.activeElement === summary, screen.queryByRole("form", { name: "طلب مراجعة علامة" })]).toEqual([true, null]);   // the box is open, loading
  return { release, all, summary, box: document.querySelector("#eb-sbg-reviews") as HTMLDetailsElement };
};
const options = (el: HTMLElement) => within(el).getAllByRole("option").map(o => (o as HTMLOptionElement).value);

describe("BGR57 — the student", () => {
  it("«اطلب مراجعة» beside a grade opens the form on it, with the reasons that fit; the request is sent and waits", async () => {
    const scrolled = vi.spyOn(HTMLElement.prototype, "scrollIntoView").mockImplementation(() => undefined);
    const form = await beside("ict.ext");
    const paper = within(form).getByLabelText("الاستمارة") as HTMLSelectElement, reason = within(form).getByLabelText("السبب");
    expect([paper.value, options(reason)]).toEqual(["ict.ext", ["", "exam", "magen", "missing"]]);   // a graded paper has no status to dispute
    fireEvent.change(paper, { target: { value: "ict.alt" } });
    expect(options(reason)).toEqual(["", "missing"]);   // … and one without a grade or a magen, neither of them
    fireEvent.change(paper, { target: { value: "ict.ext" } });
    expect(document.activeElement).toBe(paper);
    expect(scrolled).toHaveBeenCalled();
    fireEvent.submit(form);
    expect(screen.getByRole("alert").textContent).toBe("اختر سبب الطلب.");
    fireEvent.change(reason, { target: { value: "exam" } });
    fireEvent.change(within(form).getByLabelText(/العلامة التي تظنّها/), { target: { value: "١٠١" } });
    fireEvent.submit(form);
    expect(screen.getByRole("alert").textContent).toContain("من 0 إلى 100");
    expect(posts("/api/student-bagrut-review")).toEqual([]);
    fireEvent.change(within(form).getByLabelText(/العلامة التي تظنّها/), { target: { value: "٨٠" } });
    fireEvent.submit(form);
    await screen.findByText("أُرسل طلبك إلى المدرسة. يظهر الردّ هنا.");
    expect(posts("/api/student-bagrut-review").map(c => c.body)).toEqual([{ questionnaire: "ict.ext", reason: "exam", expected: 80 }]);
    expect(stored("s101")!.reviews).toMatchObject([{ questionnaire: "ict.ext", expected: 80, status: "open" }]);
    expect(within(screen.getByRole("list", { name: "طلباتي" })).getByRole("listitem").textContent).toMatch(/علامة الامتحان غير صحيحة \(أظنّها 80\).*بانتظار الردّ/);
    expect(document.querySelector("#eb-sbg-reviews summary")!.textContent).toContain("بانتظار الردّ: 1.");
    // the same questionnaire again is said before it is sent
    fireEvent.change(paper, { target: { value: "ict.ext" } });
    fireEvent.change(within(form).getByLabelText("السبب"), { target: { value: "missing" } });
    fireEvent.submit(form);
    expect(screen.getByRole("alert").textContent).toContain("لك طلب مفتوح لهذه الاستمارة");
    expect(posts("/api/student-bagrut-review")).toHaveLength(1);
  });

  it("pressed before the list is read: the summary holds the focus, and the paper's field takes it as the form appears", async () => {
    vi.spyOn(HTMLElement.prototype, "scrollIntoView").mockImplementation(() => undefined);
    const { release } = await pickEarly();
    let atSight = "";   // where the focus is the moment the form is first on screen (a mutation record, before any later task)
    const watch = new MutationObserver(() => { const f = document.querySelector("#eb-sbg-reviews form"); if (f && !atSight) atSight = document.activeElement === f.querySelector("select") ? "the paper's field" : String(document.activeElement?.tagName); });
    watch.observe(document.body, { childList: true, subtree: true });
    release();
    const form = await screen.findByRole("form", { name: "طلب مراجعة علامة" }), paper = within(form).getByLabelText("الاستمارة") as HTMLSelectElement;
    watch.disconnect();
    expect(paper.value).toBe("ict.ext");
    expect(document.activeElement).toBe(paper);
    expect(atSight).toBe("the paper's field");
  });

  it("pressed before the list is read, then the student moves on or closes the box: the focus is left where the student put it", async () => {
    vi.spyOn(HTMLElement.prototype, "scrollIntoView").mockImplementation(() => undefined);
    const moved = await pickEarly();
    moved.all[1].focus();
    moved.release();
    await screen.findByRole("form", { name: "طلب مراجعة علامة" });
    expect(document.activeElement).toBe(moved.all[1]);
    cleanup();
    calls = routeFetch(() => p);
    const closed = await pickEarly();
    act(() => { closed.box.open = false; });
    act(() => { closed.box.open = true; closed.summary.focus(); });   // opened again from its summary
    closed.release();
    await screen.findByRole("form", { name: "طلب مراجعة علامة" });
    expect(document.activeElement).toBe(closed.summary);
  });

  it("the answer is read on the card without a name; a refusal is the server's own words, and keeps what was chosen", async () => {
    await ask({ questionnaire: "ict.ext", reason: "exam", expected: null });
    const id = stored("s101")!.reviews[0].reviewId;
    expect((await request(p, p.token[ALIA], "/api/bagrut-reviews/answer", { cohortId, scope: "homeroom", classId: "cA", studentId: "s101", reviewId: id, answer: "confirmed", seen: [{ status: "graded", exam: 60, magen: null }] })).status).toBe(200);
    const form = await beside("ict.ext"), box = document.querySelector("#eb-sbg-reviews")!;
    expect(box.querySelector("summary")!.textContent).toContain("آخر ردّ: العلامة صحيحة كما هي.");
    expect(box.textContent).not.toContain(NAMES[ALIA]);
    fireEvent.change(within(form).getByLabelText("السبب"), { target: { value: "exam" } });
    fireEvent.submit(form);
    expect((await screen.findByRole("alert")).textContent).toMatch(/قبل أقل من 14 يومًا.*من جديد في \d\d\/\d\d\/\d{4}\.$/);
    expect((within(form).getByLabelText("السبب") as HTMLSelectElement).value).toBe("exam");
  });

  it("a request whose reply was lost: the list is read again and shows it; a typed grade does not move to another paper", async () => {
    const form = await beside("ict.ext"), real = globalThis.fetch;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => { const r = await real(input, init); if (init?.method === "POST") throw new TypeError("lost"); return r; }) as unknown as typeof fetch;
    fireEvent.change(within(form).getByLabelText("السبب"), { target: { value: "exam" } });
    fireEvent.submit(form);
    expect((await screen.findByRole("alert")).textContent).toContain("راجع «طلباتي»");
    expect((await screen.findByRole("list", { name: "طلباتي" })).textContent).toContain("بانتظار الردّ");
    expect((within(form).getByLabelText("السبب") as HTMLSelectElement).value).toBe("exam");
    const typed = within(form).getByLabelText(/العلامة التي تظنّها/) as HTMLInputElement;
    fireEvent.change(typed, { target: { value: "88" } });
    fireEvent.change(within(form).getByLabelText("الاستمارة"), { target: { value: "ict.alt" } });
    expect(typed.value).toBe("");
  });

  it("requests that cannot be read are said so — never «none» — and can be asked for again; an archived layer offers no form", async () => {
    const real = globalThis.fetch;
    let down = true;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => (down && String(input).includes("student-bagrut-review") ? ({ ok: false, status: 503, json: async () => ({}) } as Response) : real(input, init))) as unknown as typeof fetch;
    render(<Card />);
    fireEvent.click((await screen.findAllByRole("button", { name: /^اطلب مراجعة العلامة: / }))[0]);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("تعذّر تحميل طلباتك");
    expect(screen.queryByRole("form", { name: "طلب مراجعة علامة" })).toBeNull();
    down = false;
    fireEvent.click(within(alert).getByRole("button", { name: "أعد المحاولة" }));
    expect(await screen.findByRole("form", { name: "طلب مراجعة علامة" })).toBeTruthy();
    cleanup();
    const name = "platform/bagrut/cohorts/" + cohortId + ".json";
    p.mem.setJson(name, { ...p.mem.getJson(name), status: "archived", archivedAt: "2026-12-02T00:00:00Z" });
    render(<Card />);
    await screen.findByRole("heading", { level: 1, name: "بطاقتي في البجروت" });
    await waitFor(() => expect(screen.queryAllByRole("button", { name: /^اطلب مراجعة العلامة: / })).toEqual([]));
    fireEvent.click(within(screen.getByRole("navigation", { name: "أقسام البطاقة" })).getByText("مراجعة علامة"));
    expect(await screen.findByText("طبقتك مؤرشفة: لا تُرسل فيها طلبات جديدة.")).toBeTruthy();
    expect(screen.queryByRole("form", { name: "طلب مراجعة علامة" })).toBeNull();
  });
});

describe("BGR57 — the staff", () => {
  const open = async (who: string, hash: string, changed = vi.fn()) => { history.replaceState(null, "", "/#/bagrut/" + cohortId + hash); render(<BagrutPage token={p.token[who]} onTasksChanged={changed} />); return changed; };
  const row = async () => within(await screen.findByRole("list", { name: "طلبات المراجعة المفتوحة" })).getByRole("listitem");

  it("«صُحّحت العلامة» waits for the correction; then the answer is sent, the list and the button's number are asked for again", async () => {
    await ask({ questionnaire: "ict.ext", reason: "exam", expected: 80 });
    await open(ALIA, "/class/cA/tasks");
    let li = await row();
    expect(li.textContent).toMatch(/طالب تجريبي 101.*علامة الامتحان غير صحيحة — يظنّها الطالب 80.*المسجَّل الآن: 60/);
    expect(within(li).getByRole<HTMLButtonElement>("button", { name: "صُحّحت العلامة" }).disabled).toBe(true);
    cleanup();
    await save("s101", [mark("ict.ext", 80, { attemptId: grades("s101")!.grades["ict.ext"][0].attemptId })]);
    const changed = await open(ALIA, "/class/cA/tasks");
    li = await row();
    expect(li.textContent).toContain("المسجَّل الآن: 80 · كان عند الطلب: 60");
    fireEvent.click(within(li).getByRole("button", { name: "صُحّحت العلامة" }));
    const said = await screen.findByText("أُرسل الردّ إلى طالب تجريبي 101: صُحّحت العلامة.");
    expect(stored("s101")!.reviews[0]).toMatchObject({ status: "answered", answer: "corrected" });
    await screen.findByText(/^لا طلب مفتوح/);
    expect(changed).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(document.activeElement).toBe(said));
    expect(screen.getByRole("list", { name: "طلبات رُدّ عليها", hidden: true }).textContent).toContain(NAMES[ALIA]);
  });

  it("the second factor ran out while the page was open: the code is asked for and the same answer is sent", async () => {
    await ask({ questionnaire: "ict.ext", reason: "exam", expected: null });
    await open(CARMEL, "/layer/tasks");
    const li = await row(), real = globalThis.fetch;
    let once = true;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (once && String(input).endsWith("/bagrut-reviews/answer")) { once = false; return { ok: false, status: 403, json: async () => ({ ok: false, code: "BAGRUT_STEP_UP_REQUIRED" }) } as Response; }
      return real(input, init);
    }) as unknown as typeof fetch;
    fireEvent.click(within(li).getByRole("button", { name: "راجع المربّي" }));
    const dialog = await screen.findByRole("dialog");
    p.clock.t += 60e3;
    fireEvent.change(within(dialog).getByRole("textbox"), { target: { value: totpAt(secret, p.clock.t) } });
    fireEvent.submit(within(dialog).getByRole("textbox").closest("form")!);
    await screen.findByText(/^أُرسل الردّ إلى طالب تجريبي 101/);
    expect(stored("s101")!.reviews[0].answer).toBe("seeTeacher");
  });

  it("a request the other one answered meanwhile: said, and the list is read again", async () => {
    await ask({ questionnaire: "ict.ext", reason: "exam", expected: null });
    await open(CARMEL, "/layer/tasks");
    const li = await row();
    const id = stored("s101")!.reviews[0].reviewId;
    await request(p, p.token[ALIA], "/api/bagrut-reviews/answer", { cohortId, scope: "homeroom", classId: "cA", studentId: "s101", reviewId: id, answer: "seeTeacher", seen: [{ status: "graded", exam: 60, magen: null }] });
    fireEvent.click(within(li).getByRole("button", { name: "العلامة صحيحة كما هي" }));
    expect((await screen.findByText(/رُدّ على هذا الطلب قبلك/)).getAttribute("role")).toBe("alert");
    await screen.findByText(/^لا طلب مفتوح/);
    expect(stored("s101")!.reviews[0].answer).toBe("seeTeacher");
  });

  it("requests that cannot be read are never «none»; an archived layer shows them and offers no answer", async () => {
    await ask({ questionnaire: "ict.ext", reason: "exam", expected: null });
    const file = "platform/bagrut/data/" + cohortId + "/reviews/s101.json", good = p.mem.getJson(file)!;
    p.mem.setJson(file, { ...good, reviews: null });
    await open(ALIA, "/class/cA/tasks");
    const again = within(await screen.findByRole("region", { name: /^طلبات مراجعة العلامات/ }));
    const retry = await again.findByRole("button", { name: "إعادة المحاولة" });
    expect(screen.queryByText(/^لا طلب مفتوح/)).toBeNull();
    p.mem.setJson(file, good);
    fireEvent.click(retry);
    expect(await row()).toBeTruthy();
    cleanup();
    const name = "platform/bagrut/cohorts/" + cohortId + ".json";
    p.mem.setJson(name, { ...p.mem.getJson(name), status: "archived", archivedAt: "2026-12-02T00:00:00Z" });
    await open(ALIA, "/class/cA/tasks");
    expect(within(await row()).queryByRole("group")).toBeNull();
  });

  it("the number and its words", () => {
    expect(alertsText({ due: 1, reviews: 2, exams: 1 }, 7)).toBe("مهمة واحدة حان موعدها، وطلبا مراجعة، وامتحان واحد خلال 7 أيام");
    expect([alertsText({ due: 0, reviews: 1, exams: 0 }, 7), alertsText({ due: 0, reviews: 3, exams: 0 }, 7), alertsText({ due: 0, reviews: 0, exams: 0 }, 7)]).toEqual(["طلب مراجعة واحد", "3 طلبات مراجعة", ""]);
    expect([alertsTotal({ due: 1, reviews: 2, exams: 1 }), alertsTotal({ due: 1, exams: 1 })]).toEqual([4, 2]);
    expect([reviewDay("2026-12-02T23:30:00Z"), reviewDay("x")]).toEqual(["03/12/2026", ""]);   // the school's day
  });
});
