// DG18 «المخططات كلها» (docs/enterprise-diagram-editor-design.md §31) — every diagram of the project in ONE file, written here, on this
// device, with no library and nothing sent: a ZIP of the pictures (one PNG a diagram, to insert in Word one by one), or a PDF with one
// diagram a page (A4 landscape), each page its picture with the diagram's title drawn in it (the title is part of the picture, so the PDF
// needs no font of its own and its Arabic is the page's own typeface).
// Pure byte writers: the pictures come in as bytes (PNG for the ZIP, JPEG for the PDF: a PDF shows a JPEG as it is).
// DG22 (§35): each PDF page also carries its texts as an INVISIBLE layer (render mode 3) over the picture, where they are drawn, so the
// PDF can be searched and its text selected and copied, as a scanned page with OCR text is. The picture stays what is seen (the Arabic
// exactly as on screen); the layer names its characters through a ToUnicode map (a font with no glyphs of its own: nothing is drawn by
// it), each text stretched to its drawn width.

const enc = new TextEncoder();

let crcTable: Uint32Array | null = null;
/** CRC-32 (the ZIP's check of each file). */
export function crc32(bytes: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcTable[n] = c >>> 0; }
  }
  let c = 0xffffffff;
  for (const b of bytes) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function join(parts: readonly Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

export type PackFile = { name: string; bytes: Uint8Array };

/** A ZIP of `files`, stored (a PNG is already compressed), names in UTF-8 (flag 11: Arabic names open as written). */
export function zipFiles(files: readonly PackFile[]): Uint8Array<ArrayBuffer> {
  const parts: Uint8Array[] = [], dir: Uint8Array[] = [];
  let offset = 0;
  // 1980-01-01 00:00: the same bytes for the same pictures
  const time = 0, date = (0 << 9) | (1 << 5) | 1;
  for (const f of files) {
    const name = enc.encode(f.name), crc = crc32(f.bytes), size = f.bytes.length;
    const local = new DataView(new ArrayBuffer(30));
    [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, time, 2], [12, date, 2], [14, crc, 4], [18, size, 4], [22, size, 4], [26, name.length, 2], [28, 0, 2]]
      .forEach(([at, v, n]) => (n === 4 ? local.setUint32(at, v, true) : local.setUint16(at, v, true)));
    const central = new DataView(new ArrayBuffer(46));
    [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, time, 2], [14, date, 2], [16, crc, 4], [20, size, 4], [24, size, 4], [28, name.length, 2],
      [30, 0, 2], [32, 0, 2], [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, offset, 4]]
      .forEach(([at, v, n]) => (n === 4 ? central.setUint32(at, v, true) : central.setUint16(at, v, true)));
    parts.push(new Uint8Array(local.buffer), name, f.bytes);
    dir.push(new Uint8Array(central.buffer), name);
    offset += 30 + name.length + size;
  }
  const dirBytes = join(dir);
  const end = new DataView(new ArrayBuffer(22));
  [[0, 0x06054b50, 4], [4, 0, 2], [6, 0, 2], [8, files.length, 2], [10, files.length, 2], [12, dirBytes.length, 4], [16, offset, 4], [20, 0, 2]]
    .forEach(([at, v, n]) => (n === 4 ? end.setUint32(at, v, true) : end.setUint16(at, v, true)));
  return join([...parts, dirBytes, new Uint8Array(end.buffer)]);
}

