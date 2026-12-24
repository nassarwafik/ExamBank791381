// @vitest-environment happy-dom
// B7 (docs/enterprise-student-code-editor-drafts-b7.md) — the book tool bar's code editors (C# and «أمثلتي», SQL, XML, HTML + CSS, Regex,
// runtime) and the C# trace table's columns, in the REAL StudentToolDock: a student's own drafts by the opaque owner, none without one,
// the teacher's device-wide drafts unchanged (pins), none in an exam whatever it is given; the screen state follows the draft name (another
// student in the same tab); the sign-out's question with the labels read from the screen. Synthetic ids and code only.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, act, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { readFileSync } from "node:fs";
import StudentToolDock from "./StudentToolDock";
import CourseToolDock from "./CourseToolDock";
import CSharpEditorTool from "./CSharpEditorTool";
import LabTraceView from "./LabTraceView";
import StudentShell from "../shell/StudentShell";
import { setEditorEngineLoader } from "../coding/editor/editorEngine";
import { bookCSharpDraftKey, toolBarCodeDraftKeys, DEVICE_CODE_DRAFT_KEYS, DEVICE_CSHARP_DRAFT_PREFIX, DEVICE_TRACE_STORE } from "./bookCodeDraftNames";
import { keptOnDevice, useTraceSpecs, type TraceSpecs } from "./useTraceSpecs";
import { programKey, type TraceTableSpec } from "./traceTableSpec";
import { readLabTrace } from "./labTrace";
import type { DsTrace } from "../learning/activities/ds";
import { useCSharpOpener } from "./csharpEditorHandoff";
import { studentToolCatalogEntry } from "./studentToolsCatalog";
import { deviceDataOwner } from "../student/deviceData";
import { BOOK_CODE_EDITOR_TOOLS, BOOK_TOOLS_BUTTON, CSHARP_FILES_PANEL, CSHARP_SAVE_FILE_BUTTON, clearCopiesAtSignOut, signOutCodeDraftsText } from "../student/exam/sharedDevice";

/** The device preference names read (devicePrefs.ts, called through): where the trace table's columns are looked for. */
const READ = vi.hoisted(() => [] as string[]);
vi.mock("../ui/devicePrefs", async original => {
  const real = await original<typeof import("../ui/devicePrefs")>();
  return { ...real, readDevicePref: (key: string, parse: (v: unknown) => unknown) => { READ.push(key); return real.readDevicePref(key, parse as never); } };
});

