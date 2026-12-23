// @vitest-environment happy-dom
// B5 (docs/enterprise-student-network-lab-draft-b5.md) — the network a student builds in a book's «مختبر الشبكات», on a shared device:
// through the REAL student Reader (StudentReader → the book's tool bar → the lab), the REAL project page (its diagram editor's
// «من مختبر الشبكات») and the REAL shell's sign-out. Only APIs that existed before B5 are used, so the file also runs against the
// baseline (fail-first). Synthetic ids only.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, act, waitFor, within } from "@testing-library/react";
import StudentReader from "../student/StudentReader";
import StudentProjectPanel from "./StudentProjectPanel";
import StudentShell from "../shell/StudentShell";
import LearningReaderWithTraining from "../learning/training/LearningReaderWithTraining";
import type { ProgressClient } from "../learning/progress/progressClient";

const tokenFor = (sub: string) => btoa(JSON.stringify({ ver: 2, role: "student", sub, sv: 1 })).replace(/=+$/, "") + ".sig";
const SID_A = "student-a", SID_B = "student-b";
const TOKEN_A = tokenFor(SID_A), TOKEN_B = tokenFor(SID_B);
const DEVICE_WIDE = "eb.networkLab.draft.v1";   // the lab's device-wide draft before B5 (and the teacher's book since)
const SLOW = { timeout: 8000 }, T = 30000;
const tick = (ms = 10) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const click = async (el: HTMLElement) => { fireEvent.click(el); await tick(); };
const progress: ProgressClient = { get: async () => null, visit: async () => true };
const STAGES = [{ stageId: "BK01", track: "book", groupId: "g1", title: "بداية الكتاب", order: 1, weight: 1, required: true, active: true }];
const PROJECT = {
  projectCode: "899373", title: "مشروع تجريبي", tracks: [{ trackId: "book", title: "الكتاب" }],
  summary: { studentId: "x", displayName: "طالب", code: "P1", overallProgress: 0, trackProgress: { book: 0 }, counts: { not_started: 1, in_progress: 0, ready_for_review: 0, approved: 0 },
    readyForReviewCount: 0, complete: false, updatedAt: "2026-03-01T10:00:00.000Z", stale: false },
  stages: STAGES, groups: [{ groupId: "g1", track: "book", title: "الفصل الأول", order: 1 }], progress: {}, nextStages: { book: STAGES[0] },
};
/** A saved lab network (networkLab.ts's file shape) with `n` PCs. */
const labFile = (n: number) => JSON.stringify({ format: "tadris-network-lab", version: 1,
  config: { v: 2, devices: Array.from({ length: n }, (_, i) => ({ id: "pc" + (i + 1), kind: "pc", label: "PC" + (i + 1), x: 0.2 + 0.1 * i, y: 0.5 })), links: [] }, actions: [] });

const lab = () => screen.getByTestId("network-lab");
const labDevices = () => (within(lab()).queryByTestId("network-lab-devices")?.querySelectorAll("li").length ?? 0);
/** Opens the book's tool bar and «مختبر الشبكات» in the reader on screen. */
async function openBookLab() {
  await click(await screen.findByTestId("student-tools-button", {}, SLOW));
  await click(screen.getByRole("button", { name: "مختبر الشبكات" }));
  await screen.findByTestId("network-lab", {}, SLOW);
  await tick();
}
/** The student's book (the REAL student Reader of the networks book) with its tool bar's lab open. */
async function studentBookLab(token: string, studentId?: string) {
  globalThis.fetch = vi.fn(async () => ({ ok: false, status: 404, json: async () => ({ ok: false }) } as Response)) as unknown as typeof fetch;
  render(<StudentReader courseId="791381" allowedModuleIds={["791381-m01"]} token={token} onExit={vi.fn()} progressClient={progress}
    {...(studentId !== undefined ? { studentId } : {})} />);
  await screen.findByRole("heading", { level: 2, name: "أساسيات الشبكات" }, SLOW);
  await openBookLab();
}
/** Adds `n` PCs in the open lab and leaves the page (another student comes next). */
async function buildAndLeave(n = 1) {
  const before = labDevices();
  for (let i = 0; i < n; i++) await click(within(lab()).getByRole("button", { name: "+ حاسوب" }));
  expect(labDevices()).toBe(before + n);
  cleanup();
}
/** The student `token`'s project page: the diagram editor, a topology, «من مختبر الشبكات». Returns what it offers from the device. */
async function projectLabPanel(token: string) {
  globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ ok: true, enrolled: true, className: "الصف", projects: [PROJECT] }) })) as unknown as typeof fetch;
  render(<StudentProjectPanel token={token} contributions={[]} />);
  fireEvent.click(await screen.findByTestId("open-diagram-editor"));
  await screen.findByTestId("diagram-editor", {}, SLOW);
  fireEvent.change(screen.getByTestId("diagram-kind"), { target: { value: "topology" } });
  await tick();
  await click(screen.getByTestId("diagram-from-lab"));
  return screen.queryByTestId("diagram-lab-draft-info")?.textContent ?? null;
}
/** The book's diagram editor (same tool bar), a topology, «من مختبر الشبكات». */
async function bookDiagramLabPanel() {
  await click(screen.getByTestId("student-tools-button"));
  await click(screen.getByRole("button", { name: "محرّر المخططات" }));
  await screen.findByTestId("diagram-editor", {}, SLOW);
  fireEvent.change(screen.getByTestId("diagram-kind"), { target: { value: "topology" } });
  await tick();
  await click(screen.getByTestId("diagram-from-lab"));
  return screen.queryByTestId("diagram-lab-draft-info")?.textContent ?? null;
}
const logoutButton = () => screen.getAllByRole("button", { name: /تسجيل الخروج/ }).find(b => b.className.includes("student-logout"))!;
function shellAs(token: string) {
  sessionStorage.setItem("examBankBuilderToken", token);
  globalThis.fetch = vi.fn(() => Promise.resolve(new Response("{}"))) as never;
  const onLogout = vi.fn();
  render(<StudentShell studentName="طالب تجريبي" sessionToken={token} onLogout={onLogout}><p>x</p></StudentShell>);
  return onLogout;
}
/** Signs out; when asked, answers «الخروج وحذفها». */
async function signOut(token: string) {
  const onLogout = shellAs(token);
  fireEvent.click(logoutButton());
  await tick(50);
  const leave = screen.queryByRole("button", { name: "الخروج وحذفها" });
  if (leave) fireEvent.click(leave);
  await waitFor(() => expect(onLogout).toHaveBeenCalledTimes(1));
  cleanup();
}
const storedText = () => Object.keys(localStorage).map(k => k + "=" + localStorage.getItem(k)).join("\n");

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); sessionStorage.clear(); document.body.style.overflow = ""; });

