// @vitest-environment happy-dom
// CS4 — the worked program at the end of an explanation: split from the explanation's own text, and shown as titles, text and C# panels.
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { solutionParts } from "./solutionParts";
import { splitSolution } from "./splitSolution";
import SolutionText from "./SolutionText";

afterEach(cleanup);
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
  it("lines of cases become one list: what to try, what it gives, what it tests", () => {
    const text = SOLUTION + "\n### جرّب برنامجك على هذه الحالات\nنبدأ من `a`.\nF(0)\t0\tالصفر\nF(-2)\t-2\tعدد سالب";
    expect(solutionParts(text).slice(-2)).toEqual([{ kind: "text", text: "نبدأ من `a`." }, { kind: "cases", rows: [["F(0)", "0", "الصفر"], ["F(-2)", "-2", "عدد سالب"]] }]);
    const { container } = render(<SolutionText text={text} pageId="p" blockId="b" />);
    expect([...container.querySelectorAll(".learning-reader-cases li")].map(c => c.textContent)).toEqual(["F(0)الناتج المتوقّع: 0الصفر", "F(-2)الناتج المتوقّع: -2عدد سالب"]);
    expect(container.querySelector(".learning-reader-cases code")!.getAttribute("dir")).toBe("ltr");
  });
  it("shows a named region with its headings and left-to-right code", () => {
    const { container } = render(<SolutionText text={SOLUTION} pageId="p" blockId="b" />);
    expect(screen.getByRole("region", { name: "الحل المقترح" })).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 4 }).map(h => h.textContent)).toEqual(["الحل المقترح: برنامج كامل", "حل آخر"]);
    expect(container.querySelectorAll("pre")).toHaveLength(2);
    expect(container.textContent).not.toContain("```");
  });
});
