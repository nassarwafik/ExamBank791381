// @vitest-environment happy-dom
// AUTO-I1 (docs/enterprise-automata-image-i1.md; owner decision 2026-12-11: «رفع أوتومات من صورة فقط للمعلم متاح») — «آلة من صورة», on
// the lab's screen:
//   • where: only a course BOOK's lab under a page that provides a reader of pictures (the teacher's) and that allows a finite
//     automaton — never an exam's lab, never a lab with no reader (a student's), stacked or studio;
//   • choosing a picture sends NOTHING: the teacher is told what reading does and presses «اقرأ الآلة من الصورة», or cancels;
//   • the answer becomes the lab's machine as a DRAFT, reviewed beside the picture, with the server's notes; a machine that was being
//     built can be brought back; a refusal changes nothing in the lab.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, renderHook, act, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";
import AutomataLabTool from "./AutomataLabTool";
import { LabImageContext, type LabImageReader, type LabImageReply } from "./labImageContext";
import { useLabPicture } from "./useLabPicture";
import { prepareLabPicture } from "./automataLabImage";
import { resetLabStudioPrefsForTests } from "./automataLabStudioPrefs";

// the device's part (decoding and re-encoding a picture) is proven in automataLabImage.i1.test.ts and in real Chromium
const prepared = vi.hoisted(() => ({ result: null as unknown }));
vi.mock("./automataLabImage", async original => ({
  ...(await original<typeof import("./automataLabImage")>()),
  prepareLabPicture: vi.fn(async () => prepared.result),
}));

const ALL = { id: "automataLab" as const, kinds: ["DFA" as const, "NFA" as const, "PDA" as const, "TM" as const] };
const READ = { kind: "DFA", states: ["A", "B", "C"], alphabet: ["0", "1"], start: "A", accept: ["C"], transitions: [["A", "0", "B"], ["A", "1", "A"], ["B", "0", "C"], ["B", "1", "A"], ["C", "0", "C"], ["C", "1", "C"]] };
const NOTE = "أسهم لم تُرسم لأن إحدى حالتيها لم تُقرأ (العدد: 1): قارن الأسهم بالصورة.";
const COPY = new Blob([new Uint8Array(40)], { type: "image/jpeg" });
const PHOTO = new File([new Uint8Array(900)], "IMG_2041.png", { type: "image/png" });

const pointer = (fine: boolean) => vi.stubGlobal("matchMedia", vi.fn((q: string) => ({ matches: fine && q === "(pointer: fine)", media: q, addEventListener() {}, removeEventListener() {} })));
const answers = (reply: LabImageReply | (() => Promise<LabImageReply>)) => vi.fn<LabImageReader>(typeof reply === "function" ? reply : async () => reply);
const OK: LabImageReply = { status: 200, body: { ok: true, automaton: READ, notes: [NOTE] } };

type Config = Parameters<typeof AutomataLabTool>[0]["config"];
function lab(reader: LabImageReader | null, o: { config?: Config; files?: boolean; studio?: boolean } = {}) {
  pointer(o.studio === true);
  return render(<LabImageContext.Provider value={reader}><AutomataLabTool config={o.config ?? ALL} files={o.files ?? true} full={o.studio === true} /></LabImageContext.Provider>);
}
const stateNames = () => [...screen.getByTestId("tool-automataLab").querySelectorAll(".learning-autodesign-statename")].map(e => e.textContent);
const choose = (file: File = PHOTO) => fireEvent.change(screen.getByTestId("alab-image-input"), { target: { files: [file] } });
const panel = () => screen.findByTestId("alab-image");
const phase = async (at: string) => waitFor(() => expect(screen.getByTestId("alab-image").dataset.phase).toBe(at));
const example = () => fireEvent.click(screen.getByRole("button", { name: /^افتح مثالًا/ }));
const offered = () => screen.queryByTestId("alab-file-image") !== null || screen.queryByTestId("alab-image-input") !== null || screen.queryByText(/آلة من صورة/) !== null;

const URL_OWN = { createObjectURL: URL.createObjectURL, revokeObjectURL: URL.revokeObjectURL };
beforeEach(() => {
  resetLabStudioPrefsForTests();
  prepared.result = { ok: true, picture: COPY, width: 800, height: 600 };
  URL.createObjectURL = vi.fn(() => "blob:picture");
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); resetLabStudioPrefsForTests(); Object.assign(URL, URL_OWN); });

