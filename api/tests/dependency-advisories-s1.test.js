import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";

// Phase S1 — newly published advisories against the API's shipped dependencies:
//   domutils <= 4.0.2 (reached through sanitize-html -> htmlparser2): deeply nested documents overflow the call stack in
//     textContent(), findOne(), existsOne() and getElementById(), and make find()/compareDocumentPosition() quadratic
//     (GHSA-f3vc-4w2g-4762, GHSA-5pwf-qwq7-cwxj, GHSA-qx47-vpjg-465w, GHSA-pvqx-4ghw-x6gp, GHSA-42h4-gpjh-8xhf, GHSA-67qx-9g9r-35qr);
//   fast-xml-parser <= 5.12.0 (reached through @azure/storage-blob -> @azure/core-xml parseXML, which validates every
//     response first): quadratic validation of an attribute section with a long whitespace run and a stray "="
//     (GHSA-7cfw-w2rf-f3jc; GHSA-474x-hrwr-fgx4 needs stopNodes, which storage-blob does not set).
// Every copy below is resolved exactly as the shipped API code resolves it (from the importing package's own location).
const apiRequire = createRequire(new URL("../src/lib/html-extract.js", import.meta.url));
const sanitizeRequire = createRequire(apiRequire.resolve("sanitize-html"));
const htmlparser2 = sanitizeRequire("htmlparser2");
const blobRequire = createRequire(apiRequire.resolve("@azure/storage-blob"));
const { parseXML } = blobRequire("@azure/core-xml");
const { extractPages } = apiRequire("./html-extract.js");
const { TOO_DEEP_WARNING } = apiRequire("./html-sanitize-config.js");

const DEPTH = 20000;
const deeplyNested = (inner, depth = DEPTH) => "<div>".repeat(depth) + inner + "</div>".repeat(depth);

describe("S1 — the HTML parser's DOM helpers survive a deeply nested document (fail-first: RangeError on domutils 4.0.2)", () => {
  const doc = htmlparser2.parseDocument(deeplyNested('<p id="deep">نص عميق</p>'));
  const isDeepParagraph = (node) => node.type === "tag" && node.name === "p";

  it("textContent() and getText() return the deepest text instead of overflowing the call stack", () => {
    expect(htmlparser2.DomUtils.textContent(doc)).toBe("نص عميق");
    expect(htmlparser2.DomUtils.getText(doc.children)).toBe("نص عميق");
  });

  it("findOne(), existsOne() and getElementById() reach the deepest element instead of overflowing the call stack", () => {
    expect(htmlparser2.DomUtils.findOne(isDeepParagraph, doc.children)?.attribs.id).toBe("deep");
    expect(htmlparser2.DomUtils.existsOne(isDeepParagraph, doc.children)).toBe(true);
    expect(htmlparser2.DomUtils.getElementById("deep", doc.children)?.name).toBe("p");
  });
});