describe("B5 — a student's network in a book's «مختبر الشبكات» is theirs only", () => {
  it("A builds a network in the book's lab; B on the same device: the project editor's «من مختبر الشبكات» offers nothing of A's", async () => {
    await studentBookLab(TOKEN_A, SID_A);
    await buildAndLeave(2);
    expect(await projectLabPanel(TOKEN_B)).toBeNull();
  }, T);

  it("PIN: A's own project editor still offers A's network («من مختبر الشبكات»)", async () => {
    await studentBookLab(TOKEN_A, SID_A);
    await buildAndLeave(2);
    expect(await projectLabPanel(TOKEN_A)).toMatch(/شبكة فيها 2 أجهزة/);
  }, T);

  it("B opening the book's lab on the same device starts empty, builds B's own; A's comes back to A", async () => {
    await studentBookLab(TOKEN_A, SID_A);
    await buildAndLeave(2);
    await studentBookLab(TOKEN_B, SID_B);
    expect(labDevices()).toBe(0);
    await buildAndLeave(1);
    await studentBookLab(TOKEN_A, SID_A);
    expect(labDevices()).toBe(2);
    cleanup();
    expect(await projectLabPanel(TOKEN_B)).toMatch(/شبكة فيها 1 أجهزة/);
  }, T);

  it("B's book diagram editor «من مختبر الشبكات» offers nothing of A's", async () => {
    await studentBookLab(TOKEN_A, SID_A);
    await buildAndLeave(1);
    await studentBookLab(TOKEN_B, SID_B);
    expect(await bookDiagramLabPanel()).toBeNull();
  }, T);

  it("the device-wide draft (the teacher's book; any learner's before B5) is never opened for a student, and stays as it was", async () => {
    localStorage.setItem(DEVICE_WIDE, labFile(3));
    expect(await projectLabPanel(TOKEN_B)).toBeNull();
    cleanup();
    await studentBookLab(TOKEN_B, SID_B);
    expect(labDevices()).toBe(0);
    await buildAndLeave(1);
    expect(localStorage.getItem(DEVICE_WIDE)).toBe(labFile(3));
  }, T);

  it("no readable student: the book's lab keeps no draft, and the project editor reads none", async () => {
    localStorage.setItem(DEVICE_WIDE, labFile(3));
    await studentBookLab(TOKEN_A);                                              // the Reader without the student's id
    expect(labDevices()).toBe(0);
    await buildAndLeave(1);
    expect(Object.keys(localStorage)).toEqual([DEVICE_WIDE]);
    expect(localStorage.getItem(DEVICE_WIDE)).toBe(labFile(3));
    expect(await projectLabPanel("not-a-token")).toBeNull();
  }, T);

  it("PIN: nothing written names the student", async () => {
    await studentBookLab(TOKEN_A, SID_A);
    await buildAndLeave(1);
    expect(Object.keys(localStorage).some(k => /networkLab\.draft/.test(k))).toBe(true);
    expect(storedText()).not.toMatch(/student-a/);
  }, T);
});

describe("B5 — the student's own sign-out and their lab network", () => {
  it("A's sign-out removes A's network — A's lab and A's project then offer nothing; B's network stays for B", async () => {
    await studentBookLab(TOKEN_B, SID_B);
    await buildAndLeave(1);
    await studentBookLab(TOKEN_A, SID_A);
    await buildAndLeave(2);
    await signOut(TOKEN_A);
    await studentBookLab(TOKEN_A, SID_A);
    expect(labDevices()).toBe(0);
    cleanup();
    expect(await projectLabPanel(TOKEN_A)).toBeNull();
    cleanup();
    expect(await projectLabPanel(TOKEN_B)).toMatch(/شبكة فيها 1 أجهزة/);
  }, T);
});

describe("B5 — the teacher's book is unchanged", () => {
  it("PIN: the teacher's reader keeps the lab's draft under the device-wide name, as before (whatever a host passes)", async () => {
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 404, json: async () => ({ ok: false }) } as Response)) as unknown as typeof fetch;
    render(<LearningReaderWithTraining courseId="791381" onExit={vi.fn()} exitLabel="العودة" client={null} actor="teacher"
      {...({ networkLabDraftKey: "eb.networkLab.draft.v2:host" } as object)} />);
    await screen.findByRole("heading", { level: 2, name: "أساسيات الشبكات" }, SLOW);
    await openBookLab();
    await click(within(lab()).getByRole("button", { name: "+ حاسوب" }));
    expect(Object.keys(localStorage)).toEqual([DEVICE_WIDE]);
    expect(JSON.parse(localStorage.getItem(DEVICE_WIDE)!).config.devices).toHaveLength(1);
  }, T);
});