const tokenFor = (sub: string) => btoa(JSON.stringify({ ver: 2, role: "student", sub, sv: 1 })).replace(/=+$/, "") + ".sig";
const A = "student-a", B = "student-b";
const OA = deviceDataOwner(A), OB = deviceDataOwner(B);
const COURSE = "899271d";
const CS_A = bookCSharpDraftKey(COURSE, OA), CS_B = bookCSharpDraftKey(COURSE, OB), DEVICE_CS = DEVICE_CSHARP_DRAFT_PREFIX + COURSE;
const TEXT = ["sql", "xml", "web", "regex", "runtime"] as const;
type Text = (typeof TEXT)[number];
const TOOL_ID: Record<Text | "csharp", string> = { csharp: "csharpEditor", sql: "sqlEditor", xml: "xmlEditor", web: "webEditor", regex: "regexEditor", runtime: "runtimeEditor" };
const TOOLS = { version: 1, tools: [{ id: "csharpEditor", allowRun: false }, { id: "sqlEditor" }, { id: "xmlEditor" }, { id: "webEditor" }, { id: "regexEditor" }, { id: "runtimeEditor" }] };
const EXAM_TOOLS = { version: 1, tools: [{ id: "csharpEditor", allowRun: false }] };
const T = { timeout: 30000 };
const tick = (ms = 10) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const label = (e: Text | "csharp") => studentToolCatalogEntry(TOOL_ID[e] as never).label;
async function openTool(e: Text | "csharp") {
  fireEvent.click(screen.getByTestId("student-tools-button"));
  await tick();
  fireEvent.click(screen.getByRole("button", { name: label(e) }));
  await waitFor(() => expect(field(e)).not.toBeNull(), { timeout: 8000 });
  await tick();
}
function field(e: Text | "csharp"): HTMLTextAreaElement | HTMLInputElement | null {
  const p = screen.queryByTestId("tool-panel-" + TOOL_ID[e]);
  if (!p) return null;
  if (e === "csharp") return within(p).queryByRole("textbox", { name: "كود C#" }) as HTMLTextAreaElement | null;
  if (e === "regex") return p.querySelector("input.weblab-regex-input");
  return p.querySelector("textarea");
}
const type = async (e: Text | "csharp", text: string, wait = 600) => { await act(async () => { fireEvent.change(field(e)!, { target: { value: text } }); }); await tick(wait); };
const everything = () => Object.keys(localStorage).sort().map(k => k + "=" + localStorage.getItem(k)).join("\n");
const keysWith = (part: string) => Object.keys(localStorage).filter(k => k.includes(part));
/** The device-wide drafts (the teacher's book; any learner's before B7). */
function seedDevice() {
  localStorage.setItem(DEVICE_CS, JSON.stringify({ v: 1, source: "OLD-csharp", stdin: "" }));
  localStorage.setItem(DEVICE_CODE_DRAFT_KEYS.sql, JSON.stringify("OLD-sql"));
  localStorage.setItem(DEVICE_CODE_DRAFT_KEYS.xml, JSON.stringify("OLD-xml"));
  localStorage.setItem(DEVICE_CODE_DRAFT_KEYS.web, JSON.stringify({ html: "OLD-web", css: "" }));
  localStorage.setItem(DEVICE_CODE_DRAFT_KEYS.regex, JSON.stringify({ pattern: "OLD-regex", accept: "", reject: "" }));
  localStorage.setItem(DEVICE_CODE_DRAFT_KEYS.runtime, JSON.stringify("OLD-runtime"));
}
/** The REAL tool bar of a student's book (as CourseToolDock gives it), with `owner` (undefined = the teacher's book). */
const bookBar = (owner: string | undefined, csharpDraftKey = bookCSharpDraftKey(COURSE, owner)) =>
  <StudentToolDock studentTools={TOOLS} labHandoff csharpDraftKey={csharpDraftKey} {...(owner === undefined ? {} : { bookDraftOwner: owner })} />;

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); setEditorEngineLoader(null); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); setEditorEngineLoader(undefined); localStorage.clear(); sessionStorage.clear(); document.body.style.overflow = ""; });

