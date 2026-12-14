// @vitest-environment happy-dom
// BGB-A11Y (docs/enterprise-bagrut-exam-books.md §11) — found by the full browser check of the 791381b book (axe
// `scrollable-region-focusable` on 58 pages at 390 px): a network command listing (cli / config / text) wider than a phone scrolls
// sideways inside its wrapper, and a keyboard user could not reach that scroll. The wrapper is now focusable, a named region, like a
// book table (P8) and the C# code panel — and the code inside it is unchanged (same <pre>/<code>, exact text, ltr).
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, act } from "@testing-library/react";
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

// Review fix: a listing that FITS is no tab stop and no landmark (several short listings on an exam page were several tab stops, all
// named «أوامر»); it becomes one as soon as it is wider than its wrapper.
describe("a listing that fits its width is not a tab stop", () => {
  const widths = (client: number, scroll: number) => {
    // the layout sizes of every element, shadowed on HTMLElement.prototype, and the prototype put back exactly as it was after
    const proto = HTMLElement.prototype, own = (k: string) => Object.getOwnPropertyDescriptor(proto, k);
    const saved = { clientWidth: own("clientWidth"), scrollWidth: own("scrollWidth") };
    Object.defineProperty(proto, "clientWidth", { configurable: true, get() { return client; } });
    Object.defineProperty(proto, "scrollWidth", { configurable: true, get() { return scroll; } });
    return () => {
      for (const [k, d] of Object.entries(saved)) { if (d) Object.defineProperty(proto, k, d); else delete (proto as unknown as Record<string, unknown>)[k]; }
    };
  };
  it("fits (360 of 360): no tabindex, no region, no name — the code unchanged", () => {
    const restore = widths(360, 360);
    try {
      const { container } = render(<LearningPageRenderer header={header} body={{ kind: "ready", page: page("cli", CODE) }} />);
      const wrap = container.querySelector(".learning-reader-codewrap") as HTMLElement;
      expect(wrap.hasAttribute("tabindex")).toBe(false);
      expect(wrap.hasAttribute("role")).toBe(false);
      expect(wrap.hasAttribute("aria-label")).toBe(false);
      expect(wrap.querySelector("code")!.textContent).toBe(CODE);
    } finally { restore(); }
  });
  it("wider than its wrapper (520 in 360): the tab stop and the region", () => {
    const restore = widths(360, 520);
    try {
      const { container } = render(<LearningPageRenderer header={header} body={{ kind: "ready", page: page("config", CODE) }} />);
      const wrap = container.querySelector(".learning-reader-codewrap") as HTMLElement;
      expect(wrap.getAttribute("tabindex")).toBe("0");
      expect(wrap.getAttribute("role")).toBe("region");
      expect(wrap.getAttribute("aria-label")).toBe("إعدادات");
    } finally { restore(); }
  });
  it("measured again when its size changes: narrowed it becomes a tab stop, widened again it stops being one (review RF2)", () => {
    // a ResizeObserver stub that keeps the callback and the observed elements, so the test plays a resize
    const seen: { cb: () => void; els: Element[] }[] = [];
    class StubObserver { els: Element[] = []; cb: () => void; constructor(cb: () => void) { this.cb = cb; seen.push(this); } observe(el: Element) { this.els.push(el); } disconnect() { this.els = []; } }
    vi.stubGlobal("ResizeObserver", StubObserver);
    let client = 360;
    const proto = HTMLElement.prototype, own = (k: string) => Object.getOwnPropertyDescriptor(proto, k);
    const saved = { clientWidth: own("clientWidth"), scrollWidth: own("scrollWidth") };
    Object.defineProperty(proto, "clientWidth", { configurable: true, get() { return client; } });
    Object.defineProperty(proto, "scrollWidth", { configurable: true, get() { return 520; } });
    try {
      client = 600;                                                                   // wide screen: it fits
      const { container } = render(<LearningPageRenderer header={header} body={{ kind: "ready", page: page("cli", CODE) }} />);
      const wrap = container.querySelector(".learning-reader-codewrap") as HTMLElement;
      expect(wrap.hasAttribute("tabindex")).toBe(false);
      const ro = seen.find(o => o.els.includes(wrap));
      expect(ro, "the wrapper is observed").toBeDefined();
      client = 360; act(() => ro!.cb());                                              // narrowed: it scrolls now
      expect(wrap.getAttribute("tabindex")).toBe("0");
      expect(wrap.getAttribute("role")).toBe("region");
      client = 600; act(() => ro!.cb());                                              // widened again
      expect(wrap.hasAttribute("tabindex")).toBe(false);
      expect(wrap.hasAttribute("role")).toBe(false);
    } finally {
      for (const [k, d] of Object.entries(saved)) { if (d) Object.defineProperty(proto, k, d); else delete (proto as unknown as Record<string, unknown>)[k]; }
      vi.unstubAllGlobals();
    }
  });
  it("stops watching when the listing leaves the page: the observer is disconnected on unmount (review RF3)", () => {
    const seen: { els: Element[]; stopped: boolean }[] = [];
    class StubObserver { els: Element[] = []; stopped = false; constructor() { seen.push(this); } observe(el: Element) { this.els.push(el); } disconnect() { this.stopped = true; } }
    vi.stubGlobal("ResizeObserver", StubObserver);
    try {
      const { container, unmount } = render(<LearningPageRenderer header={header} body={{ kind: "ready", page: page("cli", CODE) }} />);
      const wrap = container.querySelector(".learning-reader-codewrap") as HTMLElement;
      const ro = seen.find(o => o.els.includes(wrap));
      expect(ro, "the wrapper is observed").toBeDefined();
      expect(ro!.stopped).toBe(false);
      unmount();
      expect(ro!.stopped).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
