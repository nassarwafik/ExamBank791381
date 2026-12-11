// @vitest-environment happy-dom
// AUTO-J1 (docs/enterprise-automata-lab-a4.md §34; owner request 2026-12-11) — «ملف» of «مختبر الآلات», the lab's side:
//   • where: a course BOOK's lab only — an exam's lab shows none of it, and its saved picture carries no machine;
//   • «احفظ ملف JSON»: the machine as the lab's file (never a draft that is not a machine yet);
//   • «افتح من ملف…»: a file the lab accepts replaces the machine (places and bends too); a refused one says why and changes nothing;
//   • a saved PNG carries the machine, and opens again as it;
//   • the studio's bar: one «ملف» button and its menu (keyboard too).
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, waitFor } from "@testing-library/react";
import AutomataLabTool from "./AutomataLabTool";
import StudentToolDock from "./StudentToolDock";
import { LAB_EXAMPLES } from "./automataLabExamples";
import { checkDraft, type LabDraft } from "./automataLab";
import { LAB_FILE_MAX_BYTES, crc32, labFileOf, labTextOfPng, pngWithLabText, readLabFile } from "./automataLabFile";
import { resetLabStudioPrefsForTests } from "./automataLabStudioPrefs";

const ALL = { id: "automataLab" as const, kinds: ["DFA" as const, "NFA" as const, "PDA" as const, "TM" as const] };
const pointer = (fine: boolean) => vi.stubGlobal("matchMedia", vi.fn((q: string) => ({ matches: fine && q === "(pointer: fine)", media: q, addEventListener() {}, removeEventListener() {} })));
const text = (d: LabDraft) => { const f = labFileOf(d); if (!f.ok) throw new Error(f.message); return f.text; };
const MOVED: LabDraft = { ...LAB_EXAMPLES.DFA.draft, layout: { q0: [0, 0], q1: [3, 2] }, bends: { "q0 q1": 50 } };

/** What the lab handed to the browser's download: each file's name and its bytes. */
let saved: { name: string; blob: Blob }[] = [];
function downloads() {
  let last: Blob | null = null;
  vi.stubGlobal("URL", Object.assign(Object.create(URL), { createObjectURL: (b: Blob) => { last = b; return "blob:x"; }, revokeObjectURL: () => {} }));
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { saved.push({ name: this.download, blob: last! }); });
}
/** The smallest sound PNG (what the browser's canvas gives in these tests). */
function tinyPng(): Uint8Array {
  const chunk = (type: string, data: number[]) => {
    const out = new Uint8Array(12 + data.length);
    new DataView(out.buffer).setUint32(0, data.length);
    out.set([...type].map(c => c.charCodeAt(0)), 4);
    out.set(data, 8);
    new DataView(out.buffer).setUint32(8 + data.length, crc32(out, 4, 8 + data.length));
    return [...out];
  };
  return new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, ...chunk("IHDR", [0, 0, 0, 1, 0, 0, 0, 1, 8, 0, 0, 0, 0]), ...chunk("IDAT", [0x78, 0x9c, 0x62, 0, 0, 0, 2, 0, 1]), ...chunk("IEND", [])]);
}
/** A browser that can make the picture: the canvas gives the tiny PNG. */
function canvasWorks() {
  vi.spyOn(HTMLImageElement.prototype, "decode").mockResolvedValue(undefined);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((() => ({ scale() {}, drawImage() {} })) as never);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb: BlobCallback) => cb(new Blob([tinyPng() as Uint8Array<ArrayBuffer>], { type: "image/png" })));
}
const bytesOf = async (b: Blob) => new Uint8Array(await b.arrayBuffer());
const choose = (file: File) => fireEvent.change(screen.getByTestId("alab-file-input"), { target: { files: [file] } });
const jsonFile = (body: string, name = "آلتي.json") => new File([body], name, { type: "application/json" });
const said = () => screen.findByTestId("alab-file-said");
const stateNames = () => [...screen.getByTestId("tool-automataLab").querySelectorAll(".learning-autodesign-statename")].map(e => e.textContent);
const book = (config: Parameters<typeof AutomataLabTool>[0]["config"] = ALL) => { pointer(false); render(<AutomataLabTool config={config} files />); };
const example = () => fireEvent.click(screen.getByRole("button", { name: /^افتح مثالًا/ }));

