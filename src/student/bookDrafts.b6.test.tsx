// @vitest-environment happy-dom
// B6 (docs/enterprise-student-book-drafts-b6.md) — a student's drafts in a course book on a shared device: the book's «محرّر المخططات»
// (F1 of the B5 record) and the «ابنِ الشبكة» exercises (F2). Through the REAL student Reader (StudentReader → the book's tool bar /
// the page's activity), the REAL shell's sign-out and the REAL teacher Reader. Only APIs that existed before B6 are used, so the file
// also runs against the baseline (fail-first). Synthetic ids only.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, act, waitFor, within } from "@testing-library/react";
import StudentReader from "./StudentReader";
import StudentShell from "../shell/StudentShell";
import LearningReaderWithTraining from "../learning/training/LearningReaderWithTraining";
import type { ProgressClient } from "../learning/progress/progressClient";
import type { ContentModule } from "../learning/content/types";

// The authored «ابنِ الشبكة» exercises are judged by the server: the served body marks them `serverCheck` (the test environment reads
// the authored body, which does not), and BGB3's `afterQuestions` folds an exercise until the page's questions are answered. The
// module body is the authored one with those two marks set as a served body would carry them.
const served = vi.hoisted(() => ({ afterQuestions: false }));
vi.mock("../learning/content/moduleBodySource.bundled", async importOriginal => {
  const real = await importOriginal<typeof import("../learning/content/moduleBodySource.bundled")>();
  const mark = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(mark);
    if (!v || typeof v !== "object") return v;
    const o = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, mark(x)]));
    return o.simulationType === "network-build" ? { ...o, serverCheck: true, ...(served.afterQuestions ? { afterQuestions: true } : {}) } : o;
  };
  return { ...real, loadModuleBody: async (courseId: string, moduleId: string, headers?: Record<string, string>) => mark(await real.loadModuleBody(courseId, moduleId, headers)) as ContentModule };
});

const tokenFor = (sub: string) => btoa(JSON.stringify({ ver: 2, role: "student", sub, sv: 1 })).replace(/=+$/, "") + ".sig";
const SID_A = "student-a", SID_B = "student-b";
const TOKEN_A = tokenFor(SID_A), TOKEN_B = tokenFor(SID_B);
const DEVICE_DIAGRAM = "eb.diagramEditor.draft.v1";          // the book's device-wide diagram draft (CE5): the teacher's book since B6
const BUILD_BLOCK = "m29-l01-p01-build-lan", BUILD_PAGE = "791381-m29-l01-p01";
const DEVICE_BUILD = "eb.networkBuild.v1." + BUILD_BLOCK;     // that exercise's device-wide draft before B6 (the teacher's book since)
const SLOW = { timeout: 8000 }, T = 30000;
const tick = (ms = 10) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const click = async (el: HTMLElement) => { fireEvent.click(el); await tick(); };
const progress: ProgressClient = { get: async () => null, visit: async () => true };

/** Every request of the page; `/api/learning-study/…/attempt` is «تحقّق من شبكتي» (its body is recorded). */
let sent: { url: string; body: unknown }[] = [];
function stubFetch() {
  sent = [];
  globalThis.fetch = vi.fn(async (url: unknown, init?: RequestInit) => {
    sent.push({ url: String(url), body: init?.body ? JSON.parse(String(init.body)) : null });
    return { ok: false, status: 404, json: async () => ({ ok: false }) } as Response;
  }) as unknown as typeof fetch;
}
const checks = () => sent.filter(s => /\/api\/learning-study\/.+\/attempt$/.test(s.url));
const sentDevices = (i: number) => ((checks()[i]?.body as { response?: { config?: { devices?: { kind: string }[] } } })?.response?.config?.devices ?? []).map(d => d.kind);

/** The REAL student Reader of the networks book; `studentId` omitted = no readable student. */
async function studentBook(token: string, studentId?: string, at?: { module: string; page: string }) {
  stubFetch();
  render(<StudentReader courseId="791381" allowedModuleIds={[at?.module ?? "791381-m01"]} token={token} onExit={vi.fn()} progressClient={progress}
    {...(at ? { initialPageId: at.page } : {})} {...(studentId !== undefined ? { studentId } : {})} />);
  if (!at) await screen.findByRole("heading", { level: 2, name: "أساسيات الشبكات" }, SLOW);
}
/** The REAL teacher Reader (library / preview) of the same book. */
async function teacherBook(at?: { page: string }) {
  stubFetch();
  render(<LearningReaderWithTraining courseId="791381" onExit={vi.fn()} exitLabel="العودة" client={null} actor="teacher"
    {...(at ? { initialPageId: at.page } : {})} />);
  if (!at) await screen.findByRole("heading", { level: 2, name: "أساسيات الشبكات" }, SLOW);
}