/** A page's picture; `pxPerPt`: its pixels per drawing unit, so a small diagram is shown at its own size (a unit a point), never blown up. */
/** UTF-16BE of a text, in hex (a character beyond U+FFFF as its surrogate pair). */
function utf16(s: string): string {
  return [...s].map(ch => {
    const c = ch.codePointAt(0)!;
    if (c < 0x10000) return c.toString(16).padStart(4, "0");
    const v = c - 0x10000;
    return (0xd800 + (v >> 10)).toString(16) + (0xdc00 + (v & 0x3ff)).toString(16);
  }).join("").toUpperCase();
}
/** DG22 — a text in the order its characters stand on the page, left to right, as a PDF stores them (a reader of the PDF puts a
 *  right-to-left run back in reading order). A text with no right-to-left letter is already in that order. In an Arabic text, each Latin
 *  word or number keeps its own order as one block («ERD», «2026», «Tablet 1»), everything else is reversed, brackets included as they
 *  are (the reader turns them back; checked with Poppler's pdftotext: «مخطط (أ) و (ب)» reads back exactly). Known limit: brackets that
 *  hold only a Latin word inside an Arabic line («… (ERD)») may come back misplaced in some readers; the words themselves are intact. A simplified form of the Unicode bidirectional order, enough for a diagram's
 *  labels: one line, Arabic with Latin words and numbers in it. */