describe("I1 — where «آلة من صورة» is", () => {
  it("a book's lab with NO reader of pictures (a student's reader, a teacher without the service): not offered — stacked or studio", () => {
    lab(null);
    expect(screen.getByTestId("alab-files")).toBeTruthy();
    expect(offered()).toBe(false);
    cleanup();
    lab(null, { studio: true });
    fireEvent.click(screen.getByTestId("alab-file-menu"));
    expect(screen.getAllByRole("menuitem")).toHaveLength(3);
    expect(offered()).toBe(false);
  });

  it("the context's own value is «no reader»: a page that provides nothing offers nothing", () => {
    pointer(false);
    render(<AutomataLabTool config={ALL} files />);
    expect(offered()).toBe(false);
  });

  it("an exam's lab (no `files`): never, even under a page that provides a reader", () => {
    const reader = answers(OK);
    lab(reader, { files: false });
    expect(offered()).toBe(false);
    expect(document.querySelector("input[type=file]")).toBeNull();
    cleanup();
    lab(reader, { files: false, studio: true });
    expect(offered()).toBe(false);
    expect(reader).not.toHaveBeenCalled();
  });

  // AUTO-I2 changed this on purpose: I1 read finite automata only, so such a lab did not offer it; every kind a lab opens is read now.
  it("a book's lab that allows no finite automaton: offered too (AUTO-I2: a push-down automaton and a Turing machine are read)", () => {
    lab(answers(OK), { config: { id: "automataLab", kinds: ["PDA", "TM"] } });
    expect(screen.getByTestId("alab-files")).toBeTruthy();
    expect(screen.getByTestId("alab-file-image")).toBeTruthy();
  });

  it("the teacher's book lab: a fourth action beside the file's three, and a chooser of PNG / JPEG pictures", () => {
    lab(answers(OK));
    expect(within(screen.getByTestId("alab-files")).getAllByRole("button").map(b => b.textContent)).toEqual(["افتح من ملف…", "احفظ ملف JSON", "احفظ صورة PNG (الآلة داخلها)", "آلة من صورة…"]);
    expect(screen.getByTestId("alab-image-input").getAttribute("accept")).toBe("image/png,image/jpeg,image/webp");
    expect(screen.queryByTestId("alab-image")).toBeNull();   // no panel before a picture is chosen
  });

  it("the studio: the «ملف» menu's fourth item, and the picture's own panel on the rail — shown when a picture is chosen, gone with it", async () => {
    lab(answers(OK), { studio: true });
    fireEvent.click(screen.getByTestId("alab-file-menu"));
    expect(screen.getAllByRole("menuitem").map(b => b.textContent)).toEqual(["افتح من ملف…", "احفظ ملف JSON", "احفظ صورة PNG (الآلة داخلها)", "آلة من صورة…"]);
    choose();
    const p = await panel();
    expect(p.className).toContain("is-studio");
    expect(p.parentElement).toBe(screen.getByTestId("alab-pane-picture"));
    expect(screen.getByTestId("alab-rail-picture").getAttribute("aria-selected")).toBe("true");
    expect(screen.getByTestId("alab-pane-build").hidden).toBe(true);
    // the other panels stay a press away, and the picture keeps its place
    fireEvent.click(screen.getByTestId("alab-rail-build"));
    expect(screen.getByTestId("alab-pane-picture").hidden).toBe(true);
    expect(screen.getByTestId("alab-pane-build").hidden).toBe(false);
    fireEvent.click(screen.getByTestId("alab-rail-picture"));
    expect(screen.getByTestId("alab-pane-picture").hidden).toBe(false);
    await phase("confirm");
    fireEvent.click(screen.getByTestId("alab-image-cancel"));
    expect(screen.queryByTestId("alab-rail-picture")).toBeNull();
    expect(screen.getByTestId("alab-pane-build").hidden).toBe(false);   // the panel that was open before the picture
  });

  it("the review survives the lab's change of layout (the floating panel → full screen): no second reading", async () => {
    pointer(true);
    const reader = answers(OK);
    const tree = (full: boolean) => <LabImageContext.Provider value={reader}><AutomataLabTool config={ALL} files full={full} /></LabImageContext.Provider>;
    const view = render(tree(false));
    choose();
    await phase("confirm");
    fireEvent.click(screen.getByTestId("alab-image-read"));
    await phase("review");
    view.rerender(tree(true));
    expect(screen.getByTestId("tool-automataLab").dataset.layout).toBe("studio");
    expect(screen.getByTestId("alab-image").dataset.phase).toBe("review");
    expect(screen.getByTestId("alab-image-picture").getAttribute("src")).toBe("blob:picture");
    expect(reader).toHaveBeenCalledTimes(1);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    view.unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:picture");   // the lab closes: the picture is let go
  });
});