describe("B7 — the book tool bar's code editors", () => {
  it("a student's owner: each editor keeps the code under the student's own name and never opens or changes the device-wide drafts", T, async () => {
    seedDevice();
    const before = everything();
    render(bookBar(OA));
    for (const e of ["csharp", ...TEXT] as const) {
      await openTool(e);
      expect(field(e)!.value).not.toContain("OLD-");
      await type(e, "MINE-" + e);
    }
    cleanup();
    for (const line of before.split("\n")) expect(everything()).toContain(line);
    expect(JSON.parse(localStorage.getItem(CS_A)!).source).toBe("MINE-csharp");
    for (const e of TEXT) expect(localStorage.getItem(toolBarCodeDraftKeys(true, OA)[e]!)).toContain("MINE-" + e);
    expect(everything()).not.toContain(A);
  });
  it("\"\" (no readable student) or anything that is not an opaque owner: no code kept, none read — not even the device-wide drafts", T, async () => {
    for (const owner of ["", A]) {
      localStorage.clear();
      seedDevice();
      const before = everything();
      render(bookBar(owner));
      for (const e of ["csharp", ...TEXT] as const) {
        await openTool(e);
        expect(field(e)!.value).not.toContain("OLD-");
        await type(e, "MINE-" + e);
      }
      expect(within(screen.getByTestId("tool-panel-csharpEditor")).queryByTestId("csharp-files")).toBeNull();
      cleanup();
      expect(everything()).toBe(before);
    }
  });
  it("PIN: no owner (the teacher's book): the device-wide drafts, as before B7 (CE5 / WL / RT1)", T, async () => {
    seedDevice();
    render(bookBar(undefined));
    for (const e of ["csharp", ...TEXT] as const) {
      await openTool(e);
      expect(field(e)!.value).toContain("OLD-" + e);
      await type(e, "TEACHER-" + e);
    }
    cleanup();
    expect(JSON.parse(localStorage.getItem(DEVICE_CS)!).source).toBe("TEACHER-csharp");
    for (const e of TEXT) expect(localStorage.getItem(DEVICE_CODE_DRAFT_KEYS[e])).toContain("TEACHER-" + e);
    expect(keysWith(".v2:")).toEqual([]);
  });
  it("an exam's tool bar (no book) keeps and reads no code, whatever owner and C# name it is given", T, async () => {
    seedDevice();
    localStorage.setItem(CS_A, JSON.stringify({ v: 1, source: "MINE-csharp", stdin: "" }));
    const before = everything();
    for (const props of [{}, { bookDraftOwner: OA, csharpDraftKey: CS_A }, { bookDraftOwner: OA, csharpDraftKey: DEVICE_CS }, { bookDraftOwner: "" }]) {
      render(<StudentToolDock studentTools={EXAM_TOOLS} {...props} />);
      await openTool("csharp");
      expect(field("csharp")!.value).not.toMatch(/OLD-|MINE-/);
      expect(screen.getByTestId("csharp-editor-hint").textContent).toContain("لا تُحفظ");
      await type("csharp", "EXAM-ANSWER");
      cleanup();
      expect(everything()).toBe(before);
    }
  });
  it("a student's own C# draft: a change closed within 0.4 s is written when the editor closes — under the student's name only", T, async () => {
    const { unmount } = render(bookBar(OA));
    await openTool("csharp");
    await type("csharp", "LAST-A", 0);
    unmount();
    expect(JSON.parse(localStorage.getItem(CS_A)!).source).toBe("LAST-A");
    expect(localStorage.getItem(DEVICE_CS)).toBeNull();
  });
  it("a student's C# change dropped by the sign-out's clean-up is never written later, even while the editor stays open", T, async () => {
    sessionStorage.setItem("examBankBuilderToken", tokenFor(A));
    render(bookBar(OA));
    await openTool("csharp");
    await type("csharp", "DROPPED-A", 0);                                            // within the pause
    clearCopiesAtSignOut(tokenFor(A));
    await tick(700);                                                                 // past the pause, still mounted
    expect(localStorage.getItem(CS_A)).toBeNull();
    expect(everything()).not.toContain("DROPPED-A");
  });
  it("PIN: the teacher's C# draft keeps CE5's behaviour — a change closed within 0.4 s is written when the editor closes", T, async () => {
    const { unmount } = render(bookBar(undefined));
    await openTool("csharp");
    await type("csharp", "LAST-T", 0);
    unmount();
    expect(JSON.parse(localStorage.getItem(DEVICE_CS)!).source).toBe("LAST-T");
  });
});

describe("B7 — exams hold none of these drafts (source guard)", () => {
  it("the exam page and its preview give their tool bar no book, no owner, no C# draft name; only CourseToolDock (a book) does", () => {
    for (const f of ["src/StudentExamPage.tsx", "src/ExamPreview.tsx"]) {
      const docks = readFileSync(f, "utf8").match(/<StudentToolDock\b[\s\S]*?\/>/g) ?? [];
      expect(docks.length).toBeGreaterThan(0);
      for (const dock of docks) expect({ f, book: /labHandoff|bookDraftOwner|csharpDraftKey|traceStore|keepOnClose/.test(dock) }).toEqual({ f, book: false });
    }
    const course = readFileSync("src/studentTools/CourseToolDock.tsx", "utf8");
    expect(course).toMatch(/csharpDraftKey=\{bookCSharpDraftKey\(courseId, bookDraftOwner\)\}/);
    const dock = readFileSync("src/studentTools/StudentToolDock.tsx", "utf8");
    expect(dock).toMatch(/toolBarCodeDraftKeys\(labHandoff, bookDraftOwner\)/);
  });
});

