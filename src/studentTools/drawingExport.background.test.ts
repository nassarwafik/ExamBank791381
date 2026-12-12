// @vitest-environment happy-dom
// «حفظ صورة» of a drawing (the automata lab's machine, a simulator's) — the picture's background covers the WHOLE picture.
// Defect (found 2026-12-11 in the lab's saved PNG, dark look): the background was a rectangle from (0, 0) of the drawing's own
// coordinates, of the drawing's size. A machine's drawing does not begin at (0, 0) (its viewBox begins where its leftmost and topmost
// marks are), so the rectangle covered only a part of the picture and the rest was left transparent: a dark drawing saved half dark and
// half see-through, a light one with see-through margins (black in a viewer that shows black behind a picture).
import { describe, it, expect, afterEach } from "vitest";
import { svgMarkup } from "./drawingExport";

afterEach(() => { document.body.innerHTML = ""; });

const background = (viewBox: string) => {
  document.body.innerHTML = '<svg viewBox="' + viewBox + '"><circle cx="0" cy="0" r="20"></circle></svg>';
  const { markup, width, height } = svgMarkup(document.querySelector("svg") as SVGSVGElement, "rgb(27, 25, 36)");
  const doc = new DOMParser().parseFromString(markup, "image/svg+xml");
  const rect = doc.querySelector("rect")!;
  return { x: Number(rect.getAttribute("x")), y: Number(rect.getAttribute("y")), w: Number(rect.getAttribute("width")), h: Number(rect.getAttribute("height")), fill: rect.getAttribute("fill"), width, height, first: doc.documentElement.firstElementChild?.tagName };
};

describe("the saved picture — its background covers all of it", () => {
  it("a drawing that begins left of and above (0, 0): the background begins where the drawing does", () => {
    expect(background("-80 -112 272 179")).toEqual({ x: -80, y: -112, w: 272, h: 179, fill: "rgb(27, 25, 36)", width: 272, height: 179, first: "rect" });
  });
  it("a drawing that begins right of and below (0, 0)", () => {
    expect(background("40 25.5 300 120")).toMatchObject({ x: 40, y: 25.5, w: 300, h: 120 });
  });
  it("a drawing that begins at (0, 0): as before", () => {
    expect(background("0 0 120 40")).toMatchObject({ x: 0, y: 0, w: 120, h: 40 });
  });
});
