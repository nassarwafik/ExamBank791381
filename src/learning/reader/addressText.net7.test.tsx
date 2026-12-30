// @vitest-environment happy-dom
/// <reference types="node" />
// NET7 — a full IPv6 address may break after a colon only, and what is read or copied is the address as it was written.
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { readFileSync } from "fs";
import { resolve } from "path";
import AddressText from "./AddressText";
import ChoiceText from "./ChoiceText";
import RichTextRenderer from "./RichTextRenderer";

afterEach(cleanup);
const FULL = "2001:0db8:0000:0000:0000:0001:0000:0025";

describe("AddressText", () => {
  it("offers a break after each colon and adds no character", () => {
    for (const text of [FULL, `اختصر العنوان \u2066${FULL}\u2069.`, `ما الاختصار الصحيح للعنوان ${FULL}؟`, `${FULL} أو ${FULL}`]) {
      const { container, unmount } = render(<p><AddressText text={text} /></p>);
      expect(container.textContent).toBe(text);
      const at = container.querySelectorAll(".learning-reader-address");
      expect(at).toHaveLength(text.split(FULL).length - 1);
      for (const a of at) {
        expect([a.textContent, a.getAttribute("dir"), a.querySelectorAll("wbr").length]).toEqual([FULL, "ltr", 7]);
        for (const w of a.querySelectorAll("wbr")) expect(w.previousSibling?.textContent).toMatch(/:$/);
      }
      unmount();
    }
  });
  it("leaves every other text alone: a short address, a MAC address, a time", () => {
    for (const text of ["2001:db8::1:0:25", "B4:11:C2:07:9E:31", "00:01:10", "نصّ عربي", ""]) {
      const { container, unmount } = render(<p><AddressText text={text} /></p>);
      expect(container.innerHTML).toBe(`<p>${text}</p>`);
      unmount();
    }
  });
  it("the style lets it wrap in a cell that keeps one line, and never inside a group", () => {
    const css = readFileSync(resolve(process.cwd(), "src/learning/reader/reader.css"), "utf8");
    expect(css).toContain(".learning-reader-address{ white-space:normal; overflow-wrap:normal; word-break:normal; }");
  });
  it("a choice and a code span break the same way", () => {
    for (const el of [<ChoiceText key="choice" text={FULL} />, <RichTextRenderer key="code" spans={[{ text: FULL, style: "code" }]} />]) {
      const { container, unmount } = render(<p>{el}</p>);
      expect([container.textContent, container.querySelectorAll("wbr").length]).toEqual([FULL, 7]);
      unmount();
    }
  });
});
