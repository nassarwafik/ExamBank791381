// DG22 (docs/enterprise-diagram-editor-design.md §35) — the PDF of every diagram can be searched and copied: each page carries its texts
// as an INVISIBLE layer (render mode 3) over the picture, where they are drawn, each stretched to its drawn width; a ToUnicode map names
// every code's character (Arabic, Latin, digits, spaces, a character beyond U+FFFF). The pages without text, and a PDF with none, are
// exactly DG18's. Read back here by a small reader of the file's own streams (the font's map and the layer's text operators). The
// characters stand as a PDF stores them, left to right on the page (visualOrder); a reader puts an Arabic run back in reading order —
// checked by hand with Poppler's pdftotext on the browser-made file (§35).
import { describe, it, expect } from "vitest";
import { pdfOfPages, PDF_PAGE, visualOrder, type PdfPage } from "./diagramPack";

const dec = new TextDecoder("latin1");
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
const utf16 = (h: string) => { const u = []; for (let i = 0; i < h.length; i += 4) u.push(parseInt(h.slice(i, i + 4), 16)); return String.fromCharCode(...u); };

/** The text layer read back: the code → character map, and each page's runs (text, Tm, operators around it). */
function readLayer(pdf: Uint8Array) {
  const text = dec.decode(pdf);
  const map = new Map<string, string>();
  for (const m of text.matchAll(/<([0-9A-F]{4})> <([0-9A-F]+)>/g)) map.set(m[1], utf16(m[2]));
  const runs = [...text.matchAll(/([\d.]+) 0 0 ([\d.]+) ([\d.]+) ([\d.]+) Tm <([0-9A-F]*)> Tj/g)].map(m => ({
    hs: +m[1], fs: +m[2], x: +m[3], y: +m[4], codes: m[5].match(/.{4}/g) ?? [],
    text: (m[5].match(/.{4}/g) ?? []).map(c => map.get(c) ?? "?").join(""),
  }));
  return { text, map, runs };
}
const page = (texts: PdfPage["texts"], width = 1600, height = 900): PdfPage => ({ jpeg, width, height, texts });

describe("the order on the page (left to right, as a PDF stores it)", () => {
  it("a text with no right-to-left letter stays as it is", () => {
    for (const t of ["Student", "Tablet1", "192.168.1.10/24", "+ Borrow(b : Book) : Loan", ""]) expect(visualOrder(t), t).toBe(t);
  });
  it("Arabic reversed; a Latin word or number inside kept as one block; brackets reversed with the rest", () => {
    expect(visualOrder("رقم الطالب")).toBe([..."رقم الطالب"].reverse().join(""));
    expect(visualOrder("رقم 2026 للطالب")).toBe([..."للطالب"].reverse().join("") + " 2026 " + [..."رقم"].reverse().join(""));
    expect(visualOrder("Tablet 1 على الشبكة")).toBe([..."على الشبكة"].reverse().join("") + " Tablet 1");
    expect(visualOrder("مخطط (أ)")).toBe(")أ( " + [..."مخطط"].reverse().join(""));
  });
  it("its own inverse: the reading order comes back", () => {
    for (const t of ["الكيانات والعلاقات (ERD)", "رقم 2026 للطالب", "Tablet 1 على الشبكة", "«سارة» تستعير", "مخطط مبنى إداري"]) expect(visualOrder(visualOrder(t)), t).toBe(t);
  });
});

