// @vitest-environment happy-dom
// DG18 (docs/enterprise-diagram-editor-design.md §31):
//   • «المخططات كلها»: every diagram the learner drew (one per kind that has components) in ONE file: a ZIP of PNGs, or a PDF with a page
//     each (its title drawn in it); the byte writers checked by reading their files back, the editor by the files it hands over;
//   • «جهاز لوحي» in the network topology (its own drawing, named, unique, expected to be connected), the clinic's tablet one;
//   • a search in «نماذج جاهزة»: by the project's name or description, or any word in its diagram; Arabic as typed.
import { describe, it, expect, afterEach, vi, beforeEach } from "vitest";
import { render, cleanup, fireEvent, screen, act, within } from "@testing-library/react";
import { crc32, pdfOfPages, PDF_PAGE, zipFiles } from "./diagramPack";
import { kindSpec, nodeSpec, type DiagramKind } from "./diagramCatalog";
import { addNode, diagramFileName, emptyDoc, parseDiagram, serializeDiagram, type DiagramDoc } from "./diagramDoc";
import { checkDiagram } from "./diagramChecks";
import { DeviceGlyph } from "./diagramShapes";
import { findTemplates, TEMPLATES, templatesOf } from "./diagramTemplates";

const got = vi.hoisted(() => ({ files: [] as { blob: Blob; name: string }[], pages: [] as string[], pngs: 0 }));
vi.mock("./diagramExport", async orig => ({
  ...(await orig<typeof import("./diagramExport")>()),
  // no canvas in happy-dom: the pictures are stand-ins that say which drawing they came from
  diagramPng: async (svg: SVGSVGElement) => { got.pngs++; return new Blob(["PNG:" + svg.querySelectorAll("[data-node]").length]); },
  diagramPage: async (svg: SVGSVGElement, _a: unknown, title: string) => {
    got.pages.push(title + ":" + svg.querySelectorAll("[data-node]").length);
    return { jpeg: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), width: 1200, height: 800 };
  },
  downloadBlob: (blob: Blob, name: string) => { got.files.push({ blob, name }); },
}));
const { default: DiagramEditorTool } = await import("./DiagramEditorTool");

afterEach(cleanup);
beforeEach(() => { got.files = []; got.pages = []; got.pngs = 0; localStorage.clear(); });
const dec = new TextDecoder();
const u16 = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8);
const u32 = (b: Uint8Array, at: number) => (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;

/** Reads a stored ZIP back from its central directory: the names, the bytes, and whether each CRC matches. */
function readZip(z: Uint8Array) {
  const end = z.length - 22;
  expect(u32(z, end)).toBe(0x06054b50);
  const count = u16(z, end + 10), dirAt = u32(z, end + 16);
  const out: { name: string; bytes: Uint8Array; crcOk: boolean; utf8: boolean }[] = [];
  let at = dirAt;
  for (let i = 0; i < count; i++) {
    expect(u32(z, at)).toBe(0x02014b50);
    const crc = u32(z, at + 16), size = u32(z, at + 20), nameLen = u16(z, at + 28), local = u32(z, at + 42);
    const name = dec.decode(z.subarray(at + 46, at + 46 + nameLen));
    expect(u32(z, local)).toBe(0x04034b50);
    expect(u16(z, local + 8), "stored, not deflated").toBe(0);
    const data = z.subarray(local + 30 + u16(z, local + 26), local + 30 + u16(z, local + 26) + size);
    // the name's UTF-8 flag in BOTH headers (a reader may look at either)
    out.push({ name, bytes: data, crcOk: crc32(data) === crc, utf8: (u16(z, at + 8) & 0x0800) !== 0 && (u16(z, local + 6) & 0x0800) !== 0 });
    at += 46 + nameLen;
  }
  return out;
}

describe("the ZIP writer", () => {
  it("CRC-32 as the ZIP format defines it (the standard check value)", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });
  it("every file read back: its Arabic name (UTF-8 flag), its bytes, its CRC; the same bytes for the same files", () => {
    const files = [{ name: "01-مخطط-حالات-الاستخدام.png", bytes: new Uint8Array([1, 2, 3, 250]) }, { name: "02-ERD.png", bytes: new Uint8Array(3000).map((_, i) => i % 251) }];
    const z = zipFiles(files);
    const back = readZip(z);
    expect(back.map(f => f.name)).toEqual(files.map(f => f.name));
    back.forEach((f, i) => { expect([...f.bytes]).toEqual([...files[i].bytes]); expect(f.crcOk).toBe(true); expect(f.utf8).toBe(true); });
    expect([...zipFiles(files)]).toEqual([...z]);
  });
});