export function visualOrder(text: string): string {
  if (!/[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/.test(text)) return text;
  const units = text.match(/[A-Za-z0-9](?:[A-Za-z0-9 .,:_\-\/+#@%]*[A-Za-z0-9])?|[\s\S]/gu) ?? [];
  return units.reverse().join("");
}
const cid = (n: number) => n.toString(16).padStart(4, "0").toUpperCase();
const num = (x: number) => String(+x.toFixed(2));

export type PdfPage = { jpeg: Uint8Array; width: number; height: number; pxPerPt?: number; texts?: readonly PdfText[] };
/** DG22 — a text of the page's picture, in the picture's pixels: its left edge, its baseline (from the top), its size and its width. */
export type PdfText = { text: string; x: number; y: number; size: number; width: number };
/** A4 landscape, in points, and the margin round the picture. */
export const PDF_PAGE = { w: 842, h: 595, margin: 28 } as const;

/** A PDF: one page per picture, the picture fitted in the page's margins, centred. `title` is the document's own title (its properties). */
export function pdfOfPages(pages: readonly PdfPage[], title = ""): Uint8Array<ArrayBuffer> {
  const { w: W, h: H, margin: M } = PDF_PAGE;
  const objs: Uint8Array[][] = [];   // object n+1 is objs[n]
  const n = pages.length;
  // DG22: the characters of every page's texts, each a code of the text layer's font (1, 2, … in code-point order)
  const spoken = (t: PdfText) => [...t.text].some(ch => ch.trim()) && t.size > 0 && t.width > 0;
  const chars = [...new Set(pages.flatMap(p => (p.texts ?? []).filter(spoken).flatMap(t => [...visualOrder(t.text.replace(/[\r\n\t]/g, " "))])))].sort((a, b) => a.codePointAt(0)! - b.codePointAt(0)!);
  const code = new Map(chars.map((ch, i) => [ch, i + 1]));
  const withText = chars.length > 0;
  // 1 catalog, 2 page tree, 3 info; (DG22) 4–7 the text layer's font; then for each page: page, content, picture
  const FONT = 4, first = withText ? 8 : 4;
  const pageId = (i: number) => first + i * 3;
  const hex = (s: string) => "<FEFF" + utf16(s) + ">";
  objs.push([enc.encode("<< /Type /Catalog /Pages 2 0 R >>")]);
  objs.push([enc.encode(`<< /Type /Pages /Count ${n} /Kids [${pages.map((_, i) => pageId(i) + " 0 R").join(" ")}] >>`)]);
  objs.push([enc.encode(`<< /Title ${hex(title)} /Producer (Tadris+) >>`)]);
  if (withText) {
    // a CID font with no glyph program: the layer is never painted (render mode 3); ToUnicode names each code's character
    objs.push([enc.encode(`<< /Type /Font /Subtype /Type0 /BaseFont /TadrisText /Encoding /Identity-H /DescendantFonts [${FONT + 1} 0 R] /ToUnicode ${FONT + 3} 0 R >>`)]);
    objs.push([enc.encode(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /TadrisText /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${FONT + 2} 0 R /DW 500 /CIDToGIDMap /Identity >>`)]);
    objs.push([enc.encode("<< /Type /FontDescriptor /FontName /TadrisText /Flags 32 /FontBBox [0 -250 1000 900] /ItalicAngle 0 /Ascent 900 /Descent -250 /CapHeight 700 /StemV 80 >>")]);
    const rows: string[] = [];
    for (let i = 0; i < chars.length; i += 100) {
      const part = chars.slice(i, i + 100);
      rows.push(part.length + " beginbfchar", ...part.map(ch => "<" + cid(code.get(ch)!) + "> <" + utf16(ch) + ">"), "endbfchar");
    }
    const cmap = enc.encode(["/CIDInit /ProcSet findresource begin", "12 dict begin", "begincmap",
      "/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def", "/CMapName /Adobe-Identity-UCS def", "/CMapType 2 def",
      "1 begincodespacerange", "<0000> <FFFF>", "endcodespacerange", ...rows, "endcmap", "CMapName currentdict /CMap defineresource pop", "end", "end"].join("\n"));
    objs.push([enc.encode(`<< /Length ${cmap.length} >>\nstream\n`), cmap, enc.encode("\nendstream")]);
  }
  pages.forEach((p, i) => {
    const k = Math.min((W - 2 * M) / p.width, (H - 2 * M) / p.height, p.pxPerPt ? 1 / p.pxPerPt : Infinity);
    const dw = +(p.width * k).toFixed(2), dh = +(p.height * k).toFixed(2);
    const dx = +((W - dw) / 2).toFixed(2), dy = +((H - dh) / 2).toFixed(2);
    let layer = "";
    const texts = (p.texts ?? []).filter(spoken);
    if (withText && texts.length) {
      // each text: its codes, at its left edge and baseline (the page's y runs up), its size, stretched to its drawn width
      layer = "\nBT 3 Tr /T 1 Tf" + texts.map(t => {
        const glyphs = [...visualOrder(t.text.replace(/[\r\n\t]/g, " "))].map(ch => cid(code.get(ch) ?? code.get(" ")!));
        const fs = t.size * k, hs = (t.width * k) / (glyphs.length * 0.5);
        return `\n${num(hs)} 0 0 ${num(fs)} ${num(dx + t.x * k)} ${num(dy + (p.height - t.y) * k)} Tm <${glyphs.join("")}> Tj`;
      }).join("") + "\nET";
    }
    const draw = enc.encode(`q ${dw} 0 0 ${dh} ${dx} ${dy} cm /P Do Q` + layer);
    const font = withText ? ` /Font << /T ${FONT} 0 R >>` : "";
    objs.push([enc.encode(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /P ${pageId(i) + 2} 0 R >>${font} >> /Contents ${pageId(i) + 1} 0 R >>`)]);
    objs.push([enc.encode(`<< /Length ${draw.length} >>\nstream\n`), draw, enc.encode("\nendstream")]);
    objs.push([enc.encode(`<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`),
      p.jpeg, enc.encode("\nendstream")]);
  });
  const out: Uint8Array[] = [enc.encode("%PDF-1.4\n"), new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])];
  let at = out.reduce((s, p) => s + p.length, 0);
  const offsets: number[] = [];
  objs.forEach((body, i) => {
    offsets.push(at);
    const chunk = join([enc.encode(`${i + 1} 0 obj\n`), ...body, enc.encode("\nendobj\n")]);
    out.push(chunk);
    at += chunk.length;
  });
  const xref = "xref\n0 " + (objs.length + 1) + "\n0000000000 65535 f \n" + offsets.map(o => String(o).padStart(10, "0") + " 00000 n \n").join("");
  out.push(enc.encode(xref + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${at}\n%%EOF\n`));
  return join(out);
}
