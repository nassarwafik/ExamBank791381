// @vitest-environment happy-dom
// RT2 (docs/enterprise-data-structures-course.md §12) — the link from the chapter «تحليل نجاعة الألغوريثمات» to «محرّر زمن التشغيل»:
//   • every C# example of the chapter offers «حلّل زمن التشغيل» while the BOOK's tool bar offers the editor (runtimeEditorHandoff.ts);
//     no button in another chapter, without a page id, or on an exam's bar;
//   • the click opens the editor with a copy of the example, analysed at once; another example replaces it; «تراجع» brings back what
//     was there; the book's code never changes;
//   • the chapter itself says where the editor is (a teacher-enrichment tip, the last block of its page: no block id moved).
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import StudentToolDock from "./StudentToolDock";
import CSharpCodePanel from "../learning/reader/CSharpCodePanel";
import { inRuntimeChapter, provideRuntimeOpener, RUNTIME_CHAPTERS } from "./runtimeEditorHandoff";
import { RUNTIME_TEMPLATES } from "./runtime/runtimeTemplates";
import m02 from "../learning/content/899271d/modules/m02";

afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks(); });

const PRINT = RUNTIME_TEMPLATES.find(t => t.id === "print")!.text.trim();
const HALVING = RUNTIME_TEMPLATES.find(t => t.id === "halving")!.text.trim();
const IN = { pageId: "899271d-m02-l01-p02", blockId: "m02-l01-p02-b03" };
const OUT = { pageId: "899271d-m03-l01-p01", blockId: "m03-l01-p01-b03" };
const BOOK = { version: 1, tools: [{ id: "csharpEditor", allowRun: false }, { id: "runtimeEditor" }] };
const BUTTON = "حلّل زمن التشغيل";

describe("the chapters", () => {
  it("only the chapter «تحليل نجاعة الألغوريثمات» of 899271d", () => {
    expect([...RUNTIME_CHAPTERS]).toEqual(["899271d-m02"]);
    expect(inRuntimeChapter("899271d-m02-l03-p01")).toBe(true);
    for (const p of ["899271d-m03-l01-p01", "899271d-m020-l01-p01", "899271-m02-l01-p01", "", undefined]) expect(inRuntimeChapter(p), String(p)).toBe(false);
  });
});

describe("the example's button", () => {
  it("only while an opener exists and in the chapter; it hands the example's code", () => {
    const { rerender } = render(<CSharpCodePanel code={PRINT} place={IN} />);
    expect(screen.queryByRole("button", { name: BUTTON })).toBeNull();
    const opened = vi.fn();
    let withdraw = () => {};
    act(() => { withdraw = provideRuntimeOpener(opened); });
    fireEvent.click(screen.getByRole("button", { name: BUTTON }));
    expect(opened).toHaveBeenCalledWith(PRINT);
    rerender(<CSharpCodePanel code={PRINT} place={OUT} />);
    expect(screen.queryByRole("button", { name: BUTTON })).toBeNull();
    rerender(<CSharpCodePanel code={PRINT} />);
    expect(screen.queryByRole("button", { name: BUTTON })).toBeNull();
    act(() => withdraw());
    rerender(<CSharpCodePanel code={PRINT} place={IN} />);
    expect(screen.queryByRole("button", { name: BUTTON })).toBeNull();
  });
});

describe("the tool bar", () => {
  const page = (book: boolean) => render(<>
    <CSharpCodePanel code={PRINT} place={IN} />
    <CSharpCodePanel code={HALVING} place={{ ...IN, blockId: "m02-l01-p02-b09" }} />
    <StudentToolDock studentTools={BOOK} labHandoff={book} />
  </>);

  it("the book's bar: the example opens in the editor, analysed; another replaces it; «تراجع» brings back what was there", async () => {
    page(true);
    fireEvent.click(screen.getAllByRole("button", { name: BUTTON })[0]);
    const panel = await screen.findByTestId("tool-panel-runtimeEditor", {}, { timeout: 4000 });
    expect((await within(panel).findAllByTestId("runtime-tn", {}, { timeout: 4000 }))[0].textContent).toBe("T(n) = 4n + 2");
    expect(within(panel).getByText(/حُمّل «مثال الكتاب من هذه الصفحة» في المحرّر/)).toBeTruthy();
    const area = within(panel).getByLabelText("الكود (C#)") as HTMLTextAreaElement;
    expect(area.value).toBe(PRINT);
    fireEvent.click(screen.getAllByRole("button", { name: BUTTON })[1]);
    expect(area.value).toBe(HALVING);
    expect(within(panel).getAllByTestId("runtime-order")[0].textContent).toBe("O(log n)");
    fireEvent.click(within(panel).getByRole("button", { name: "تراجع" }));
    expect(area.value).toBe(PRINT);
  });

  it("never on an exam's bar, nor on a bar without the editor", () => {
    const exam = page(false);
    expect(screen.queryByRole("button", { name: BUTTON })).toBeNull();
    exam.unmount();
    render(<><CSharpCodePanel code={PRINT} place={IN} /><StudentToolDock studentTools={{ version: 1, tools: [{ id: "csharpEditor", allowRun: false }] }} labHandoff /></>);
    expect(screen.queryByRole("button", { name: BUTTON })).toBeNull();
  });
});

describe("the chapter says where the editor is", () => {
  it("a teacher-enrichment tip, the last block of its page (no existing block id moved)", () => {
    const pages = m02.lessons.flatMap(l => l.pages);
    const withTip = pages.filter(p => p.blocks.some(b => b.type === "callout" && b.title === "جرّب بنفسك: «محرّر زمن التشغيل»"));
    expect(withTip.map(p => p.id)).toEqual(["899271d-m02-l01-p02"]);
    const blocks = withTip[0].blocks;
    const tip = blocks[blocks.length - 1];
    expect(tip).toMatchObject({ id: "m02-l01-p02-b17", type: "callout", kind: "tip", origin: "teacher-enrichment" });
    expect(JSON.stringify(tip)).toContain("حلّل زمن التشغيل");
  });
});
