import { describe, expect, it } from "vitest";
import { deflateRawSync } from "node:zlib";
import { crc32, readZip, writeZip, ZIP_ENTRIES_MAX, ZIP_MAX_BYTES } from "./csharpZip";

// CE11 (docs/enterprise-csharp-editor-review-ce.md §21) — a C# studio project as one .zip, made and read on the device.

const text = (b: Uint8Array) => new TextDecoder().decode(b);
/** A one-entry zip as a zip tool writes it (deflate), with a stated size that may lie. */
function deflated(name: string, body: string, statedSize?: number): Uint8Array {
  const data = new TextEncoder().encode(body), packed = new Uint8Array(deflateRawSync(data)), n = new TextEncoder().encode(name);
  const z = writeZip([{ name, text: "" }]);
  const out = new Uint8Array(z.length + packed.length);
  const v = new DataView(out.buffer);
  out.set(z.subarray(0, 30 + n.length));                                   // the local header, then the packed data
  out.set(packed, 30 + n.length);
  out.set(z.subarray(30 + n.length), 30 + n.length + packed.length);      // the central directory and its end
  const local = 0, cen = 30 + n.length + packed.length, end = cen + 46 + n.length;
  for (const [at, crcAt, packedAt, sizeAt] of [[local, 14, 18, 22], [cen, 16, 20, 24]] as const) {
    v.setUint16(at + (at === local ? 8 : 10), 8, true);
    v.setUint32(at + crcAt, crc32(data), true);
    v.setUint32(at + packedAt, packed.length, true);
    v.setUint32(at + sizeAt, statedSize ?? data.length, true);
  }
  v.setUint32(end + 16, cen, true);
  return out;
}

describe("CE11 — the project as a .zip", () => {
  it("written and read back: every file, its name and its text (Arabic too)", async () => {
    const files = [{ name: "Program.cs", text: "Console.WriteLine(\"مرحبا\");" }, { name: "Student.cs", text: "public class Student { }" }];
    const zip = writeZip(files);
    expect([...zip.subarray(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
    const back = await readZip(zip, 16384);
    expect(back.ok && back.files.map(f => ({ name: f.name, text: text(f.bytes) }))).toEqual(files);
  });
  it("CRC-32 as the standard says", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });
  it("a deflated entry (what zip tools write) is read; folders are flattened; other and hidden files are left out", async () => {
    expect(await readZip(deflated("src/Node.cs", "class Node { int v; }"), 16384)).toEqual({ ok: true, files: [{ name: "Node.cs", bytes: new TextEncoder().encode("class Node { int v; }") }], skipped: 0 });
    const mixed = writeZip([{ name: "README.md", text: "x" }, { name: "__MACOSX/._A.cs", text: "x" }, { name: "A.cs", text: "class A { }" }]);
    const r = await readZip(mixed, 16384);
    expect(r.ok && r.files.map(f => f.name)).toEqual(["A.cs"]);
    expect(r.ok && r.skipped).toBe(2);
  });
  it("refused: too big a zip, a file past the limit, a zip that lies about a size (a «bomb»), not a zip, too many entries", async () => {
    expect(await readZip(new Uint8Array(ZIP_MAX_BYTES + 1), 16384)).toEqual({ ok: false, reason: "size" });
    expect(await readZip(writeZip([{ name: "A.cs", text: "x".repeat(20) }]), 10)).toEqual({ ok: false, reason: "size" });
    expect(await readZip(deflated("B.cs", "y".repeat(100000), 100), 16384)).toEqual({ ok: false, reason: "size" });
    expect(await readZip(new TextEncoder().encode("not a zip at all, just text"), 16384)).toEqual({ ok: false, reason: "format" });
    const many = writeZip(Array.from({ length: ZIP_ENTRIES_MAX + 1 }, (_, i) => ({ name: "F" + i + ".cs", text: "" })));
    expect(await readZip(many, 16384)).toEqual({ ok: false, reason: "entries" });
  });
});
