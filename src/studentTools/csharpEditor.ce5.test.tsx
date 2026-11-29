// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import CSharpEditorTool from "./CSharpEditorTool";
import StudentToolDock from "./StudentToolDock";
import { CSHARP_DRAFT_PREFIX, EXAMPLES_MAX } from "./csharpDrafts";
import { setEditorEngineLoader } from "../coding/editor/editorEngine";

// CE5 (docs/enterprise-csharp-editor-review-ce.md §14; decision §6-2) — the C# editor's programs ON THIS DEVICE, a course book only:
//   • the draft (program + input) is kept as it is typed — and when the editor closes — and comes back when it opens again;
//   • «مسح المسودّة», a .cs file opened (read here) or an example opened replace the program, and can be undone once;
//   • «أمثلتي»: save by name, open, delete, at most EXAMPLES_MAX; «حفظ ملف ‎.cs» makes the file here;
//   • PIN: without a draftKey (an exam, an assignment) nothing is offered and the device's storage is never touched; the dock gives
//     the key only in a book (labHandoff), even if asked otherwise.

const KEY = CSHARP_DRAFT_PREFIX + "c1";
beforeEach(() => setEditorEngineLoader(null));
afterEach(() => { cleanup(); setEditorEngineLoader(undefined); localStorage.clear(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const code = () => screen.getByRole("textbox", { name: "كود C#" }) as HTMLTextAreaElement;
const note = () => screen.getByTestId("csharp-files-note").textContent;
const saved = () => JSON.parse(localStorage.getItem(KEY) ?? "null") as { source: string; stdin: string } | null;
const runner = { available: async () => true, run: async () => ({ status: "success" as const, stdout: "", stderr: "" }) };

describe("CE5 — the draft on this device", () => {
  it("is kept as it is typed and comes back, with its input, when the editor opens again", async () => {
    const first = render(<CSharpEditorTool runner={runner} draftKey={KEY} />);
    fireEvent.change(code(), { target: { value: "class A {}" } });
    fireEvent.change(screen.getByRole("textbox", { name: /المدخلات/ }), { target: { value: "7" } });
    await waitFor(() => expect(saved()).toEqual({ v: 1, source: "class A {}", stdin: "7" }));
    first.unmount();
    render(<CSharpEditorTool runner={runner} draftKey={KEY} />);
    expect(code().value).toBe("class A {}");
    expect((screen.getByRole("textbox", { name: /المدخلات/ }) as HTMLTextAreaElement).value).toBe("7");
    expect(note()).toBe("استُعيدت مسودّتك من آخر مرة على هذا الجهاز.");
    expect(screen.getByTestId("csharp-editor-hint").textContent).toBe("مسودة برمجية للتجربة: تُحفظ على هذا الجهاز فقط، ولا تُرسل ولا تُصحّح، وليست إجابتك.");
  });
  it("what was typed just before the editor closed is kept too", () => {
    const { unmount } = render(<CSharpEditorTool draftKey={KEY} />);
    fireEvent.change(code(), { target: { value: "class Last {}" } });
    unmount();                                                                            // before the pause that saves
    expect(saved()?.source).toBe("class Last {}");
  });
  it("«مسح المسودّة»: the starter back, nothing kept; «تراجع» brings the program back", async () => {
    render(<CSharpEditorTool draftKey={KEY} />);
    fireEvent.change(code(), { target: { value: "class B {}" } });
    await waitFor(() => expect(saved()).not.toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "مسح المسودّة" }));
    expect(code().value).toContain("public class Program");
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(note()).toBe("مُسحت المسودّة من هذا الجهاز.");
    fireEvent.click(screen.getByRole("button", { name: "تراجع عن مسح المسودّة" }));
    expect(code().value).toBe("class B {}");
  });
});

describe("CE5 — «أمثلتي» and files", () => {
  it("save by name, open, delete; the same name replaces; a full list refuses a new name", async () => {
    render(<CSharpEditorTool draftKey={KEY} />);
    const name = screen.getByRole("textbox", { name: "اسم البرنامج" });
    fireEvent.change(code(), { target: { value: "class Bubble {}" } });
    fireEvent.change(name, { target: { value: "الفقاعة" } });
    fireEvent.click(screen.getByRole("button", { name: "احفظ في «أمثلتي»" }));
    expect(note()).toBe("حُفظ البرنامج «الفقاعة» في «أمثلتي» على هذا الجهاز.");
    fireEvent.change(code(), { target: { value: "class Other {}" } });
    const list = screen.getByTestId("csharp-examples");
    fireEvent.click(within(list).getByRole("button", { name: "افتح" }));
    expect(code().value).toBe("class Bubble {}");
    fireEvent.click(screen.getByRole("button", { name: "تراجع عن فتح «الفقاعة»" }));
    expect(code().value).toBe("class Other {}");
    fireEvent.change(name, { target: { value: "الفقاعة" } });
    fireEvent.keyDown(name, { key: "Enter" });
    expect(note()).toBe("استُبدل البرنامج «الفقاعة» في «أمثلتي» على هذا الجهاز.");
    fireEvent.click(within(screen.getByTestId("csharp-examples")).getByRole("button", { name: "احذف «الفقاعة»" }));
    expect(screen.queryByTestId("csharp-examples")).toBeNull();
    for (let i = 0; i < EXAMPLES_MAX; i++) { fireEvent.change(name, { target: { value: "p" + i } }); fireEvent.click(screen.getByRole("button", { name: "احفظ في «أمثلتي»" })); }
    fireEvent.change(name, { target: { value: "one more" } });
    fireEvent.click(screen.getByRole("button", { name: "احفظ في «أمثلتي»" }));
    expect(note()).toBe("«أمثلتي» ممتلئة (10 برامج): احذف واحدًا أولًا.");
    expect(JSON.parse(localStorage.getItem(KEY + ":examples")!)).toHaveLength(EXAMPLES_MAX);
  });
  it("a .cs file is opened here (and can be undone); another kind is refused; «حفظ ملف ‎.cs» makes Program.cs here", async () => {
    render(<CSharpEditorTool draftKey={KEY} />);
    const input = screen.getByTestId("csharp-file-input") as HTMLInputElement;
    await act(async () => { fireEvent.change(input, { target: { files: [new File(["class FromFile {}\r\n"], "Sort.cs")] } }); });
    await waitFor(() => expect(code().value).toBe("class FromFile {}\n"));
    expect(note()).toBe("فُتح الملف Sort.cs.");
    await act(async () => { fireEvent.change(input, { target: { files: [new File(["x"], "photo.png")] } }); });
    await waitFor(() => expect(note()).toBe("اختر ملف C# (‎.cs) أو ملفًا نصيًا (‎.txt)."));
    expect(code().value).toBe("class FromFile {}\n");
    const made: Blob[] = [];
    vi.stubGlobal("URL", Object.assign(Object.create(URL), { createObjectURL: (b: Blob) => { made.push(b); return "blob:x"; }, revokeObjectURL: () => {} }));
    const clicked: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { clicked.push(this.download); });
    fireEvent.click(screen.getByRole("button", { name: "حفظ ملف ‎.cs" }));
    expect(clicked).toEqual(["Program.cs"]);
    expect(await made[0].text()).toBe("class FromFile {}\n");
  });
});