describe("the PDF writer", () => {
  const jpeg = (n: number) => new Uint8Array([0xff, 0xd8, ...new Array(n).fill(7), 0xff, 0xd9]);
  it("a small diagram is never enlarged past its own size (`pxPerPt`): one tablet stays a tablet's size, centred", () => {
    const text = dec.decode(pdfOfPages([{ jpeg: jpeg(4), width: 720, height: 364, pxPerPt: 2 }, { jpeg: jpeg(4), width: 720, height: 364 }]));
    const draws = [...text.matchAll(/q ([\d.]+) 0 0 ([\d.]+) ([\d.]+) ([\d.]+) cm \/P Do Q/g)].map(x => x.slice(1).map(Number));
    expect(draws[0].slice(0, 2)).toEqual([360, 182]);
    expect(draws[0][2]).toBeCloseTo((PDF_PAGE.w - 360) / 2, 1);
    expect(draws[1][0], "no limit given: fitted to the page").toBeCloseTo(PDF_PAGE.w - 2 * PDF_PAGE.margin, 1);
  });
  it("a page per picture, A4 landscape, each picture fitted in the margins and centred; every cross-reference points at its object", () => {
    const pdf = pdfOfPages([{ jpeg: jpeg(10), width: 2000, height: 1000 }, { jpeg: jpeg(20), width: 600, height: 1200 }], "مخططات المشروع");
    const text = dec.decode(pdf);
    expect(text.startsWith("%PDF-1.4\n")).toBe(true);
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(text).toContain("/Type /Pages /Count 2 /Kids [4 0 R 7 0 R]");
    expect(text.match(/\/MediaBox \[0 0 842 595\]/g)).toHaveLength(2);
    expect(text.match(/\/Filter \/DCTDecode/g)).toHaveLength(2);
    // the wide picture fills the width between the margins; the tall one, the height; both centred
    const { w, h, margin: m } = PDF_PAGE;
    const draws = [...text.matchAll(/q ([\d.]+) 0 0 ([\d.]+) ([\d.]+) ([\d.]+) cm \/P Do Q/g)].map(x => x.slice(1).map(Number));
    expect(draws[0][0]).toBeCloseTo(w - 2 * m, 1);
    expect(draws[0][2]).toBeCloseTo((w - draws[0][0]) / 2, 1);
    expect(draws[1][1]).toBeCloseTo(h - 2 * m, 1);
    expect(draws[1][3]).toBeCloseTo((h - draws[1][1]) / 2, 1);
    expect(draws[1][2], "the tall one centred across").toBeCloseTo((w - draws[1][0]) / 2, 1);
    expect(draws[1][2]).toBeGreaterThan(m + 100);
    // xref: every offset lands on «n 0 obj»; startxref on «xref»
    const xrefAt = Number(text.match(/startxref\n(\d+)/)![1]);
    expect(text.slice(xrefAt, xrefAt + 4)).toBe("xref");
    const rows = text.slice(xrefAt).split("\n").slice(3).filter(r => / 00000 n $/.test(r));
    expect(rows).toHaveLength(3 + 2 * 3);
    rows.forEach((r, i) => expect(text.slice(Number(r.slice(0, 10)), Number(r.slice(0, 10)) + 10)).toMatch(new RegExp("^" + (i + 1) + " 0 obj")));
    // each picture's stream is as long as it says
    for (const mm of text.matchAll(/\/Length (\d+) >>\nstream\n/g)) {
      const start = mm.index! + mm[0].length;
      expect(text.slice(start + Number(mm[1]), start + Number(mm[1]) + 10)).toBe("\nendstream");
    }
    // the title, in UTF-16 (Arabic): the document's properties
    expect(text).toContain("/Title <FEFF0645062E0637");
  });
});