describe("B7 — the editors' screen state follows the draft name (another student, same tab, no remount by the host)", () => {
  it("the owner changes while every editor is open: B sees none of A's code or «أمثلتي»; A's unwritten C# change goes to A's name only", T, async () => {
    localStorage.setItem(CS_B, JSON.stringify({ v: 1, source: "B-OWN", stdin: "" }));
    const view = render(bookBar(OA));
    for (const e of TEXT) { await openTool(e); await type(e, "A-SECRET-" + e); }
    await openTool("csharp");
    const p = screen.getByTestId("tool-panel-csharpEditor");
    fireEvent.change(within(p).getByRole("textbox", { name: "اسم البرنامج" }), { target: { value: "مثال أ" } });
    fireEvent.click(within(p).getByRole("button", { name: "احفظ في «أمثلتي»" }));
    await type("csharp", "A-SECRET-csharp", 0);                                      // within the pause
    view.rerender(bookBar(OB));
    await tick(600);
    for (const e of TEXT) { await openTool(e); expect(field(e)!.value).not.toContain("A-SECRET"); }
    await openTool("csharp");
    expect(field("csharp")!.value).toBe("B-OWN");
    expect(screen.getByTestId("tool-panel-csharpEditor").textContent).not.toContain("مثال أ");
    expect(JSON.parse(localStorage.getItem(CS_A)!).source).toBe("A-SECRET-csharp");
    expect(keysWith(OB).map(k => localStorage.getItem(k)).join("\n")).not.toContain("A-SECRET");
  });
  it("a book example A opened in the C# editor is not opened again for B", T, async () => {
    let opener: ReturnType<typeof useCSharpOpener> = null;
    function Probe() { opener = useCSharpOpener(); return null; }
    const runner = { available: async () => true, run: async () => ({ status: "success" as const, stdout: "", stderr: "" }) };
    const TOOLS_RUN = { version: 1, tools: [{ id: "csharpEditor", allowRun: true }] };
    const bar = (owner: string) => <><Probe /><StudentToolDock studentTools={TOOLS_RUN} csharpRunner={runner} labHandoff csharpDraftKey={bookCSharpDraftKey(COURSE, owner)} bookDraftOwner={owner} /></>;
    const view = render(bar(OA));
    await waitFor(() => expect(opener).not.toBeNull());
    await act(async () => { opener!({ source: "class AExample {}" }); });
    await waitFor(() => expect(field("csharp")!.value).toBe("class AExample {}"));
    view.rerender(bar(OB));
    await tick(600);
    await waitFor(() => expect(field("csharp")).not.toBeNull());
    expect(field("csharp")!.value).not.toContain("AExample");
  });
});

const traceReads = () => { const seen = READ.filter(k => k.includes("labTraceTables")); return seen.filter((k, i) => seen.indexOf(k) === i).map(k => "examBankViewPref:" + k); };