beforeEach(() => { saved = []; resetLabStudioPrefsForTests(); downloads(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); resetLabStudioPrefsForTests(); });

describe("J1 — where «ملف» is", () => {
  it("a lab without `files` (an exam's): no file button, no file chooser — stacked or studio", () => {
    pointer(false); render(<AutomataLabTool config={ALL} />);
    expect(screen.queryByTestId("alab-files")).toBeNull();
    expect(screen.queryByTestId("alab-file-input")).toBeNull();
    expect(screen.queryByRole("button", { name: /ملف/ })).toBeNull();
    cleanup();
    pointer(true); render(<AutomataLabTool config={ALL} full />);
    expect(screen.getByTestId("tool-automataLab").getAttribute("data-layout")).toBe("studio");
    expect(screen.queryByTestId("alab-files")).toBeNull();
    expect(document.querySelector("input[type=file]")).toBeNull();
  });
  it("the tool bar gives it to a BOOK's lab only (an exam page's dock never does)", async () => {
    pointer(false);
    const tools = { version: 1 as const, tools: [ALL] };
    render(<StudentToolDock studentTools={tools} labHandoff />);
    fireEvent.click(screen.getByTestId("student-tools-button"));
    fireEvent.click(screen.getByRole("button", { name: "مختبر الآلات" }));
    await screen.findByTestId("tool-automataLab", {}, { timeout: 4000 });
    expect(screen.getByTestId("alab-files")).toBeTruthy();
    cleanup();
    render(<StudentToolDock studentTools={tools} />);
    fireEvent.click(screen.getByTestId("student-tools-button"));
    fireEvent.click(screen.getByRole("button", { name: "مختبر الآلات" }));
    await screen.findByTestId("tool-automataLab", {}, { timeout: 4000 });
    expect(screen.queryByTestId("alab-files")).toBeNull();
    expect(document.querySelector("input[type=file]")).toBeNull();
  });
  it("a book's lab: the three actions in the machine's section, and a chooser that takes JSON and PNG only", () => {
    book();
    const group = screen.getByRole("group", { name: "ملف الآلة" });
    expect(within(group).getAllByRole("button").map(b => b.textContent)).toEqual(["افتح من ملف…", "احفظ ملف JSON", "احفظ صورة PNG (الآلة داخلها)"]);
    expect(screen.getByRole("heading", { name: "١. الآلة" }).closest("section")!.contains(group)).toBe(true);
    const input = screen.getByTestId("alab-file-input") as HTMLInputElement;
    expect([input.type, input.accept, input.hidden]).toEqual(["file", ".json,application/json,image/png,.png", true]);
    expect(screen.queryByTestId("alab-file-said")).toBeNull();
  });
});

describe("J1 — «احفظ ملف JSON»", () => {
  it("hands the browser machine.json: the lab's file of the machine on the screen", async () => {
    book(); example();
    fireEvent.click(screen.getByRole("button", { name: "احفظ ملف JSON" }));
    expect(saved.map(s => [s.name, s.blob.type])).toEqual([["machine.json", "application/json"]]);
    expect(await saved[0].blob.text()).toBe(text(LAB_EXAMPLES.DFA.draft));
    const line = await said();
    expect([line.getAttribute("role"), line.textContent]).toEqual(["status", "حُفظت الآلة في الملف machine.json في مجلد التنزيلات. «افتح من ملف» يعيدها إلى المختبر."]);
  });
  it("a draft that is not a machine yet: nothing is saved, the lab's own reason is said", () => {
    book();
    fireEvent.click(screen.getByRole("radio", { name: "أوتومات مكدّس" }));
    fireEvent.click(screen.getByRole("button", { name: "إضافة انتقال" }));
    fireEvent.click(screen.getByRole("button", { name: "احفظ ملف JSON" }));
    expect(saved).toEqual([]);
    const line = screen.getByTestId("alab-file-said");
    expect(line.getAttribute("role")).toBe("alert");
    expect(line.textContent).toMatch(/^تُحفظ الآلة حين تصبح جاهزة\. الانتقال 1: «ادفع» يدفع رمزًا واحدًا على الأقل\./);
  });
});

