import { describe, expect, it } from "vitest";
import { menuLeft } from "./menuPlace";

describe("CE11b — a menu opens under the control that opened it", () => {
  it("RTL: its right edge on the control's right edge", () => {
    expect(menuLeft({ anchorLeft: 500, anchorRight: 540, boxLeft: 100, boxWidth: 1000, menuWidth: 200, rtl: true })).toBe(240);
  });
  it("LTR: its left edge on the control's left edge", () => {
    expect(menuLeft({ anchorLeft: 500, anchorRight: 540, boxLeft: 100, boxWidth: 1000, menuWidth: 200, rtl: false })).toBe(400);
  });
  it("kept inside its box at both ends", () => {
    expect(menuLeft({ anchorLeft: 110, anchorRight: 150, boxLeft: 100, boxWidth: 1000, menuWidth: 200, rtl: true })).toBe(0);
    expect(menuLeft({ anchorLeft: 1050, anchorRight: 1090, boxLeft: 100, boxWidth: 1000, menuWidth: 200, rtl: false })).toBe(800);
    expect(menuLeft({ anchorLeft: 0, anchorRight: 40, boxLeft: 0, boxWidth: 100, menuWidth: 200, rtl: false })).toBe(0);
  });
});