describe("«جهاز لوحي» in the network topology", () => {
  it("a device of its own: its drawing, named «Tablet1», read back the same, held to the devices' rules", () => {
    const spec = nodeSpec("topology", "tablet")!;
    expect(spec.label).toBe("جهاز لوحي");
    expect(spec.form).toBe("device");
    expect(spec.defaults.name).toBe("Tablet1");
    let d = (addNode(emptyDoc("topology"), "tablet", { x: 100, y: 100 }) as { doc: DiagramDoc }).doc;
    d = (addNode(d, "tablet", { x: 300, y: 100 }) as { doc: DiagramDoc }).doc;
    const r = parseDiagram(serializeDiagram(d));
    expect(r.ok && r.doc).toEqual(d);
    const rules = checkDiagram(d).map(f => f.rule);
    expect(rules).toContain("name.duplicate");   // two «Tablet1»
    expect(rules).toContain("node.isolated");    // a device on its own
  });
  it("its own drawing (not the phone's)", () => {
    const draw = (icon: "tablet" | "phone") => render(<svg><DeviceGlyph icon={icon} x={0} y={0} /></svg>).container.innerHTML;
    const tablet = draw("tablet");
    expect(tablet).toContain("<rect");
    expect(tablet).not.toBe(draw("phone"));
  });
  it("the clinic's network: the doctor's tablet is a tablet", () => {
    const t = TEMPLATES.find(t => t.id === "clinic.topology")!.build();
    expect(t.nodes.find(n => n.text.name === "Tablet1")?.type).toBe("tablet");
  });
});

const tick = (ms = 10) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const click = async (el: HTMLElement) => { fireEvent.click(el); await tick(); };
const kindTo = async (k: string) => { fireEvent.change(screen.getByTestId("diagram-kind"), { target: { value: k } }); await tick(); };

describe("the files' names", () => {
  it("a kind whose name says «مخطط» is not named twice (DG18)", () => {
    expect(diagramFileName("floorPlan")).toBe("مخطط-مبنى-إداري");
    expect(diagramFileName("erd")).toBe("مخطط-الكيانات-والعلاقات");
  });
});

