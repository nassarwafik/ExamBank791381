// DG18 «المخططات كلها» (docs/enterprise-diagram-editor-design.md §31) — every diagram of the project in ONE file, written here, on this
// device, with no library and nothing sent: a ZIP of the pictures (one PNG a diagram, to insert in Word one by one), or a PDF with one
// diagram a page (A4 landscape), each page its picture with the diagram's title drawn in it (the title is part of the picture, so the PDF
// needs no font of its own and its Arabic is the page's own typeface).
// Pure byte writers: the pictures come in as bytes (PNG for the ZIP, JPEG for the PDF: a PDF shows a JPEG as it is).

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
export type PdfPage = { jpeg: Uint8Array; width: number; height: number; pxPerPt?: number };
/** A4 landscape, in points, and the margin round the picture. */
export const PDF_PAGE = { w: 842, h: 595, margin: 28 } as const;

/** A PDF: one page per picture, the picture fitted in the page's margins, centred. `title` is the document's own title (its properties). */
export function pdfOfPages(pages: readonly PdfPage[], title = ""): Uint8Array<ArrayBuffer> {
  const { w: W, h: H, margin: M } = PDF_PAGE;
  const objs: Uint8Array[][] = [];   // object n+1 is objs[n]
  const n = pages.length;
  // 1 catalog, 2 page tree, 3 info; then for each page: page, content, picture
  const pageId = (i: number) => 4 + i * 3;
  const hex = (s: string) => "<FEFF" + [...s].map(ch => {
    const c = ch.codePointAt(0)!;
    if (c < 0x10000) return c.toString(16).padStart(4, "0");
    const v = c - 0x10000;
    return (0xd800 + (v >> 10)).toString(16) + (0xdc00 + (v & 0x3ff)).toString(16);
  }).join("").toUpperCase() + ">";
  objs.push([enc.encode("<< /Type /Catalog /Pages 2 0 R >>")]);
  objs.push([enc.encode(`<< /Type /Pages /Count ${n} /Kids [${pages.map((_, i) => pageId(i) + " 0 R").join(" ")}] >>`)]);
  objs.push([enc.encode(`<< /Title ${hex(title)} /Producer (Tadris+) >>`)]);
  pages.forEach((p, i) => {
    const k = Math.min((W - 2 * M) / p.width, (H - 2 * M) / p.height, p.pxPerPt ? 1 / p.pxPerPt : Infinity);
    const dw = +(p.width * k).toFixed(2), dh = +(p.height * k).toFixed(2);
    const dx = +((W - dw) / 2).toFixed(2), dy = +((H - dh) / 2).toFixed(2);
    const draw = enc.encode(`q ${dw} 0 0 ${dh} ${dx} ${dy} cm /P Do Q`);
    objs.push([enc.encode(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /P ${pageId(i) + 2} 0 R >> >> /Contents ${pageId(i) + 1} 0 R >>`)]);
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
