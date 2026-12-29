// @vitest-environment happy-dom
// CS4 — the worked program at the end of an explanation: split from the explanation's own text, and shown as titles, text and C# panels.
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { solutionParts, splitSolution } from "./solutionParts";
import SolutionText from "./SolutionText";

const SOLUTION = "### الحل المقترح: برنامج كامل\nالفكرة: عدّاد.\n```csharp\nint a = 1;\n\nint b = 2;\n```\n\n### حل آخر\nفكرة ثانية.\n```csharp\nint c;\n```";
describe("CS4 — the worked solution of an explanation", () => {
  it("splits the explanation from its solution; without a program nothing is split", () => {
    expect(splitSolution("لأنّ كذا.\n\nخطأ شائع: كذا.\n\n" + SOLUTION)).toEqual({ text: "لأنّ كذا.\n\nخطأ شائع: كذا.", solution: SOLUTION });
    expect(splitSolution("نصّ فقط")).toEqual({ text: "نصّ فقط", solution: "" });
    expect(splitSolution("نصّ\n\n### عنوان بلا برنامج")).toEqual({ text: "نصّ\n\n### عنوان بلا برنامج", solution: "" });
  });
  it("keeps the order of the parts and every line of the code", () => {
    expect(solutionParts(SOLUTION)).toEqual([
      { kind: "title", text: "الحل المقترح: برنامج كامل" }, { kind: "text", text: "الفكرة: عدّاد." }, { kind: "code", text: "int a = 1;\n\nint b = 2;" },
      { kind: "title", text: "حل آخر" }, { kind: "text", text: "فكرة ثانية." }, { kind: "code", text: "int c;" }]);
    expect(solutionParts("```csharp\nint z;")).toEqual([{ kind: "code", text: "int z;" }]);
  });
  it("shows a named region with its headings and left-to-right code", () => {
    const { container } = render(<SolutionText text={SOLUTION} pageId="p" blockId="b" />);
    expect(screen.getByRole("region", { name: "الحل المقترح" })).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 4 }).map(h => h.textContent)).toEqual(["الحل المقترح: برنامج كامل", "حل آخر"]);
    expect(container.querySelectorAll("pre")).toHaveLength(2);
    expect(container.textContent).not.toContain("```");
  });
});