// ── the book's «محرّر المخططات» ───────────────────────────────────────────────────────────────────────────────────────────────
const nodes = () => screen.getByTestId("diagram-canvas").querySelectorAll("[data-node]").length;
async function openTool(name: string) {
  await click(await screen.findByTestId("student-tools-button", {}, SLOW));
  await click(screen.getByRole("button", { name }));
}
async function bookEditor() {
  await openTool("محرّر المخططات");
  await screen.findByTestId("diagram-editor", {}, SLOW);
  await tick();
}
/** Adds one component in the open book editor, waits for its draft, and leaves the page (another student comes next). */
async function drawAndLeave() {
  const before = nodes();
  fireEvent.click(screen.getByTestId("diagram-add-actor"));
  await tick(600);
  expect(nodes()).toBe(before + 1);
  cleanup();
}
const attachButton = () => screen.queryByTestId("diagram-attach") as HTMLButtonElement | null;

// ── «ابنِ الشبكة» ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const AT_BUILD = { module: "791381-m29", page: BUILD_PAGE };
const exercise = () => screen.getByTestId("network-build");
async function openExercise() {
  await screen.findByTestId("network-build", {}, SLOW);
  const open = within(exercise()).queryByRole("button", { name: "افتح التمرين" });
  if (open) await click(open);
  await within(exercise()).findByTestId("network-lab", {}, SLOW);
  await tick();
}
const exerciseDevices = () => (within(exercise()).queryByTestId("network-lab-devices")?.querySelectorAll("li").length ?? 0);
async function addDevices(...names: string[]) {
  for (const name of names) await click(within(exercise()).getByRole("button", { name }));
}

// ── the shell ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
const logoutButton = () => screen.getAllByRole("button", { name: /تسجيل الخروج/ }).find(b => b.className.includes("student-logout"))!;
/** Signs out in the REAL shell; when asked, answers «الخروج وحذفها». */
async function signOut(token: string) {
  sessionStorage.setItem("examBankBuilderToken", token);
  globalThis.fetch = vi.fn(() => Promise.resolve(new Response("{}"))) as never;
  const onLogout = vi.fn();
  render(<StudentShell studentName="طالب تجريبي" sessionToken={token} onLogout={onLogout}><p>x</p></StudentShell>);
  fireEvent.click(logoutButton());
  await tick(50);
  const leave = screen.queryByRole("button", { name: "الخروج وحذفها" });
  if (leave) fireEvent.click(leave);
  await waitFor(() => expect(onLogout).toHaveBeenCalledTimes(1));
  cleanup();
}
const storedText = () => Object.keys(localStorage).map(k => k + "=" + localStorage.getItem(k)).join("\n");

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); served.afterQuestions = false; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); sessionStorage.clear(); document.body.style.overflow = ""; });