describe("B7 — the C# trace table's columns", () => {
  beforeEach(() => { READ.length = 0; });
  const SPEC: TraceTableSpec = { v: 1, method: "Main", columns: [{ method: "Main", text: "total", on: false }] as never, hide: [], rows: "change" as never };
  const LINES = ["class P {}"];
  const stored = () => JSON.stringify({ v: 1, programs: [{ key: programKey(LINES), specs: [SPEC] }] });
  let specs: TraceSpecs | null = null;
  function Probe({ store }: { store?: string }) { specs = useTraceSpecs(LINES, store); return null; }
  it("kept under the store it is given: the device-wide one by default, a student's own, nowhere for \"\" (nothing read either)", () => {
    localStorage.setItem("examBankViewPref:" + DEVICE_TRACE_STORE, stored());
    const own = toolBarCodeDraftKeys(true, OA).trace!;
    const before = everything();
    render(<Probe store="" />);
    expect(Object.keys(specs!.specs)).toEqual([]);
    expect(READ.filter(k => !k.startsWith("labTraceTables"))).toEqual([]);   // no other name looked at for "" (mutation M22)
    expect(keptOnDevice(LINES, "")).toBe(false);
    act(() => specs!.onSpec(LINES, "Main", SPEC));
    expect(everything()).toBe(before);
    cleanup();
    render(<Probe store={own} />);
    expect(Object.keys(specs!.specs)).toEqual([]);
    expect(keptOnDevice(LINES, own)).toBe(false);
    act(() => specs!.onSpec(LINES, "Main", SPEC));
    expect(keptOnDevice(LINES, own)).toBe(true);
    expect(localStorage.getItem("examBankViewPref:" + DEVICE_TRACE_STORE)).toBe(stored());
    cleanup();
    render(<Probe />);                                                        // PIN: the teacher's book, the offline lab page
    expect(Object.keys(specs!.specs)).toEqual(["Main"]);
    expect(keptOnDevice(LINES)).toBe(true);
  });
  it("the player given the editor's specs reads no store of its own", () => {
    const SOURCE = "class P\n{\n    static void Main()\n    {\n        int total = 1;\n    }\n}";
    const LAB = { status: "success", stdout: "", stderr: "", steps: [{ line: 5, note: "", frames: [{ name: "Main", call: 1, vars: [["total", { t: "v", s: "1" }]] }], objs: [], out: "" }] };
    const trace = readLabTrace(LAB, SOURCE, "").trace as DsTrace;
    function Host() { const [held] = useState<TraceSpecs>(() => ({ specs: {}, onSpec: () => {} })); return <LabTraceView trace={trace} epoch={1} tableSpecs={held} />; }
    render(<Host />);
    expect(traceReads()).toEqual([]);
  });
  it("the C# editor in an exam (\"\") reads no columns; the dock gives the student's own store in a student's book", T, async () => {
    render(<StudentToolDock studentTools={EXAM_TOOLS} bookDraftOwner={OA} />);
    await openTool("csharp");
    expect(traceReads()).toEqual([]);
    cleanup();
    READ.length = 0;
    render(bookBar(OA));
    await openTool("csharp");
    expect(traceReads()).toEqual(["examBankViewPref:" + toolBarCodeDraftKeys(true, OA).trace]);
    cleanup();
    READ.length = 0;
    render(bookBar(""));
    await openTool("csharp");
    expect(traceReads()).toEqual([]);
  });
  it("the offline lab page's editor (no store given) keeps the device-wide columns, as before (PIN)", () => {
    render(<CSharpEditorTool draftKey={DEVICE_CSHARP_DRAFT_PREFIX + "offline-lab"} />);
    expect(traceReads()).toEqual(["examBankViewPref:" + DEVICE_TRACE_STORE]);
  });
});

