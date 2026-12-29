// @vitest-environment happy-dom
// DS5 (docs/enterprise-ds5-ui.md) — reading details of the DS activities: comments with names in them, marks after code, touch targets.
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { codeLine, commentAt } from "./codeLine";
import { Marked } from "./DsDraw";

const html = (l: string) => render(<code>{codeLine(l)}</code>).container.querySelector("code")!;
describe("DS5 — a line of code", () => {
  it("isolates the words of an Arabic comment and changes no character of the line", () => {
    for (const l of ["    return k;   // نفحص x أو نجمعه", "// عُقد لها ابن وحيد؟ k", "/// ملخص x"]) {
      const c = html(l);
      expect(c.textContent).toBe(l);
      expect(c.querySelector("bdi")!.textContent).toBe(l.slice(commentAt(l)));
      expect(c.querySelector("bdi")!.textContent).not.toMatch(/^[/ ]/);
    }
  });
  it("a method's name before a colon stays outside; a comment that is mostly code keeps its own direction", () => {
    const named = html("// IsMagic: هل الحدّ في المكان m سحريّ؟").querySelector("bdi")!;
    expect(named.textContent).toBe("هل الحدّ في المكان m سحريّ؟");
    expect(named.getAttribute("dir")).toBe("rtl");
    expect(html("x++;  // k يعدّ الدورات").querySelector("bdi")!.getAttribute("dir")).toBe("rtl");
    expect(html("// return CountPositive(A, i + 1); هنا").querySelector("bdi")!.getAttribute("dir")).toBeNull();
  });
  it("a comment in English, no comment, an empty line, and // inside a string stay as they are", () => {
    for (const l of ["int x = 1; // next", "int x = 1;", 'Console.Write("http://موقع");', 'Console.Write("a\\"//ب");', "char c = '\"'; int y; //"]) {
      expect(html(l).querySelector("bdi"), l).toBeNull();
      expect(html(l).textContent).toBe(l);
    }
    expect(html("").textContent).toBe(" ");
    expect(commentAt("char c = '\"'; // ب")).toBe(17);
  });
});
describe("DS5 — words around code", () => {
  it("keeps the mark after a code run with it, and every character of the text", () => {
    const { container } = render(<p><Marked text="المعطى `x = [1,2]`، والاستدعاء `F(x)`. هنا `y` فقط (`z`)." /></p>);
    expect(container.textContent).toBe("المعطى x = [1,2]، والاستدعاء F(x). هنا y فقط (z).");
    expect([...container.querySelectorAll(".learning-ds-codeend")].map(e => e.textContent)).toEqual(["x = [1,2]،", "F(x).", "z)."]);
  });
  it("bold text beside code is still bold", () => {
    const { container } = render(<p><Marked text="**قبل** `x`: **بعد**" /></p>);
    expect([...container.querySelectorAll("strong")].map(e => e.textContent)).toEqual(["قبل", "بعد"]);
    expect(container.textContent).toBe("قبل x: بعد");
  });
});
describe("DS5 — touch", () => {
  it("the activity's own buttons are a full target on a touch screen, over the shared small button", () => {
    const css = readFileSync("src/learning/activities/activities.css", "utf8");
    expect(css).toMatch(/@media \(pointer: coarse\) \{ \.learning-activity \.learning-activity-ctl \{ min-height: 44px; \} \}/);
  });
});