describe("B6 F1 — a student's drawing in the book's «محرّر المخططات» is theirs only", () => {
  it("A draws in the book's diagram editor; B on the same device: empty, and «أرفق بالاستمارة» has nothing to attach; A again: A's drawing", async () => {
    await studentBook(TOKEN_A, SID_A);
    await bookEditor();
    await drawAndLeave();
    await studentBook(TOKEN_B, SID_B);
    await bookEditor();
    expect(nodes()).toBe(0);
    expect(attachButton()?.disabled).toBe(true);
    cleanup();
    await studentBook(TOKEN_A, SID_A);
    await bookEditor();
    expect(nodes()).toBe(1);
  }, T);

  it("A's network drawn with «ارسمها في محرّر المخططات» never reaches B's book diagram editor", async () => {
    await studentBook(TOKEN_A, SID_A);
    await openTool("مختبر الشبكات");
    const lab = await screen.findByTestId("network-lab", {}, SLOW);
    await tick();
    for (let i = 0; i < 3; i++) await click(within(lab).getByRole("button", { name: "+ حاسوب" }));
    await click(within(lab).getByRole("button", { name: "ارسمها في محرّر المخططات" }));
    await screen.findByTestId("diagram-editor", {}, SLOW);
    await waitFor(() => expect(screen.getByTestId("diagram-editor").textContent).toMatch(/PC3/), SLOW);
    await tick(600);
    cleanup();
    await studentBook(TOKEN_B, SID_B);
    await bookEditor();
    fireEvent.change(screen.getByTestId("diagram-kind"), { target: { value: "topology" } });
    await tick();
    expect(screen.getByTestId("diagram-editor").textContent).not.toMatch(/PC1|PC2|PC3/);
    expect(nodes()).toBe(0);
  }, T);

  it("A's «الخروج وحذفها» removes A's book drawing: neither A after the sign-out nor B finds it", async () => {
    await studentBook(TOKEN_A, SID_A);
    await bookEditor();
    await drawAndLeave();
    await signOut(TOKEN_A);
    await studentBook(TOKEN_B, SID_B);
    await bookEditor();
    expect(nodes()).toBe(0);
    cleanup();
    await studentBook(TOKEN_A, SID_A);
    await bookEditor();
    expect(nodes()).toBe(0);
  }, T);

  it("the device-wide book draft (the teacher's book; any learner's before B6) is never opened for a student, and stays as it was", async () => {
    await teacherBook();
    await bookEditor();
    await drawAndLeave();
    const before = localStorage.getItem(DEVICE_DIAGRAM);
    expect(before).toMatch(/tadris\.diagram\.draft/);
    await studentBook(TOKEN_B, SID_B);
    await bookEditor();
    expect(nodes()).toBe(0);
    await drawAndLeave();
    await signOut(TOKEN_B);
    expect(localStorage.getItem(DEVICE_DIAGRAM)).toBe(before);
  }, T);

  it("no readable student: the book's diagram editor keeps no draft and reads none", async () => {
    await teacherBook();
    await bookEditor();
    await drawAndLeave();
    const teacher = localStorage.getItem(DEVICE_DIAGRAM);
    await studentBook(TOKEN_B);
    await bookEditor();
    expect(nodes()).toBe(0);
    await drawAndLeave();
    expect(localStorage.getItem(DEVICE_DIAGRAM)).toBe(teacher);
    expect(Object.keys(localStorage).filter(k => k.startsWith("eb.diagramEditor."))).toEqual([DEVICE_DIAGRAM]);
  }, T);

  it("PIN: A's own book drawing comes back to A", async () => {
    await studentBook(TOKEN_A, SID_A);
    await bookEditor();
    await drawAndLeave();
    await studentBook(TOKEN_A, SID_A);
    await bookEditor();
    expect(nodes()).toBe(1);
  }, T);

  it("PIN: the teacher's book keeps its diagram draft under the device-wide name, as before", async () => {
    await teacherBook();
    await bookEditor();
    await drawAndLeave();
    expect(localStorage.getItem(DEVICE_DIAGRAM)).toMatch(/tadris\.diagram\.draft/);
    await teacherBook();
    await bookEditor();
    expect(nodes()).toBe(1);
  }, T);
});

