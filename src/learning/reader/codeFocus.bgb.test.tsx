// @vitest-environment happy-dom
// BGB-A11Y (docs/enterprise-bagrut-exam-books.md §11) — found by the full browser check of the 791381b book (axe
// `scrollable-region-focusable` on 58 pages at 390 px): a network command listing (cli / config / text) wider than a phone scrolls
// sideways inside its wrapper, and a keyboard user could not reach that scroll. The wrapper is now focusable, a named region, like a
// book table (P8) and the C# code panel — and the code inside it is unchanged (same <pre>/<code>, exact text, ltr).
import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import LearningPageRenderer, { type ReaderPageHeader } from "./LearningPageRenderer";
import type { ContentPage } from "../content/types";

afterEach(() => cleanup());
const header: ReaderPageHeader = { courseId: "x", pageTitle: "صفحة", moduleTitle: "الوحدة", lessonTitle: "الدرس", position: { index: 1, total: 1 } };
const page = (language: string, code: string): ContentPage => ({
  id: "x-m01-l01-p01", moduleId: "x-m01", lessonId: "x-m01-l01", order: 1, title: "صفحة", layout: "standard",
  blocks: [{ id: "c1", type: "code", origin: "book", language, code }],
} as unknown as ContentPage);
const CODE = "Router(config)# ip route 192.168.30.0 255.255.255.0 10.0.0.2\nRouter(config)# interface GigabitEthernet0/0.10";

describe("a wide command listing on a narrow screen", () => {
  it.each([["cli", "أوامر"], ["config", "إعدادات"], ["text", "نص"]])("%s: the scrolling wrapper is reachable by keyboard and named «%s»", (language, name) => {
    const { container } = render(<LearningPageRenderer header={header} body={{ kind: "ready", page: page(language, CODE) }} />);
    const wrap = container.querySelector(".learning-reader-codewrap") as HTMLElement;
    expect(wrap.tabIndex).toBe(0);
    expect(wrap.getAttribute("role")).toBe("region");
    expect(wrap.getAttribute("aria-label")).toBe(name);
    const code = wrap.querySelector("pre.learning-reader-code > code") as HTMLElement;
    expect(code.getAttribute("dir")).toBe("ltr");
    expect(code.className).toBe("lang-" + language);
    expect(code.textContent).toBe(CODE);                                         // the code itself is exact and unchanged
  });
  it("only one tab stop per listing: the <pre> inside is not a second one", () => {
    const { container } = render(<LearningPageRenderer header={header} body={{ kind: "ready", page: page("cli", CODE) }} />);
    const wrap = container.querySelector(".learning-reader-codewrap") as HTMLElement;
    expect(wrap.getAttribute("tabindex")).toBe("0");
    expect(wrap.querySelectorAll("[tabindex]").length).toBe(0);
  });
  it("the keyboard focus on the wrapper is visible", () => {
    const css = readFileSync(join(process.cwd(), "src/learning/reader/reader.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css).toMatch(/\.learning-reader-codewrap\[tabindex\]:focus-visible\s*\{[^}]*outline:\s*2px solid/);
  });
});