describe("J1 — «افتح من ملف…»", () => {
  it("a file the lab saved replaces the machine — kind, states, alphabet, places and bends — and says so", async () => {
    book();
    choose(jsonFile(text({ ...LAB_EXAMPLES.TM.draft, layout: { q0: [1, 1] } })));
    const line = await said();
    expect(line.getAttribute("role")).toBe("status");
    expect(line.textContent).toMatch(/^فُتحت الآلة من الملف «آلتي\.json»: آلة تورنغ/);
    expect((screen.getByRole("radio", { name: /آلة تورنغ/ }) as HTMLInputElement).checked).toBe(true);
    expect(stateNames()).toEqual(LAB_EXAMPLES.TM.draft.states);
    expect((screen.getByLabelText("الأبجدية Σ") as HTMLInputElement).value).toBe(LAB_EXAMPLES.TM.draft.alphabet.join(", "));
    fireEvent.click(screen.getByRole("button", { name: "احفظ ملف JSON" }));
    expect(await saved[0].blob.text()).toBe(text({ ...LAB_EXAMPLES.TM.draft, layout: { q0: [1, 1] } }));   // the same file again: nothing was lost
  });
  it("the places and the bends of the drawing come back with it", async () => {
    book();
    choose(jsonFile(text(MOVED)));
    await said();
    fireEvent.click(screen.getByRole("button", { name: "احفظ ملف JSON" }));
    const back = readLabFile(await saved[0].blob.text(), ALL.kinds);
    expect(back.ok && [back.draft.layout, back.draft.bends, checkDraft(back.draft).raw]).toEqual([MOVED.layout, MOVED.bends, checkDraft(MOVED).raw]);
  });
  it("a refused file says why (an alert) and the machine on the screen stays", async () => {
    book({ id: "automataLab", kinds: ["DFA", "NFA"] }); example();
    const before = stateNames();
    choose(jsonFile(text(LAB_EXAMPLES.TM.draft)));
    let line = await said();
    expect([line.getAttribute("role"), line.textContent]).toEqual(["alert", "في الملف «آلة تورنغ»، وهذا المختبر لا يفتح هذا النوع."]);
    expect(stateNames()).toEqual(before);
    choose(jsonFile("{ not json"));
    await waitFor(() => expect(screen.getByTestId("alab-file-said").textContent).toMatch(/ليس JSON سليمًا/));
    choose(jsonFile(JSON.stringify({ kind: "DFA", states: ["q0"], alphabet: ["a"], start: "q9", accept: [], transitions: [] })));
    await waitFor(() => expect(screen.getByTestId("alab-file-said").textContent).toMatch(/لا تقبلها المادة/));
    line = screen.getByTestId("alab-file-said");
    expect(line.getAttribute("role")).toBe("alert");
    expect(stateNames()).toEqual(before);
    fireEvent.click(screen.getByRole("button", { name: "احفظ ملف JSON" }));
    expect(await saved[0].blob.text()).toBe(text(LAB_EXAMPLES.DFA.draft));
  });
  it("a file larger than a machine can be is refused before it is read", async () => {
    book();
    const big = new File([new Uint8Array(LAB_FILE_MAX_BYTES + 1)], "big.json");
    const read = vi.spyOn(big, "arrayBuffer");
    choose(big);
    expect((await said()).textContent).toBe("الملف أكبر من أن يكون آلة من المختبر.");
    expect(read).not.toHaveBeenCalled();
  });
  it("the same file can be chosen twice (the chooser is emptied), and choosing none does nothing", async () => {
    book();
    const input = screen.getByTestId("alab-file-input") as HTMLInputElement;
    fireEvent.change(input, { target: { files: [] } });
    expect(screen.queryByTestId("alab-file-said")).toBeNull();
    choose(jsonFile(text(MOVED)));
    await said();
    expect(input.value).toBe("");
  });
  it("«افتح مثالًا» and «آلة جديدة» clear what «ملف» said", async () => {
    book();
    choose(jsonFile(text(MOVED)));
    await said();
    example();
    expect(screen.queryByTestId("alab-file-said")).toBeNull();
    choose(jsonFile("x"));
    await said();
    fireEvent.click(screen.getByRole("button", { name: "آلة جديدة" }));
    expect(screen.queryByTestId("alab-file-said")).toBeNull();
  });
});

