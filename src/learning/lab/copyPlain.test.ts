// @vitest-environment happy-dom
// The copy rule of an exercise's text (copyPlain.ts): only the invisible direction marks go; text without them, and a copy from a
// text field, are left to the browser.
import { describe, it, expect, vi, afterEach } from "vitest";
import type { ClipboardEvent } from "react";
import { copyWithoutDirectionMarks, withoutDirectionMarks } from "./copyPlain";

afterEach(() => { document.body.innerHTML = ""; window.getSelection()?.removeAllRanges(); });
function select(text: string): HTMLElement {
  const p = document.createElement("p"); p.textContent = text; document.body.append(p);
  const r = document.createRange(); r.selectNodeContents(p);
  window.getSelection()!.removeAllRanges(); window.getSelection()!.addRange(r);
  return p;
}
const event = (target: Element) => {
  const setData = vi.fn(), preventDefault = vi.fn();
  return { e: { target, clipboardData: { setData }, preventDefault } as unknown as ClipboardEvent<HTMLElement>, setData, preventDefault };
};

describe("copyPlain", () => {
  it("removes every direction mark and nothing else", () => {
    expect(withoutDirectionMarks("⁦a⁩ ⁧ب⁩ ⁨c⁩ ‎d‏ ‪e‬ ‫f‮")).toBe("a ب c d e f");
    expect(withoutDirectionMarks("ip route 0.0.0.0 0.0.0.0 s0/0/0")).toBe("ip route 0.0.0.0 0.0.0.0 s0/0/0");
  });
  it("text with marks: the plain text is put on the clipboard and the browser's copy is replaced", () => {
    const { e, setData, preventDefault } = event(select("اكتب ⁦no shutdown⁩"));
    copyWithoutDirectionMarks(e);
    expect(setData).toHaveBeenCalledWith("text/plain", "اكتب no shutdown");
    expect(preventDefault).toHaveBeenCalled();
  });
  it("text without marks, or a copy from a text field: left to the browser", () => {
    const plain = event(select("show ip route"));
    copyWithoutDirectionMarks(plain.e);
    expect(plain.setData).not.toHaveBeenCalled(); expect(plain.preventDefault).not.toHaveBeenCalled();
    select("⁦R1⁩");
    const input = document.createElement("input"); document.body.append(input);
    const field = event(input);
    copyWithoutDirectionMarks(field.e);
    expect(field.setData).not.toHaveBeenCalled(); expect(field.preventDefault).not.toHaveBeenCalled();
  });
});
