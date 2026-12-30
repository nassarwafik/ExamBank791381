// @vitest-environment happy-dom
// NET6b (docs/enterprise-net6b-reader-first-load.md) — a page's worksheet arrives in its own file: the page says it is loading, then shows it.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { ContentPage } from "../content/types";
import type { ReaderPageHeader } from "./LearningPageRenderer";

afterEach(() => { cleanup(); vi.doUnmock("./PracticeTableView"); vi.resetModules(); });
const header: ReaderPageHeader = { courseId: "791381", pageTitle: "ص", moduleTitle: "و", lessonTitle: "د", position: { index: 1, total: 1 } };
const page = {
  id: "791381-m01-l01-p01", moduleId: "791381-m01", lessonId: "791381-m01-l01", order: 1, title: "ص",
  blocks: [
    { id: "b1", type: "text", spans: [{ text: "نصّ الصفحة" }] },
    { id: "b2", type: "practice-table", origin: "teacher-enrichment", headers: ["الجهاز", "الطبقة"], rows: [["راوتر", { kind: "select", options: ["الثانية", "الثالثة"], key: "الثالثة" }]] },
  ],
} as unknown as ContentPage;
const open = async () => { const { default: Page } = await import("./LearningPageRenderer"); render(<Page header={header} body={{ kind: "ready", page }} />); };

describe("NET6b — the worksheet is loaded when a page has one", () => {
  it("says it is loading, then shows the worksheet; the page around it is there at once", async () => {
    await open();
    expect(screen.getByText("نصّ الصفحة")).toBeTruthy();
    expect(screen.getByText("جارٍ تحميل التمرين…").getAttribute("role")).toBe("status");
    expect(await screen.findByRole("combobox")).toBeTruthy();
    expect(screen.queryByText("جارٍ تحميل التمرين…")).toBeNull();
  });
  it("a load that fails says so in the exercise's place and leaves the page", async () => {
    vi.doMock("./PracticeTableView", () => { throw new TypeError("Failed to fetch dynamically imported module: /assets/PracticeTableView-old.js"); });
    await open();
    expect((await screen.findByRole("alert")).textContent).toContain("تعذّر تحميل التمرين");
    expect(screen.getByText("نصّ الصفحة")).toBeTruthy();
  });
  it("the Reader never imports it statically", () => {
    for (const f of ["LearningPageRenderer.tsx", "PracticeBlockView.tsx", "LearningReader.tsx"]) expect(readFileSync("src/learning/reader/" + f, "utf8"), f).not.toMatch(/^import[^\n]*PracticeTableView"/m);
  });
  it("a failed load never reloads the page by itself: a dropped connection must not cost the learner the open page", () => {
    // read from the source: a mocked module's error arrives wrapped, so a reload could not be seen by rendering
    expect(readFileSync("src/learning/reader/LearningPageRenderer.tsx", "utf8")).not.toMatch(/lazyWithRetry|location\.reload/);
  });
});