describe("J1 — a PNG picture that carries the machine", () => {
  it("«حفظ صورة» of a book's lab: the PNG the canvas made, with the machine inside; it says so", async () => {
    canvasWorks(); book(); example();
    fireEvent.click(screen.getByTestId("save-drawing"));
    await waitFor(() => expect(saved.map(s => s.name)).toEqual(["machine.png"]));
    expect(saved[0].blob.type).toBe("image/png");
    const png = await bytesOf(saved[0].blob);
    expect(labTextOfPng(png)).toBe(text(LAB_EXAMPLES.DFA.draft));
    expect([...png.subarray(0, 8)]).toEqual([...tinyPng().subarray(0, 8)]);
    await waitFor(() => expect(screen.getByTestId("save-drawing").parentElement!.querySelector("[role=status]")!.textContent).toMatch(/والآلة داخلها/));
  });
  it("the same button in an exam's lab: the plain picture, no machine in it", async () => {
    canvasWorks(); pointer(false); render(<AutomataLabTool config={ALL} />); example();
    fireEvent.click(screen.getByTestId("save-drawing"));
    await waitFor(() => expect(saved.map(s => s.name)).toEqual(["machine.png"]));
    const png = await bytesOf(saved[0].blob);
    expect([...png]).toEqual([...tinyPng()]);
    expect(labTextOfPng(png)).toBe("");
    await waitFor(() => expect(screen.getByTestId("save-drawing").parentElement!.querySelector("[role=status]")!.textContent).toBe("حُفظت الصورة (PNG) في مجلد التنزيلات."));
  });
  it("«احفظ صورة PNG» of «ملف» saves that picture, and the picture opens again as the machine", async () => {
    canvasWorks(); book();
    choose(jsonFile(text(MOVED)));
    await said();
    fireEvent.click(screen.getByRole("button", { name: "احفظ صورة PNG (الآلة داخلها)" }));
    await waitFor(() => expect(saved.map(s => s.name)).toEqual(["machine.png"]));
    await waitFor(() => expect(screen.getByTestId("alab-file-said").textContent).toMatch(/^حُفظت الصورة machine\.png .*والآلة داخلها/));
    const png = await bytesOf(saved[0].blob);
    fireEvent.click(screen.getByRole("button", { name: "آلة جديدة" }));
    expect(stateNames()).toEqual(["q0"]);
    choose(new File([png as Uint8Array<ArrayBuffer>], "machine.png", { type: "image/png" }));
    expect((await said()).textContent).toMatch(/^فُتحت الآلة من الملف «machine\.png»: أوتومات منتهٍ حتمي، ٢ حالات\.$/);
    expect(stateNames()).toEqual(MOVED.states);
    fireEvent.click(screen.getByRole("button", { name: "احفظ ملف JSON" }));
    expect(await saved[1].blob.text()).toBe(text(MOVED));
  });
  it("a picture that carries no machine, and a damaged one, are refused with what they are", async () => {
    book();
    choose(new File([tinyPng() as Uint8Array<ArrayBuffer>], "photo.png", { type: "image/png" }));
    expect((await said()).textContent).toMatch(/هذه الصورة لا تحمل آلة/);
    const good = pngWithLabText(tinyPng(), text(MOVED))!;
    choose(new File([good.subarray(0, good.length - 6) as Uint8Array<ArrayBuffer>], "cut.png", { type: "image/png" }));
    await waitFor(() => expect(screen.getByTestId("alab-file-said").textContent).toMatch(/الصورة تالفة/));
    expect(stateNames()).toEqual(["q0"]);
  });
  it("no picture can be made on this device (SVG saved instead): «ملف» says the picture carries no machine", async () => {
    vi.spyOn(HTMLImageElement.prototype, "decode").mockRejectedValue(new Error("refused"));
    book(); example();
    fireEvent.click(screen.getByRole("button", { name: "احفظ صورة PNG (الآلة داخلها)" }));
    await waitFor(() => expect(saved.map(s => s.name)).toEqual(["machine.svg"]));
    const line = await said();
    expect([line.getAttribute("role"), line.textContent]).toEqual(["alert", "حُفظت الصورة بصيغة SVG، وهي لا تحمل الآلة. احفظ ملف JSON لتفتحها لاحقًا."]);
  });
  it("a draft that is not a machine yet has no picture to save: the reason, no download", () => {
    canvasWorks(); book();
    fireEvent.click(screen.getByRole("radio", { name: "أوتومات مكدّس" }));
    fireEvent.click(screen.getByRole("button", { name: "إضافة انتقال" }));
    fireEvent.click(screen.getByRole("button", { name: "احفظ صورة PNG (الآلة داخلها)" }));
    expect(saved).toEqual([]);
    expect(screen.getByTestId("alab-file-said").textContent).toMatch(/^تُحفظ الآلة حين تصبح جاهزة/);
  });
});