describe("S1 — the import sanitizer path on a deeply nested teacher upload (sanitize-html 2.19.0 reads at most 1000 open elements)", () => {
  const QUESTION = '<p>سؤال 1: ما هو 2+2؟</p><script>alert(1)</script><img src="https://example.invalid/x.png">';

  it("extractPages() sanitizes a deeply nested HTML file and keeps its text, dropping disallowed markup", async () => {
    const html = deeplyNested(QUESTION, 990);
    const result = await extractPages(Buffer.from(html, "utf8"));
    expect(result.pages).toHaveLength(1);
    expect(result.pages[0].text).toContain("سؤال 1: ما هو 2+2؟");
    expect(result.pages[0].text).not.toContain("alert");
    expect(result.pages[0].text).not.toContain("example.invalid");
    expect(result.warnings).toEqual([]);
  });

  it("past the limit the rest is not read, what came before is kept, and the teacher is told", async () => {
    const result = await extractPages(Buffer.from("<p>سؤال أول</p>" + deeplyNested(QUESTION), "utf8"));
    expect(result.pages[0].text).toContain("سؤال أول");
    expect(result.pages[0].text).not.toContain("سؤال 1");
    expect(result.pages[0].text).not.toContain("alert");
    expect(result.warnings).toEqual([TOO_DEEP_WARNING]);
  });

  it("the limit is where the notice says it is: 999 levels are read in silence, and at 1001 the teacher is told", async () => {
    const at = async depth => extractPages(Buffer.from(deeplyNested("نص", depth), "utf8"));
    expect([(await at(999)).pages[0].text, (await at(999)).warnings]).toEqual(["نص", []]);
    expect([(await at(1001)).pages[0].text, (await at(1001)).warnings]).toEqual(["", [TOO_DEEP_WARNING]]);
  });

  it("many elements side by side are not depth: nothing is dropped and nothing is said", async () => {
    const result = await extractPages(Buffer.from("<p>س<br>ص</p>".repeat(3000) + "<p>الأخير</p>", "utf8"));
    expect(result.pages[0].text).toContain("الأخير");
    expect(result.warnings).toEqual([]);
  });

  it("a Word file is told the same way, after the converter's own messages", async () => {
    const mammoth = apiRequire("mammoth");
    const convert = vi.spyOn(mammoth, "convertToHtml").mockResolvedValue({ value: "<p>سؤال أول</p>" + deeplyNested(QUESTION), messages: [{ type: "warning", message: "m" }] });
    const result = await apiRequire("./docx-extract.js").extractPages(Buffer.from(""));
    convert.mockRestore();
    expect(result.pages[0].text).toContain("سؤال أول");
    expect(result.warnings).toEqual(["m", TOO_DEEP_WARNING]);
  });

  it("a small file built to occupy the server is answered at once (fail-first on 2.18.2: over 20 seconds each)", { timeout: 15000 }, async () => {
    const started = Date.now();
    await extractPages(Buffer.from("<div>".repeat(240000) + "x", "utf8"));                        // GHSA-c66r-83j7-mw2j
    await extractPages(Buffer.from(`<img src="data:${"<!--a-->".repeat(120000)}x">`, "utf8"));   // GHSA-w6cg-jj4j-v96r
    expect(Date.now() - started).toBeLessThan(10000);
  });
});

describe("S1 — the Blob Storage XML parser keeps its behaviour (PIN of the parse results storage-blob relies on)", () => {
  it("parses a List Blobs response shape with entities and Arabic text exactly as before", async () => {
    const xml = '<?xml version="1.0" encoding="utf-8"?>'
      + '<EnumerationResults ServiceEndpoint="https://account.blob.core.windows.net/" ContainerName="exams">'
      + "<Prefix>imports/</Prefix><Blobs>"
      + "<Blob><Name>imports/imp-1/manifest.json</Name><Properties><Content-Length>42</Content-Length></Properties></Blob>"
      + "<Blob><Name>imports/imp-2/اختبار &amp; &lt;1&gt;.json</Name><Properties><Content-Length>0</Content-Length></Properties></Blob>"
      + "</Blobs><NextMarker /></EnumerationResults>";
    const parsed = await parseXML(xml);
    expect(parsed.$).toEqual({ ServiceEndpoint: "https://account.blob.core.windows.net/", ContainerName: "exams" });
    expect(parsed.Prefix).toBe("imports/");
    expect(parsed.Blobs.Blob.map((blob) => blob.Name)).toEqual([
      "imports/imp-1/manifest.json",
      "imports/imp-2/اختبار & <1>.json"
    ]);
    expect(parsed.Blobs.Blob[0].Properties["Content-Length"]).toBe("42");
    expect(parsed.NextMarker).toBe("");
  });

  it("still rejects an attribute section with a long whitespace run and a stray '=' (the GHSA-7cfw-w2rf-f3jc shape)", async () => {
    await expect(parseXML(`<a${" ".repeat(20000)}=x></a>`)).rejects.toMatchObject({ err: { code: "InvalidAttr" } });
  });
});
