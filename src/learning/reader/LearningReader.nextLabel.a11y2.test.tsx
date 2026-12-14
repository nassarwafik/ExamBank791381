// @vitest-environment happy-dom
// A11Y2 — «التالي» in the reader's bottom bar: the label a user SEES as the button's text is the name a user HEARS (WCAG 2.5.3, axe
// `label-content-name-mismatch`). On a wide screen the next page's title is shown under «التالي»; it was text of the button while
// the name stayed «التالي» (Phase L.1), so the button's visible text was not in its name (47 pages of 791381b at 1440 px). The title
// is now DRAWN (CSS `content: attr(data-title)`, aria-hidden) and is still the button's DESCRIPTION, read from a hidden element: the
// name is «التالي» for every user and test, a speech user who says «التالي» reaches it, and a screen reader still hears the title.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";
import LearningReader from "./LearningReader";
import { makeImmediateApi } from "./readerFixtures";

afterEach(() => { cleanup(); vi.restoreAllMocks(); document.body.style.overflow = ""; });

/** The text a sighted user reads on the control: its text, without what is hidden from assistive technology. */
function exposedText(el: Element): string {
  let out = "";
  for (const n of Array.from(el.childNodes)) {
    if (n.nodeType === 3) out += " " + n.textContent;
    else if (n instanceof Element && n.getAttribute("aria-hidden") !== "true") out += " " + exposedText(n);
  }
  return out.replace(/\s+/g, " ").trim();
}

describe("LearningReader — «التالي» label in name (A11Y2)", () => {
  it("the button's text is its name; the next page's title is drawn and is the description", async () => {
    render(<LearningReader courseId="791381" onExit={vi.fn()} api={makeImmediateApi()} />);
    await screen.findByRole("heading", { level: 2, name: "صفحة غنية" });
    const next = screen.getByRole("button", { name: "التالي" });
    const title = document.getElementById("learning-reader-next-title")!;
    expect(title, "the next page's title is given").not.toBeNull();
    const text = title.textContent!.trim();
    expect(text.length).toBeGreaterThan(0);
    // label in name: the button's own text (everything a user reads as text of it) is «التالي», its whole name
    expect(next.textContent!.replace(/\s+/g, " ").trim()).toBe("التالي");
    expect(exposedText(next)).toBe("التالي");
    // the title is still shown under «التالي»: drawn from the attribute, never text of the button
    const drawn = next.querySelector(".learning-reader-navbtn-sub")!;
    expect(drawn.getAttribute("data-title")).toBe(text);
    expect(drawn.getAttribute("aria-hidden")).toBe("true");
    expect(next.contains(title)).toBe(false);
    // and it is not lost to a screen reader: it is the button's description
    expect(screen.getByRole("button", { name: "التالي", description: text })).toBe(next);
  });
});