describe("J1 — the studio's «ملف» menu", () => {
  const studio = () => { pointer(true); render(<AutomataLabTool config={ALL} full files />); return screen.getByRole("toolbar", { name: "أدوات المختبر" }); };
  it("one button in the tool bar; its menu opens under it with the three actions, the first focused", async () => {
    const bar = studio();
    const button = within(bar).getByRole("button", { name: /^ملف/ });
    expect([button.getAttribute("aria-haspopup"), button.getAttribute("aria-expanded")]).toEqual(["menu", "false"]);
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.click(button);
    const menu = screen.getByRole("menu", { name: "ملف الآلة" });
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(within(menu).getAllByRole("menuitem").map(i => i.textContent)).toEqual(["افتح من ملف…", "احفظ ملف JSON", "احفظ صورة PNG (الآلة داخلها)"]);
    await waitFor(() => expect(document.activeElement).toBe(within(menu).getAllByRole("menuitem")[0]));
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(document.activeElement!.textContent).toBe("احفظ ملف JSON");
    fireEvent.keyDown(menu, { key: "End" });
    expect(document.activeElement!.textContent).toBe("احفظ صورة PNG (الآلة داخلها)");
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(document.activeElement!.textContent).toBe("افتح من ملف…");
    fireEvent.keyDown(menu, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(button);
  });
  it("an action closes the menu and runs; what it did is one line under the bar", async () => {
    const bar = studio(); example();
    fireEvent.click(within(bar).getByRole("button", { name: /^ملف/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: "احفظ ملف JSON" }));
    expect(screen.queryByRole("menu")).toBeNull();
    expect(saved.map(s => s.name)).toEqual(["machine.json"]);
    const line = await said();
    expect(line.className).toContain("alab-line");
    expect(line.previousElementSibling === bar || line.previousElementSibling!.classList.contains("alab-line")).toBe(true);
  });
  it("a press outside the menu closes it; opening a file from the menu replaces the machine on the drawing", async () => {
    const bar = studio();
    fireEvent.click(within(bar).getByRole("button", { name: /^ملف/ }));
    fireEvent.pointerDown(document.body);
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    fireEvent.click(within(bar).getByRole("button", { name: /^ملف/ }));
    const input = screen.getByTestId("alab-file-input") as HTMLInputElement;
    const click = vi.spyOn(input, "click").mockImplementation(() => {});
    fireEvent.click(screen.getByRole("menuitem", { name: "افتح من ملف…" }));
    expect(click).toHaveBeenCalledTimes(1);
    choose(jsonFile(text(MOVED)));
    await said();
    expect(screen.getByTestId("alab-status").textContent).toContain("الحالات: 2");
  });
  it("the studio's «حفظ صورة» carries the machine too", async () => {
    canvasWorks(); studio(); example();
    fireEvent.click(screen.getByTestId("save-drawing"));
    await waitFor(() => expect(saved.map(s => s.name)).toEqual(["machine.png"]));
    expect(labTextOfPng(await bytesOf(saved[0].blob))).toBe(text(LAB_EXAMPLES.DFA.draft));
  });
});
