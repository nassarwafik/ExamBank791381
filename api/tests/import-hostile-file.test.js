import { describe, it, expect } from "vitest";
import { htmlDocumentToMarkdownText, extractTables, rowsToMarkdown } from "../src/lib/table-markdown.js";
import { deriveFileName } from "../src/functions/import-fetch-url.js";
import { detectQuestionsInChunk, TOO_MANY_QUESTIONS } from "../src/functions/import-analyze.js";
import { extractPages } from "../src/lib/html-extract.js";

// A file a teacher imports is untrusted: its size on the disk must bound the work and the memory it takes on the server.
describe("a table cell cannot multiply itself without a bound", () => {
  it("an ordinary colspan still fills its columns", () => {
    expect(rowsToMarkdown(extractTables('<table><tr><th colspan="3">س</th></tr><tr><td>1</td><td>2</td><td>3</td></tr></table>')[0].rows))
      .toBe("| س | س | س |\n| --- | --- | --- |\n| 1 | 2 | 3 |");
  });
  it("colspan stops at 1000, the limit of the HTML standard", () => {
    expect(extractTables('<table><tr><td colspan="1000000">x</td></tr></table>')[0].rows[0].length).toBe(1000);
  });
  it("many wide cells, and long ones, are written once when the copies would outgrow the file; no text is lost", () => {
    const rows = '<tr><td colspan="1000">' + "a".repeat(1000) + "</td></tr>";
    const text = htmlDocumentToMarkdownText("<table>" + rows.repeat(300) + "<tr><td>الأخير</td></tr></table>");
    expect(text.length).toBeLessThan(20_000_000);
    expect(text).toContain("الأخير");
    expect(text.split("\n").length).toBe(302);
  });
  it("the bound is the document's, not each table's", () => {
    const table = '<table><tr><td colspan="1000">' + "a".repeat(1000) + "</td></tr></table>";
    expect(htmlDocumentToMarkdownText(table.repeat(100)).length).toBeLessThan(20_000_000);
  });
  it("one wide row does not widen a hundred thousand narrow ones, and so many rows do not overflow the stack", { timeout: 20000 }, async () => {
    const html = '<table><tr><td colspan="1000">x</td></tr>' + "<tr><td>a</td></tr>".repeat(200_000) + "</table>";
    const text = (await extractPages(Buffer.from(html))).pages[0].text;
    expect(text.length).toBeLessThan(20_000_000);
    expect(text.split("\n").length).toBe(200_002);
  });
});

describe("the name of a fetched page is found in one pass", () => {
  it("an unclosed title repeated many times is answered at once and gives the address", () => {
    const started = Date.now();
    expect(deriveFileName("<title>".repeat(60_000), "https://x.example")).toBe("https://x.example");
    expect(deriveFileName("<title".repeat(60_000), "https://x.example")).toBe("https://x.example");
    expect(Date.now() - started).toBeLessThan(1500);
  });
  it("a title with attributes, in any letter case, is still read", () => {
    expect(deriveFileName('<TITLE lang="ar">امتحان</Title>', "u")).toBe("امتحان");
  });
});

describe("what an import left out is said in Arabic (the import list shows the Arabic entries only)", () => {
  it("pages without text, and questions past the limit", async () => {
    const chunk = await detectQuestionsInChunk({ text: "  ", pageNumbers: [2, 3] }, { provider: "none", topicCodes: [] });
    expect([chunk.questions, chunk.warning]).toEqual([[], expect.stringContaining("2، 3")]);
    for (const told of [chunk.warning, TOO_MANY_QUESTIONS]) expect(told).toMatch(/^[\u0600-\u06FF]/);
  });
});
