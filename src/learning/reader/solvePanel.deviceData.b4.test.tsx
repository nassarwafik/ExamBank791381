// @vitest-environment happy-dom
// B4 (docs/enterprise-student-device-data-b4.md; owner decision O7 of B3) — the «✓ حُلَّ» marks of «حلّ وافحص» on a shared device: kept
// under the learner's opaque owner (CodeRunAccess.learner, given by the student's Reader), never shown to another learner, never stored
// without one. The learner is an opaque string here (the Reader's owner is tested in StudentReader.deviceData.b4.test.tsx). The
// file uses only the renderer that existed before B4, so it also runs against the baseline (fail-first). Synthetic ids only.
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import LearningPageRenderer, { type ReaderPageHeader } from "./LearningPageRenderer";
import type { ContentPage } from "../content/types";
import type { CodeRunAccess } from "../run/runClient";

vi.mock("../../questionTypes/student/CodingResponse", () => ({
  default: ({ onAnswer }: { onAnswer: (a: unknown) => void }) => (
    <textarea aria-label="محرر البرنامج" onChange={e => onAnswer({ kind: "code", language: "csharp", languageVersion: 1, source: e.target.value })} />
  ),
}));

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const PAGE = "899371-m02-l03-p01", BLOCK = "m02-l03-p01-solve-q3";
const STARTER = "using System;\n\npublic class Program\n{\n    public static void Main()\n    {\n        \n    }\n}\n";
const header: ReaderPageHeader = { courseId: "899371", pageTitle: "صفحة", moduleTitle: "الوحدة", lessonTitle: "الدرس", position: { index: 1, total: 1 } };
const page = { id: PAGE, moduleId: "899371-m02", lessonId: "899371-m02-l03", order: 1, title: "أسئلة الوحدة", layout: "lesson",
  blocks: [{ id: BLOCK, type: "code", origin: "teacher-enrichment", language: "csharp", code: STARTER }] } as unknown as ContentPage;
const view = { questionId: "c02-p-q3", number: 3, version: 2, check: true, text: "اقرأ عددين واطبع مجموعهما.", solution: "locked",
  node: { starterCode: { csharp: STARTER }, publicTests: [{ id: "p1", title: "المثال", input: "2\n3\n", sampleOutput: "5\n" }] } };
const passed = { ok: true, check: { outcome: "passed", passed: 2, total: 2, cases: [{ kind: "public", input: "2\n3\n", expected: "5\n", actual: "5\n", passed: true }, { kind: "hidden", passed: true }] } };
function server() {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const json = url.startsWith("/api/learning-run/") ? { ok: true, actor: "student", available: true, blocks: {} }
      : url.startsWith("/api/learning-trace/") ? { ok: true, actor: "student", traces: {} }
      : url === "/api/learning-solve/899371" ? { ok: true, actor: "student", available: true, questions: { [PAGE + "/" + BLOCK]: view } } : passed;
    return new Response(JSON.stringify(json), { status: 200, headers: { "content-type": "application/json" } });
  }));
}
/** The learner (an opaque owner, or none) opens «حلّ وافحص» on question 3. */
async function open(learner?: string) {
  server();
  const access = { headers: { "x-student-token": "T" }, ...(learner !== undefined ? { learner } : {}) } as CodeRunAccess;
  render(<LearningPageRenderer header={header} body={{ kind: "ready", page }} codeRun={access} />);
  fireEvent.click(await screen.findByRole("button", { name: "حلّ وافحص" }));
  return screen.findByRole("region", { name: "حلّ وافحص: السؤال 3" });
}
async function solve(region: HTMLElement) {
  fireEvent.change(await within(region).findByLabelText("محرر البرنامج"), { target: { value: "MY-PROGRAM" } });
  fireEvent.click(within(region).getByRole("button", { name: "افحص حلي" }));
  await within(region).findByText(/✓ حُلَّ$/);
}
const marked = (region: HTMLElement) => within(region).queryByText(/✓ حُلَّ$/) !== null;
const OWNER_A = "a".repeat(32), OWNER_B = "b".repeat(32);

describe("B4 — «✓ حُلَّ» belongs to its learner", () => {
  it("A's mark is never shown to B on the same device; A sees it again", async () => {
    localStorage.clear();
    await solve(await open(OWNER_A));
    cleanup();
    expect(marked(await open(OWNER_B))).toBe(false);
    cleanup();
    expect(marked(await open(OWNER_A))).toBe(true);
    localStorage.clear();
  });

  it("without a learner (no identity) the mark is shown for this visit only and never stored", async () => {
    localStorage.clear();
    const region = await open();
    await solve(region);
    expect(marked(region)).toBe(true);
    expect(Object.keys(localStorage)).toEqual([]);                          // nothing at all, not even under an empty name
    cleanup();
    expect(marked(await open())).toBe(false);
  });

  it("the stored name holds neither the course nor the question", async () => {
    localStorage.clear();
    await solve(await open(OWNER_A));
    const names = Object.keys(localStorage).filter(k => k.includes("solved"));
    expect(names).toHaveLength(1);
    expect(names[0]).not.toMatch(/899371|c02-p-q3/);
    localStorage.clear();
  });
});