describe("the editor", () => {
  it("the palette of a topology offers «جهاز لوحي», drawn as its own picture", async () => {
    render(<DiagramEditorTool />);
    await kindTo("topology");
    await click(screen.getByTestId("diagram-add-tablet"));
    const canvas = screen.getByTestId("diagram-canvas");
    expect(canvas.textContent).toContain("Tablet1");
  });
  it("«نماذج جاهزة»: a search by project, description or a word in the diagram; Arabic as typed; nothing found says so", async () => {
    expect(findTemplates("erd", "").map(t => t.id)).toEqual(templatesOf("erd").map(t => t.id));
    expect(findTemplates("erd", "فندق").map(t => t.project)).toEqual(["hotel"]);
    expect(findTemplates("erd", "فُندق").map(t => t.project), "diacritics ignored").toEqual(["hotel"]);
    expect(findTemplates("useCase", "المكتبه").map(t => t.project), "ة typed as ه").toContain("library");
    expect(findTemplates("dsd", "customers").map(t => t.project), "a word in the diagram, any case").toEqual(["store"]);
    expect(findTemplates("dsd", "zzz")).toEqual([]);
    render(<DiagramEditorTool />);
    await kindTo("dsd");
    await click(screen.getByTestId("diagram-templates"));
    const panel = screen.getByTestId("diagram-templates-panel");
    expect(panel.querySelectorAll(".dgm-tpl-card")).toHaveLength(5);
    fireEvent.change(within(panel).getByTestId("diagram-template-search"), { target: { value: "مدرسة" } });
    await tick();
    expect([...panel.querySelectorAll(".dgm-tpl-card")].map(b => b.getAttribute("data-testid"))).toEqual(["diagram-template-school.dsd"]);
    expect(within(panel).queryByTestId("diagram-template-none")).toBeNull();
    fireEvent.change(within(panel).getByTestId("diagram-template-search"), { target: { value: "zzz" } });
    await tick();
    expect(panel.querySelectorAll(".dgm-tpl-card")).toHaveLength(0);
    expect(within(panel).getByTestId("diagram-template-none").textContent).toContain("لا نموذج");
  });
  it("«المخططات كلها»: nothing drawn says so and writes nothing", async () => {
    render(<DiagramEditorTool />);
    await click(screen.getByTestId("diagram-pack-pdf"));
    expect(got.files).toEqual([]);
    expect(screen.getByTestId("diagram-editor").textContent).toContain("المخطط فارغ");
  });
  it("«المخططات كلها: صور ZIP» and «: ملف PDF»: every kind the learner drew, in the list's order, the one on screen too, empty ones left out", async () => {
    render(<DiagramEditorTool />);
    // three kinds drawn (an ERD, a DFD, a class diagram), one emptied again (the use case)
    await kindTo("useCase");
    await click(screen.getByTestId("diagram-example"));
    await click(screen.getByRole("button", { name: "مسح" }));
    for (const k of ["erd", "dfd", "class"]) { await kindTo(k); await click(screen.getByTestId("diagram-example")); }
    const order = ["class", "erd", "dfd"];   // the kinds' list order, not the order drawn
    const count = (k: string) => {
      fireEvent.change(screen.getByTestId("diagram-kind"), { target: { value: k } });
      return screen.getByTestId("diagram-canvas").querySelectorAll("[data-node]").length;
    };
    const sizes = order.map(count);
    await kindTo("class");

    await click(screen.getByTestId("diagram-pack-zip"));
    await tick(30);
    expect(got.files.map(f => f.name)).toEqual(["مخططات-المشروع.zip"]);
    const back = readZip(new Uint8Array(await got.files[0].blob.arrayBuffer()));
    expect(back.map(f => f.name)).toEqual(order.map((k, i) => "0" + (i + 1) + "-" + diagramFileName(k as DiagramKind) + ".png"));
    expect(back.map(f => dec.decode(f.bytes))).toEqual(sizes.map(n => "PNG:" + n));
    expect(back.every(f => f.crcOk)).toBe(true);
    expect(screen.getByTestId("diagram-editor").textContent).toContain("فيه 3 صور");
    expect(screen.queryByTestId("diagram-pack-sheets"), "the hidden drawings are gone once written").toBeNull();

    await click(screen.getByTestId("diagram-pack-pdf"));
    await tick(30);
    expect(got.files.map(f => f.name)).toEqual(["مخططات-المشروع.zip", "مخططات-المشروع.pdf"]);
    expect(got.files[1].blob.type).toBe("application/pdf");
    const pdf = dec.decode(new Uint8Array(await got.files[1].blob.arrayBuffer()));
    expect(pdf).toContain("/Count 3");
    expect(got.pages.map(p => p.split(":")[1])).toEqual(sizes.map(String));
    expect(got.pages.map(p => p.split(":")[0])).toEqual(order.map(k => kindSpec(k as DiagramKind).label));
    expect(screen.getByTestId("diagram-editor").textContent).toContain("فيه 3 مخططات، كل مخطط في صفحة مع عنوانه");
  });
});