describe("I1 — the picture's chooser outlives a change of layout (a browser leaves its full screen for the file window)", () => {
  it("ONE chooser of pictures, the same element in the studio and in the stacked layout: a picture chosen after the change is heard", async () => {
    pointer(true);
    const reader = answers(OK);
    const tree = (full: boolean) => <LabImageContext.Provider value={reader}><AutomataLabTool config={ALL} files full={full} /></LabImageContext.Provider>;
    const view = render(tree(true));
    expect(screen.getByTestId("tool-automataLab").dataset.layout).toBe("studio");
    const chooser = screen.getByTestId("alab-image-input");
    view.rerender(tree(false));   // the file window is open; the lab went back to the stacked layout
    expect(screen.getByTestId("tool-automataLab").dataset.layout).toBeUndefined();
    expect(screen.getAllByTestId("alab-image-input")).toEqual([chooser]);
    expect(chooser.isConnected).toBe(true);
    fireEvent.change(chooser, { target: { files: [PHOTO] } });
    await phase("confirm");
    expect(reader).not.toHaveBeenCalled();
  });
});

describe("I1 — nothing is sent before the teacher confirms", () => {
  it("choosing a picture shows it and what reading does; the reader is not called", async () => {
    const reader = answers(OK);
    lab(reader);
    choose();
    await phase("confirm");
    const p = await panel();
    expect(p.querySelector("img")?.getAttribute("src")).toBe("blob:picture");
    const terms = within(p).getByTestId("alab-image-terms").textContent ?? "";
    expect(terms).toContain("خدمة ذكاء اصطناعي خارجية");
    expect(terms).toContain("خدمة مدفوعة");
    expect(terms).toContain("أسماء طلاب أو بيانات شخصية");
    expect(terms).toContain("مسودة");
    expect(terms).not.toContain("ستحلّ");   // nothing is built in the lab: nothing to replace
    expect(reader).not.toHaveBeenCalled();
    expect(stateNames()).toEqual(["q0"]);
  });

  it("«إلغاء»: the panel closes, the picture's URL is released, nothing was sent", async () => {
    const reader = answers(OK);
    lab(reader);
    choose();
    await phase("confirm");
    fireEvent.click(screen.getByTestId("alab-image-cancel"));
    expect(screen.queryByTestId("alab-image")).toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:picture");
    expect(reader).not.toHaveBeenCalled();
  });

  it("a file the device refuses (not a picture, too large): the reason, no «اقرأ», nothing sent", async () => {
    prepared.result = { ok: false, message: "اختر صورة PNG أو JPEG." };
    const reader = answers(OK);
    lab(reader);
    choose(new File(["%PDF"], "x.pdf", { type: "application/pdf" }));
    await phase("failed");
    expect(screen.getByTestId("alab-image-failed").textContent).toBe("اختر صورة PNG أو JPEG.");
    expect(screen.queryByTestId("alab-image-read")).toBeNull();
    expect(screen.queryByTestId("alab-image-retry")).toBeNull();
    expect(reader).not.toHaveBeenCalled();
  });

  it("a machine is being built: the teacher is told it will be replaced, before confirming", async () => {
    lab(answers(OK));
    example();
    choose();
    await phase("confirm");
    expect(screen.getByTestId("alab-image-terms").textContent).toContain("في المختبر آلة تعمل عليها: ستحلّ الآلة المقروءة محلّها.");
  });
});