describe("B7 — the sign-out asks first about the code editors' drafts", () => {
  const logoutButton = () => screen.getAllByRole("button", { name: /تسجيل الخروج/ }).find(b => b.className.includes("student-logout"))!;
  it("the question names the labels the student sees: the tool bar's button, each editor in its menu, the C# editor's files panel and its save-to-file button", T, async () => {
    render(<CourseToolDock courseId={COURSE} bookDraftOwner={OA} />);
    await screen.findByTestId("student-tools-button");
    expect(screen.getByTestId("student-tools-button").textContent).toContain(BOOK_TOOLS_BUTTON);
    fireEvent.click(screen.getByTestId("student-tools-button"));
    await tick();
    const menu = screen.getByRole("group", { name: "الأدوات المسموحة" });
    for (const e of ["csharp", "runtime"] as const) expect(within(menu).getByRole("button", { name: BOOK_CODE_EDITOR_TOOLS[e] })).toBeTruthy();
    for (const e of ["sql", "xml", "web", "regex"] as const) expect(BOOK_CODE_EDITOR_TOOLS[e]).toBe(label(e));
    fireEvent.click(within(menu).getByRole("button", { name: BOOK_CODE_EDITOR_TOOLS.csharp }));
    await waitFor(() => expect(field("csharp")).not.toBeNull());
    const files = within(screen.getByTestId("tool-panel-csharpEditor")).getByTestId("csharp-files");
    expect(files.querySelector("summary")!.textContent).toContain(CSHARP_FILES_PANEL);
    expect(within(files).getByRole("button", { name: CSHARP_SAVE_FILE_BUTTON })).toBeTruthy();
  });
  it("A writes and signs out at once (within 0.4 s): asked first (RTL dialog); «البقاء» keeps it; «الخروج وحذفها» removes A's — B's stays — and nothing is written after", T, async () => {
    localStorage.setItem(CS_B, JSON.stringify({ v: 1, source: "B-OWN", stdin: "" }));
    localStorage.setItem(toolBarCodeDraftKeys(true, OB).sql!, JSON.stringify("B-SQL"));
    seedDevice();
    const device = Object.values(DEVICE_CODE_DRAFT_KEYS).concat(DEVICE_CS).map(k => k + "=" + localStorage.getItem(k));
    sessionStorage.setItem("examBankBuilderToken", tokenFor(A));
    globalThis.fetch = vi.fn(() => Promise.resolve(new Response("{}"))) as never;
    const onLogout = vi.fn();
    render(<StudentShell studentName="طالب تجريبي" sessionToken={tokenFor(A)} onLogout={onLogout}>{bookBar(OA)}</StudentShell>);
    await openTool("sql");
    await type("sql", "A-SQL");
    await openTool("csharp");
    await type("csharp", "A-CS", 0);                                                 // within the pause
    fireEvent.click(logoutButton());
    await tick(50);
    const dialog = screen.getByRole("dialog", { name: "تسجيل الخروج" });
    expect(dialog.closest("[dir=rtl]") ?? dialog.getAttribute("dir")).toBeTruthy();
    expect(dialog.textContent).toContain(signOutCodeDraftsText(["csharp", "sql"]));
    expect(JSON.parse(localStorage.getItem(CS_A)!).source).toBe("A-CS");            // flushed before the question
    fireEvent.click(within(dialog).getByRole("button", { name: "البقاء" }));
    await tick(50);
    expect(onLogout).not.toHaveBeenCalled();
    expect(localStorage.getItem(toolBarCodeDraftKeys(true, OA).sql!)).toBe(JSON.stringify("A-SQL"));
    await type("csharp", "A-CS-2", 0);                                               // pending again
    fireEvent.click(logoutButton());
    await tick(50);
    fireEvent.click(within(screen.getByRole("dialog", { name: "تسجيل الخروج" })).getByRole("button", { name: "الخروج وحذفها" }));
    await waitFor(() => expect(onLogout).toHaveBeenCalledTimes(1));
    cleanup();                                                                       // the portal unmounts at the sign-out
    await tick(600);
    expect(keysWith(OA)).toEqual([]);
    expect(everything()).not.toContain("A-");
    expect(localStorage.getItem(CS_B)).toContain("B-OWN");
    expect(localStorage.getItem(toolBarCodeDraftKeys(true, OB).sql!)).toBe(JSON.stringify("B-SQL"));
    for (const line of device) expect(everything()).toContain(line);
  });
  it("A wrote nothing (or emptied it): no question; B's code never makes A's sign-out ask", T, async () => {
    localStorage.setItem(toolBarCodeDraftKeys(true, OB).xml!, JSON.stringify("B-XML"));
    seedDevice();
    sessionStorage.setItem("examBankBuilderToken", tokenFor(A));
    globalThis.fetch = vi.fn(() => Promise.resolve(new Response("{}"))) as never;
    const onLogout = vi.fn();
    render(<StudentShell studentName="طالب تجريبي" sessionToken={tokenFor(A)} onLogout={onLogout}>{bookBar(OA)}</StudentShell>);
    await openTool("csharp");
    fireEvent.click(logoutButton());
    await waitFor(() => expect(onLogout).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("dialog", { name: "تسجيل الخروج" })).toBeNull();
    cleanup();
    expect(localStorage.getItem(toolBarCodeDraftKeys(true, OB).xml!)).toBe(JSON.stringify("B-XML"));
  });
});
