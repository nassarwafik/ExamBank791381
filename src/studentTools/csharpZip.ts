// CE11 (docs/enterprise-csharp-editor-review-ce.md §21; owner request 2026-12-10) — a C# studio project as ONE .zip file, made and read
// HERE, on the learner's device: «حفظ المشروع ‎.zip» writes every file; «فتح ملفات ‎.cs» also takes a .zip. Nothing is uploaded.
//
// Writing: the plain ZIP format with no compression («stored»), names in UTF-8, a CRC-32 per file — every system opens it.
// Reading: «stored» and «deflate» entries (what every zip tool writes), inflated with the browser's own DecompressionStream. Guarded:
// at most ZIP_MAX_BYTES of zip, at most ZIP_ENTRIES_MAX entries, every file inflated only up to its stated size and never past the
// editor's limit (a «zip bomb» stops there). Folders are flattened (the name after the last «/»); what is not a .cs file is left out.

export const ZIP_MAX_BYTES = 256 * 1024;
export const ZIP_ENTRIES_MAX = 64;

export type ZipEntry = { name: string; bytes: Uint8Array };
export type ZipRead = { ok: true; files: ZipEntry[]; skipped: number } | { ok: false; reason: "size" | "format" | "method" | "entries" };

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** The files as a .zip («stored», UTF-8 names). */
export function writeZip(files: readonly { name: string; text: string }[]): Uint8Array {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [], central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name), data = enc.encode(f.text), crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x0800, true);   // version 2.0; UTF-8 names
    local.setUint16(8, 0, true); local.setUint32(10, 0x00210000, true);                                    // stored; 1980-01-01 00:00
    local.setUint32(14, crc, true); local.setUint32(18, data.length, true); local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true); local.setUint16(28, 0, true);
    const head = new DataView(new ArrayBuffer(46));
    head.setUint32(0, 0x02014b50, true); head.setUint16(4, 20, true); head.setUint16(6, 20, true); head.setUint16(8, 0x0800, true);
    head.setUint16(10, 0, true); head.setUint32(12, 0x00210000, true); head.setUint32(16, crc, true);
    head.setUint32(20, data.length, true); head.setUint32(24, data.length, true); head.setUint16(28, name.length, true);
    head.setUint32(42, offset, true);
    parts.push(new Uint8Array(local.buffer), name, data);
    central.push(new Uint8Array(head.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const size = central.reduce((n, p) => n + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, size, true); end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of all) { out.set(p, at); at += p.length; }
  return out;
}

/** Inflates raw deflate, stopping (null) past `limit` bytes. */
async function inflate(data: Uint8Array, limit: number): Promise<Uint8Array | null> {
  const reader = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

/** The .cs files of a .zip (read through its central directory), each at most `fileLimit` bytes. */
export async function readZip(zip: Uint8Array, fileLimit: number): Promise<ZipRead> {
  if (zip.length > ZIP_MAX_BYTES) return { ok: false, reason: "size" };
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  let end = -1;
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 22 - 0xffff); i--) if (view.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) return { ok: false, reason: "format" };
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  if (count > ZIP_ENTRIES_MAX) return { ok: false, reason: "entries" };
  const dec = new TextDecoder("utf-8", { fatal: false });
  const files: ZipEntry[] = [];
  let skipped = 0;
  for (let k = 0; k < count; k++) {
    if (at + 46 > zip.length || view.getUint32(at, true) !== 0x02014b50) return { ok: false, reason: "format" };
    const method = view.getUint16(at + 10, true), packed = view.getUint32(at + 20, true), size = view.getUint32(at + 24, true);
    const nameLen = view.getUint16(at + 28, true), extra = view.getUint16(at + 30, true), comment = view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    const full = dec.decode(zip.subarray(at + 46, at + 46 + nameLen));
    at += 46 + nameLen + extra + comment;
    const name = full.split(/[\\/]/).pop() ?? "";
    if (full.endsWith("/") || !/\.cs$/i.test(name) || full.split(/[\\/]/).some(p => p.startsWith("."))) { skipped++; continue; }   // folders, other files, hidden (__MACOSX/._x)
    if (size > fileLimit) return { ok: false, reason: "size" };
    if (local + 30 > zip.length || view.getUint32(local, true) !== 0x04034b50) return { ok: false, reason: "format" };
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    if (start + packed > zip.length) return { ok: false, reason: "format" };
    const data = zip.subarray(start, start + packed);
    let bytes: Uint8Array | null;
    if (method === 0) bytes = data;
    else if (method === 8 && typeof DecompressionStream === "function") bytes = await inflate(data, Math.min(size, fileLimit));
    else return { ok: false, reason: "method" };
    if (!bytes || bytes.length !== size) return { ok: false, reason: bytes ? "format" : "size" };
    files.push({ name, bytes });
  }
  return { ok: true, files, skipped };
}