describe("the invisible text layer", () => {
  const T = [
    { text: "مخطط الكيانات والعلاقات (ERD)", x: 600, y: 60, size: 52, width: 520 },
    { text: "Student", x: 100, y: 300, size: 28, width: 110 },
    { text: "رقم الطالب", x: 400, y: 400, size: 28, width: 140 },
    { text: "تاريخ 2026", x: 700, y: 500, size: 28, width: 150 },
    { text: "😀 x", x: 900, y: 600, size: 28, width: 60 },
  ];
  it("every text read back exactly, through the font's map (Arabic, Latin, digits, spaces, beyond U+FFFF), in the page's order", () => {
    const { runs, map, text } = readLayer(pdfOfPages([page(T)], "مخططات"));
    expect(runs.map(r => r.text)).toEqual(T.map(t => visualOrder(t.text)));
    // put back in reading order, each is the text drawn
    expect(runs.map(r => visualOrder(r.text))).toEqual(T.map(t => t.text));
    // one code per character, each code a different character
    expect(new Set(map.values()).size).toBe(map.size);
    expect(text).toContain("/ToUnicode");
    expect(text).toContain("/Encoding /Identity-H");
  });
  it("invisible (render mode 3), with a font that has no glyph program of its own", () => {
    const { text } = readLayer(pdfOfPages([page(T)]));
    expect(text).toMatch(/BT 3 Tr \/T 1 Tf/);
    expect(text).not.toMatch(/FontFile/);
    // the picture is drawn first, the layer over it
    expect(text.indexOf("/P Do Q")).toBeLessThan(text.indexOf("BT 3 Tr"));
  });
  it("each text where it is drawn: its left edge and baseline mapped onto the page (y runs up), its size, stretched to its width", () => {
    const p = page(T);
    const { runs } = readLayer(pdfOfPages([p]));
    const { w: W, h: H, margin: M } = PDF_PAGE;
    const k = Math.min((W - 2 * M) / p.width, (H - 2 * M) / p.height);
    const dx = (W - p.width * k) / 2, dy = (H - p.height * k) / 2;
    runs.forEach((r, i) => {
      const t = T[i];
      expect(r.x, t.text).toBeCloseTo(dx + t.x * k, 1);
      expect(r.y, t.text).toBeCloseTo(dy + (p.height - t.y) * k, 1);
      expect(r.fs, t.text).toBeCloseTo(t.size * k, 1);
      // the codes' natural width (half an em each) times the stretch is the drawn width
      expect(r.codes.length * 0.5 * r.hs, t.text).toBeCloseTo(t.width * k, 0);
    });
  });
  it("one map for the whole file, shared by every page; a page without text has no layer", () => {
    const pdf = pdfOfPages([page([T[1]]), page([]), page([T[2]])]);
    const { runs, text } = readLayer(pdf);
    expect(runs.map(r => visualOrder(r.text))).toEqual(["Student", "رقم الطالب"]);
    expect(text.match(/\/Subtype \/Type0/g)).toHaveLength(1);
    expect(text.match(/BT 3 Tr/g)).toHaveLength(2);
    // every page names the font in its resources, and the font is the same object
    expect(new Set(text.match(/\/Font << \/T (\d+) 0 R >>/g))).toEqual(new Set(["/Font << /T 4 0 R >>"]));
  });
  it("nothing to say: no font, no layer — exactly the DG18 file", () => {
    const plain = pdfOfPages([{ jpeg, width: 800, height: 600 }]);
    const blank = pdfOfPages([page([{ text: "   ", x: 1, y: 1, size: 10, width: 10 }, { text: "x", x: 1, y: 1, size: 0, width: 10 }])]);
    for (const pdf of [plain, blank]) {
      const text = dec.decode(pdf);
      expect(text).not.toMatch(/\/Font|BT|ToUnicode/);
      expect(text).toContain("/Kids [4 0 R]");
    }
  });
  it("every reference names the right object: the page tree its pages, each page its content, picture and font", () => {
    const text = dec.decode(pdfOfPages([page(T), page([T[0]])]));
    const obj = (id: number) => { const at = text.indexOf("\n" + id + " 0 obj\n"); return text.slice(at, text.indexOf("endobj", at)); };
    const kids = [...text.match(/\/Kids \[([^\]]*)\]/)![1].matchAll(/(\d+) 0 R/g)].map(m => +m[1]);
    expect(kids).toHaveLength(2);
    for (const id of kids) {
      const pg = obj(id);
      expect(pg, "page " + id).toMatch(/\/Type \/Page /);
      expect(obj(+pg.match(/\/Contents (\d+) 0 R/)![1])).toMatch(/BT 3 Tr/);
      expect(obj(+pg.match(/\/XObject << \/P (\d+) 0 R/)![1])).toMatch(/\/Subtype \/Image/);
      expect(obj(+pg.match(/\/Font << \/T (\d+) 0 R/)![1])).toMatch(/\/Subtype \/Type0/);
    }
  });
  it("the cross-reference still points at every object, the font's included", () => {
    const text = dec.decode(pdfOfPages([page(T), page([T[0]])]));
    const xrefAt = Number(text.match(/startxref\n(\d+)/)![1]);
    const rows = text.slice(xrefAt).split("\n").slice(3).filter(r => / 00000 n $/.test(r));
    expect(rows).toHaveLength(3 + 4 + 2 * 3);
    rows.forEach((r, i) => expect(text.slice(Number(r.slice(0, 10)), Number(r.slice(0, 10)) + 12)).toMatch(new RegExp("^" + (i + 1) + " 0 obj")));
    for (const mm of text.matchAll(/\/Length (\d+) >>\nstream\n/g)) {
      const start = mm.index! + mm[0].length;
      expect(text.slice(start + Number(mm[1]), start + Number(mm[1]) + 10)).toBe("\nendstream");
    }
  });
});

describe("where a drawn text starts (its left edge), as the canvas places it", () => {
  it("middle: half its width before; start / end follow the direction", async () => {
    const { leftOf } = await import("./diagramExport");
    expect(leftOf(100, 40, "middle", "rtl")).toBe(80);
    expect(leftOf(100, 40, "middle", "ltr")).toBe(80);
    expect(leftOf(100, 40, "start", "ltr")).toBe(100);   // Latin starts at x and runs right
    expect(leftOf(100, 40, "end", "ltr")).toBe(60);
    expect(leftOf(100, 40, "start", "rtl")).toBe(60);    // Arabic starts at x and runs left
    expect(leftOf(100, 40, "end", "rtl")).toBe(100);
  });
});
