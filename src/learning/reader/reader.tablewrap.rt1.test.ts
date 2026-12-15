/// <reference types="node" />
// RT1 — a reading table fits its page: its Arabic text wraps inside the cell instead of pushing a column out of view.
// Before, every cell was `white-space:nowrap`, so a three-column table of sentences (the «مبنى الامتحان» table of the Bagrut
// books) was wider than the reader on a desktop and its last column («الدرجات») hid behind a horizontal scroll.
// Technical cells keep one line each: a numeric table (dir="ltr", MSB→LSB columns) and an LTR cell (an address, a range)
// never break inside. The wrapper still scrolls when a table is wider than the page even so.
import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";

const css = readFileSync(fileURLToPath(new URL("./reader.css", import.meta.url)), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const noSpaces = (s: string) => s.replace(/\s+/g, "");
/** Every declaration block whose selector list includes `selector` exactly (spaces ignored). */
const blocksFor = (selector: string) => [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)]
  .filter(m => m[1].split(",").map(noSpaces).includes(noSpaces(selector)))
  .map(m => noSpaces(m[2]));

describe("RT1 — reading tables wrap their text and keep technical cells on one line", () => {
  it("a text cell or a header may wrap: no rule keeps them on one line", () => {
    for (const s of [".learning-reader-table th", ".learning-reader-table td"]) {
      expect(blocksFor(s).length, s).toBeGreaterThan(0);
      for (const b of blocksFor(s)) expect(b, s).not.toContain("white-space:nowrap");
    }
  });
  it("a numeric (LTR) table and an LTR cell keep each value on one line", () => {
    for (const s of ['.learning-reader-table[dir="ltr"] th', '.learning-reader-table[dir="ltr"] td', '.learning-reader-table td[dir="ltr"]'])
      expect(blocksFor(s).some(b => b.includes("white-space:nowrap")), s).toBe(true);
  });
  it("on a phone a cell gives its text more horizontal room (an address never breaks, so the padding yields)", () => {
    expect(noSpaces(css)).toContain("@media(max-width:479.98px){.learning-reader-tableth,.learning-reader-tabletd{padding-inline:var(--eb-space-2);}}");
  });
  it("the wrapper still scrolls a table that is wider than the page, never the page itself", () => {
    expect(blocksFor(".learning-reader-tablewrap").some(b => b.includes("overflow-x:auto") && b.includes("max-width:100%"))).toBe(true);
  });
});