describe("I1 — the reading: a draft reviewed beside the picture", () => {
  it("one request with the device's COPY (never the chosen file); the machine read becomes the lab's; the review shows the picture, the count and the server's notes", async () => {
    const reader = answers(OK);
    lab(reader);
    choose();
    await phase("confirm");
    fireEvent.click(screen.getByTestId("alab-image-read"));
    await phase("review");
    expect(reader).toHaveBeenCalledTimes(1);
    expect(reader.mock.calls[0][0]).toBe(COPY);
    expect(reader.mock.calls[0][0]).not.toBe(PHOTO);
    expect(stateNames()).toEqual(["A", "B", "C"]);
    expect((screen.getByLabelText("الأبجدية Σ") as HTMLInputElement).value).toBe("0, 1");
    const result = screen.getByTestId("alab-image-result").textContent ?? "";
    expect(result).toContain("أوتومات منتهٍ حتمي، ٣ حالات و٦ انتقالات");
    expect(result).toContain("هذه مسودة");
    expect(screen.getByTestId("alab-image-notes").textContent).toContain(NOTE);
    expect(screen.getByTestId("alab-image-picture").getAttribute("src")).toBe("blob:picture");
    expect(screen.queryByTestId("alab-image-restore")).toBeNull();   // nothing was built before
    // the picture stays while the teacher corrects the machine
    fireEvent.click(screen.getByRole("button", { name: "احذف الحالة C" }));
    expect(stateNames()).toEqual(["A", "B"]);
    expect(screen.getByTestId("alab-image").dataset.phase).toBe("review");
    fireEvent.click(screen.getByTestId("alab-image-close"));
    expect(screen.queryByTestId("alab-image")).toBeNull();
    expect(stateNames()).toEqual(["A", "B"]);   // closing the picture keeps the machine
  });

  it("two presses while reading: one request", async () => {
    let done: (r: LabImageReply) => void = () => {};
    const reader = answers(() => new Promise<LabImageReply>(r => { done = r; }));
    lab(reader);
    choose();
    await phase("confirm");
    const button = screen.getByTestId("alab-image-read");
    fireEvent.click(button);
    fireEvent.click(button);
    await phase("reading");
    expect((button as HTMLButtonElement).disabled).toBe(true);
    done(OK);
    await phase("review");
    expect(reader).toHaveBeenCalledTimes(1);
  });

  it("«أعد آلتي السابقة»: the machine that was being built comes back as it was", async () => {
    lab(answers(OK));
    example();
    const before = stateNames();
    expect(before.length).toBeGreaterThan(1);
    choose();
    await phase("confirm");
    fireEvent.click(screen.getByTestId("alab-image-read"));
    await phase("review");
    expect(stateNames()).toEqual(["A", "B", "C"]);
    fireEvent.click(screen.getByTestId("alab-image-restore"));
    expect(stateNames()).toEqual(before);
    expect(screen.queryByTestId("alab-image")).toBeNull();
    expect(screen.getByTestId("alab-file-said").textContent).toBe("أُعيدت آلتك السابقة كما كانت.");
  });

  it("the machine edited WHILE the picture is read is the one kept for «أعد آلتي السابقة»", async () => {
    let done: (r: LabImageReply) => void = () => {};
    lab(answers(() => new Promise<LabImageReply>(r => { done = r; })));
    choose();
    await phase("confirm");
    fireEvent.click(screen.getByTestId("alab-image-read"));
    await phase("reading");
    example();   // built after the press
    const built = stateNames();
    done(OK);
    await phase("review");
    fireEvent.click(await screen.findByTestId("alab-image-restore"));
    expect(stateNames()).toEqual(built);
  });

  it("cancelling while the picture is read: the request is abandoned and its answer changes nothing", async () => {
    let done: (r: LabImageReply) => void = () => {};
    const reader = answers(() => new Promise<LabImageReply>(r => { done = r; }));
    lab(reader);
    choose();
    await phase("confirm");
    fireEvent.click(screen.getByTestId("alab-image-read"));
    await phase("reading");
    fireEvent.click(screen.getByTestId("alab-image-cancel"));
    expect(reader.mock.calls[0][1]?.aborted).toBe(true);
    done(OK);
    await Promise.resolve(); await Promise.resolve();
    expect(stateNames()).toEqual(["q0"]);
    expect(screen.queryByTestId("alab-image")).toBeNull();
  });
});