describe("B6 F2 — a student's «ابنِ الشبكة» network is theirs only", () => {
  it("A builds in an exercise; B on the same device opens the same exercise: it starts empty, as for a new student", async () => {
    await studentBook(TOKEN_A, SID_A, AT_BUILD);
    await openExercise();
    await addDevices("+ سويتش", "+ حاسوب");
    expect(exerciseDevices()).toBe(2);
    cleanup();
    await studentBook(TOKEN_B, SID_B, AT_BUILD);
    await openExercise();
    expect(exerciseDevices()).toBe(0);
  }, T);

  it("B's «تحقّق من شبكتي» sends B's own network, never A's", async () => {
    await studentBook(TOKEN_A, SID_A, AT_BUILD);
    await openExercise();
    await addDevices("+ سويتش", "+ حاسوب");
    cleanup();
    await studentBook(TOKEN_B, SID_B, AT_BUILD);
    await openExercise();
    await addDevices("+ حاسوب");
    await click(within(exercise()).getByRole("button", { name: "تحقّق من شبكتي" }));
    await waitFor(() => expect(checks()).toHaveLength(1));
    expect(sentDevices(0)).toEqual(["pc"]);
  }, T);

  it("an exercise that follows the page's questions (afterQuestions) stays folded for B after A started it", async () => {
    served.afterQuestions = true;
    await studentBook(TOKEN_A, SID_A, AT_BUILD);
    await openExercise();
    await addDevices("+ سويتش", "+ حاسوب");
    cleanup();
    await studentBook(TOKEN_B, SID_B, AT_BUILD);
    await screen.findByTestId("network-build", {}, SLOW);
    expect(within(exercise()).queryByTestId("network-build-after-questions")).not.toBeNull();
    expect(within(exercise()).queryByTestId("network-lab")).toBeNull();
    cleanup();
    await studentBook(TOKEN_A, SID_A, AT_BUILD);                      // A's own: opens directly with A's network, as before B6
    await screen.findByTestId("network-build", {}, SLOW);
    expect(within(exercise()).queryByTestId("network-build-after-questions")).toBeNull();
    await within(exercise()).findByTestId("network-lab", {}, SLOW);
    await tick();
    expect(exerciseDevices()).toBe(2);
  }, T);

  it("A's sign-out removes A's exercise network; B's stays for B", async () => {
    await studentBook(TOKEN_B, SID_B, AT_BUILD);
    await openExercise();
    await addDevices("+ حاسوب");
    cleanup();
    await studentBook(TOKEN_A, SID_A, AT_BUILD);
    await openExercise();
    await addDevices("+ سويتش", "+ حاسوب", "+ حاسوب");
    cleanup();
    await signOut(TOKEN_A);
    await studentBook(TOKEN_A, SID_A, AT_BUILD);
    await openExercise();
    expect(exerciseDevices()).toBe(0);
    cleanup();
    await studentBook(TOKEN_B, SID_B, AT_BUILD);
    await openExercise();
    expect(exerciseDevices()).toBe(1);
  }, T);

  it("the device-wide exercise draft (the teacher's book; any learner's before B6) is never opened for a student, and stays as it was", async () => {
    await teacherBook({ page: BUILD_PAGE });
    await openExercise();
    await addDevices("+ سويتش");
    cleanup();
    const before = localStorage.getItem(DEVICE_BUILD);
    expect(before).toMatch(/tadris-network-lab/);
    await studentBook(TOKEN_B, SID_B, AT_BUILD);
    await openExercise();
    expect(exerciseDevices()).toBe(0);
    await addDevices("+ حاسوب");
    cleanup();
    await signOut(TOKEN_B);
    expect(localStorage.getItem(DEVICE_BUILD)).toBe(before);
  }, T);

  it("no readable student: the exercise keeps no draft and reads none", async () => {
    await teacherBook({ page: BUILD_PAGE });
    await openExercise();
    await addDevices("+ سويتش");
    cleanup();
    const teacher = localStorage.getItem(DEVICE_BUILD);
    await studentBook(TOKEN_B, undefined, AT_BUILD);
    await openExercise();
    expect(exerciseDevices()).toBe(0);
    await addDevices("+ حاسوب");
    cleanup();
    expect(localStorage.getItem(DEVICE_BUILD)).toBe(teacher);
    expect(Object.keys(localStorage).filter(k => k.startsWith("eb.networkBuild."))).toEqual([DEVICE_BUILD]);
  }, T);

  it("PIN: the teacher's book keeps the exercise draft under the device-wide name, as before", async () => {
    await teacherBook({ page: BUILD_PAGE });
    await openExercise();
    await addDevices("+ سويتش", "+ حاسوب");
    cleanup();
    expect(localStorage.getItem(DEVICE_BUILD)).toMatch(/tadris-network-lab/);
    await teacherBook({ page: BUILD_PAGE });
    await openExercise();
    expect(exerciseDevices()).toBe(2);
  }, T);

  it("PIN: nothing written names the student, and A's own exercise network comes back to A", async () => {
    await studentBook(TOKEN_A, SID_A, AT_BUILD);
    await openExercise();
    await addDevices("+ سويتش");
    cleanup();
    await studentBook(TOKEN_A, SID_A);
    await bookEditor();
    await drawAndLeave();
    expect(storedText()).not.toMatch(/student-a|student-b/);
    await studentBook(TOKEN_A, SID_A, AT_BUILD);
    await openExercise();
    expect(exerciseDevices()).toBe(1);
  }, T);
});
