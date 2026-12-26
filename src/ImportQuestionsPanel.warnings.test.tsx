// @vitest-environment happy-dom
// The import list tells the teacher what the server could not read from a file (synthetic data).
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ImportQuestionsPanel, { type ImportSessionState } from "./ImportQuestionsPanel";
import { createEmptyImportSession } from "./importSession";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const TOLD = "الملف متداخل البنية أكثر من المسموح";
let answer: Record<string, unknown>;

function Panel() {
  const [session, setSession] = useState<ImportSessionState>(() => createEmptyImportSession());
  return <ImportQuestionsPanel token="t" topicsCatalog={[]} hasOpenDraft={false} currentExamQuestionCount={0} session={session} onSessionChange={setSession} onBuildNewExam={() => undefined} onAppendToExam={() => undefined} />;
}
async function importOne() {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => Response.json(
    String(url).includes("import-upload") ? { ok: true, importJobId: "imp-1" } : String(url).includes("import-analyze") ? answer : { ok: true, topics: [], duplicates: {} })));
  const { container } = render(<Panel />);
  fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [new File(["<p>س</p>"], "exam.html", { type: "text/html" })] } });
}
const base = { ok: true, questions: [], unassignedAssets: [], processedChunks: 1, totalChunks: 1, lastChunkError: null };

it("a file that was read in part says so beside its result, once, without the converter's own messages", async () => {
  answer = { ...base, status: "done", warnings: [TOLD, TOLD, "Unrecognised paragraph style: 'عنوان'", "Chunk 1 (pages 1) failed: x"] };
  await importOne();
  await screen.findByText("تم العثور على 0 سؤالًا");
  expect(screen.getAllByText(TOLD, { exact: false }).length).toBe(1);
  expect(screen.queryByText(/Unrecognised|Chunk 1/)).toBeNull();
});

it("a file whose analysis then failed says it too", async () => {
  answer = { ...base, status: "partial", lastChunkError: "x", warnings: [TOLD] };
  await importOne();
  await screen.findByRole("button", { name: "إعادة التحليل" });
  expect(screen.getByText(TOLD, { exact: false })).toBeTruthy();
});

it("a retry that does not reach the server keeps what was said", async () => {
  answer = { ...base, status: "partial", lastChunkError: "x", warnings: [TOLD] };
  await importOne();
  const retry = await screen.findByRole("button", { name: "إعادة التحليل" });
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
  fireEvent.click(retry);
  await screen.findByText(/offline|تعذر|الاتصال/);
  expect(screen.getByText(TOLD, { exact: false })).toBeTruthy();
});

it("a file with nothing to say shows no note", async () => {
  answer = { ...base, status: "done", warnings: [] };
  await importOne();
  await screen.findByText("تم العثور على 0 سؤالًا");
  expect(document.querySelector(".import-file-warnings")).toBeNull();
});