describe("I1 — the picture's own state (useLabPicture)", () => {
  it("two calls to read at once (before the screen has disabled the button): ONE request", async () => {
    let done: (r: LabImageReply) => void = () => {};
    const reader = answers(() => new Promise<LabImageReply>(r => { done = r; }));
    const drafts: unknown[] = [];
    const { result } = renderHook(() => useLabPicture(reader, ["DFA", "NFA"], d => drafts.push(d)));
    await act(async () => { await result.current.choose(PHOTO); });
    expect(result.current.state?.phase.at).toBe("confirm");
    await act(async () => { void result.current.read(COPY); void result.current.read(COPY); });
    expect(reader).toHaveBeenCalledTimes(1);
    await act(async () => { done(OK); });
    expect(result.current.state?.phase.at).toBe("review");
    expect(drafts).toHaveLength(1);
  });

  it("no reader: nothing is asked, whatever is called", async () => {
    const { result } = renderHook(() => useLabPicture(null, ["DFA"], () => { throw new Error("no draft"); }));
    await act(async () => { await result.current.choose(PHOTO); });
    await act(async () => { await result.current.read(COPY); });
    expect(result.current.state?.phase.at).toBe("confirm");
  });

  it("a picture chosen while another is prepared: only the last one is shown", async () => {
    const mock = vi.mocked(prepareLabPicture);
    let first: (v: unknown) => void = () => {};
    mock.mockImplementationOnce(() => new Promise(r => { first = r as never; }) as never);
    const { result } = renderHook(() => useLabPicture(answers(OK), ["DFA"], () => {}));
    await act(async () => { void result.current.choose(PHOTO); });
    await act(async () => { await result.current.choose(PHOTO); });
    const seq = result.current.state?.seq;
    await act(async () => { first({ ok: false, message: "قديمة" }); });
    expect(result.current.state).toMatchObject({ seq, phase: { at: "confirm" } });
  });
});

describe("I1 — a refusal changes nothing in the lab", () => {
  const refused = async (reply: LabImageReply | (() => Promise<LabImageReply>)) => {
    const reader = answers(reply);
    lab(reader);
    example();
    const before = stateNames();
    choose();
    await phase("confirm");
    fireEvent.click(screen.getByTestId("alab-image-read"));
    await phase("failed");
    expect(stateNames()).toEqual(before);
    return reader;
  };

  it("the service is not on for this teacher (403): said plainly, no retry", async () => {
    await refused({ status: 403, body: { ok: false, code: "CAPABILITY_DENIED" } });
    expect(screen.getByTestId("alab-image-failed").textContent).toBe("قراءة الآلة من صورة غير مفعّلة لحسابك. يفعّلها مالك المنصة من صلاحياتك.");
    expect(screen.queryByTestId("alab-image-retry")).toBeNull();
  });

  it("no diagram in the picture (200, ok:false): the server's sentence, no retry", async () => {
    await refused({ status: 200, body: { ok: false, code: "NO_DIAGRAM", message: "لم يُعثر في الصورة على رسم آلة." } });
    expect(screen.getByTestId("alab-image-failed").textContent).toBe("لم يُعثر في الصورة على رسم آلة.");
    expect(screen.queryByTestId("alab-image-retry")).toBeNull();
  });

  it("an answer that is not a machine (200 with a broken machine): refused, the lab's machine stays", async () => {
    await refused({ status: 200, body: { ok: true, automaton: { ...READ, start: "Z" }, notes: [] } });
    expect(screen.getByTestId("alab-image-failed").textContent).toContain("ليس آلة يفتحها هذا المختبر");
  });

  it("the service failed (502), or the network did: «أعد المحاولة» sends the same copy again — and a good answer is then applied", async () => {
    let n = 0;
    const reader = await refused(async () => { n++; if (n === 1) return { status: 502, body: { ok: false, error: "تعذّر الوصول إلى خدمة الذكاء الاصطناعي حاليًا؛ أعد المحاولة لاحقًا." } }; if (n === 2) throw new TypeError("network"); return OK; });
    expect(screen.getByTestId("alab-image-failed").textContent).toContain("تعذّر الوصول إلى خدمة الذكاء الاصطناعي");
    fireEvent.click(screen.getByTestId("alab-image-retry"));
    await waitFor(() => expect(screen.getByTestId("alab-image-failed").textContent).toContain("تعذّر الاتصال بالخادم"));
    fireEvent.click(screen.getByTestId("alab-image-retry"));
    await phase("review");
    expect(reader).toHaveBeenCalledTimes(3);
    expect(reader.mock.calls.every(c => c[0] === COPY)).toBe(true);
    expect(stateNames()).toEqual(["A", "B", "C"]);
  });
});

describe("I1 — one picture at a time", () => {
  it("a second picture starts over: a new confirmation, the first one's review gone", async () => {
    const reader = answers(OK);
    lab(reader);
    choose();
    await phase("confirm");
    fireEvent.click(screen.getByTestId("alab-image-read"));
    await phase("review");
    choose(new File([new Uint8Array(5)], "b.jpg", { type: "image/jpeg" }));
    await phase("confirm");
    expect(screen.getAllByTestId("alab-image")).toHaveLength(1);
    expect(reader).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("alab-image-terms").textContent).toContain("ستحلّ");   // the machine read before is now the lab's
  });
});