describe("CE5 — PIN: an exam keeps nothing", () => {
  it("without a draftKey: no «الملفات والمسودّة», and the device's storage is never read or written", () => {
    const get = vi.spyOn(Storage.prototype, "getItem"), set = vi.spyOn(Storage.prototype, "setItem"), del = vi.spyOn(Storage.prototype, "removeItem");
    const { unmount } = render(<CSharpEditorTool runner={runner} />);
    expect(screen.queryByTestId("csharp-files")).toBeNull();
    expect(screen.getByTestId("csharp-editor-hint").textContent).toBe("مسودة برمجية للتجربة: لا تُحفظ ولا تُصحّح، وليست إجابتك. انسخ ما تحتاجه إلى مكان الإجابة.");
    fireEvent.change(code(), { target: { value: "class Answer {}" } });
    unmount();
    const mine = (calls: unknown[][]) => calls.filter(c => String(c[0]).startsWith(CSHARP_DRAFT_PREFIX));
    expect([mine(get.mock.calls), mine(set.mock.calls), mine(del.mock.calls)]).toEqual([[], [], []]);
  });
  it("the dock gives the key only in a book: an exam's dock with a key passed anyway offers nothing", async () => {
    const spec = { version: 1, tools: [{ id: "csharpEditor", allowRun: false }] };
    const open = async () => {
      fireEvent.click(screen.getByTestId("student-tools-button"));
      fireEvent.click(within(screen.getByRole("group", { name: "الأدوات المسموحة" })).getByRole("button", { name: "محرر C#" }));
      return within(screen.getByRole("dialog", { name: "محرر C#" })).findByTestId("csharp-editor-tool");
    };
    const exam = render(<StudentToolDock studentTools={spec} csharpDraftKey={KEY} />);
    expect(within(await open()).queryByTestId("csharp-files")).toBeNull();
    exam.unmount();
    render(<StudentToolDock studentTools={spec} csharpDraftKey={KEY} labHandoff />);
    expect(within(await open()).getByTestId("csharp-files")).toBeTruthy();
  });
});
