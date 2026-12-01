// WL-B (docs/enterprise-883589-web-languages-plan.md §18) — counts in the editors' messages, with the noun in the right Arabic form.
import { describe, it, expect } from "vitest";
import { countWord, ELEMENTS, ROWS } from "./countWord";

describe("countWord", () => {
  it("one, two, three to ten, eleven to ninety-nine", () => {
    expect([1, 2, 3, 10, 11, 13, 99].map(n => countWord(n, ROWS))).toEqual(["صف واحد", "صفّان", "3 صفوف", "10 صفوف", "11 صفًّا", "13 صفًّا", "99 صفًّا"]);
  });
  it("from a hundred on, by the last two digits", () => {
    expect([100, 101, 102, 103, 110, 111, 220, 1000].map(n => countWord(n, ROWS))).toEqual(["100 صفّ", "101 صفّ", "102 صفّ", "103 صفوف", "110 صفوف", "111 صفًّا", "220 صفًّا", "1000 صفّ"]);
  });
  it("the elements of an XML document", () => {
    expect([1, 2, 7, 13, 300].map(n => countWord(n, ELEMENTS))).toEqual(["عنصر واحد", "عنصران", "7 عناصر", "13 عنصرًا", "300 عنصر"]);
  });
});
